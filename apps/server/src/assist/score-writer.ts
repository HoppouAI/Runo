import { z } from "zod";
import { abcSeconds, checkAbc, geminiTranscribeDefaults, yue2WriterLabels, type Settings, type Yue2WriterProvider } from "@runo/shared";
import { generateJson } from "../gemini/client";
import { ask as anthropicAsk, modelOf } from "./anthropic";
import { AssistError, parseAnswer } from "./common";
import { chatJson as openaiChat, openaiTarget } from "./openai";
import { remoteChatJson } from "./remote";
import { agentReady, agentTarget } from "./score-agent";
import { abcRules } from "./score-prompts";
import { repairScore } from "../engine/yue2/scores";
import { arrangeScore, keyDistance, sourceMeta, sourceParts, type Drift } from "../engine/yue2/arrangement";
import { labeledBlocks } from "../engine/yue2/arrange";

export type WriterMode = "song" | "cover" | "mashup" | "continue";
export type WriterSource = { title: string; abc: string; lyrics: string };
export type WriterJob = { mode: WriterMode; title: string; style: string; lyrics: string; lyricsGiven: boolean; tempo: number | null; seconds: number | null; influence: number; sliders: string[]; sources: WriterSource[]; opening?: { abc: string; kept: string[] } };
export type WrittenScore = { abc: string; lyrics: string; notes: string; model: string; edited: Drift[] };

type Ask<T> = { system: string; user: string; shape: z.ZodType<T>; schema: object };

const ComposeAnswer = z.object({ notes: z.string(), abc: z.string() });
type ComposeAnswer = z.infer<typeof ComposeAnswer>;

const ArrangeAnswer = z.object({
  notes: z.string(),
  key: z.string(),
  tempo: z.number(),
  sections: z.array(z.object({ from: z.string(), label: z.string(), bars: z.number(), chords: z.array(z.string()), ins: z.string(), vocal: z.string().default("") })),
});
type ArrangeAnswer = z.infer<typeof ArrangeAnswer>;

const notesField = { type: "string", description: "One to three plain sentences for the musician about the choices you made: tempo, key, form, anything notable." };

const composeSchema = {
  type: "object",
  properties: { notes: notesField, abc: { type: "string", description: "The complete ABC score, every header line and every section. Use \\n line breaks." } },
  required: ["notes", "abc"],
};

const arrangeSchema = {
  type: "object",
  properties: {
    notes: notesField,
    key: { type: "string", description: "The new key, like Dm, F#, Bb or E." },
    tempo: { type: "number", description: "The new tempo in BPM." },
    sections: {
      type: "array",
      description: "The whole song in order.",
      items: {
        type: "object",
        properties: {
          from: { type: "string", description: "The source section id this section sings, like A3 or B1, or an empty string for a new instrumental section." },
          label: { type: "string", description: "intro, verse, pre-chorus, chorus, bridge, solo, interlude or outro." },
          bars: { type: "number", description: "Bar count, only used for new instrumental sections (2 to 16). Use 0 for source sections." },
          chords: { type: "array", items: { type: "string" }, description: "One entry per bar in the new key. Two chords separated by a space split the bar in half." },
          ins: { type: "string", description: "The Ins part for this section in ABC (L:1/16, new key), bars separated by |, exactly one bar per bar of the section." },
          vocal: { type: "string", description: "Only when Score Influence allows melody edits: your edited Vocal melody for this source section in ABC (L:1/16, new key, no chord symbols), bars separated by |. An empty string keeps the source melody exactly." },
        },
        required: ["from", "label", "bars", "chords", "ins", "vocal"],
      },
    },
  },
  required: ["notes", "key", "tempo", "sections"],
};

const composeSystem = `You are the composer and arranger for YuE2, a song model that renders a full song (vocals and band) from a style prompt, lyrics and an ABC lead sheet. You write that lead sheet before YuE2 sings it, the way a planner writes a score first and the performance comes second. YuE2 follows your score closely: its melody, rhythm, chords, tempo, key and form are what the listener will hear, so write something musical that fits the style.

${abcRules}

How to write
- Always write chord symbols in the Vocal part, and give the Ins part real riffs, fills and hooks between the sung phrases.
- Pick a tempo, key and form that suit the style. If a tempo is given, use exactly that tempo.
- Keep the sung melody in a comfortable range, about an octave and a half, and give it a clear hook in the chorus.
- The app handles the words itself, so never write lyrics out anywhere. Write about one Vocal note per syllable of the lyric block a section sings.
- Instrumental sections (intro, interlude, solo, outro) keep the Vocal part on rests.
- Return the complete score.`;

