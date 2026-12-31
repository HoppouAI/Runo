import { z } from "zod";
import { bpmLimits, ConnectorError, connectorTool, flashHearsInfluence, idField, instrumentalParts, mashupCuts, maxClips, stemTracks, StemTrack, type CreateRequestInput, type Job, type Song, type SongSections } from "@runo/shared";
import type { Host } from "../host";
import { started } from "../views";
import { engineOf, modelsFor, pickModel, type ModelChoice } from "./models";

const percent = (what: string) => z.number().int().min(0).max(100).optional().describe(what);

const words = {
  model: z.string().optional().describe("A model id from list_models. Leave it out to use the person's default model"),
  title: z.string().max(120).optional(),
  styles: z.string().max(1000).optional().describe("How it should sound: genre, mood, instruments, voice, era. Plain descriptive words or a sentence, no artist names"),
  lyrics: z.string().max(5000).optional().describe("Full lyrics with section tags on their own lines, like [Verse 1], [Chorus], [Bridge], [Outro]. Leave out to have them written from the styles"),
  instrumental: z.boolean().optional().describe("true for no singing"),
};

const knobs = {
  vocals: z.enum(["any", "male", "female"]).optional(),
  exclude_styles: z.string().max(500).optional().describe("Sounds to keep away from"),
  count: z.number().int().min(1).max(maxClips).optional().describe("How many versions to make. Leave out for the person's own default"),
  seed: z.number().int().min(-1).max(4294967295).optional().describe("Same seed and settings give the same song"),
  weirdness: percent("0 plays it safe, 100 is wild, 50 is normal"),
  style_influence: percent("How closely to follow the styles, 50 is normal"),
  workspace: idField("Workspace id from list_library").optional(),
  lora: z.strictObject({ id: z.string().min(1).max(200), strength: z.number().int().min(0).max(150).default(100) }).optional().describe("A LoRA from list_library, it has to fit the model"),
};

type Words = { title?: string; styles?: string; lyrics?: string; instrumental?: boolean };
type Knobs = { vocals?: "any" | "male" | "female"; exclude_styles?: string; count?: number; seed?: number; weirdness?: number; style_influence?: number; workspace?: string; lora?: { id: string; strength: number } };

const defined = <T extends Record<string, unknown>>(value: T) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

function base(model: ModelChoice, a: Words & Knobs): CreateRequestInput {
  return defined({
    mode: "advanced" as const,
    modelTier: model.tier,
    customModel: model.custom,
    title: a.title,
    styles: a.styles,
    lyrics: a.lyrics,
    instrumental: a.instrumental,
    vocalGender: a.vocals,
    excludeStyles: a.exclude_styles,
    clips: a.count,
    seed: a.seed,
    weirdness: a.weirdness,
    styleInfluence: a.style_influence,
    workspaceId: a.workspace,
    lora: a.lora && engineOf(model) !== "yue2" ? { id: a.lora.id, scale: a.lora.strength } : undefined,
  });
}

const send = async (host: Host, body: CreateRequestInput) => started(host, await host.api<{ job: Job; songs: Song[] }>("POST", "/create", body));
const getSong = async (host: Host, id: string) => (await host.api<{ song: Song }>("GET", `/songs/${id}`)).song;

async function modelThatCan(host: Host, wanted: string | undefined, what: string) {
  const models = await modelsFor(host);
  const able = models.filter((m) => m.can.some((c) => c.startsWith(what)));
  const picked = await pickModel(host, wanted);
  if (able.some((m) => m.id === picked.id)) return picked;
  if (wanted) throw new ConnectorError(`${picked.name} can't do that${able.length ? `, these can: ${able.map((m) => m.id).join(", ")}` : ", and no installed model can"}`);
  if (!able[0]) throw new ConnectorError("No installed model can do that");
  return able[0];
}

