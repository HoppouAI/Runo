# OpenSuno

Local Suno alternative. Vite + React 19 + Tailwind v4 + Base UI frontend, Hono + node:sqlite server, acestep.cpp (`ace-server`) as the music engine, Windows binaries on win32, a nix build on Linux. pnpm workspace, Node 24.

## Hard rules
- No code comments of any kind (line, block, JSDoc, JSX comments, SQL `--`). `pnpm style` fails on them.
- No file over 400 lines. Split by concern before you hit it.
- No em dashes or en dashes anywhere (code, strings, docs, commits). Use commas, periods or parens.
- No dev-style dotted config paths in user-facing text. Describe what the user sees.
- Commit after every medium change with a single casual lowercase subject line, no prefixes like `feat:` or `fix:`, no body. Never push without the user saying so. Stage only the files that belong to the change.
- `pnpm check` (typecheck + style) must be green before a commit.
- Keep [ROADMAP.md](../ROADMAP.md) ticked and current at the end of every phase.
- The in app Guide (`apps/web/src/features/guide`, one file per tab under `sections/`) is the user manual. Any user facing change (labels, controls, slider mappings, menu entries, settings, tiers, shortcuts) must be reflected in the matching guide section in the same commit. Grep the guide for the old wording before finishing.

## Layout
- `apps/web`: React app. `src/app` shell/router/stores, `src/components/ui` Base UI wrappers, `src/features/<area>` pages and feature code, `src/lib` api client and hooks, `src/styles/theme.css` Suno tokens.
- `apps/server`: Hono API. `src/routes` (one file per resource, factory `fooRoutes(ctx)`), `src/db` (schema.sql, database.ts, `repos/*` one class per table), `src/engine` (supervisor, client, pipeline, mapping), `src/audio` (ffmpeg, peaks, art), `src/setup` (manifest, downloads). `AppContext` in `src/context.ts` is the DI root.
- `packages/shared`: zod schemas and types imported by both apps. Source is exported directly, no build step.
- `scripts/check-style.ts`: style gate.
- Runtime dirs, all gitignored: `data/` (sqlite, songs/<id>.mp3 and .vae, uploads, cache), `bin/acestep` (engine binaries), `models/` (engine GGUFs), `models-llama-cpp/` (writing helper GGUFs), `models-whisper/` (transcription models, voice detector), `adapters/`.

## Ports and paths
- Server `http://127.0.0.1:8787`, Vite dev `5173` proxies `/api` and `/media`. Engine `ace-server.exe` on `8085`.
- Env overrides: `OPENSUNO_PORT`, `OPENSUNO_DATA`, `OPENSUNO_BIN`, `OPENSUNO_MODELS`, `OPENSUNO_ASSIST_MODELS`, `OPENSUNO_WHISPER_MODELS`, `OPENSUNO_ADAPTERS`, `ACE_PORT`. `OPENSUNO_ENGINE` replaces the engine folder (`bin/acestep` by default), the nix dev shell points it at the built `ace-server` with the `libggml` libs next to it.
- flake.nix: pnpm and node for every platform, `packages.acestep` (CPU variants + Vulkan) and `packages.acestep-cuda` (adds CUDA, x86_64 only) build the engine from source with runtime backend loading, the dev shell uses the CUDA build and exports `OPENSUNO_ENGINE`.

