import { z } from "zod";
import { ConnectorError, connectorTool, dehissLevels, editKinds, idField, masterIntensities, masterStyles, RemoveKind, sepParts, SongFilter, SongSort, SplitModel, splitModelChoice, type DescribeResult, type Job, type LyricSync, type LyricsTranscript, type Song, type SongPage, type SongShare, type SongSummary, type Yue2SourceScore, type Yue2Task } from "@runo/shared";
import type { Host } from "../host";
import { compact, songView, started } from "../views";

type Family = { song: Song; parent: SongSummary | null; children: SongSummary[] };

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function scoreTask(host: Host, first: Yue2Task, tell: (detail: string) => void) {
  let task = first;
  while (task.state === "queued" || task.state === "running") {
    if (host.signal.aborted) {
      await host.ctx.scoreTasks.cancel(task.id);
      throw new ConnectorError("Cancelled");
    }
    tell(task.detail || "Working on the score");
    await pause(1500);
    task = await host.api<Yue2Task>("GET", `/yue2/tasks/${task.id}`);
  }
  if (task.state !== "done") throw new ConnectorError(task.error || "The score could not be made");
  return task.abc;
}

export const songTools = [
  connectorTool({
    name: "search_songs",
    title: "Search songs",
    description: "Look through the person's library, newest first. Returns short entries with a listen link, use get_song for lyrics and full styles.",
    input: {
      text: z.string().max(200).optional().describe("Words from the title, styles or lyrics"),
      show: SongFilter.default("all"),
      sort: SongSort.default("newest"),
      workspace: idField("Only this workspace").optional(),
      playlist: idField("Only this playlist").optional(),
      include_stems: z.boolean().default(false),
      page: z.number().int().min(1).default(1),
      per_page: z.number().int().min(1).max(50).default(15),
    },
    read: true,
    player: true,
    run: async (a, host: Host) => {
      const query = new URLSearchParams({ search: a.text ?? "", filter: a.show, sort: a.sort, page: String(a.page), pageSize: String(a.per_page), hideStems: String(!a.include_stems && a.show !== "stems") });
      if (a.workspace) query.set("workspaceId", a.workspace);
      if (a.playlist) query.set("playlistId", a.playlist);
      const page = await host.api<SongPage>("GET", `/songs?${query.toString()}`);
      return { total: page.total, page: page.page, songs: page.items.map((s) => songView(host, s)) };
    },
  }),
  connectorTool({
    name: "get_song",
    title: "Get a song",
    description: "Everything about one song: styles, lyrics, tempo, key, what it was made from, versions and stems made from it, and a listen link.",
    input: { song: idField("Song id") },
    read: true,
    player: true,
    run: async (a, host: Host) => {
      const { song, parent, children } = await host.api<Family>("GET", `/songs/${a.song}`);
      return { song: songView(host, song, true), ...(parent ? { made_from: { id: parent.id, title: parent.title } } : {}), ...(children.length ? { made_from_this: children.slice(0, 40).map((c) => ({ id: c.id, title: c.title, kind: c.label ?? c.kind, ...(c.track ? { part: c.track } : {}) })) } : {}) };
    },
  }),
  connectorTool({
    name: "listen_to_song",
    title: "Listen to a song",
    description: "Have Runo listen to a finished song and report back: describe (what it sounds like, tempo, key), lyrics (write down what is sung), timing (when each lyric line starts), score (the melody as ABC notation). Can take a minute or two.",
    input: { song: idField("Song id"), for: z.enum(["describe", "lyrics", "timing", "score"]), with_chords: z.boolean().default(true).describe("Put the chords in the score") },
    read: true,
    run: async (a, host: Host) =>
      host.settle(`Listening for ${a.for}`, async (inner, tell) => {
        if (a.for === "describe") {
          const heard = await inner.api<DescribeResult>("POST", `/songs/${a.song}/describe`);
          return compact({ styles: heard.caption, bpm: heard.bpm, key: heard.keyscale, beats_per_bar: heard.timesignature, language: heard.language });
        }
        if (a.for === "lyrics") {
          const heard = await inner.api<LyricsTranscript>("POST", `/songs/${a.song}/transcribe`);
          return compact({ lyrics: heard.lyrics, instrumental: heard.instrumental, language: heard.language, title: heard.title, confidence: heard.confidence });
        }
        if (a.for === "timing") {
          const { sync } = await inner.api<{ sync: LyricSync }>("POST", `/songs/${a.song}/lyric-sync`);
          return { lines: sync.lines.map((l) => ({ text: l.text, start: Math.round(l.start * 100) / 100, end: Math.round(l.end * 100) / 100 })) };
        }
        const mode = a.with_chords ? "full" : "melody";
        const known = await inner.api<Yue2SourceScore>("GET", `/yue2/sources/${a.song}/score?mode=${mode}`);
        if (known.abc) return { score: known.abc };
        return { score: await scoreTask(inner, await inner.api<Yue2Task>("POST", `/yue2/sources/${a.song}/score`, { mode }), tell) };
      }),
  }),
  connectorTool({
    name: "edit_song_audio",
    title: "Edit a song's audio",
    description: "A quick audio edit saved as a new song, the original stays: crop, reverse, speed, fade-in, fade-out, normalize, master (mastering for release), dehiss. For several edits or a real mix, open the song in Studio instead.",
    input: {
      song: idField("Song id"),
      edit: z.enum(editKinds),
      start: z.number().min(0).max(600).optional().describe("Seconds, for crop"),
      end: z.number().min(0).max(600).optional().describe("Seconds, for crop"),
      speed: z.number().min(0.5).max(2).optional().describe("1.1 is ten percent faster"),
      keep_pitch: z.boolean().optional(),
      fade_seconds: z.number().min(0.5).max(30).optional(),
      master_style: z.enum(masterStyles).optional().describe("match copies the sound of match_song"),
      master_strength: z.enum(masterIntensities).optional(),
      match_song: idField("The song to match when master_style is match").optional(),
      dehiss_strength: z.number().refine((v) => (dehissLevels as readonly number[]).includes(v), `Use one of ${dehissLevels.join(", ")}`).optional(),
    },
    player: true,
    run: async (a, host: Host) => {
      const body = { songId: a.song, kind: a.edit, start: a.start, end: a.end, speed: a.speed, keepPitch: a.keep_pitch, fadeSeconds: a.fade_seconds, masterStyle: a.master_style, masterIntensity: a.master_strength, referenceId: a.match_song, dehissStrength: a.dehiss_strength };
      const made = await host.api<{ song: Song; job: Job }>("POST", "/edits", body);
      return started(host, { job: made.job, songs: [made.song] });
    },
  }),
  connectorTool({
    name: "split_song",
    title: "Split a song into stems",
    description: "Pull a finished song apart into vocals, drums, bass and so on. Each stem becomes its own song entry. To mix the stems, open the song in Studio and split it there.",
    input: { song: idField("Song id"), parts: z.array(z.enum(sepParts)).max(sepParts.length).default([]).describe("Leave empty for the model's full split"), dry_vocals: z.boolean().default(false).describe("Take the reverb off the vocals too"), model: SplitModel },
    run: async (a, host: Host) => started(host, await host.api<{ job: Job; songs: Song[] }>("POST", `/songs/${a.song}/separate`, { mode: a.parts.length ? "advanced" : "auto", parts: a.parts, dry: a.dry_vocals, ...splitModelChoice(a.model) })),
  }),
  connectorTool({
    name: "remove_reverb",
    title: "Take the reverb or echo off a stem",
    description: "Splits a stem into a clean copy and what was taken off, by itself. It can take off the reverb, the echo, both, or every effect. Only works on stems, use split_song first. Made for vocals.",
    input: { song: idField("Stem id"), remove: RemoveKind.default("reverb").describe("reverb is the room, echo is delays and repeats, effects is everything in one go") },
    run: async (a, host: Host) => started(host, await host.api<{ job: Job; songs: Song[] }>("POST", `/songs/${a.song}/separate`, { mode: "dereverb", remove: a.remove })),
  }),
  connectorTool({
    name: "update_song",
    title: "Change a song's details",
    description: "Rename a song or change its saved styles, lyrics, tempo, key or language. This changes the information, not the audio.",
    input: {
      song: idField("Song id"),
      title: z.string().min(1).max(120).optional(),
      styles: z.string().max(2000).optional(),
      lyrics: z.string().max(7500).optional(),
      instrumental: z.boolean().optional(),
      bpm: z.number().int().min(0).max(400).optional(),
      key: z.string().max(32).optional(),
      beats_per_bar: z.string().max(8).optional(),
      language: z.string().max(8).optional(),
    },
    run: async (a, host: Host) => ({ song: songView(host, await host.api<Song>("PATCH", `/songs/${a.song}`, { title: a.title, caption: a.styles, lyrics: a.lyrics, instrumental: a.instrumental, bpm: a.bpm, keyscale: a.key, timesignature: a.beats_per_bar, vocalLanguage: a.language }), true) }),
  }),
  connectorTool({
    name: "organize_songs",
    title: "Organize songs",
    description: "Like, unlike, move to a workspace, move to the trash or bring back from the trash, for one or many songs. The trash can be undone with restore.",
    input: { songs: z.array(idField("Song id")).min(1).max(500), action: z.enum(["like", "unlike", "move", "trash", "restore"]), workspace: idField("Where to move them").optional() },
    run: async (a, host: Host) => {
      const { count } = await host.api<{ count: number }>("POST", "/songs/bulk", { ids: a.songs, action: a.action, workspaceId: a.workspace });
      return { changed: count };
    },
  }),
  connectorTool({
    name: "delete_songs_forever",
    title: "Delete songs forever",
    description: "Permanently delete songs and their audio. This can't be undone, so only use it when the person clearly asked for a permanent delete. Otherwise use organize_songs with trash.",
    input: { songs: z.array(idField("Song id")).min(1).max(100) },
    danger: true,
    run: async (a, host: Host) => {
      const { count } = await host.api<{ count: number }>("POST", "/songs/bulk", { ids: a.songs, action: "delete" });
      return { deleted: count };
    },
  }),
  connectorTool({
    name: "song_links",
    title: "Get download links",
    description: "Links to a song's MP3 or WAV, or a zip of its stems. They work for 24 hours for anyone who has them.",
    input: { song: idField("Song id"), format: z.enum(["mp3", "wav", "stems"]).default("mp3") },
    read: true,
    run: async (a, host: Host) => {
      const { song } = await host.api<Family>("GET", `/songs/${a.song}`);
      if (song.status !== "done") throw new ConnectorError("That song is not finished yet");
      const link = a.format === "stems" ? host.link("media", `/songs/${song.id}/stems.zip`, `${song.title} stems.zip`) : host.audioLink(song.id, song.title, a.format, true);
      return { title: song.title, link, works_for: "24 hours" };
    },
  }),
  connectorTool({
    name: "share_song",
    title: "Share a song",
    description: "Make a public page for a song that anyone with the link can open, change what it allows, or stop sharing. Ask the person before making a song public.",
    input: { song: idField("Song id"), share: z.boolean().default(true).describe("false stops sharing"), allow_download: z.boolean().optional(), allow_remix: z.boolean().optional(), show_prompt: z.boolean().optional().describe("Show the styles and lyrics"), show_original: z.boolean().optional().describe("Show what it was made from") },
    outside: true,
    run: async (a, host: Host) => {
      if (!a.share) {
        await host.api("DELETE", `/songs/${a.song}/share`);
        return { shared: false };
      }
      const share = await host.api<SongShare>("PUT", `/songs/${a.song}/share`, { allowDownload: a.allow_download, allowRemix: a.allow_remix, showPrompt: a.show_prompt, showOrigin: a.show_original });
      return { shared: true, page: `${host.base}/s/${share.token}`, allow_download: share.allowDownload, allow_remix: share.allowRemix, show_prompt: share.showPrompt };
    },
  }),
];