const arrangeSystem = `You arrange covers and mashups for YuE2, a song model that renders a full song (vocals and band) from a style prompt, lyrics and an ABC lead sheet. The sung melody comes from the source songs: the app copies every Vocal note of a source section into the new score exactly, moved into the key you pick. You cannot change the melody. Your job is everything around it, and YuE2 will play exactly what you write:
- key and tempo for the new style. Pick a key that keeps the melody in a comfortable range; the original key is a fine choice. If a tempo is given, use it.
- the order of sections, plus new instrumental sections (intro, solo, interlude, outro) where the style wants them.
- the chords under every bar, in the new key, fitting the melody notes. Reharmonize to suit the style.
- the Ins part, the lead instrument line: riffs, fills and hooks in the gaps between sung phrases, rests or light playing under the singing, a real melodic lead in instrumental sections.

${abcRules}

Score Influence (0 to 100) says how closely the sung melody must follow the source. At 100 every vocal field stays empty and the melody is copied exactly. Below 100 you may send an edited Vocal line for a source section in its vocal field; any section you leave empty keeps the source melody exactly. The words never change, so an edited melody still needs about one note per syllable of that section's words.

The Ins and vocal parts you write use only note syntax: no header lines, no V: lines, no chord symbols, bars separated by |, L:1/16, the new key, every bar adding up to the meter, and exactly as many bars as its section.`;

function composeTask(job: WriterJob) {
  if (job.mode === "continue" && job.opening) return `Continue a song. The first ${job.opening.kept.length} sections (${job.opening.kept.join(", ")}) are fixed and will be kept note for note, so write your score starting with exactly those sections and then compose everything that follows: new sections that grow out of the opening's melody, harmony and feel, in the same key and tempo, with a strong chorus.`;
  return "Write an original score for these lyrics in this style.";
}

const givenBlocks = (job: WriterJob) => (job.lyricsGiven ? labeledBlocks(job.lyrics) : []);

function composeLyrics(job: WriterJob) {
  const given = givenBlocks(job);
  if (given.length === 0) return "The song is instrumental, nobody sings. Keep the Vocal part on rests.";
  const list = given.map((b, i) => `${i + 1}. ${b.tag ?? "[Section]"} ${b.lines.length ? `${b.lines.length} lines` : "no words, instrumental"}`).join("\n");
  return `The lyrics are final and go to YuE2 exactly as written, so the score has to fit them, not the other way round. Write exactly ${given.length} score sections, one per lyric block in this order, each with a matching % comment. Do not add, drop, repeat or reorder sections; an intro or solo can only happen inside a section (Ins playing while Vocal rests).\n\n${list}\n\nThe lyrics (for reference only, never copy them into your answer):\n${job.lyrics}`;
}

function common(job: WriterJob) {
  return [
    `Style prompt:\n${job.style || "(empty)"}`,
    job.tempo ? `Tempo: ${job.tempo} BPM` : "",
    job.seconds ? `Length: about ${clock(job.seconds)}.` : "",
    job.sliders.length ? `Genre and voice sliders the musician turned on, YuE2 applies them to the sound, let them shape the writing too: ${job.sliders.join(", ")}` : "",
  ];
}

function composeUser(job: WriterJob) {
  const scores = job.opening ? [`The fixed opening:\n${job.opening.abc}`, job.sources[0] ? `The full original score, for reference only:\n${job.sources[0].abc}` : ""] : [];
  return [composeTask(job), ...common(job), job.seconds ? "Write the whole song out at that length, every section and every repeat in full, no repeat signs." : "", composeLyrics(job), ...scores].filter(Boolean).join("\n\n");
}

type Lock = "all" | "close" | "free";

const lockOf = (influence: number): Lock => (influence >= lockAll ? "all" : influence >= lockClose ? "close" : "free");
const lockAll = 95;
const lockClose = 80;