## Conventions
- Validation at the HTTP boundary only, via `parseBody`/`parseQuery` in `routes/validate.ts` with shared zod schemas.
- Server pushes `ServerEvent`s over `GET /api/events` (SSE). Web listens in `lib/use-server-events.ts` and invalidates TanStack Query keys (`["songs"]`, `["jobs"]`, `["playlists"]`, engine status).
- Client state: TanStack Query for server data, Zustand for UI/player state, `persist` only for UI prefs. Multi-select is `features/songs/selection-store.ts`, the floating `BulkBar` posts `POST /api/songs/bulk`.
- Media: `/media/songs/:id.mp3` streams with Range (`?download` for attachment), `/media/songs/:id.wav` decodes the saved latent through the engine `/vae` and caches under `data/cache/wav`. `/media/art/:seed.svg` is procedural cover art. `GET /api/songs/:id/peaks` returns 400 waveform buckets (ffmpeg decode, cached under `data/cache/peaks`).
- Uploads are songs with `kind: "upload"`. `POST /api/uploads` (multipart `file`, optional `title`, `workspaceId`) saves the raw file under `data/uploads`, then `engine/ingest.ts` runs ffmpeg-static (mp3 for playback + 48k wav), `/vae` encode for the latent and `/understand` for caption, lyrics, bpm and key. Any song with `hasLatent` can be a cover, remaster, extend or replace source.
- Styling: Tailwind utilities with semantic tokens (`bg-background-secondary`, `text-foreground-tertiary`, `border-border-primary`, `text-accent-brand`). Radii default `rounded-xl`. Panels are `bg-background-secondary rounded-xl` on the `#101012` page. Active Create button uses the `aura` utility (orange to pink gradient).
- Fonts: sans Hanken Grotesk, serif Instrument Serif (big titles, empty states), mono JetBrains Mono.
- Icons: lucide-react, `size={16}` or `18`, `strokeWidth={1.75}`.
- Names: files kebab-case, React components PascalCase, hooks `useX`, repos `XRepo`, routes `xRoutes`.
- zod 4: use `.prefault({})` for nested object defaults, `z.coerce.*` for query strings.

## Engine facts (acestep.cpp)
- Async jobs: `POST /lm | /synth | /understand | /vae` return `{"id"}`, poll `GET /job?id=N`, fetch `GET /job?id=N&result=1` (synth result is multipart/mixed, audio part + latent part per track), cancel `POST /job?id=N&cancel=1`. `GET /props` lists models. `GET /logs` SSE.
- text2music = `/lm` (fills lyrics, metadata, audio_codes) then `/synth`. cover, cover-nofsq, repaint, extract, lego, complete skip the LM and take `src_latents` or `audio` multipart parts, optional `ref_latents` for timbre.
- `lyrics: ""` means the LM writes lyrics, `"[Instrumental]"` means no vocals.
- Repaint outpaints when `repainting_end` exceeds the source duration (Extend) and regenerates a range otherwise (Replace Section).
- Latents are raw f32 little endian `[T, 64]` at 25 Hz, saved as `data/songs/<id>.vae`.
- Model tiers in `packages/shared/src/engine.ts`: fast (turbo), quality (sft), xl-fast, xl-blend (xl-sftturbo50 merge, flagged turbo in its GGUF), xl-quality, studio (base, needed for stems), xl-studio (xl-base). `tierInfo[tier].dit` is the family name without a quant suffix, `ditFile(tier, quality)` / `lmFileFor(size, quality)` / `embeddingFileFor(quality)` build the file name. Quality (Q4_K_M to BF16) is picked per family in Settings, defaults Q8_0, file sizes come from `setup/availability.ts` (HuggingFace tree, once per start, static fallback), generation falls back to the nearest coarser installed quality when the selected file is missing.

