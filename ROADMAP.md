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
- [ ] download manifest (ace-server binaries, GGUFs per tier, ffmpeg)
- [ ] resumable downloader with SSE progress
- [ ] engine supervisor: spawn ace-server, health poll, restart, logs, backend env
- [ ] engine client: /lm /synth /understand /vae /job /props typed wrapper, multipart parsing
- [ ] /api/engine status, start, stop, models
- [ ] setup wizard page (backend, tiers, LM size, progress, first start)
- [ ] settings page (tier, LM size, clips, bitrate, keep loaded, advanced overrides)

## Phase 2: create, pipeline, song list, player
- [ ] songs, jobs, workspaces repos
- [ ] mapping.ts: Suno form to AceRequest
- [ ] pipeline: placeholders, /lm, /synth, save mp3 + vae, peaks, art, status events
- [ ] /api/songs list, patch, delete, restore, media streaming with range
- [ ] ui kit: button, slider, tabs, menu, dialog, popover, tooltip, chip, textarea
- [ ] create page: Simple and Advanced tabs, lyrics editor, styles, more options, title, workspace, Create button
- [ ] song rows with chips, inline title edit, like/dislike, more menu
- [ ] player bar, queue, shuffle, repeat, keyboard shortcuts

## Phase 3: library
- [ ] library tabs: Songs, Playlists, Workspaces, Voices, Lyrics, Styles, History
- [ ] filters, sort, search, list/grid, bulk select and actions, trash and restore
- [ ] playlists CRUD, mosaic covers, reorder, play from playlist
- [ ] song page with lineage and children
- [ ] downloads: mp3 direct, wav via vae decode cache

## Phase 4: audio conditioning
- [ ] add audio: browse library, upload, record
- [ ] upload pipeline: ffmpeg to wav, vae encode, understand for metadata
- [ ] audio condition card with waveform and mode menu
- [ ] cover with audio influence, remaster, extend, replace section, reuse prompt

## Phase 5: DSP edits
- [ ] crop, remove section, reverse, speed, fade in, fade out
- [ ] re-encode edited audio to latent so results stay editable

## Phase 6: LM helpers, voices, saved items
- [ ] help me write lyrics (lm inspire)
- [ ] enhance style (lm format)
- [ ] style suggestion chips
- [ ] voices from song or upload as timbre reference
- [ ] saved lyrics and saved styles

## Phase 7: stems (experimental, base model)
- [ ] get stems, add stem, edit vocals, edit instruments

## Phase 8: polish
- [ ] empty states, error handling, engine down banner
- [ ] README setup guide
- [ ] final sync of docs and repo memory
