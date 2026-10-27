# /// script
# requires-python = ">=3.10"
# dependencies = ["gguf>=0.10", "numpy>=1.26"]
# ///
"""prints how far two xl dit models are apart, per decoder layer and per block type."""

import argparse
import collections
import re

import gguf
import numpy as np
from gguf import GGUFReader


def deq(t, shape=None):
    a = gguf.quants.dequantize(np.asarray(t.data), t.tensor_type).astype(np.float32)
    return a.reshape(shape) if shape is not None else a


def groups(name):
    m = re.match(r"decoder\.layers\.(\d+)\.(\w+)", name)
    if not m:
        return [".".join(name.split(".")[:2])]
    part = {"self_attn": "attn", "cross_attn": "cross attn", "mlp": "mlp"}.get(m.group(2), "norm")
    layer = f"layer {int(m.group(1)):02d}"
    return [layer, f"{layer} {part}", f"all {part}"]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("model", help="the model whose weights the change is measured against")
    p.add_argument("other", help="the model to compare with")
    p.add_argument("--blend-of", metavar="FAST", help="treat MODEL as an xl blend and rebuild xl quality from it and this xl fast file")
    p.add_argument("--parts", action="store_true", help="also print attn, cross attn, mlp and norm rows per layer")
    a = p.parse_args()

    base = {t.name: t for t in GGUFReader(a.model).tensors}
    other = {t.name: t for t in GGUFReader(a.other).tensors}
    fast = {t.name: t for t in GGUFReader(a.blend_of).tensors} if a.blend_of else None
    acc = collections.defaultdict(lambda: np.zeros(2))
    for name, t in base.items():
        x = deq(t)
        if fast is not None:
            x = 2 * x - deq(fast[name], x.shape)
        y = deq(other[name], x.shape)
        d = np.array([np.sum((y - x) ** 2), np.sum(x**2)])
        for g in groups(name):
            acc[g] += d

    print("difference relative to the size of the first model's weights")
    for g in sorted(acc):
        if not a.parts and g.startswith("layer") and " " in g[6:]:
            continue
        diff, size = acc[g]
        print(f"{g:32s} {np.sqrt(diff / size) * 100 if size else 0:7.2f}%")


if __name__ == "__main__":
    main()
