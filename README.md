<div align="center">

![Runo](.github/runo-banner.png)

# Runo

**Open source AI music generation you run yourself, on your own graphics card.**

*Runo is Finnish for poem, the old sung kind from the Kalevala.*

[![License](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE) ![Node](https://img.shields.io/badge/node-22.12%2B-5FA04E?logo=nodedotjs&logoColor=white) ![pnpm](https://img.shields.io/badge/pnpm-10-F69220?logo=pnpm&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-149ECA?logo=react&logoColor=white) ![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-lightgrey) [![Engine](https://img.shields.io/badge/engine-runo.cpp-orange)](https://github.com/HoppouAI/runo.cpp)

</div>

Runo puts three music models behind one app: **[ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash)**, **[ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5)** and **[YuE2](https://huggingface.co/m-a-p/YuE2-3B)**. They all run inside one native C++ engine, [runo.cpp](https://github.com/HoppouAI/runo.cpp), so there is no Python environment to babysit and no pile of separate servers to keep alive. The UI has a familiar feel if you've used Suno around late 2025 and early 2026, so you can get going without learning a whole new layout.

> [!NOTE]
> Runo is in early development, expect rough edges. [ROADMAP.md](ROADMAP.md) has what is done and what is next.

## The models

| Model | What it is good at | Video memory |
|---|---|---|
| **[ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash)** | The main one. It plans the whole song and writes a score before it makes any music, and it streams while it works, so you can start listening before the song is done. | about 9 GB at 4 bit, 10 GB at 8 bit, 12 GB at 16 bit |
| **[ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5)** | The classic model. Fastest of the three, runs on smaller cards and has the most editing tools, like stems and adding parts. | 6 GB and up |
| **[YuE2](https://huggingface.co/m-a-p/YuE2-3B)** | Writes a lead sheet and then sings it. Its covers keep the original tune and swap in new words or a new style. | 8 GB for 3B, 10 GB or more for FTW 4.6B |

You pick which ones to install during setup and switch between them on the Create page. They share your card, the engine loads and unloads models as you go so they don't fight over video memory.

> [!TIP]
> On a 12 GB card, setup has Flash render its songs through YuE2. Flash's own renderer does not fit next to its composer there, so songs would only play once they are fully written. YuE2's renderer fits and streams. You can switch it back in `Settings`, `ACE Music Flash`.

## What you can do

| | |
|---|---|
| **Create** | Songs from a description or from your own lyrics and styles, with instrumentals and LoRAs picked right on the Create page |
| **Rework songs** | Cover, Remix, Mashup, Extend, Sample and Replace Section on anything in your library |
| **Import** | Any song from a file or a YouTube link, with its lyrics, style description, tempo and key written for you |
| **Edit** | Crop, remove a section, reverse, speed, fades, Remove Hiss, and mastering with presets or by matching another song |
| **Stems** | Split a song into stems or add an instrumental part |
| **Voice Conversion** | Sing a song or a vocal again with an RVC or [HSVC](https://github.com/IAHispano/HSVC) voice, on its own page or right in Studio. You can train new voices in Runo too, with our [RVC Trainer](https://github.com/HoppouAI/rvc-trainer) and [HSVC Trainer](https://github.com/HoppouAI/hsvc-trainer) |
| **Lyrics** | Synced lyrics that follow along while a song plays |
| **LoRA Lab** | Add LoRAs for ACE-Step and for Flash's composer, browse them and merge a few into one |
| **Library** | Workspaces, playlists, likes, search and trash, plus a player bar with a queue |
| **Sharing** | Share links for a single song, and sign in with Discord plus invites if you want friends to use your Runo |

Everything stays on your machine unless you turn on an online service yourself, like Gemini for lyrics.

## Docs

Step by step guides with screenshots of every screen live in the [docs](docs/README.md) folder:

- [Setup](docs/SETUP.md), installing and the first launch wizard
- [Making a song](docs/CREATE.md), the Create page, styles, lyrics and More Options
- [Covers, remixes and more](docs/COVERS.md), Cover, Remix, Mashup, Sample, Extend and Replace Section
- [Editing and mastering](docs/EDITING.md), quick edits, Master, Match a Song and stems
- [Voice conversion](docs/VOICES.md), changing who sings, on a song or in Studio
- [Library and player](docs/LIBRARY.md), workspaces, the queue, downloads and sharing
- [LoRAs](docs/LORAS.md), getting, using and merging LoRAs
- [Settings](docs/SETTINGS.md), video memory, two cards, other computers and imports

## Requirements

| | |
|---|---|
| **System** | Windows 10 or 11, or Linux |
| **Graphics card** | NVIDIA (CUDA), or AMD and Intel (Vulkan). The CPU works, but it is slow |
| **Video memory** | 6 GB for ACE-Step, 8 GB for YuE2, 9 to 12 GB for Flash depending on the precision |
| **Disk** | Flash with its helper models is about 14 to 16 GB. Setup shows the exact size before anything downloads |
| **Tools** | Node.js 22.12 or newer and pnpm 10 |

You don't need Python. Setup grabs a portable copy of [uv](https://github.com/astral-sh/uv) and makes a small Python environment inside the `bin` folder for the two features that use it, Match a Song and LoRA merging.

## Run it

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. On Windows you can also double click `run.bat`.

The first launch walks you through it:

1. Where your data and songs should live.
2. A look at your graphics card, with a plain explanation of what fits on it.
3. Which models to get. It picks the right sizes for your card and you can change anything.
4. A summary of your picks and the download size, then it downloads the engine, the models and the Python helpers.
5. A short first song so you can hear it working.

## Two graphics cards

Got a second card in the box? Open `Settings`, `Engine`, `Graphics card` and pick a **Second card**. The language models stay on the main card, and these move to the second one:

| Engine | Moves to the second card |
|---|---|
| Flash | The renderer, the audio decoder and the encoders |
| YuE2 | The audio decoder, SheetSage2 and the audio tokenizer |
| ACE-Step | Stays on the main card |

That way the main card only holds the language models and nothing has to take turns. **Main card** picks which card that is. Both lists show the cards the engine itself sees, by name.

## More than one computer

Under `Settings`, `Servers` you can add other computers that run Runo. The queue sends a song to every free machine at once instead of making them one at a time, and if one drops, the song gets made here instead.

## The engine

Music generation runs in [runo.cpp](https://github.com/HoppouAI/runo.cpp), one C++ server the app starts for you. Setup downloads the latest ready made build for you:

| System | What you get |
|---|---|
| **Windows** | The Vulkan build |
| **Linux x64 with a V100, RTX 20, RTX 30 or RTX 40** | The CUDA build, with the CUDA libraries already in it |
| **Linux x64 with any other NVIDIA card** | The Vulkan build |

Running setup again also updates the engine when there is a newer release. An engine you built yourself is left alone.

Anything else, you build it yourself. The steps are in the [runo.cpp README](https://github.com/HoppouAI/runo.cpp#build), it needs CMake, Ninja and a C++17 compiler, plus CUDA or the Vulkan SDK. Then put `runo-server` in `bin/runo` inside the Runo folder, or point `RUNO_CPP_ENGINE` at the folder it is in.

### Nix

There is a Nix flake and a NixOS service module, see [nix/README.MD](nix/README.MD). They build runo.cpp for you, with Vulkan by default or CUDA if you ask for it. `nix develop` gives you a shell with node, pnpm and a Vulkan engine ready, `nix develop .#cuda` has the CUDA one.

## Importing songs

Drop an audio file anywhere in the app, or paste a YouTube link, and the song lands in your library with its lyrics, style description, tempo and key filled in. Who does that listening is up to you, under `Settings`, `AI`, `Imported songs`.

| Part | Where it can come from |
|---|---|
| **Lyrics** | Qwen3-ASR or Whisper on your own machine, Gemini, OpenAI, or the engine's own analysis |
| **Style description** | ACE Music Flash listening on your card, the engine's own analysis, or Gemini |

The engine's own lyrics guess is rough and often wrong about the words, so Qwen3-ASR or a Gemini key is worth setting up. `Retranscribe` and `Redescribe` in Song Details redo either one for a song you already have.

The style description is the text that covers and extends of that song start from, so a vague one hurts everything you build on top of it.

### Lyric lookup

Transcribing by ear gets a lot right and a few words wrong, usually the exact ones you would want to be right. Turn on `Lyric lookup` and Gemini also searches the web for the published lyric sheet while it listens, and uses it to fix words it could not make out and to get spellings, names and section order right.

What is actually sung always wins. An upload is often a cover, a live take, an edit or a sped up rip, so lines the recording changed stay as they are sung. When nothing matches, it keeps what it heard.

It searches through your own [SearXNG](https://github.com/searxng/searxng) instance, so the searching stays yours. Open `Settings`, `AI`, `Lyric lookup`, switch it on and paste the address of your instance, for example `http://127.0.0.1:8888`, then press `Test`. SearXNG needs its JSON output on: open its `settings.yml`, add `json` to the `formats` list under `search`, and restart it.

It costs one extra Gemini call per import. Turn it off if you would rather trust the ear alone.

## Development

| Command | What it does |
|---|---|
| `pnpm dev` | Runs the API server and the Vite dev server together |
| `pnpm check` | Typechecks and the style gate |
| `pnpm build` | Builds the web app |
| `pnpm start` | Serves the built web app from the API server |

The repo is a pnpm workspace: `apps/web` is the React app, `apps/server` is the API server (Hono and SQLite) that runs the queue and talks to the engine, and `packages/shared` holds the types both sides use.

## License

Runo's own code is licensed under the [GNU Affero General Public License v3.0](LICENSE). You can use it, change it and share it, but if you run a changed version as a service other people use over a network, you have to give those people the full source of your version under the same license.

That does not cover the models it downloads. Every model keeps the license its makers gave it, and those are not all the same:

| Model | License |
|---|---|
| ACE Music v1 Flash | ACE Music v1 Flash Community License Agreement, Copyright © 2026 TimeDomain, Inc. Anything you put in front of people has to show "ACE Music" linked to https://acemusic.ai, and a hosted service whose main purpose is music generation needs a separate license from them |
| ACE-Step 1.5 | See [its repo](https://github.com/ace-step/ACE-Step-1.5) |
| YuE2 and SheetSage2 | Non commercial (CC BY-NC 4.0 or similar) |
| [RMVPE](https://github.com/Dream-High/RMVPE) pitch model | Apache 2.0 code, the weights are shared as MIT |
| [ContentVec](https://github.com/auspicious3000/contentvec), used for RVC voices | MIT |
| [HSVC](https://github.com/IAHispano/HSVC) voices and its [HSPE](https://huggingface.co/IAHispano/HSPE) pitch model | Non commercial |
| [AFx-Rep](https://github.com/csteinmetz1/st-ito), hears the effects on a vocal | Apache 2.0 |
| [Fx-Encoder++](https://github.com/SonyResearch/Fx-Encoder_PlusPlus) by Sony, does the same | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), non commercial |
| [Dettato](https://github.com/kobimusic/dettato) by KobiMusic, turns recordings into MIDI in Studio | Apache 2.0 |
| [MuseScore](https://github.com/musescore/MuseScore) SoundFont by S. Christian Collins, Michael Cowgill and Frank Wen, plays the instruments in Studio | MIT, see [the full notice](docs/licenses/MuseScore-SoundFont.md) |
| [YuE2-RS-FTW-4.6B](https://huggingface.co/goldhub/YuE2-RS-FTW-4.6B) by Ruach Studio | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Non commercial, and merges or fine-tunes made from it have to keep the same license |

Check a model's license before you use what it makes, especially in anything you sell or monetize. Our GGUF conversions keep the original license and credit in their model cards, and the full list of who made what is on the [Runo-Models](https://huggingface.co/HoppouAI/Runo-Models) card.

Runo is not affiliated with or endorsed by Suno. Suno is a trademark of its owner and is only named here to describe the feel of the UI.
