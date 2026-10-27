# /// script
# requires-python = ">=3.10"
# dependencies = ["gguf>=0.10", "numpy>=1.26"]
# ///
"""bakes an xl dit that mixes xl quality and xl fast per layer, optionally with a lora on top."""

import argparse
import json
import re
import struct
import time

import gguf
import numpy as np
from gguf import GGUFReader, GGUFWriter

Q = gguf.GGMLQuantizationType
LAYERS = 32
PRESETS = {
    "v2": {"cross_attention": 1.0, "ramp": (0.0, 1.0), "other": 0.5},
    "v1": {"cross_attention": None, "ramp": (0.5, 0.5), "other": 0.5},
}
FILE_TYPES = ("q8_0", "bf16", "f16")


def args():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--fast", required=True, help="xl fast (acestep-v15-xl-turbo) BF16 gguf")
    src = p.add_mutually_exclusive_group(required=True)
    src.add_argument("--quality", help="xl quality (acestep-v15-xl-sft) BF16 gguf")
    src.add_argument("--blend", help="xl blend (acestep-v15-xl-sftturbo50) BF16 gguf, xl quality is rebuilt from it")
    p.add_argument("--layout", help="any xl Q8_0 gguf, its tensor types are copied, needed for --type q8_0")
    p.add_argument("--lora", help="ace-step lora safetensors to bake in")
    p.add_argument("--lora-scale", type=float, default=1.0)
    p.add_argument("--preset", choices=PRESETS, default="v2")
    p.add_argument("--cross-attention", type=float, help="fast share for cross attention in every layer")
    p.add_argument("--ramp", type=float, nargs=2, metavar=("FIRST", "LAST"), help="fast share in the first and last layer, straight line between")
    p.add_argument("--other", type=float, help="fast share for everything outside the decoder layers")
    p.add_argument("--xattn-gain", type=float, default=1.0, help="scales cross attention output, above 1 makes the prompt louder")
    p.add_argument("--gain-layers", type=int, nargs=2, metavar=("FIRST", "LAST"), default=(0, LAYERS - 1), help="layers the gain applies to")
    p.add_argument("--type", choices=FILE_TYPES, default="q8_0")
    p.add_argument("--name", default="layer merge", help="written to general.name")
    p.add_argument("--out", required=True)
    a = p.parse_args()
    if a.type == "q8_0" and not a.layout:
        p.error("--type q8_0 needs --layout")
    preset = PRESETS[a.preset]
    for key in ("cross_attention", "ramp", "other"):
        if getattr(a, key) is None:
            setattr(a, key, preset[key])
    return a


def load_lora(path):
    with open(path, "rb") as f:
        n = struct.unpack("<Q", f.read(8))[0]
        head = json.loads(f.read(n))
        blob = f.read()
    raw = {}
    for k, i in head.items():
        if k == "__metadata__":
            continue
        s, e = i["data_offsets"]
        if i["dtype"] == "BF16":
            v = (np.frombuffer(blob[s:e], "<u2").astype(np.uint32) << 16).view(np.float32)
        else:
            v = np.frombuffer(blob[s:e], {"F32": "<f4", "F16": "<f2"}[i["dtype"]]).astype(np.float32)
        raw[k.removeprefix("diffusion_model.")] = v.reshape(i["shape"])
    pairs = {}
    for k, v in raw.items():
        if k.endswith(".lora_A.weight"):
            base = k[: -len(".lora_A.weight")]
            down, up = v, raw[base + ".lora_B.weight"]
            alpha = raw.get(base + ".alpha")
            scale = float(alpha) / down.shape[0] if alpha is not None else 1.0
            pairs[base + ".weight"] = (up, down, scale)
    return pairs


def deq(t):
    return gguf.quants.dequantize(np.asarray(t.data), t.tensor_type).astype(np.float32)


def fast_share(a, name):
    m = re.match(r"decoder\.layers\.(\d+)\.(\w+)", name)
    if not m:
        return a.other
    if a.cross_attention is not None and m.group(2).startswith("cross_attn"):
        return a.cross_attention
    first, last = a.ramp
    return first + (last - first) * int(m.group(1)) / (LAYERS - 1)


def encode(mix, kind):
    if kind == Q.F32:
        return mix.astype(np.float32)
    if kind == Q.F16:
        return mix.astype(np.float16)
    return gguf.quants.quantize(mix, kind)


def main():
    a = args()
    fast_reader = GGUFReader(a.fast)
    fast = {t.name: t for t in fast_reader.tensors}
    other = {t.name: t for t in GGUFReader(a.quality or a.blend).tensors}
    layout = GGUFReader(a.layout) if a.type == "q8_0" else fast_reader
    pairs = load_lora(a.lora) if a.lora else {}
    print(f"cross attention {a.cross_attention}, ramp {a.ramp}, other {a.other}, lora pairs {len(pairs)}, xattn gain {a.xattn_gain} on layers {a.gain_layers}", flush=True)

    w = GGUFWriter(a.out, layout.fields["general.architecture"].contents(), use_temp_file=True)
    for f in layout.fields.values():
        if f.name.startswith("GGUF.") or f.name in ("general.architecture", "general.name"):
            continue
        sub = f.types[-1] if f.types[0] == gguf.GGUFValueType.ARRAY else None
        w.add_key_value(f.name, f.contents(), f.types[0], sub_type=sub)
    w.add_name(a.name)

    used = 0
    t0 = time.time()
    for i, t in enumerate(layout.tensors):
        u = deq(fast[t.name])
        q = deq(other[t.name]).reshape(u.shape)
        if a.blend:
            q = 2 * q - u
        mix = q + fast_share(a, t.name) * (u - q)
        if t.name in pairs:
            up, down, scale = pairs[t.name]
            mix = mix + (up @ down) * scale * a.lora_scale
            used += 1
        m = re.match(r"decoder\.layers\.(\d+)\.cross_attn\.o_proj\.weight$", t.name)
        if m and a.gain_layers[0] <= int(m.group(1)) <= a.gain_layers[1]:
            mix = mix * a.xattn_gain
        kind = t.tensor_type
        if a.type == "f16" and kind == Q.BF16:
            kind = Q.F16
        out = encode(mix, kind)
        w.add_tensor(t.name, out, raw_shape=out.shape, raw_dtype=kind)
        if i % 100 == 0:
            print(f"tensor {i}/{len(layout.tensors)} ({time.time() - t0:.0f}s)", flush=True)
    if used != len(pairs):
        raise SystemExit(f"only {used} of {len(pairs)} lora tensors matched the model, wrong base?")
    w.write_header_to_file()
    w.write_kv_data_to_file()
    w.write_tensors_to_file(progress=False)
    w.close()
    print(f"done, {used} lora tensors, {time.time() - t0:.0f}s -> {a.out}", flush=True)


if __name__ == "__main__":
    main()
