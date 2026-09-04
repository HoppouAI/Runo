# OpenSuno

An open source alternative to Suno that runs on your own GPU, with a familiar UI. Music generation is powered by [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) through the native [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) engine, so there is no Python environment to babysit.

Status: early development. See [ROADMAP.md](ROADMAP.md) for what is done and what is next.

## What it does
- Create songs from a description or from your own lyrics and style tags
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
The shell exports `OPENSUNO_ENGINE` pointing at the built engine. On x86 hardware the engine includes CUDA, built for RTX 20xx through 40xx cards, newer cards need the `cudaArchitectures` list in `flake.nix` extended with `120a-real;121a-real`. A Vulkan only build is available as `nix build .#acestep`. Outside of Nix, set `OPENSUNO_ENGINE` to a folder containing `ace-server` and the `libggml` shared libraries, or build them into `bin/acestep` yourself.

## Development
- `pnpm dev` runs the API server and the Vite dev server together
- `pnpm check` runs typechecks and the style gate
- `pnpm build` builds the web app, `pnpm start` serves it from the API server

## License
AGPL-3.0. Model weights belong to ACE Studio and StepFun, see their repository for terms.
