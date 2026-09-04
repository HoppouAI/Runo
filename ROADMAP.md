# OpenSuno roadmap

Local Suno alternative on top of acestep.cpp. Each phase ends with `pnpm check` green and a commit. Tick boxes as work lands, add notes under a phase when scope shifts.

## Phase 0: scaffold
- [x] pnpm workspace: apps/web, apps/server, packages/shared, scripts
- [x] scripts/check-style.ts (no comments, no dashes, 400 line cap)
- [x] shared zod schemas (AceRequest, Song, Job, CreateRequest, Settings, library types, events)
- [x] server: Hono, node:sqlite schema, settings repo, SSE events, health
- [x] web: Vite, Tailwind v4 theme with Suno tokens, fonts, router, shell, sidebar, toaster
- [x] ROADMAP.md and .github/copilot-instructions.md

## Phase 1: engine and setup
- [x] download manifest (ace-server binaries, GGUFs per tier)
- [x] resumable downloader with SSE progress
- [x] engine supervisor: spawn ace-server, health poll, restart, logs, backend env
- [x] engine client: /lm /synth /understand /vae /job /props typed wrapper, multipart parsing
- [x] /api/engine status, start, stop, restart, logs and /api/setup state, plan, models, finish
- [x] setup wizard page (backend, tiers, LM size, progress, first start)
- [x] settings page (tier, LM size, clips, bitrate, keep loaded, advanced overrides)
- ffmpeg moved to Phase 4, it ships as the ffmpeg-static npm package instead of a download

## Phase 2: create, pipeline, song list, player
- [x] songs, jobs, workspaces repos
- [x] mapping.ts: Suno form to AceRequest
- [x] pipeline: placeholders, /lm, /synth, save mp3 + vae, art, status events (peaks deferred to Phase 4 with the waveform card)
- [x] /api/songs list, patch, delete, restore, media streaming with range
- [x] ui kit: menu, tick slider, split pane, resizable card, dialog (popover, tooltip still to come)
- [x] create page: Simple and Advanced tabs, resizable lyrics and styles cards, more options, title, workspace, Create button, draggable form width
- [x] song rows with chips, inline title edit, like/dislike, more menu
- [x] player bar, queue store, shuffle, repeat, queue side panel, song details side panel (info button), keyboard shortcuts (space, arrows, shift+arrows, M, Q)
- Layout matches suno.com/create measured at 1920x1080, see repo memory suno-ui-reference.md for the numbers

## Phase 3: library
- [x] library tabs: Songs, Playlists, Workspaces, Voices, Lyrics, Styles, History (Voices, Lyrics, Styles show a coming soon state until Phase 6)
- [x] filters, sort, search, workspace picker, bulk select and actions (like, add to playlist, move, trash, restore, delete forever), trash view with empty trash
- [x] playlists CRUD, mosaic covers, add to playlist dialog, reorder, remove, play and shuffle from playlist
- [x] song page with lineage card, children list, lyrics and details tabs, inline rename
- [x] downloads: mp3 direct, wav decoded from the saved latents via /vae and cached under data/cache/wav
- [x] workspaces tab: create, rename, archive, delete, open in Create
- [x] history tab from the jobs table with cancel for running jobs
- List view only for now, the grid toggle Suno has is skipped until someone asks

## Phase 4: audio conditioning
- [x] add audio: Browse (library picker), Upload (file input with progress), Record (MediaRecorder with level meter and preview), plus the + Audio button in the library
- [x] upload pipeline: uploads become songs of kind upload, ffmpeg-static transcodes to mp3 for playback and 48k wav for the engine, /vae encode saves the latent, /understand fills caption, lyrics, bpm, key and language
- [x] gemini lyric transcription for uploads: optional API key in Settings, sectioned JSON schema output, recognizes known songs, falls back from 3.5 Flash-Lite to 3.1 Flash-Lite to 3.8 Flash when busy, engine lyrics stay when no key is set
- [x] audio condition card: real waveform from the peaks endpoint (ffmpeg decode, 400 buckets, cached), mode select, drag handles for Replace Section and an extend marker for Extend
- [x] cover with audio influence, remaster, extend, replace section, reuse prompt (all reachable from the song menu too)
- Verified live: mp3 upload imported with metadata, cover of the upload rendered end to end

## Phase 5: DSP edits
- [ ] crop, remove section, reverse, speed, fade in, fade out
- [ ] re-encode edited audio to latent so results stay editable

## Phase 6: LM helpers, voices, saved items
- [ ] help me write lyrics (lm inspire)
- [ ] enhance style (lm format)
- [ ] style suggestion chips
- [x] voices from song or upload as timbre reference (Make a voice from the song menu, Create Voice dialog with record, upload or library pick, picker with favorites, search and sort, the saved 30 s reference rides along as ref_latents on every clip)
- [ ] saved lyrics and saved styles

## Phase 7: stems (experimental, base model)
- [ ] get stems, add stem, edit vocals, edit instruments

## Phase 8: polish
- [ ] empty states, error handling, engine down banner
- [ ] README setup guide
- [ ] final sync of docs and repo memory

## Phase 10: model quality selection
- [x] per family quality (Q4_K_M to BF16) in Settings and in the setup wizard, sound model and composer pick independently, defaults Q8_0 so existing installs stay valid
- [x] setup/availability.ts: exact sizes straight from the HuggingFace file tree, fetched once per server start in the background, static snapshot fallback when offline, only the exposed families are accepted
- [x] install detection per family with installed quality labels on the model cards, download warnings and buttons follow the selected quality
- [x] generation falls back to the nearest coarser installed quality with a toast when the selected file is missing
- [x] verified on the 4090: xl-quality BF16 renders in about 31 s at 14.6 GB peak (Q8_0 was 20 s at 11.2 GB), fallback confirmed with a missing composer quality