## Suno to ACE mapping
- Simple mode: caption = description, lyrics empty (or `[Instrumental]`), `lm_batch_size` = clips.
- Advanced: caption = styles, lyrics = lyrics, `synth_batch_size` = clips when lyrics are given.
- Weirdness 0..100 -> `lm_temperature` 0.5..1.2. Style Influence -> `lm_cfg_scale` 1..4 and `guidance_scale` 1..3 on non-turbo. Vocal Gender appends `male vocals` / `female vocals` to the caption.
- Cover (`applyCoverTuning` in mapping.ts, ranges in `coverRanges` shared): Audio Influence -> `audio_cover_strength` 0.35..0.9 and `cover_noise_strength` 0.1..0.25 (0 at 0%). Turbo tiers raise `inference_steps` so ~8 steps survive the noise blend truncation (cap 20). Non-turbo tiers map Style Influence -> `guidance_scale` 5..10. Advanced overrides win.
- Remaster = `cover-nofsq`, strength 0.35, `ref_latents` = source.
- LoRAs: `adapters/` holds `.safetensors` files or PEFT folders, the engine scans it only at startup so `LoraService` calls `engine.modelsChanged()` after any change. `loras/scan.ts` reads the safetensors header and maps the q_proj in dim to a family (2048 = 2b, 2560 = xl), `tierInfo[tier].family` must match or planCreate throws `PlanError`. `CreateRequest.lora {id, scale 0..150}` becomes `adapter` + `adapter_scale` (scale / 100). Adapter ids are the file name with extension or the folder name, exactly as `/props` lists them.

## Writing helpers
- Assist (apps/server/src/assist) runs enhance style and write lyrics per provider from settings (engine, gemini, local, openai), the dispatch lives in assist.ts, backends in engine.ts, gemini.ts, local.ts and openai.ts
- local uses node-llama-cpp, installed through pnpm with prebuilt binaries (no manifest download), models from the assistModels catalog in shared (Gemma 4 E4B default, Qwen3 14B) land in models-llama-cpp/ and load on first use, five minutes idle frees the memory, weak answers (short or echoed) retry once then throw AssistError
- thinking is turned off with a JinjaTemplateChatWrapper when the gguf chat template mentions enable_thinking, output is constrained by LlamaJsonSchemaGrammar with the same JSON schemas the Gemini client sends
- openai mode posts schema constrained JSON to /v1/chat/completions, official hits api.openai.com with only the key and skips chat_template_kwargs, custom hits any OpenAI compatible server, GET /api/assist/remote-models?target=openai lists models, settings fields: openaiMode, openaiApiKey, openaiEndpoint, openaiModel, openaiTranscribeModel, assistModel, assistQuality, the stored localMode shape migrates in db/repos/settings.ts
- the dev shell exports LD_LIBRARY_PATH (libstdc++, vulkan loader, cudart, cublas, driver) so the prebuilt CUDA addon loads on NixOS

## Transcription
- uploads and Retranscribe dispatch through transcriptionProvider(settings) from shared (auto means Gemini with a key, the engine without), providers are auto, engine, gemini, whisper and openai, the managed whisper worker lives in transcribe/local.ts, server transcription in transcribe/remote.ts, the sectioning they share in transcribe/section.ts
- whisper server mode posts the 16k wav to an OpenAI transcription API endpoint (speaches, faster-whisper-server, Groq) with whisperMode, whisperEndpoint, whisperApiKey, whisperServerModel, openai transcription posts the mono mp3 to the openai target with openaiTranscribeModel (verbose_json for whisper-1, plain json for gpt-4o transcribe models), both hand segments or a single chunk to the same sectioning
- the whisper worker (transcribe/whisper.ts spawns whisper-worker.mjs, the kutalia addon dir joins LD_LIBRARY_PATH on linux) runs per job on Vulkan with the silero VAD and max_len 50, a hard 15 minute timeout
- near wordless audio returns instrumental without the LLM, transcript chunks merge back into phrases (transcribe/section.ts mergeChunks), then the assist model sections them through the flat sectionSchema in transcribe/prompt.ts (one entry per sung line), weak or broken answers retry once
- whisper models are the whisperModels catalog in shared (Turbo default, Small), files land in models-whisper/ from ggerganov/whisper.cpp with the silero detector from ggml-org/whisper-vad, POST /api/assist/whisper downloads them
- ffmpeg.ts encodes mp3s through temp files: the bundled ffmpeg-static corrupts audio when re encoding an mp3 to a pipe, uploads were stored degraded before, wav pipe outputs are unaffected
