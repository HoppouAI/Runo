# Model tools

Scripts for building your own XL models out of the official ones. They are not part of the app, you run them by hand when you want a new model file.

You need [uv](https://docs.astral.sh/uv/). Each script lists its own Python packages at the top, so `uv run` installs them on first use. Nothing else to set up.

## How HoppouAI V2 was made

XL Fast is not a separate model from XL Quality. It is XL Quality with a small extra change trained in, roughly 1 to 3% of the weights, and that change is what lets it finish in 8 steps and makes covers follow the new style. XL Blend adds half of that change everywhere.

`layer_diff.py` showed the change is not spread evenly. It is small in the first layers and gets bigger toward the last ones, and the largest parts sit in cross attention, the part of each layer that reads your style prompt and lyrics.

Listening tests on the same plans and covers then showed:

- Full XL Fast in the last layers brings back the hiss and makes instrumentals sound strange.
- Full XL Fast in cross attention sounds good on both songs and covers.

HoppouAI V2 uses both findings. Cross attention gets the full XL Fast change in every layer. The rest of each layer ramps from pure XL Quality in the first layer to full XL Fast in the last one. Everything outside the 32 decoder layers stays at XL Blend's half and half. The HoppouAI LoRA goes on top at full strength.

## layer_merge.py

Builds a model that mixes XL Quality and XL Fast layer by layer, with an optional LoRA baked in.

### Files you need

All three are on [Serveurperso/ACE-Step-1.5-GGUF](https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF). The two BF16 files are about 10 GB each.

| File | Used for |
|---|---|
| `acestep-v15-xl-turbo-BF16.gguf` | XL Fast, always needed |
| `acestep-v15-xl-sft-BF16.gguf` or `acestep-v15-xl-sftturbo50-BF16.gguf` | XL Quality, or XL Blend which the script turns back into XL Quality. Either one works |
| `acestep-v15-xl-turbo-Q8_0.gguf` | only for Q8_0 output, the script copies which tensors are quantized from it |

You can download them like this:

```bash
curl.exe -L -o acestep-v15-xl-turbo-BF16.gguf "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/acestep-v15-xl-turbo-BF16.gguf"
```

### Example: HoppouAI V2 style build with your own LoRA

```bash
uv run tools/layer_merge.py --fast models/acestep-v15-xl-turbo-BF16.gguf --quality models/acestep-v15-xl-sft-BF16.gguf --layout models/acestep-v15-xl-turbo-Q8_0.gguf --lora adapters/my-lora.safetensors --name "My Model" --out "models/acestep-v15-xl-sftturbo50+My Model-Q8_0.gguf"
```

### Example: full precision F16 or BF16

Pass `--type f16` or `--type bf16`. These do not need `--layout`, and the file comes out around 10 GB instead of 5.3 GB.

```bash
uv run tools/layer_merge.py --fast models/acestep-v15-xl-turbo-BF16.gguf --quality models/acestep-v15-xl-sft-BF16.gguf --lora adapters/my-lora.safetensors --type f16 --name "My Model" --out "models/My Model-F16.gguf"
```

F16 keeps a little more precision than BF16 for these weights. Runo itself only lists Q8_0 and BF16 files (see below), so an F16 file is for other tools, or as a master copy you can make smaller versions from later.

### Options

| Option | What it does |
|---|---|
| `--fast` | XL Fast BF16 file |
| `--quality` or `--blend` | XL Quality BF16 file, or XL Blend BF16 file |
| `--layout` | any XL Q8_0 file, needed for Q8_0 output |
| `--type` | `q8_0` (default), `bf16` or `f16` |
| `--lora` | LoRA to bake in. Leave it out for a plain merge |
| `--lora-scale` | LoRA strength, 1 by default |
| `--preset` | `v2` (default) is the HoppouAI V2 layout, `v1` is plain XL Blend (half XL Fast everywhere, what HoppouAI V1 used) |
| `--cross-attention` | XL Fast share for cross attention in every layer, 0 to 1 |
| `--ramp FIRST LAST` | XL Fast share in the first and last layer, with a straight line in between |
| `--other` | XL Fast share for everything outside the decoder layers |
| `--xattn-gain` | turns cross attention's output up or down, 1 by default. Above 1 makes the prompt louder in every layer, too high garbles lyrics |
| `--gain-layers FIRST LAST` | which layers `--xattn-gain` touches, all 32 by default |
| `--name` | name stored inside the file |
| `--out` | where to write the new file |

A share of 0 means pure XL Quality and 1 means pure XL Fast. `--cross-attention`, `--ramp` and `--other` override the preset, so you can start from `v2` and change one thing at a time.

### Getting the file into Runo

Put the file in your models folder and restart Runo. The file name decides how it shows up:

- `acestep-v15-xl-sftturbo50+My Model-Q8_0.gguf` shows up under My models as "My Model", runs at 8 steps, and does not need XL Blend installed. The part before the `+` must be an official model name and the part after `-` must be `Q8_0` or `BF16`.
- `acestep-v15-xl-hoppouai-v2-Q8_0.gguf` is the name Runo looks for to show HoppouAI V2 as a built in model. Only use it for an actual HoppouAI V2 build.

Do not also turn on the same LoRA in Runo for a model that already has it baked in, that applies it twice.

### Good to know

- A build takes about 4 to 5 minutes. It writes a temporary copy to your system temp folder before the real file, so you need free space for the output twice: about 11 GB for Q8_0, about 20 GB for F16 or BF16.
- HoppouAI V2 was built from the XL Blend file, so `--blend` rebuilds it bit for bit. Using the XL Quality file instead gives a model that is a hair different from rounding, you will not hear it.
- Task Manager shows the memory as almost full while it runs. Most of that is the source files being read from disk, and Windows gives it back as soon as something else needs it.
- If the script stops with "lora tensors matched the model, wrong base?", the LoRA was trained for a different model, like the non XL ones.

## layer_diff.py

Prints how far two XL models are apart, per layer. This is how the layer pattern above was found.

```bash
uv run tools/layer_diff.py models/acestep-v15-xl-sft-BF16.gguf models/acestep-v15-xl-turbo-BF16.gguf --parts
```

The first file is the reference and every row is the difference as a percent of its weights. `--parts` adds separate rows for attention, cross attention, MLP and norms inside each layer. If you only have XL Blend instead of XL Quality, pass the blend as the first file and add `--blend-of models/acestep-v15-xl-turbo-BF16.gguf` so it compares against the rebuilt XL Quality.
