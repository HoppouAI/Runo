# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.26"]
# ///
"""merges ace-step lora adapters. numpy only, safetensors is parsed by hand so bf16 survives."""

import argparse
import json
import re
import struct
import sys
from collections import OrderedDict

import numpy as np

DTYPES = {
    "F64": (np.dtype("<f8"), 8),
    "F32": (np.dtype("<f4"), 4),
    "F16": (np.dtype("<f2"), 2),
    "BF16": (np.dtype("<u2"), 2),
    "I64": (np.dtype("<i8"), 8),
    "I32": (np.dtype("<i4"), 4),
}
DOWN = re.compile(r"\.lora_(A|down)(\.default)?\.weight$")
UP = re.compile(r"\.lora_(B|up)(\.default)?\.weight$")


def die(msg):
    print(json.dumps({"ok": False, "error": msg}))
    sys.exit(1)


def read_safetensors(path):
    with open(path, "rb") as f:
        n = struct.unpack("<Q", f.read(8))[0]
        header = json.loads(f.read(n))
        blob = f.read()
    meta = header.pop("__metadata__", {})
    out = OrderedDict()
    for key, info in header.items():
        dtype = info["dtype"]
        if dtype not in DTYPES:
            die(f"{path} holds an unsupported tensor type {dtype}")
        np_dtype, width = DTYPES[dtype]
        start, end = info["data_offsets"]
        raw = blob[start:end]
        if len(raw) != end - start:
            die(f"{path} is truncated, {key} is short")
        arr = np.frombuffer(raw, dtype=np_dtype).reshape(info["shape"])
        out[key] = (dtype, to_f32(arr, dtype))
    return out, meta


def to_f32(arr, dtype):
    if dtype == "BF16":
        # bf16 is just the top half of an f32, so widening is a shift not a conversion
        return (arr.astype(np.uint32) << 16).view(np.float32)
    return arr.astype(np.float32)


def from_f32(arr, dtype):
    if dtype == "BF16":
        bits = arr.astype(np.float32).view(np.uint32)
        # round to nearest even before dropping the low 16 bits
        rounded = (bits + 0x7FFF + ((bits >> 16) & 1)) >> 16
        return rounded.astype(np.uint16)
    return arr.astype(DTYPES[dtype][0])


def write_safetensors(path, tensors, meta):
    header = {}
    offset = 0
    chunks = []
    for key, (dtype, arr) in tensors.items():
        raw = np.ascontiguousarray(from_f32(arr, dtype)).tobytes()
        header[key] = {"dtype": dtype, "shape": list(arr.shape), "data_offsets": [offset, offset + len(raw)]}
        offset += len(raw)
        chunks.append(raw)
    header["__metadata__"] = {k: str(v) for k, v in meta.items()}
    blob = json.dumps(header, separators=(",", ":")).encode("utf-8")
    pad = (-len(blob)) % 8
    blob += b" " * pad
    with open(path, "wb") as f:
        f.write(struct.pack("<Q", len(blob)))
        f.write(blob)
        for chunk in chunks:
            f.write(chunk)


def canon(key):
    """strips the prefix and peft suffix so ai-toolkit and peft exports line up."""
    k = key
    if k.startswith("base_model.model."):
        k = k[len("base_model.model.") :]
    if k.startswith("diffusion_model."):
        k = k[len("diffusion_model.") :]
    if k.startswith("decoder."):
        k = k[len("decoder.") :]
    return k.replace(".default.weight", ".weight")


