# Runo roadmap

Runo, a local AI music studio on top of acestep.cpp. Each phase ends with `pnpm check` green and a commit. Tick boxes as work lands, add notes under a phase when scope shifts.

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
- [x] cover goals on the audio card (Restyle, New instruments, New singer, New lyrics): each sets Audio and Style Influence, prepares the Styles and Lyrics boxes without deleting typed text, and steers Enhance on what to keep from the source description
- Verified live: mp3 upload imported with metadata, cover of the upload rendered end to end

## Phase 5: DSP edits
- [x] reverse, speed (0.5x to 2x, keep pitch or tape style), fade in, fade out (song menu, Edit)
- [ ] crop, remove section
- [x] re-encode edited audio to latent so results stay editable (edits go through the ingest path: ffmpeg filter, mp3 + wav, /vae encode, metadata copied from the source)

## Phase 6: LM helpers, voices, saved items
- [x] help me write lyrics (wand button on the Lyrics box opens a prompt popover, engine lm inspire or Gemini, fills empty styles and title too, undo)
- [x] enhance style (glowing sparkle under the Styles box, engine lm format/inspire or Gemini, undo, provider per helper under Settings General Writing helpers)
- [x] style suggestion chips
- [x] voices from song or upload as timbre reference (Make a voice from the song menu, Create Voice dialog with record, upload or library pick, picker with favorites, search and sort, the saved 30 s reference rides along as ref_latents on every clip)
- [x] voice part picker: waveform in the Create Voice dialog where you drag up to three parts (30 s total) to build the reference from, with move, trim, remove, Auto reset and playback of just the picked parts; the song menu's Voice entry opens the same dialog with the song preselected
- [x] saved styles (library icon on the Styles card opens the Suno style popover with save, search, rename, delete, Library Styles tab shows the same list)
- [ ] saved lyrics

## Phase 7: stems (experimental, base model)
- [x] get stems (Edit, Get Stems dialog: quick picks plus a 12 track grid, Studio or XL Studio picker, one extract render per stem, Stems block with Download all zip on the source)
- [x] add stem (Edit, Add Stem dialog: pick a track, describe it, lyrics for vocal tracks, lego render returns the whole song with the part on top)
- [ ] edit vocals, edit instruments

## Phase 8: polish
- [x] settings page: tabs (General, Models, Engine, Integrations, Storage, Advanced), model cards with install state and downloads, engine status card + live log viewer, storage overview with cache clearing, Auto switches on the advanced overrides, per tab reset, deep links per tab
- [x] in app Guide page (sidebar tab): start here, create, covers and edits, library, player, voices, models, settings, kept in sync with UI changes
- [x] song rows: click opens the song in the details panel without changing playback, double click plays, pink dot on songs never played
- [x] faster finish: the engine returns 16 bit wav and the server encodes the mp3 with ffmpeg LAME, all clips in parallel (about 2.5 s instead of 15 s for two 142 s clips)
- [ ] empty states, error handling, engine down banner
- [ ] README setup guide
- [ ] final sync of docs and repo memory

## Phase 9: linux and nix
- [x] platform aware engine handling: win32 downloads the win64 build, linux runs a native ace-server, spawn and install checks switch on the platform
- [x] `RUNO_ENGINE` env override for the engine folder, `bin/acestep` stays the default
- [x] flake.nix: dev shell with node, pnpm 10.33 and ffmpeg, `packages.acestep` and `packages.acestep-cuda` build the engine from source (CPU variants + Vulkan, plus CUDA on x86_64, runtime backend loading), the dev shell prefers the CUDA build
- [x] verified end to end on NixOS: setup downloads models only, engine ready on Vulkan and on CUDA0, songs generated, mp3 and latent saved, peaks and media endpoints fine
- [x] packages.runo builds the app, pinned pnpm store through nixpkgs fetchPnpmDeps with offline install, vite web build, bundled ffmpeg, a bin wrapper and the lora merge helper
- [x] services.runo in nixosModules.default verified as a real service, engine, writable folders and gpu libs wired, the enginePackage override plus the nix readme land with it
- CUDA used a 4090 to render a turbo song in about half the Vulkan time, arch list targets Turing to Ada and is a variable in the flake