export const createTools = [
  connectorTool({
    name: "create_song",
    title: "Create a song",
    description:
      "Make a new song from styles and lyrics. Returns a job id right away, songs take from half a minute to a few minutes. Give either styles and lyrics, or a one line idea. Write good lyrics yourself or use write_lyrics. Spends the person's songs if their account has a limit.",
    input: {
      idea: z.string().max(2000).optional().describe("A plain description of the whole song, used instead of styles and lyrics"),
      ...words,
      seconds: z.number().int().min(0).max(600).optional().describe("Length. Leave out to let the model decide"),
      bpm: z.number().int().min(0).max(bpmLimits.max).optional(),
      key: z.string().max(32).optional().describe('Like "A minor" or "F# major"'),
      beats_per_bar: z.enum(["2", "3", "4", "6"]).optional(),
      ...knobs,
      voice: idField("A saved voice id from list_library, ACE-Step models only").optional(),
      sounds_like_song: idField("A song whose sound and voice to borrow, where the model supports it").optional(),
      score: z.string().max(60000).optional().describe("A lead sheet in ABC notation the song should follow, for YuE2 and Flash. write_score makes one"),
      more_steps: z.boolean().optional().describe("Slower and a little cleaner on turbo ACE-Step models"),
    },
    player: true,
    run: async (a, host: Host) => {
      if (!a.idea && !a.styles && !a.lyrics) throw new ConnectorError("Say what the song should be: styles and lyrics, or an idea");
      const model = await pickModel(host, a.model);
      const engine = engineOf(model);
      if (a.score && engine === "ace") throw new ConnectorError("Scores only work on YuE2 and Flash models");
      if (a.voice && engine !== "ace") throw new ConnectorError("Saved voices only work on ACE-Step models");
      const simple = !!a.idea && !a.styles && !a.lyrics;
      return send(host, {
        ...base(model, a),
        ...defined({ mode: simple ? ("simple" as const) : ("advanced" as const), description: simple ? a.idea : undefined, duration: a.seconds, bpm: a.bpm, keyscale: a.key, timesignature: a.beats_per_bar, voiceId: a.voice, referenceSongId: a.sounds_like_song, maxMode: a.more_steps }),
        yue2: { stream: true, ...(a.score ? { abc: a.score, cot: "full" as const } : {}) },
      });
    },
  }),
  connectorTool({
    name: "cover_song",
    title: "Cover a song",
    description:
      'Redo a finished song in a new style, keeping its tune. Works on any song in the library, including uploads and imports. Leave lyrics out to keep the original words. On Flash the "remix" method follows the original most closely: end the styles with a sentence like "Preserve the original song\'s recognizable vocal melody, lyrics, chord progression and emotional character while completely transforming the instrumentation."',
    input: {
      song: idField("The song to cover"),
      ...words,
      method: z.enum(["auto", "remix", "score", "no_score", "rewrite", "v1", "v2", "v3"]).default("auto").describe("Flash: remix (closest), score (sings the original's melody from a transcription), no_score (loosest). YuE2: score or rewrite (keeps only the words). ACE-Step: v1, v2, v3. auto picks a good one"),
      audio_influence: percent("How much the new song should sound like the original recording"),
      keep_original_chords: z.boolean().optional().describe("YuE2 only"),
      pitch: z.number().int().min(-12).max(12).optional().describe("Semitones, ACE-Step v1 and v2 only"),
      tempo_percent: z.number().min(50).max(200).optional().describe("100 is the original speed, ACE-Step v1 and v2 only"),
      ...knobs,
    },
    player: true,
    run: async (a, host: Host) => {
      const model = await modelThatCan(host, a.model, "covers");
      const engine = engineOf(model);
      const fits = { flash: ["remix", "score", "no_score"], yue2: ["score", "rewrite"], ace: ["v1", "v2", "v3"] }[engine];
      if (a.method !== "auto" && !fits.includes(a.method)) throw new ConnectorError(`${model.name} covers use one of: ${fits.join(", ")}`);
      const method = a.method === "auto" ? { flash: "remix", yue2: "score", ace: host.ctx.engine.features().flowEdit ? "v2" : "v1" }[engine] : a.method;
      const mode = method === "v2" ? "cover-v2" : method === "v3" ? "cover-v3" : "cover";
      return send(host, {
        ...base(model, a),
        ...defined({ audioInfluence: a.audio_influence ?? (engine === "flash" ? flashHearsInfluence : undefined) }),
        audio: { source: { songId: a.song }, mode, ...(mode === "cover-v3" && a.audio_influence !== undefined && host.ctx.engine.features().remakeListen ? { influence: a.audio_influence } : {}) },
        flash: { remix: method === "remix", skipScore: method === "no_score", originalBpm: true, ...(a.audio_influence !== undefined && method === "remix" ? { remixInfluence: a.audio_influence } : {}) },
        yue2: { stream: true, cot: a.keep_original_chords ? "full" : "melody", arrange: method === "rewrite" ? "rearranged" : "original" },
        cover: defined({ pitch: a.pitch, tempo: a.tempo_percent }),
      });
    },
  }),
  connectorTool({
    name: "mashup_songs",
    title: "Mash up songs",
    description: "Blend two finished songs into one new song. ACE-Step models can take more than two. Leave lyrics out to have them mixed from the originals.",
    input: { songs: z.array(idField("Song id")).min(2).max(8), ...words, ...knobs, use_scores: z.boolean().optional().describe("Flash only: follow both melodies more strictly. Off gives the model more freedom"), seconds: z.number().int().min(0).max(600).optional() },
    player: true,
    run: async (a, host: Host) => {
      const model = await modelThatCan(host, a.model, "mashups");
      const engine = engineOf(model);
      const ids = [...new Set(a.songs)];
      if (ids.length < 2) throw new ConnectorError("Pick at least two different songs");
      if (engine !== "ace" && ids.length > 2) throw new ConnectorError(`${model.name} mashes up exactly two songs`);
      const songs = await Promise.all(
        ids.map(async (id) => {
          const song = await getSong(host, id);
          const parts = await host.api<SongSections>("GET", `/songs/${id}/sections`).catch(() => null);
          return { songId: id, duration: song.duration, bpm: song.bpm, lyrics: song.lyrics, instrumental: song.instrumental, sections: parts?.sections, timed: parts?.lines };
        }),
      );
      return send(host, {
        ...base(model, a),
        ...defined({ duration: a.seconds }),
        audio: { source: { songId: ids[0] }, mode: "mashup", parts: mashupCuts(songs, a.seconds ?? 0).map((c) => ({ songId: c.song.songId, start: c.start, end: c.end })) },
        flash: { remixNoScore: !a.use_scores },
        yue2: { stream: true, cot: "melody" },
      });
    },
  }),
  connectorTool({
    name: "rework_song",
    title: "Rework a song",
    description: [
      "Change a finished song with a model. The original is kept, a new song is made. what:",
      "extend (add more at the end, from_seconds cuts it there first on Flash)",
      "intro (add something before the start)",
      "replace_section (redo from_seconds to to_seconds, put the new words in lyrics)",
      "remaster (clean up the sound)",
      "sample (build a new song from the part between from_seconds and to_seconds)",
      "join (put other_song after this one with a made bridge)",
      "add_part (add one instrument or voice on top, describe it in styles)",
      "add_instrumental (build a new backing under the vocals)",
      "continue_melody (YuE2 writes on from the original tune)",
      "new_render (same song, fresh recording).",
    ].join("\n"),
    input: {
      song: idField("The song to rework"),
      what: z.enum(["extend", "intro", "replace_section", "remaster", "sample", "join", "add_part", "add_instrumental", "continue_melody", "new_render"]),
      ...words,
      from_seconds: z.number().min(0).max(600).optional(),
      to_seconds: z.number().min(0).max(600).optional(),
      add_seconds: z.number().min(1).max(600).optional().describe("How much to add for extend and intro, or the bridge length for join (0 to 60)"),
      seconds: z.number().int().min(0).max(600).optional().describe("Length of the new song, for sample"),
      other_song: idField("The song that comes next, for join").optional(),
      part: z.enum(stemTracks).optional().describe("What to add, for add_part"),
      ...knobs,
    },
    player: true,
    run: async (a, host: Host) => {
      const modes = { extend: "extend", intro: "prepend", replace_section: "replace", remaster: "remaster", sample: "sample", join: "join", add_part: "add-stem", add_instrumental: "edit-instruments", continue_melody: "continue", new_render: "rerender" } as const;
      const model = await modelThatCan(host, a.model, a.what);
      const song = await getSong(host, a.song);
      if (a.what === "replace_section" && !((a.to_seconds ?? 0) > (a.from_seconds ?? 0))) throw new ConnectorError("Say which part to replace with from_seconds and to_seconds");
      if (a.what === "join" && !a.other_song) throw new ConnectorError("Say which song comes next with other_song");
      if (a.what === "add_part" && !a.part) throw new ConnectorError("Say which part to add");
      const cutAt = a.what === "extend" ? (a.from_seconds ?? 0) : (a.to_seconds ?? 0);
      return send(host, {
        ...base(model, a),
        ...defined({ duration: a.seconds }),
        audio: {
          source: { songId: song.id },
          mode: modes[a.what],
          rangeStart: a.what === "extend" ? 0 : (a.from_seconds ?? 0),
          rangeEnd: cutAt,
          ...defined({ extendBy: a.what === "join" ? undefined : a.add_seconds, bridge: a.what === "join" && a.add_seconds !== undefined ? Math.min(60, a.add_seconds) : undefined, joinSongId: a.other_song }),
          placement: engineOf(model) === "flash" ? "intro" : "loop",
          tracks: a.part ? [StemTrack.parse(a.part)] : a.what === "add_instrumental" ? instrumentalParts : [],
        },
        yue2: { stream: true },
      });
    },
  }),
  connectorTool({
    name: "list_models",
    title: "List models",
    description: "The song models installed here, what each one is good at, what it can do, and which one is the person's default.",
    input: {},
    read: true,
    run: async (_a, host: Host) => ({ models: (await modelsFor(host)).map(({ id, name, about, engine, can, default: chosen }) => ({ id, name, about, engine: { flash: "ACE Music Flash", yue2: "YuE2", ace: "ACE-Step" }[engine], can, ...(chosen ? { default: true } : {}) })) }),
  }),
  connectorTool({
    name: "set_default_model",
    title: "Set default model",
    description: "Change which model this person's songs use when none is named. It changes their pick on the Create page too.",
    input: { model: z.string().min(1).describe("A model id from list_models") },
    run: async (a, host: Host) => {
      const model = await pickModel(host, a.model);
      await host.api("PUT", "/settings", { modelTier: model.tier, customModel: model.custom });
      return { default: model.id, name: model.name };
    },
  }),
];
