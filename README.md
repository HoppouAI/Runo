# Runo

![Runo](.github/runo-banner.png)

Open source AI music generation you run yourself, on your own GPU. It is powered by [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) through the native [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) engine, so there is no Python environment to babysit.

Status: early development. See [ROADMAP.md](ROADMAP.md) for what is done and what is next.

## What it does
- Create songs from a description or from your own lyrics and style tags
- Import any song from a file or a YouTube link, with its lyrics and style description written for you
- Covers, extensions, section replacement and remasters of any song in your library
- Quick edits: crop, remove a section, reverse, speed, fades
- Library with workspaces, playlists, likes, search and trash
- A player bar with a queue, exactly where you expect it
- Everything stays on your machine

## Requirements
- Windows 10 or 11 with an NVIDIA (CUDA), AMD or Intel (Vulkan) GPU. CPU works but is slow.
- Linux works through the Nix flake below, the engine builds from source with CPU, Vulkan and CUDA (NVIDIA) backends.
- About 6 GB of disk for the default models, more if you add the XL or Studio tiers.
- Node.js 22.12 or newer and pnpm 10.

## Run it
```
pnpm install
pnpm dev
```
Open http://localhost:5173. The first launch walks you through downloading the engine and models.

On Linux with Nix the dev shell provides Node, pnpm and a native engine build, so only the models download:
```
nix develop
pnpm install
pnpm dev
```
The shell exports `RUNO_ENGINE` pointing at the built engine, see The engine below for details.

For a server install there is a NixOS service module: the app and engine run as one systemd service, state lands under `/var/lib/runo`, options and an engine override example in [nix/README.md](nix/README.md)

## The engine

Music generation is acestep.cpp, a C++ server the app spawns on port 8085. On Windows the setup wizard downloads a ready made build. On Linux you build it, and the app only needs one folder holding `ace-server`, `neural-codec` and `mp3-codec` next to the `libggml` shared libraries, backends are loaded at runtime from that folder. Point `RUNO_ENGINE` at it or drop it in `bin/acestep`.

With Nix, what the dev shell uses:
```
nix build .#acestep-cuda   # CUDA + Vulkan + CPU, x86 only, needs the unfree CUDA packages
nix build .#acestep        # Vulkan + CPU
```
Both land in `result/libexec/acestep` and pin one upstream snapshot, bump `acestepRev` in `flake.nix` to move to a newer engine. CUDA targets RTX 20xx through 40xx cards, the `cudaArchitectures` list in `flake.nix` sets the targets.

From source, without Nix:
```
git clone --recurse-submodules https://github.com/ServeurpersoCom/acestep.cpp
cd acestep.cpp
./buildcuda.sh             # or buildvulkan.sh, buildcpu.sh, buildall.sh
```
Everything lands in `build/`, point `RUNO_ENGINE` at it. Upstream has more build scripts and options, see their README.

## Importing songs

Drop an audio file anywhere in the app, or paste a YouTube link, and the song lands in your library with its lyrics, style description, tempo and key filled in. Who does that listening is up to you, under `Settings`, `Integrations`, `Imported songs`.

Lyrics come from the built in engine analysis, from Gemini, from Whisper on your own machine, or from OpenAI. The engine's own guess is rough and often wrong about the words, so a Gemini key or Whisper is worth setting up. You can rerun it on anything already in your library with `Retranscribe` in Song Details.

The style description is the text that covers, remasters and extends of that song start from, so a vague one hurts everything you build on top of it. Set `Style description` to Gemini and it listens to the file and writes a real style prompt instead of the engine's guess, which is frequently wrong about the vocal and the instruments. `Redescribe` in Song Details rewrites it for a song you already have.

### Lyric lookup

Transcribing by ear gets a lot right and a few words wrong, usually the exact ones you would want to be right. Turn on `Lyric lookup` and Gemini also searches the web for the published lyric sheet while it listens: it picks the search itself, reads the best few pages, and uses them to fix words it could not make out and to get spellings, names and section order right. If the first search brings back the wrong song, it rewrites the query and tries once more.

What is actually sung always wins. A sheet is one particular release, and an upload is often a cover, a live take, an edit, a sped up rip or a parody, so lines the recording changed stay as they are sung and verses the recording does not perform stay out. When nothing matches, it keeps what it heard and says so.

It searches through your own [SearXNG](https://github.com/searxng/searxng) instance, so the searching stays yours. Open `Settings`, `Integrations`, `Lyric lookup`, switch it on, and paste the address of your instance, for example `http://127.0.0.1:8888`. Press `Test` to check it answers. SearXNG needs its JSON output enabled: open its `settings.yml`, add `json` to the `formats` list under `search`, and restart it. `Sheets to read` sets how many lyric pages it opens per search.

It costs one extra Gemini call per import, and it runs on `Retranscribe` too. Turn it off if you would rather trust the ear alone.

## Development
- `pnpm dev` runs the API server and the Vite dev server together
- `pnpm check` runs typechecks and the style gate
- `pnpm build` builds the web app, `pnpm start` serves it from the API server

## License
Runo's own code is AGPL-3.0. That does not cover the models it downloads.

Every model keeps the license its makers gave it, and those are not all the same. Some only allow non-commercial use, so check a model's license before you use what it makes, especially in anything you sell or monetize. Our GGUF conversions keep the original license and credit in their model cards.