## Phase 10: model quality selection
- [x] per family quality (Q4_K_M to BF16) in Settings and in the setup wizard, sound model and composer pick independently, defaults Q8_0 so existing installs stay valid
- [x] setup/availability.ts: exact sizes straight from the HuggingFace file tree, fetched once per server start in the background, static snapshot fallback when offline, only the exposed families are accepted
- [x] install detection per family with installed quality labels on the model cards, download warnings and buttons follow the selected quality
- [x] generation falls back to the nearest coarser installed quality with a toast when the selected file is missing
- [x] verified on the 4090: xl-quality BF16 renders in about 31 s at 14.6 GB peak (Q8_0 was 20 s at 11.2 GB), fallback confirmed with a missing composer quality

## Phase 11: local writing helpers
- [x] provider abstraction for the writing helpers (built in composer, Gemini, local model), the Gemini path untouched
- [x] local backend through node-llama-cpp prebuilt binaries, the assist model loads onto the GPU on first use and frees its memory after five minutes idle, thinking is disabled for models whose template supports it
- [x] assist model catalog (Gemma 4 E4B default, Qwen3 14B) with per model quality chips, downloads into models/ with progress through the shared downloader
- [x] lazy answers get one retry, then a clear error, so short or echoed results never reach the Create page
- [x] openai provider: an official OpenAI key or your own OpenAI compatible server (LM Studio, Ollama, llama.cpp), the model list loads from the server, schema constrained JSON over chat completions, the old external local mode migrates over, the local provider relabeled to Local LLM
- [x] integrations tab rework: the writing helper providers moved here from General, Gemini key section, OpenAI section, local writing helpers section with cards and downloads
- [x] nix dev shell puts the prebuilt llama libs on the loader path, CUDA verified on a 4090
- Verified live: Gemma 4 E4B Q4_0 expands a style prompt in about four seconds and writes full tagged lyrics, Qwen3 14B writes the best lyrics of the set, external llama.cpp with Qwen3 14B round trips through the API. Gemma served by a llama.cpp server can answer lazily, the retry and the error message cover it.
- [x] renders free the local model first and wait for an in flight whisper job, so generation never fights the helpers for VRAM (the engine composer LM used to lose the KV cache alloc while the assist model sat resident)
- [x] the reverse direction too, helpers refuse to start while a render is queued or running, so a helper can never load the model onto a busy GPU
- [x] the assist and whisper files moved out of the engine models folder into models-llama-cpp and models-whisper, so the engine scanner never sees them, files from the old spot migrate to the new folders on the next start

### later
- [ ] song recognition for uploads through Chromaprint and AcoustID
- [ ] vocal separation before transcription for accuracy
- [ ] per language singing finetunes when a credible multilingual one appears

## Phase 12: local transcription
- [x] transcription provider setting (Automatic, built in analysis, Gemini, Whisper, OpenAI), Automatic keeps the old behavior exactly, the Gemini path untouched, the old local value migrates to Whisper
- [x] whisper source choice: the built in model or a custom server that speaks the OpenAI transcription API (speaches, faster-whisper-server, Groq), address, key and model with a list from the server
- [x] openai transcription through the OpenAI section (whisper-1 by default), verbose segments when the model supports them, single chunk otherwise
- [x] whisper worker through the prebuilt kutalia addon, spawned per job with the addon dir on the loader path, GPU through Vulkan, silero VAD against invented lines, a hard 15 minute timeout
- [x] transcription model catalog (Turbo default, Small) with downloads into models/ through the shared downloader, the voice detector rides along automatically
- [x] heard lines merge back into phrases, the writing helper model turns them into sections through a forced schema (minItems, one retry on weak or broken answers, near wordless audio counts as instrumental)
- [x] retranscribe route and upload ingest both dispatch per provider, with provider aware toasts and progress
- [x] integrations tab: a Transcription provider row and transcription model cards
- [x] fix pre existing ffmpeg pipe corruption: mp3 re encodes go through temp files now, uploads used to be stored degraded
- Verified live: an uploaded song transcribes into real sectioned English lyrics in about 30 seconds on the 4090 (whisper turbo on Vulkan plus Gemma 4 E4B sectioning), an instrumental render comes back as [Instrumental], a sparse vocal render with a half second chop counts as instrumental, the retranscribe route round trips on a clean stored file.