function influenceText(influence: number) {
  const level =
    influence >= lockAll
      ? "This cover keeps the original song and only changes its sound. The app keeps the original key, tempo, chords and sections, so use the original key and tempo, add no new sections, leave every vocal field empty, and put your work into the Ins part and the groove it sets for the new style. Chords you send are ignored."
      : influence >= lockClose
        ? "Stay faithful to the original. Keep its form (you may add a short intro or outro), keep the key within two semitones and the tempo within 15% of the original. You may reharmonize the chords for the style. Keep the melody nearly note for note with small edits where the style wants them: rhythms adjusted to the new groove, a few passing or neighbor notes, a varied phrase ending. Write an edited vocal for at least a few sung sections, especially repeats, and leave the rest empty."
        : influence >= 60
          ? "Key, tempo, chords and form are yours to change for the style. Write an edited vocal for every sung section. Stay close: keep the contour, hooks and phrasing so it is clearly the same tune, but rework rhythms for the new groove, change notes, vary repeated sections and change how the words sit on the notes."
          : influence >= 30
            ? "Key, tempo, chords and form are yours to change. Write an edited vocal for every sung section. Use the melody as a starting point: keep the main hooks recognizable, especially the chorus, and freely rework the rest."
            : "Key, tempo, chords and form are yours to change. Write an edited vocal for every sung section. Treat the melody as loose inspiration: keep the chorus hook recognizable and write the rest fresh.";
  return `Score Influence: ${influence} of 100. ${level}${influence < lockAll ? " If an edited vocal changes a section's bar count, write its chords and Ins for the new bar count." : ""}`;
}

const editsWanted = (influence: number) => (influence >= lockAll ? "none" : influence >= lockClose ? "some" : "all");

export function minKept(influence: number) {
  return influence >= 50 && influence < lockAll ? (influence - 20) / 100 : 0;
}

function arrangeSources(job: WriterJob) {
  return job.mode === "cover" && job.lyricsGiven ? job.sources.map((s, i) => (i === 0 ? { ...s, lyrics: job.lyrics } : s)) : job.sources;
}

function arrangeUser(job: WriterJob) {
  const [a, b] = job.sources;
  const marked = sourceParts(arrangeSources(job));
  const table = marked.map((s, i) => `${job.sources.length > 1 ? `Song ${String.fromCharCode(65 + i)}` : "Source"} sections (words for reference only, never copy them into your answer):\n${s.parts.map((p) => `${p.id} ${p.label}, ${p.bars} bars, ${p.sung ? "sung" : "instrumental"}${p.words.length ? `\n  ${p.words.join(" / ")}` : ""}`).join("\n")}`);
  const scores = marked.map((s, i) => `${job.sources.length > 1 ? `Song ${String.fromCharCode(65 + i)}` : "Source"} score ("${job.sources[i]?.title ?? ""}"), section ids in brackets:\n${s.abc}`);
  const task =
    job.mode === "mashup" && a && b
      ? `Arrange a mashup of Song A "${a.title}" and Song B "${b.title}". Pick sections from both songs in any order (repeats are fine), for example A's verses with B's chorus, add short instrumental transitions where two sections meet, and bring everything into one key and tempo. Use sections from both songs.`
      : `Arrange a cover of "${a?.title ?? ""}" in the requested style. Use every source section exactly once and in the original order; you can add new instrumental sections anywhere. It should sound like this song played by a different band.`;
  return [task, influenceText(job.influence), ...common(job), ...table, ...scores].filter(Boolean).join("\n\n");
}

const fixText = (previous: string, problems: string[], answer: string) => `${previous}\n\nYour last answer had problems:\n${problems.map((p) => `- ${p}`).join("\n")}\n\nYour answer was:\n${answer}\n\nFix those problems, keep your music, and answer again with the full JSON.`;

const brokenLimit = 2;
const shortRatio = 0.6;
const geminiWriters = ["gemini-3.8-flash", ...geminiTranscribeDefaults.filter((m) => m !== "gemini-3.8-flash")];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

const tidy = (abc: string) => {
  const text = abc.replace(/\r\n?/g, "\n").trim();
  return text ? repairScore(text).trim() : "";
};

export function writerReady(settings: Settings, provider = settings.yue2.writerProvider) {
  if (provider === "anthropic") return !!settings.anthropicApiKey.trim() && !!settings.anthropicModel.trim();
  if (provider === "gemini") return !!settings.geminiApiKey.trim();
  if (provider === "agent") return agentReady(settings);
  try {
    openaiTarget(settings);
    return !!settings.openaiModel.trim();
  } catch {
    return false;
  }
}

export type WriterProgress = { attempt: number; stage: "waiting" | "thinking" | "writing"; tokens: number; thought: number; rate: number; expected: number; seconds: number };
type OnProgress = (p: WriterProgress) => void;
type OnDelta = (kind: "thinking" | "text", chars: number) => void;

const charsPerToken = 1.03;

