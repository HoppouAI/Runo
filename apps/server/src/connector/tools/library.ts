import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ConnectorError, connectorTool, idField, NoteKind, progressFraction, type EnhanceResult, type Job, type LoraList, type LyricsResult, type Note, type Playlist, type Progress, type SavedStyle, type Song, type SongSummary, type Voice, type Workspace, type Yue2Task } from "@runo/shared";
import type { Host } from "../host";
import { compact, jobView, songView, started } from "../views";
import { engineOf, pickModel } from "./models";
import { scoreTask } from "./songs";

const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const finished = new Set(["done", "failed", "cancelled"]);
const library = ["workspaces", "playlists", "voices", "styles", "notes", "loras"] as const;

type JobsNow = { active: Job[]; recent: Job[]; progress: Progress[] };
type PlaylistPage = { playlist: Playlist; songs: SongSummary[] };

const noteView = (n: Note) => compact({ id: n.id, title: n.title, pinned: n.pinned, updated: n.updatedAt, blocks: n.blocks.map((b) => compact({ kind: b.kind, label: b.label, text: b.text })) });

async function jobNow(host: Host, id: string) {
  const job = await host.api<Job>("GET", `/jobs/${id}`);
  const progress = finished.has(job.stage) ? null : (await host.api<JobsNow>("GET", "/jobs")).progress.find((p) => p.jobId === id);
  return { job, progress };
}

