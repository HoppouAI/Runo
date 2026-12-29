# /// script
# requires-python = ">=3.10"
# dependencies = ["pedalboard==0.9.26", "numpy>=1.26"]
# ///
import base64, json, os, re, sys, threading
from collections import OrderedDict

wire = os.fdopen(os.dup(1), "w", encoding="utf-8")
os.dup2(2, 1)

import numpy as np
from pedalboard import VST3Plugin

RATE = 48000
BLOCK = 1024
MOST_PARAMS = 400
KEPT = 8
loaded = OrderedDict()


def say(reply):
    wire.write(json.dumps(reply) + "\n")
    wire.flush()


def knobs(plugin):
    found = {}
    for i, p in enumerate(plugin._parameters):
        if not p.is_automatable or re.match(r"MIDI CC ", p.name or ""):
            continue
        slug = re.sub(r"[^a-z0-9]+", "_", (p.name or "").lower()).strip("_")[:32] or "knob"
        found[slug if slug not in found else f"{slug}_{i}"] = p
        if len(found) >= MOST_PARAMS:
            break
    return found


def text_at(p, value):
    try:
        return str(p.get_text_for_raw_value(value)).strip()[:40]
    except Exception:
        return f"{value:.2f}"


def describe_knob(key, p, points):
    steps = 2 if p.is_boolean else int(p.num_steps or 0)
    menu = 2 <= steps <= 64
    count = steps if menu else points
    texts = [text_at(p, i / (count - 1)) for i in range(count)]
    return {"key": key, "label": (p.name or key)[:60], "unit": (p.label or "")[:12], "value": float(p.raw_value), "menu": menu, "texts": texts}


def scan(spec):
    path = spec["path"]
    plugins = []
    for name in VST3Plugin.get_plugin_names_for_file(path):
        plugin = VST3Plugin(path, plugin_name=name, initialization_timeout=30)
        found = knobs(plugin)
        points = 65 if len(found) <= 150 else 17
        plugins.append({
            "name": plugin.name or name,
            "pick": name,
            "maker": plugin.manufacturer_name or "",
            "category": plugin.category or "",
            "instrument": bool(plugin.is_instrument),
            "params": [describe_knob(k, p, points) for k, p in found.items()],
        })
    return {"plugins": plugins}


def open_plugin(spec):
    key = (spec["path"], spec["name"], spec.get("state") or "")
    hit = loaded.pop(key, None)
    if hit is None:
        plugin = VST3Plugin(spec["path"], plugin_name=spec["name"], initialization_timeout=30)
        if key[2]:
            plugin.raw_state = base64.b64decode(key[2])
        found = knobs(plugin)
        hit = (plugin, found, {k: p.raw_value for k, p in found.items()})
    loaded[key] = hit
    while len(loaded) > KEPT:
        loaded.popitem(last=False)
    plugin, found, base = hit
    wanted = spec.get("values") or {}
    for k, p in found.items():
        value = float(wanted.get(k, base[k]))
        if abs(p.raw_value - value) > 1e-6:
            p.raw_value = min(1.0, max(0.0, value))
    return plugin, found


def in_blocks(plugin, found, audio, rides):
    frames = audio.shape[1]
    out = []
    have = 0
    at = 0
    while have < frames and at < frames + RATE * 10:
        n = at // BLOCK
        for key, values in rides.items():
            if key in found and values and n < len(values):
                found[key].raw_value = min(1.0, max(0.0, float(values[n])))
        part = audio[:, at:at + BLOCK]
        if part.shape[1] < BLOCK:
            part = np.pad(part, ((0, 0), (0, BLOCK - part.shape[1])))
        done = plugin.process(part, RATE, buffer_size=BLOCK, reset=at == 0)
        out.append(done)
        have += done.shape[1]
        at += BLOCK
    return np.concatenate(out, axis=1) if out else audio


def stereo(audio, frames):
    if audio.ndim == 1:
        audio = audio[None, :]
    if audio.shape[0] == 1:
        audio = np.repeat(audio, 2, axis=0)
    audio = audio[:2, :frames]
    if audio.shape[1] < frames:
        audio = np.pad(audio, ((0, 0), (0, frames - audio.shape[1])))
    return np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0).astype("<f4")


def play_notes(plugin, spec):
    frames = int(spec["frames"])
    messages = []
    for start, end, pitch, velocity in spec.get("notes") or []:
        messages.append((bytes([0x90, int(pitch), max(1, min(127, int(velocity)))]), float(start)))
        messages.append((bytes([0x80, int(pitch), 0]), float(end)))
    messages.sort(key=lambda m: (m[1], m[0][0]))
    return plugin(messages, duration=frames / RATE, sample_rate=RATE, num_channels=2, reset=True)


def run(spec):
    plugin, found = open_plugin(spec)
    frames = int(spec["frames"])
    if plugin.is_instrument:
        audio = play_notes(plugin, spec)
    else:
        source = np.fromfile(spec["in"], dtype="<f4").reshape(2, -1)
        rides = spec.get("rides") or {}
        work = (lambda x: in_blocks(plugin, found, x, rides)) if rides else (lambda x: plugin.process(x, RATE, reset=True))
        try:
            audio = work(source)
        except ValueError:
            audio = np.concatenate([stereo(work(source[c:c + 1]), frames)[:1] for c in range(2)])
    stereo(np.asarray(audio), frames).tofile(spec["out"])
    return {}


def window(spec):
    plugin, found = open_plugin(spec)
    shut = threading.Event()
    last = {k: p.raw_value for k, p in found.items()}

    def watch():
        while not shut.wait(0.25):
            moved = {k: float(p.raw_value) for k, p in found.items() if abs(p.raw_value - last[k]) > 1e-6}
            if moved:
                last.update(moved)
                say({"moved": moved})

    def listen():
        sys.stdin.readline()
        shut.set()

    threading.Thread(target=watch, daemon=True).start()
    threading.Thread(target=listen, daemon=True).start()
    say({"open": True})
    plugin.show_editor(shut)
    shut.set()
    say({"closed": True, "values": {k: float(p.raw_value) for k, p in found.items()}, "state": base64.b64encode(plugin.raw_state).decode()})
    wire.flush()
    os._exit(0)


jobs = {"scan": scan, "run": run, "window": window}
say({"ready": True})
for line in iter(sys.stdin.readline, ""):
    if not line.strip():
        continue
    try:
        spec = json.loads(line)
        say({"ok": True, **jobs[spec["job"]](spec)})
    except Exception as err:
        say({"ok": False, "error": str(err)[:400] or type(err).__name__})