function watch(onProgress: OnProgress | undefined, expected: number, attempt: number) {
  const start = Date.now();
  let text = 0;
  let thinking = 0;
  let firstText = 0;
  let stage: WriterProgress["stage"] = "waiting";
  const emit = () => {
    const tokens = Math.round(text / charsPerToken);
    const writing = firstText ? (Date.now() - firstText) / 1000 : 0;
    onProgress?.({ attempt, stage, tokens, thought: Math.round(thinking / charsPerToken), rate: writing > 1 ? tokens / writing : 0, expected, seconds: (Date.now() - start) / 1000 });
  };
  const timer = onProgress ? setInterval(emit, 1000) : null;
  emit();
  const delta: OnDelta = (kind, chars) => {
    if (kind === "thinking") {
      thinking += chars;
      if (stage === "waiting") stage = "thinking";
      return;
    }
    if (!firstText) firstText = Date.now();
    text += chars;
    stage = "writing";
  };
  return { delta, stop: () => timer && clearInterval(timer) };
}

function expectedTokens(job: WriterJob) {
  if (job.mode === "cover" || job.mode === "mashup") {
    const parts = sourceParts(arrangeSources(job)).flatMap((s) => s.parts);
    const bars = job.mode === "mashup" ? Math.round((parts.reduce((n, p) => n + p.bars, 0) * 0.6)) : parts.reduce((n, p) => n + p.bars, 0);
    return Math.round((bars * (job.influence < lockAll ? 38 : 16) * 1.1 + 400) / charsPerToken);
  }
  const lines = labeledBlocks(job.lyrics).reduce((n, b) => n + b.lines.length, 0);
  const bars = job.seconds ? (job.seconds * (job.tempo ?? 120)) / 240 : lines * 2 + 16;
  return Math.round((bars * 75 + 600) / charsPerToken);
}

async function askModel<T>(settings: Settings, provider: Yue2WriterProvider, request: Ask<T>, signal?: AbortSignal, onDelta?: OnDelta): Promise<{ answer: T; model: string }> {
  const { system, user, shape, schema } = request;
  const effort = settings.yue2.writerEffort;
  if (provider === "anthropic") return { answer: await anthropicAsk(settings, { system, user, shape, effort, maxTokens: 32000, onDelta }, signal), model: modelOf(settings) };
  if (provider === "gemini") {
    const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system, parts: [{ text: user }], schema, signal, temperature: 0.8, models: geminiWriters }, shape);
    return { answer: data, model };
  }
  if (provider === "agent") {
    const { endpoint, apiKey, model } = agentTarget(settings);
    const text = await remoteChatJson({ endpoint, apiKey, model, system, user, schema, temperature: 0.8, maxTokens: 24000, thinkingOff: false, effort, signal });
    return { answer: parseAnswer(text, shape), model };
  }
  const text = await openaiChat(settings, { system, user, schema, temperature: 0.8, maxTokens: 24000, effort }, signal);
  return { answer: parseAnswer(text, shape), model: settings.openaiModel.trim() };
}

function shortBy(job: WriterJob, abc: string) {
  const seconds = abcSeconds(abc);
  return job.seconds && seconds !== null && seconds < job.seconds * shortRatio ? seconds : null;
}

function scoreProblems(job: WriterJob, abc: string) {
  const problems = abc ? checkAbc(abc).issues.map((i) => `line ${i.line}: ${i.message}`) : ["The score is empty"];
  const short = shortBy(job, abc);
  if (short !== null && job.seconds) problems.push(`The song only runs ${clock(short)}, it should be about ${clock(job.seconds)}`);
  return problems;
}

type Attempt = { abc: string; lyrics: string; notes: string; problems: string[]; hard: number; raw: string; drift?: Drift[] };

async function tracked<T>(settings: Settings, provider: Yue2WriterProvider, ask: Ask<T>, signal: AbortSignal | undefined, onProgress: OnProgress | undefined, expected: number, round: number) {
  const w = watch(onProgress, expected, round);
  try {
    return await askModel(settings, provider, ask, signal, w.delta);
  } finally {
    w.stop();
  }
}

async function attempt<T>(settings: Settings, provider: Yue2WriterProvider, ask: Ask<T>, build: (answer: T) => Attempt, expected: number, signal?: AbortSignal, onProgress?: OnProgress) {
  const first = await tracked(settings, provider, ask, signal, onProgress, expected, 1);
  let best = { ...build(first.answer), model: first.model };
  if (best.problems.length === 0) return best;
  const retry = await tracked(settings, provider, { ...ask, user: fixText(ask.user, best.problems, best.raw) }, signal, onProgress, expected, 2).catch(() => null);
  if (retry) {
    const next = build(retry.answer);
    if (next.problems.length < best.problems.length) best = { ...next, model: retry.model };
  }
  return best;
}