export const libraryTools = [
  connectorTool({
    name: "runo_status",
    title: "Runo status",
    description: "Who is signed in, songs left if there is a limit, what is running or waiting, and whether the engines are ready.",
    input: {},
    read: true,
    run: async (_a, host: Host) => {
      const { ctx, user } = host;
      const quota = ctx.auth.quota(user);
      const settings = ctx.settings.server();
      const jobs = ctx.jobs.active();
      return compact({
        account: user.displayName || user.username,
        songs_left: quota ? Math.max(0, quota.songLimit - quota.songsUsed) : undefined,
        paused: settings.maintenance ? settings.maintenanceMessage || "Down for maintenance" : undefined,
        engines: { "ACE-Step": ctx.engine.status().state, YuE2: ctx.yue2.status().state, Flash: ctx.flash.status().state },
        engines_note: "stopped engines start on their own when a song needs them, missing ones are not installed",
        running: [...jobs.map(jobView), ...host.parts.tasks.running(user.id)],
        site: host.base,
      });
    },
  }),
  connectorTool({
    name: "wait_for",
    title: "Wait for a job",
    description: "Wait for a job or task to finish, up to 45 seconds at a time, and return where it is. If it is still going, call it again. Works with the job and task ids other tools return, Studio exports and stem splits included.",
    input: { id: z.string().min(1).max(100), seconds: z.number().min(0).max(45).default(45) },
    read: true,
    player: true,
    run: async (a, host: Host) => {
      const until = Date.now() + a.seconds * 1000;
      if (a.id.startsWith("task_")) {
        const task = host.parts.tasks.get(host.user.id, a.id);
        if (!task) throw new ConnectorError("There is no task with that id, it may be from before a restart");
        while (!task.endedAt && Date.now() < until && !host.signal.aborted) {
          await Promise.race([task.ended, nap(1500)]);
          if (!task.endedAt) host.progress(task.detail || task.label, task.progress);
        }
        if (task.stage === "failed") throw new ConnectorError(task.error);
        return task.endedAt ? { status: task.stage, result: task.result } : { status: "running", doing: task.detail || task.label, percent: Math.round(task.progress * 100), next: "Call wait_for again" };
      }
      if (!/^[\w-]+$/.test(a.id)) throw new ConnectorError("That id is not valid");
      let now = await jobNow(host, a.id);
      while (!finished.has(now.job.stage) && Date.now() < until && !host.signal.aborted) {
        await nap(1200);
        now = await jobNow(host, a.id);
        if (now.progress) host.progress(now.progress.detail || now.progress.phase, progressFraction(now.progress));
      }
      const songs = now.job.songIds.flatMap((id) => {
        const song = host.ctx.songs.get(id);
        return song ? [songView(host, song)] : [];
      });
      if (now.job.stage === "failed") throw new ConnectorError(`${now.job.label} failed: ${now.job.error || "no reason given"}`);
      if (finished.has(now.job.stage)) return { status: now.job.stage, job: now.job.id, songs };
      return compact({ status: now.job.stage === "queued" ? "waiting in line" : "running", job: now.job.id, doing: now.progress ? now.progress.detail || now.progress.phase : undefined, percent: now.progress ? Math.round(progressFraction(now.progress) * 100) : undefined, songs: songs.map((s) => ({ id: s.id, title: s.title, status: s.status })), next: "Call wait_for again" });
    },
  }),
  connectorTool({
    name: "list_jobs",
    title: "List jobs",
    description: "What is running or waiting right now, and the last few finished jobs.",
    input: {},
    read: true,
    run: async (_a, host: Host) => {
      const { active, recent } = await host.api<JobsNow>("GET", "/jobs");
      return { active: [...active.map(jobView), ...host.parts.tasks.running(host.user.id)], recent: recent.filter((j) => finished.has(j.stage)).slice(0, 12).map(jobView) };
    },
  }),
  connectorTool({
    name: "cancel_job",
    title: "Cancel a job",
    description: "Stop a job or task that is waiting or running. Give song to stop only that song and let the rest of the batch finish.",
    input: { id: z.string().regex(/^[\w-]+$/).max(100), song: idField("Only this song of the job").optional() },
    danger: true,
    run: async (a, host: Host) => ({ cancelled: a.id.startsWith("task_") ? host.parts.tasks.cancel(host.user.id, a.id) : (await host.api<{ ok: boolean }>("POST", `/jobs/${a.id}/${a.song ? `songs/${a.song}/` : ""}cancel`)).ok }),
  }),
  connectorTool({
    name: "write_lyrics",
    title: "Write lyrics",
    description: "Have Runo's own writer make or change lyrics. You can also just write lyrics yourself and pass them to create_song.",
    input: { ask: z.string().min(1).max(1000).describe("What the lyrics should be about, or what to change"), current: z.string().max(5000).optional().describe("Lyrics to change"), styles: z.string().max(1000).optional(), language: z.string().max(8).optional().describe("Two letters, like en or es"), model: z.string().optional().describe("The model that will sing it") },
    run: async (a, host: Host) => {
      const target = engineOf(await pickModel(host, a.model));
      return host.settle("Writing lyrics", async (inner) => {
        const made = await inner.api<LyricsResult>("POST", "/assist/lyrics", { prompt: a.ask, current: a.current ?? "", styles: a.styles ?? "", language: a.language ?? "", target });
        return compact({ title: made.title, lyrics: made.lyrics, styles: made.styles });
      });
    },
  }),
  connectorTool({
    name: "improve_styles",
    title: "Improve a style prompt",
    description: "Turn a short style idea into the kind of description the chosen model likes best.",
    input: { styles: z.string().min(1).max(1000), lyrics: z.string().max(8000).optional(), instrumental: z.boolean().default(false), model: z.string().optional(), cover_of: idField("If it is for a cover, the song being covered").optional() },
    run: async (a, host: Host) => {
      const target = engineOf(await pickModel(host, a.model));
      const source = a.cover_of ? (await host.api<{ song: Song }>("GET", `/songs/${a.cover_of}`)).song : null;
      return host.settle("Improving the styles", async (inner) => {
        const made = await inner.api<EnhanceResult>("POST", "/assist/enhance", { styles: a.styles, lyrics: a.lyrics ?? "", instrumental: a.instrumental, target, source: source && { mode: "cover", caption: source.caption.slice(0, 2000), lyrics: source.lyrics.slice(0, 8000), instrumental: source.instrumental } });
        return { styles: made.styles };
      });
    },
  }),
  connectorTool({
    name: "write_score",
    title: "Write a score",
    description: "Have YuE2 or Flash write a lead sheet in ABC notation for styles and lyrics. Look at it, change it, then pass it to create_song as score.",
    input: { styles: z.string().min(1).max(2000), lyrics: z.string().max(8000).optional(), instrumental: z.boolean().default(false), with: z.enum(["yue2", "flash"]).default("yue2"), bpm: z.number().int().min(0).max(300).optional(), key: z.string().max(32).optional(), seconds: z.number().int().min(0).max(600).optional(), seed: z.number().int().min(0).optional() },
    run: async (a, host: Host) =>
      host.settle("Writing the score", async (inner, tell) => {
        const task = await inner.api<Yue2Task>("POST", "/yue2/plan", { style: a.styles, lyrics: a.lyrics ?? "", instrumental: a.instrumental, engine: a.with, bpm: a.bpm, keyscale: a.key, duration: a.seconds, seed: a.seed });
        return { score: await scoreTask(inner, task, tell) };
      }),
  }),
  connectorTool({
    name: "list_library",
    title: "List library items",
    description: "The person's workspaces, playlists, saved voices, saved styles, notes, or the LoRAs on this server. Give an id with playlists to see its songs.",
    input: { what: z.enum(library), id: idField("A playlist or note id to open").optional() },
    read: true,
    run: async (a, host: Host) => {
      if (a.what === "workspaces") return { workspaces: (await host.api<Workspace[]>("GET", "/workspaces")).map((w) => compact({ id: w.id, name: w.name, songs: w.songCount, archived: w.archived })) };
      if (a.what === "playlists" && a.id) {
        const { playlist, songs } = await host.api<PlaylistPage>("GET", `/playlists/${a.id}`);
        return { id: playlist.id, name: playlist.name, description: playlist.description, songs: songs.map((s) => songView(host, s)) };
      }
      if (a.what === "playlists") return { playlists: (await host.api<Playlist[]>("GET", "/playlists")).map((p) => compact({ id: p.id, name: p.name, description: p.description, songs: p.songCount })) };
      if (a.what === "voices") return { voices: (await host.api<Voice[]>("GET", "/voices")).map((v) => compact({ id: v.id, name: v.name, description: v.description, from_song: v.sourceTitle, favorite: v.favorite })), note: "Voices work on ACE-Step models" };
      if (a.what === "styles") return { styles: (await host.api<SavedStyle[]>("GET", "/styles")).map((s) => ({ id: s.id, name: s.name, styles: s.body })) };
      if (a.what === "loras") return { loras: (await host.api<LoraList>("GET", "/loras")).loras.map((l) => compact({ id: l.id, name: l.name, for: l.family, notes: l.notes, trigger: l.trigger })) };
      const notes = await host.api<Note[]>("GET", "/notes");
      if (!a.id) return { notes: notes.map((n) => compact({ id: n.id, title: n.title, pinned: n.pinned, updated: n.updatedAt, holds: n.blocks.map((b) => b.label || b.kind) })) };
      const note = notes.find((n) => n.id === a.id);
      if (!note) throw new ConnectorError("There is no note with that id");
      return noteView(note);
    },
  }),
  connectorTool({
    name: "save_workspace",
    title: "Save a workspace",
    description: "Make a workspace, or rename or archive one.",
    input: { id: idField("Leave out to make a new one").optional(), name: z.string().min(1).max(120).optional(), archived: z.boolean().optional() },
    run: async (a, host: Host) => {
      if (!a.id && !a.name) throw new ConnectorError("Give the workspace a name");
      const saved = a.id ? await host.api<Workspace>("PATCH", `/workspaces/${a.id}`, { name: a.name, archived: a.archived }) : await host.api<Workspace>("POST", "/workspaces", { name: a.name });
      return { id: saved.id, name: saved.name };
    },
  }),
  connectorTool({
    name: "save_playlist",
    title: "Save a playlist",
    description: "Make a playlist or change one: rename it, add songs, take songs out, or set the whole order.",
    input: { id: idField("Leave out to make a new one").optional(), name: z.string().min(1).max(120).optional(), description: z.string().max(500).optional(), add: z.array(idField("Song id")).max(500).optional(), remove: z.array(idField("Song id")).max(500).optional(), order: z.array(idField("Song id")).max(500).optional().describe("Every song in the order you want") },
    run: async (a, host: Host) => {
      if (!a.id && !a.name) throw new ConnectorError("Give the playlist a name");
      const id = a.id ?? (await host.api<Playlist>("POST", "/playlists", { name: a.name, description: a.description ?? "" })).id;
      if (a.id && (a.name !== undefined || a.description !== undefined)) await host.api("PATCH", `/playlists/${id}`, { name: a.name, description: a.description });
      if (a.add?.length) await host.api("POST", `/playlists/${id}/songs`, { ids: a.add });
      for (const song of a.remove ?? []) await host.api("DELETE", `/playlists/${id}/songs/${song}`);
      if (a.order?.length) await host.api("PUT", `/playlists/${id}/order`, { ids: a.order });
      const { playlist, songs } = await host.api<PlaylistPage>("GET", `/playlists/${id}`);
      return { id, name: playlist.name, songs: songs.map((s) => ({ id: s.id, title: s.title })), page: `${host.base}/playlist/${id}` };
    },
  }),
  connectorTool({
    name: "save_voice",
    title: "Save a voice",
    description: "Save the voice of a finished song to reuse on ACE-Step models, or rename one. Only save voices the person has the right to use.",
    input: { id: idField("Leave out to make a new one").optional(), song: idField("The song to take the voice from").optional(), name: z.string().min(1).max(120).optional(), description: z.string().max(1000).optional(), favorite: z.boolean().optional(), parts: z.array(z.strictObject({ start: z.number().min(0), end: z.number().min(0) })).max(3).optional().describe("Up to 3 stretches in seconds, 60 seconds in all") },
    run: async (a, host: Host) => {
      if (a.id) return { voice: compact({ ...(await host.api<Voice>("PATCH", `/voices/${a.id}`, { name: a.name, description: a.description, favorite: a.favorite })) }) };
      if (!a.song || !a.name) throw new ConnectorError("A new voice needs a song and a name");
      return host.settle("Saving the voice", async (inner) => {
        const voice = await inner.api<Voice>("POST", "/voices", { songId: a.song, name: a.name, description: a.description ?? "", ranges: a.parts ?? [] });
        return { id: voice.id, name: voice.name };
      });
    },
  }),
  connectorTool({
    name: "save_style",
    title: "Save a style",
    description: "Keep a style prompt in the person's saved styles, or change one.",
    input: { id: idField("Leave out to make a new one").optional(), name: z.string().min(1).max(120).optional(), styles: z.string().min(1).max(1000).optional() },
    run: async (a, host: Host) => {
      if (!a.id && (!a.name || !a.styles)) throw new ConnectorError("A new saved style needs a name and the styles");
      const saved = a.id ? await host.api<SavedStyle>("PATCH", `/styles/${a.id}`, { name: a.name, body: a.styles }) : await host.api<SavedStyle>("POST", "/styles", { name: a.name, body: a.styles });
      return { id: saved.id, name: saved.name };
    },
  }),
  connectorTool({
    name: "save_note",
    title: "Save a note",
    description: "Write a note in the person's notebook, or change one. A note is a list of blocks: text, lyrics or style. Giving blocks replaces all of the note's blocks, add_blocks puts more at the end.",
    input: {
      id: idField("Leave out to make a new one").optional(),
      title: z.string().max(120).optional(),
      blocks: z.array(z.strictObject({ kind: NoteKind.default("text"), label: z.string().max(80).default(""), text: z.string().max(20000) })).max(60).optional(),
      add_blocks: z.array(z.strictObject({ kind: NoteKind.default("text"), label: z.string().max(80).default(""), text: z.string().max(20000) })).max(60).optional(),
      pinned: z.boolean().optional(),
    },
    run: async (a, host: Host) => {
      const made = (list: { kind: Note["blocks"][number]["kind"]; label: string; text: string }[] = []) => list.map((b) => ({ id: randomUUID(), ...b }));
      if (!a.id) {
        const note = await host.api<Note>("POST", "/notes", { title: a.title ?? "", blocks: [...made(a.blocks), ...made(a.add_blocks)] });
        if (a.pinned) await host.api("PUT", `/notes/${note.id}`, { pinned: true });
        return { id: note.id, title: note.title, page: `${host.base}/notes/${note.id}` };
      }
      const current = (await host.api<Note[]>("GET", "/notes")).find((n) => n.id === a.id);
      if (!current) throw new ConnectorError("There is no note with that id");
      const blocks = a.blocks || a.add_blocks ? [...(a.blocks ? made(a.blocks) : current.blocks), ...made(a.add_blocks)] : undefined;
      return noteView(await host.api<Note>("PUT", `/notes/${a.id}`, { title: a.title, blocks, pinned: a.pinned }));
    },
  }),
  connectorTool({
    name: "delete_library_item",
    title: "Delete a library item",
    description: "Delete a workspace, playlist, voice, saved style or note. This can't be undone. Songs inside a playlist are not deleted.",
    input: { what: z.enum(["workspace", "playlist", "voice", "style", "note"]), id: idField("Its id") },
    danger: true,
    run: async (a, host: Host) => {
      await host.api("DELETE", `/${a.what}s/${a.id}`);
      return { deleted: a.id };
    },
  }),
  connectorTool({
    name: "import_from_youtube",
    title: "Import from YouTube",
    description: "Bring the audio of a YouTube video into the library as a song, to cover, split or open in Studio. Only for audio the person may use.",
    input: { link: z.string().min(4).max(500), title: z.string().max(120).optional(), analyze: z.boolean().default(true).describe("Also find the lyrics, tempo and key"), normalize: z.boolean().default(false), workspace: idField("Workspace id").optional() },
    outside: true,
    player: true,
    run: async (a, host: Host) => {
      const made = await host.api<{ song: Song; job: Job }>("POST", "/youtube", { url: a.link, title: a.title ?? "", skipAnalysis: !a.analyze, normalize: a.normalize, workspaceId: a.workspace });
      return started(host, { job: made.job, songs: [made.song] });
    },
  }),
  connectorTool({
    name: "upload_link",
    title: "Get an upload link",
    description: "Get a one hour link for sending an audio file into Runo, either as a song in the library or as sound for Studio clips. Upload with: curl -T file.wav \"<link>/file.wav\". The answer holds the new song id and job id, or the Studio asset id. Someone without a terminal can use the upload button on the site instead.",
    input: { for: z.enum(["library", "studio"]).default("library"), title: z.string().max(120).optional(), analyze: z.boolean().default(true).describe("For the library: also find the lyrics, tempo and key") },
    run: (a, host: Host) => {
      const token = host.parts.links.make({ user: host.user.id, does: a.for === "studio" ? "asset" : "song", path: JSON.stringify({ title: a.title ?? "", skipAnalysis: !a.analyze }) }, 1);
      return { link: `${host.base}/mcp/upload/${token}`, how: `curl -T yourfile.wav "${host.base}/mcp/upload/${token}/yourfile.wav"`, works_for: "1 hour", formats: "wav, mp3, flac, ogg, m4a up to 200 MB" };
    },
  }),
];
