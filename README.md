# Runo

![Runo](.github/runo-banner.png)

Open source AI music generation you run yourself, on your own GPU. Runo puts three music models behind one app: **[ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash)**, **[ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5)** and **[YuE2](https://huggingface.co/m-a-p/YuE2-3B)**. They all run inside one native C++ engine, [runo.cpp](https://github.com/HoppouAI/runo.cpp), so there is no Python environment to babysit and no pile of separate servers to keep alive. The UI has a familiar feel if you've used Suno around late 2025 and early 2026, so you can get going without learning a whole new layout.

Status: early development, expect rough edges. See [ROADMAP.md](ROADMAP.md) for what is done and what is next.

## The models

- **[ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash)** is the main one. It plans the whole song before it makes any music, so songs hold together better and covers follow the original. Streams while it works, so you can start listening before the song is done.
- **[ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5)** is the classic model. Fastest of the three, runs on smaller cards and has the most editing tools, such as stems and adding parts.
- **[YuE2](https://huggingface.co/m-a-p/YuE2-3B)** writes a lead sheet and then sings it. Its covers keep the original tune and swap in new words or a new style.

You pick which ones to install during setup and switch between them on the Create page. They share one GPU, the engine loads and unloads models as you go so they don't fight over video memory.

## What it does

- Create songs from a description or from your own lyrics and styles
- Covers, Remix, Mashup, Extend, Sample and Replace Section on songs in your library
- Import any song from a file or a YouTube link, with its lyrics and style description written for you
- Edits: crop, remove a section, reverse, speed, fades, mastering (presets or match another song) and Remove Hiss
- Synced lyrics that follow along while a song plays
- LoRAs for ACE-Step and for Flash's composer, picked right on the Create page
- Library with workspaces, playlists, likes, search and trash, plus a player bar with a queue
- Everything stays on your machine

## Requirements

- Windows 10 or 11, or Linux
- An NVIDIA card (CUDA) or an AMD or Intel card (Vulkan). CPU works, but it is slow.
- Video memory depends on the model: Flash needs about 9 GB at 4 bit, 10 GB at 8 bit and 12 GB at 16 bit. ACE-Step runs on 6 GB and YuE2 on 8 GB.
- Disk: Flash with its helper models is about 14 to 16 GB depending on the precision you pick. Setup shows the exact size before anything downloads.
- Node.js 22.12 or newer and pnpm 10

## Run it

```
pnpm install
pnpm dev
```

Open http://localhost:5173. The first launch walks you through where your data and songs should live, which models to get, and downloads the engine and models for you. It also grabs a portable copy of [uv](https://github.com/astral-sh/uv) and sets up a small Python environment inside the `bin` folder for Match a Song and LoRA merging, so you don't need Python installed yourself. When it is done it offers to make a short first song so you can hear it working.

## The engine

Music generation runs in runo.cpp, one C++ server the app starts for you. The setup wizard downloads a ready made build on Windows (CUDA or Vulkan) and on Linux x64 with an NVIDIA card.

Anything else, you build it yourself. The build steps are in the [runo.cpp README](https://github.com/HoppouAI/runo.cpp), it needs CMake, Ninja and a C++17 compiler, plus CUDA or the Vulkan SDK. Then put `runo-server` in `bin/runo` inside the Runo folder, or point `RUNO_CPP_ENGINE` at the folder it is in.

### Nix

There is a Nix flake and a NixOS service module (see [nix/README.md](nix/README.md)), but heads up, they still build the older ACE-Step only engine and have not been moved over to runo.cpp yet. Until they are, build runo.cpp yourself as above.

## Importing songs

Drop an audio file anywhere in the app, or paste a YouTube link, and the song lands in your library with its lyrics, style description, tempo and key filled in. Who does that listening is up to you, under `Settings`, `Integrations`, `Imported songs`.

Lyrics come from the built in engine analysis, from Gemini, from Whisper on your own machine, or from OpenAI. The engine's own guess is rough and often wrong about the words, so a Gemini key or Whisper is worth setting up. You can rerun it on anything already in your library with `Retranscribe` in Song Details.

The style description is the text that covers and extends of that song start from, so a vague one hurts everything you build on top of it. Set `Style description` to Gemini and it listens to the file and writes a real style prompt instead. `Redescribe` in Song Details rewrites it for a song you already have.

### Lyric lookup

Transcribing by ear gets a lot right and a few words wrong, usually the exact ones you would want to be right. Turn on `Lyric lookup` and Gemini also searches the web for the published lyric sheet while it listens, and uses it to fix words it could not make out and to get spellings, names and section order right.

What is actually sung always wins. An upload is often a cover, a live take, an edit or a sped up rip, so lines the recording changed stay as they are sung. When nothing matches, it keeps what it heard.

It searches through your own [SearXNG](https://github.com/searxng/searxng) instance, so the searching stays yours. Open `Settings`, `Integrations`, `Lyric lookup`, switch it on and paste the address of your instance, for example `http://127.0.0.1:8888`, then press `Test`. SearXNG needs its JSON output on: open its `settings.yml`, add `json` to the `formats` list under `search`, and restart it.

It costs one extra Gemini call per import. Turn it off if you would rather trust the ear alone.

## Development

- `pnpm dev` runs the API server and the Vite dev server together
- `pnpm check` runs typechecks and the style gate
- `pnpm build` builds the web app, `pnpm start` serves it from the API server

## License

Runo's own code is AGPL-3.0. That does not cover the models it downloads.

Every model keeps the license its makers gave it, and those are not all the same. Some only allow non-commercial use, so check a model's license before you use what it makes, especially in anything you sell or monetize. Our GGUF conversions keep the original license and credit in their model cards, and the full list of who made what is on the [Runo-Models](https://huggingface.co/HoppouAI/Runo-Models) card.

Runo is not affiliated with or endorsed by Suno. Suno is a trademark of its owner and is only named here to describe the feel of the UI.