function composeBuild(job: WriterJob) {
  const given = givenBlocks(job).length;
  return (answer: ComposeAnswer): Attempt => {
    const abc = tidy(answer.abc);
    const problems = scoreProblems(job, abc);
    const sections = abc.split("\n").filter((l) => l.startsWith("% ")).length;
    const mismatch = given > 0 && sections !== given;
    if (mismatch) problems.push(`The score has ${sections} sections but the lyrics have ${given} blocks, write exactly one section per lyric block in order`);
    return { abc, lyrics: job.lyricsGiven ? job.lyrics : "", notes: answer.notes.trim(), problems, hard: mismatch ? 1 : 0, raw: answer.abc };
  };
}

function arrangeBuild(job: WriterJob) {
  return (answer: ArrangeAnswer): Attempt => {
    const lock = lockOf(job.influence);
    const meta = sourceMeta(arrangeSources(job));
    let tempo = job.tempo ?? (lock === "all" ? meta.tempo : answer.tempo);
    if (lock === "close" && !job.tempo) tempo = Math.max(meta.tempo * 0.85, Math.min(meta.tempo * 1.15, tempo));
    tempo = Math.max(40, Math.min(240, Math.round(tempo) || 120));
    const key = lock === "all" || (lock === "close" && keyDistance(meta.key, answer.key) > 2) ? meta.key : answer.key;
    const floor = minKept(job.influence);
    const rules = { cover: job.mode === "cover", editable: lock !== "all", floor, keepChords: lock === "all", keepSections: lock === "all" };
    const built = arrangeScore(arrangeSources(job), { key, tempo, sections: answer.sections }, job.title, rules);
    const abc = tidy(built.abc);
    const hard = [...built.problems];
    const far = built.drift.filter((d) => d.reverted);
    const soft = far.length > 0 ? [`At Score Influence ${job.influence} each edited section should keep at least ${Math.round(floor * 100)}% of the source melody's notes, but ${far.map((d) => `${d.id} kept ${Math.round(d.kept * 100)}%`).join(", ")}. Edit those less.`] : [];
    const wanted = editsWanted(job.influence);
    const sungIds = sourceParts(arrangeSources(job)).flatMap((s) => s.parts.filter((p) => p.sung).map((p) => p.id));
    const editedIds = new Set(built.drift.map((d) => d.id));
    const missing = sungIds.filter((id) => !editedIds.has(id) && answer.sections.some((s) => s.from.toUpperCase() === id));
    if (wanted === "all" && missing.length > 0) soft.push(`At Score Influence ${job.influence} every sung section needs an edited vocal, these have none: ${missing.join(", ")}`);
    if (wanted === "some" && built.drift.length === 0) soft.push(`At Score Influence ${job.influence} write an edited vocal for a few of the sung sections`);
    if (job.mode === "mashup" && !job.lyricsGiven && !built.lyrics) hard.push("None of the sections you picked are sung");
    return { abc, lyrics: job.lyricsGiven ? job.lyrics : built.lyrics, notes: answer.notes.trim(), problems: [...hard, ...soft, ...scoreProblems(job, abc)], hard: hard.length, raw: JSON.stringify(answer), drift: built.drift };
  };
}

export async function writeScore(settings: Settings, job: WriterJob, signal?: AbortSignal, onProgress?: OnProgress): Promise<WrittenScore> {
  const provider = settings.yue2.writerProvider;
  const name = yue2WriterLabels[provider];
  if (!writerReady(settings, provider)) throw new AssistError(`${name} is not set up for the score writer yet, staff can add it under Settings, Connections`);
  const arranging = job.mode === "cover" || job.mode === "mashup";
  const expected = expectedTokens(job);
  const best = arranging
    ? await attempt(settings, provider, { system: arrangeSystem, user: arrangeUser(job), shape: ArrangeAnswer, schema: arrangeSchema }, arrangeBuild(job), expected, signal, onProgress)
    : await attempt(settings, provider, { system: composeSystem, user: composeUser(job), shape: ComposeAnswer, schema: composeSchema }, composeBuild(job), expected, signal, onProgress);
  if (!best.abc || !/^% /m.test(best.abc)) throw new AssistError(`${name} did not write a usable score`);
  if (best.hard > 0 || best.problems.length > brokenLimit || shortBy(job, best.abc) !== null) throw new AssistError(`${name} wrote a score with problems: ${best.problems.slice(0, 3).join("; ")}`);
  return { abc: best.abc, lyrics: best.lyrics, notes: best.notes, model: best.model, edited: best.drift ?? [] };
}