def alpha_from(config_path):
    if not config_path:
        return None
    try:
        with open(config_path, encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return None
    alpha = cfg.get("lora_alpha", cfg.get("alpha"))
    return float(alpha) if alpha else None


def pairs(tensors, cfg_alpha=None):
    """groups a state dict into module -> (down, up, dtype), keeping the original key shape."""
    found = {}
    alphas = {}
    for key, (dtype, arr) in tensors.items():
        c = canon(key)
        if c.endswith(".alpha") and arr.size == 1:
            alphas[c[: -len(".alpha")]] = float(arr.reshape(-1)[0])
        elif DOWN.search(c):
            mod = DOWN.sub("", c)
            found.setdefault(mod, {})["down"] = (arr, dtype, key)
        elif UP.search(c):
            mod = UP.sub("", c)
            found.setdefault(mod, {})["up"] = (arr, dtype, key)
    out = {}
    for mod, got in found.items():
        if "down" in got and "up" in got:
            # the engine reads a merged file at alpha == rank, so each input's own alpha / rank gets baked in here
            rank = got["down"][0].shape[0]
            alpha = alphas.get(mod, cfg_alpha)
            got["scale"] = alpha / rank if alpha else 1.0
            out[mod] = got
    return out


def style_of(tensors):
    """remembers how the first input named its keys so the output matches something the engine loads."""
    key = next(iter(tensors))
    return {
        "prefix": next((p for p in ("diffusion_model.decoder.", "diffusion_model.", "base_model.model.") if key.startswith(p)), ""),
        "default": ".default.weight" in key,
        "down": "lora_down" if "lora_down" in key else "lora_A",
        "up": "lora_up" if "lora_up" in key else "lora_B",
    }


def name_for(style, mod, which):
    tail = ".default.weight" if style["default"] else ".weight"
    return f"{style['prefix']}{mod}.{style[which]}{tail}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True, help="json: {inputs:[{path,weight}], out, mode, rank, name}")
    args = ap.parse_args()
    spec = json.loads(args.spec)
    inputs = spec["inputs"]
    mode = spec.get("mode", "concat")
    if len(inputs) < 2:
        die("Pick at least two LoRAs to merge")

    loaded = []
    for item in inputs:
        tensors, meta = read_safetensors(item["path"])
        if not tensors:
            die(f"{item['path']} has no tensors")
        loaded.append({"tensors": tensors, "meta": meta, "weight": float(item["weight"]), "path": item["path"], "alpha": alpha_from(item.get("config"))})

    style = style_of(loaded[0]["tensors"])
    grouped = [pairs(x["tensors"], x["alpha"]) for x in loaded]
    for i, g in enumerate(grouped):
        if not g:
            die(f"{inputs[i]['path']} has no recognisable lora_A/lora_B pairs")

    base = set(grouped[0])
    shared = set(base)
    for g in grouped[1:]:
        shared &= set(g)
    if not shared:
        die("These LoRAs touch completely different modules, they cannot be merged")

    # a module missing from one side just gets that side's contribution, so only warn on partial overlap
    skipped = sorted((set().union(*[set(g) for g in grouped])) - shared)

    hidden = {}
    for g in grouped:
        for mod, got in g.items():
            hidden.setdefault(mod, set()).add((got["down"][0].shape[1], got["up"][0].shape[0]))
    for mod, shapes in hidden.items():
        if len(shapes) > 1:
            die(f"{mod} has different shapes across the inputs, they were trained for different model families")

    out = OrderedDict()
    merged_rank = 0
    for mod in sorted(set().union(*[set(g) for g in grouped])):
        contribs = []
        dtype = "BF16"
        for g, item in zip(grouped, loaded):
            if mod not in g:
                continue
            down, d_dtype, _ = g[mod]["down"]
            up, _, _ = g[mod]["up"]
            dtype = d_dtype
            contribs.append((item["weight"] * g[mod]["scale"], down, up))
        if not contribs:
            continue
        if mode == "concat":
            # exact: stacking the factors reproduces the sum of the products
            downs = [d for _, d, _ in contribs]
            ups = [u * w for w, _, u in contribs]
            new_down = np.concatenate(downs, axis=0)
            new_up = np.concatenate(ups, axis=1)
        else:
            delta = np.zeros((contribs[0][2].shape[0], contribs[0][1].shape[1]), dtype=np.float32)
            for w, down, up in contribs:
                delta += w * (up @ down)
            r = int(spec.get("rank") or contribs[0][1].shape[0])
            r = max(1, min(r, min(delta.shape)))
            u, s, vt = np.linalg.svd(delta, full_matrices=False)
            root = np.sqrt(s[:r])
            new_up = u[:, :r] * root
            new_down = vt[:r, :] * root[:, None]
        merged_rank = max(merged_rank, new_down.shape[0])
        out[name_for(style, mod, "down")] = (dtype, new_down)
        out[name_for(style, mod, "up")] = (dtype, new_up)

    meta = {
        "format": "pt",
        "name": spec.get("name", "merged"),
        "ss_output_name": spec.get("name", "merged"),
        "opensuno_merge": json.dumps({"mode": mode, "inputs": [{"path": i["path"].rsplit("/", 1)[-1], "weight": i["weight"]} for i in inputs]}),
    }
    for src in loaded:
        if "ss_base_model_version" in src["meta"]:
            meta["ss_base_model_version"] = src["meta"]["ss_base_model_version"]
            break

    write_safetensors(spec["out"], out, meta)
    print(json.dumps({"ok": True, "tensors": len(out), "modules": len(out) // 2, "rank": int(merged_rank), "skipped": skipped[:20], "skippedCount": len(skipped)}))


if __name__ == "__main__":
    main()