## Phase 13: loras
- [x] LoRAs tab in the Library: cards with family badge (2B or XL read from the safetensors header), rank, size, layout, favorites, notes, delete with confirm, Rescan, Add LoRA dialog (drop or browse .safetensors and zips, HuggingFace repo or file link through the chunked downloader, folder path with copy)
- [x] server: `loras/scan.ts` reads headers only, `loras/import.ts` handles uploads and zips of PEFT folders, `loras/fetch.ts` resolves HuggingFace trees (PEFT root, loose files, one level of folders), `LoraService` merges scan + sqlite meta + engine adapter list, restarts the engine when the folder changes
- [x] Create: LoRA row under More Options with a picker dialog (mismatched family greyed out), LoRA Strength 0 to 150 mapped to adapter_scale, sticky between sessions, works for covers, extends and stems too, 400 with a plain message on a family mismatch or a missing file
- [x] songs keep the LoRA in their request, shown in the details panel and song page, Reuse Prompt restores it
- [x] Browse tab: built in catalog of the community ACE-Step 1.5 LoRAs on HuggingFace (36 entries, 2B and XL filter, author's caption tag and strength, Download / Downloading / Installed per card), file links pick up the adapter_config.json next to the weights, ACE-Step 1.0 LoRAs get a 1.0 badge and are refused
- [ ] LoRA training from a playlist

## Phase 12: second engine (YuE2)
- [x] `yue2-server` from YuE2-3B.cpp runs as a second supervised child (`bin/yue2`, `models/yue2`, port 8090, Vulkan or CPU), shared `EngineProcess` base class with the ACE supervisor, status card with Start/Stop/Restart and tagged lines in the engine log, one engine in video memory at a time (ACE jobs stop idle YuE2, YuE2 jobs stop ACE when Keep models loaded is on)
- [x] YuE2 tier in the model picker (Q8_0 or BF16 picked with the shared quality chips, install detection on the four files, manual install instructions on the Models tab since nothing is hosted yet), text to music with progress from the job poll (score notes, performance seconds, render steps, decode tiles), Simple mode writes lyrics with the lyrics helper first, Weirdness and Style Influence mapped to semantic temperature and cfg
- [x] covers through SheetSage2: transcribe the source melody to ABC (cached per song, shown as Scores on the Storage tab), melody only planning, new lyrics for parodies, source only needs its audio file, other audio modes, Voices and LoRAs are refused with a plain message
- [x] finished songs get bpm, key and time signature from the score, the YuE2 latent is kept next to an ACE latent encoded right after the render so Remix, WAV and stems keep working, details panel shows planning, render steps and seed
- [x] Advanced settings: planning mode, render quality (16 or 32 steps), compact memory (q8_0 kv cache)
- [ ] score view and editing on the song page before a re-render
- [ ] WAV download straight from the YuE2 latent when no ACE model is installed
- [ ] hosted GGUFs and an in app download once the files are published

## Phase 13: cover studio
- [x] Sound like pill next to Voice: the source itself (closer version) or any library song as a timbre reference (three 10 s slices) for covers, extends and edits, shared slot with Voice, listed in the details panel
- [x] cover rows in More Options: Melody Retention (Auto follows Audio Influence, manual 0 to 100), Key (semitones, shows the transposed key), Tempo (50 to 200 percent, shows the new bpm, cover length follows), Fine Detail (cover-nofsq), all shown under Show More
- [x] key and tempo shift the source with ffmpeg and re-encode it through /vae before the cover, the untransformed reference stays for timbre
- [ ] stem separation and recombination of the source before a cover (drop the vocals, keep the band)
- [ ] rescale noise method needs an engine change (HOT-Step fork has it, upstream acestep.cpp truncates only)
- [ ] mastering pass on finished covers (loudness match to the source)

## Phase 14: imports
- [x] YouTube import: a YouTube entry in the Audio menu and on the Library upload button, paste a link, look up the title, uploader, length and thumbnail before importing, then a progress bar while yt-dlp downloads the audio. yt-dlp lands in `bin/yt-dlp` (about 17 MB, downloaded on first use, `RUNO_YTDLP` overrides it), the file goes through the normal ingest path so it gets an mp3, a latent, tempo and key analysis and a transcription
- [ ] playlists and channels (import a whole list at once)
- [ ] cookies file setting for age restricted videos

## Phase 15: studio tuning and sounds
- [x] pausing puts the playhead back where playing started, the playhead has a grip in the ruler
- [x] loop bar on its own strip: draw, move, resize from both ends, click to switch, length and bar labels while dragging, tinted range over the tracks, right click menu, one undo step per drag
- [x] pitch correction shows the sung note live on the keys with a needle for how far off it is
- [x] finer pitch correction: voice type, tracking, humanize, flex, natural and added vibrato, throat, transpose, detune, notes left alone, notes from an instrument track, ten more scales, all in live playback, rendered ahead tracks and exports
- [x] automation lanes for the pitch correction knobs, Voice Shaper effect with drift, vibrato, formant and gain
- [x] Detect Key also hears the tempo and can set both for the project
- [x] own SoundFonts (.sf2) on instrument tracks, checked on upload, kept per user, played in the browser and in exports
- [ ] compressed SoundFonts (.sf3)
- [ ] pick SoundFont sounds through the connector

## Phase 16: studio together
- [x] trash for projects, emptied after 30 days
- [x] folders in folders and groups on the projects page, drag and Move to
- [x] select many projects to move or trash them together, the ones someone else owns always stay
- [x] the owner of a shared project can leave it, it goes to whoever joined first after them, or hand it to someone they pick and stay
- [x] invite links, live editing with everyone's changes merged, who is there, permissions to edit, export, copy and invite for the link and each person
- [x] VST3 effects and instruments from the server computer, run in a helper process: knobs, automation, state, own window on that computer, live, rendered ahead and in exports
- [x] numbers can be typed, the view stays put when you scroll while playing, the keyframe diamond closes its lane on a second click
- [x] projects page and editor laid out for 1080p and for phones
- [x] .runo project files with the audio, SoundFonts and settings inside, export and import, own icon and double click on Windows
- [x] effect presets can be shared with a link that adds a copy to My Presets, new preset menu with a type and tags
- [x] Studio exports as WAV, MP3 or M4A
- [x] VST plugin windows open when you add one and share their knobs with Studio, own plugin folders, drop a `.vst3` to add it, the part you hear is rendered first
- [x] MIDI keyboards and pads: play and record the selected track, how hard you press, sustain pedal, drum notes, octave shift, plug in while Studio is open
- [x] track folders with icons, colors and folders inside, drag tracks and folders to sort them
- [x] everyone's mouse shows live in shared projects, on the same beat and track at any zoom
- [x] audio takes show up for the others while they are being recorded
- [x] Sync button in shared projects, everyone who has it on hears the same playback at the same time
- [x] mute, solo, the loop and minimized tracks, folders and effects are personal in shared projects, and shared between everyone who has Sync on
- [x] Generate panel in Studio: new songs and covers with Flash, from tracks, clips, the mix, files, the library or YouTube
- [x] songs made in Studio get their tracks right away and stream for everyone in the project
- [ ] MIDI pitch and mod wheels, knobs mapped to settings
- [ ] add VST plugins through the connector
- [x] Tape Stop effect with its own on and off lane, a button that places a stop at the playhead, stop and start times that follow the tempo
- [x] in shared projects you see where the others type and what they select in Lyrics and Notes
- [x] voice effects: Voice Chop, Vocoder that can play the notes of another track, Synthesize, Harmonizer in the song key, Reverse Reverb Riser
- [x] Broken Doll, a flat robot voice for talking and singing that gets stuck on words, with an octave below and its own presets
- [x] Sidechain that listens to another track, also a muted one, or to the beat
- [x] hyperpop and glitchcore effects: Glitchcore Chop, Hyper Voice, Blowout, Over Squash, with their own presets
- [x] songs and files show up in Studio right away and load in the background, bring several selected songs in at once from the Library or Create
- [x] Match a Vocal: copies the effects of another vocal, song or file onto a track as normal effects, with a Strength slider

## Phase 17: invites and link previews
- [x] people can delete invites they made once nobody joined, everyone on it used all their songs, or nobody used it for 30 days, members keep their account and limits
- [x] each invite picks which parts of the site it opens (Create, Library, Studio, Voice Conversion, Notes, Guide, Connector), checked on the server and in the connector, can be changed later
- [x] Discord component embeds for shared songs, invites and site pages, Open Graph tags stay as the fallback
- [x] shared songs play inside the Discord preview, made into a small video with the cover and kept two weeks
- [x] style and lyrics in the Discord preview are pictures in Discord's colors, so long ones are never cut off
