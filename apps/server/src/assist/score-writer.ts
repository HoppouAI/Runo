import { z } from "zod";
import { abcSeconds, checkAbc, geminiTranscribeDefaults, yue2WriterLabels, type AbcIssue, type Settings, type Yue2WriterProvider } from "@runo/shared";
import { generateJson } from "../gemini/client";
import { ask as anthropicAsk, modelOf } from "./anthropic";
import { AssistError, parseAnswer } from "./common";
import { chatJson as openaiChat, openaiTarget } from "./openai";
import { remoteChatJson } from "./remote";
import { agentReady, agentTarget } from "./score-agent";
import { abcRules } from "./score-prompts";
import { repairScore } from "../engine/yue2/scores";
import { joinSections, labeledBlocks, sectionLabel } from "../engine/yue2/arrange";

export type WriterMode = "song" | "cover" | "mashup" | "continue";
export type WriterSource = { title: string; abc: string; lyrics: string };
export type WriterJob = { mode: WriterMode; style: string; lyrics: string; lyricsGiven: boolean; tempo: number | null; seconds: number | null; sliders: string[]; sources: WriterSource[]; opening?: { abc: string; kept: string[] } };
export type WrittenScore = { abc: string; lyrics: string; notes: string; model: string };

const WriterAnswer = z.object({ notes: z.string(), abc: z.string(), layout: z.array(z.string()) });
type WriterAnswer = z.infer<typeof WriterAnswer>;

type LyricBlock = { id: string; tag: string; lines: string[] };

const writerSchema = {
  type: "object",
  properties: {
    notes: { type: "string", description: "One to three plain sentences for the musician about the choices you made: tempo, key, form, anything notable." },
    abc: { type: "string", description: "The complete ABC score, every header line and every section. Use \\n line breaks." },
    layout: { type: "array", items: { type: "string" }, description: "One entry per score section, in order: the number of the lyric block that section sings (like 2, or A3 and B1 in a mashup), or an empty string when nobody sings in it." },
  },
  required: ["notes", "abc", "layout"],
};

const writerSystem = `You are the composer and arranger for YuE2, a song model that renders a full song (vocals and band) from a style prompt, lyrics and an ABC lead sheet. You write that lead sheet before YuE2 sings it, the way a planner writes a score first and the performance comes second. YuE2 follows your score closely: its melody, rhythm, chords, tempo, key and form are what the listener will hear, so write something musical that fits the style.

${abcRules}

How to write
- Always write chord symbols in the Vocal part, and give the Ins part real riffs, fills and hooks between the sung phrases.
- Pick a tempo, key and form that suit the style. If a tempo is given, use exactly that tempo.
- Keep the sung melody in a comfortable range, about an octave and a half, and give it a clear hook in the chorus.
- The app handles the words itself, so never write lyrics out anywhere. Write about one Vocal note per syllable of the lyric block a section sings.
- Instrumental sections (intro, interlude, solo, outro) keep the Vocal part on rests and get an empty layout entry.
- Return the complete score.`;

function taskText(job: WriterJob) {
  const [a, b] = job.sources;
  if (job.mode === "cover" && a) return `Write a cover of "${a.title}" in the requested style. Its transcribed score is below. Keep the vocal melody recognizable (its contour, hooks and phrasing), but rework everything else for the new style: tempo, key, groove, chords, section lengths, new intro and outro and instrumental hooks. A cover should sound like this song played by a different band, not a copy.`;
  if (job.mode === "mashup" && a && b) return `Write a mashup of Song A "${a.title}" and Song B "${b.title}". Both transcribed scores are below. Build one song that uses the best parts of both: for example Song A's verses with Song B's chorus, or phrases that trade between them. Move everything into one key and one tempo, keep both melodies recognizable, and write short transition bars so the sections flow into each other instead of cutting.`;
  if (job.mode === "continue" && job.opening) return `Continue a song. The first ${job.opening.kept.length} sections (${job.opening.kept.join(", ")}) are fixed and will be kept note for note, so write your score starting with exactly those sections and then compose everything that follows: new sections that grow out of the opening's melody, harmony and feel, in the same key and tempo, with a strong chorus.`;
  return "Write an original score for these lyrics in this style.";
}

function numbered(lyrics: string, prefix: string): LyricBlock[] {
  return labeledBlocks(lyrics)
    .filter((b) => b.lines.length > 0)
    .map((b, i) => ({ id: `${prefix}${i + 1}`, tag: b.tag ?? "", lines: b.lines }));
}

function lyricPool(job: WriterJob) {
  const [a, b] = job.sources;
  if (!job.lyricsGiven && job.mode === "mashup" && a && b) return [...numbered(a.lyrics, "A"), ...numbered(b.lyrics, "B")];
  return [];
}

const givenBlocks = (job: WriterJob) => (job.lyricsGiven ? labeledBlocks(job.lyrics) : []);

function lyricsText(job: WriterJob, pool: LyricBlock[]) {
  const given = givenBlocks(job);
  if (given.length > 0) {
    const list = given.map((b, i) => `${i + 1}. ${b.tag ?? "[Section]"} ${b.lines.length ? `${b.lines.length} lines` : "no words, instrumental"}`).join("\n");
    return `The lyrics are final and go to YuE2 exactly as written, so the score has to fit them, not the other way round. Write exactly ${given.length} score sections, one per lyric block in this order, each with a matching % comment. Do not add, drop, repeat or reorder sections; an intro or solo can only happen inside a section (Ins playing while Vocal rests). Leave the layout empty.\n\n${list}\n\nThe lyrics (for reference only, never copy them into your answer):\n${job.lyrics}`;
  }
  if (pool.length === 0) return "The song is instrumental, nobody sings. Keep the Vocal part on rests and leave every layout entry empty.";
  return `Lyric blocks (for reference only, never copy them into your answer). These are the original words of both songs. Each sung section uses a block from the song its melody came from. In the layout, name the block each score section sings (A3, B1 and so on), one entry per section.\n\n${pool.map((b) => `${b.id} ${b.tag}\n${b.lines.join("\n")}`).join("\n\n")}`;
}

function assemble(abc: string, layout: string[], pool: LyricBlock[]) {
  const labels = abc.split("\n").filter((l) => l.startsWith("% ")).map((l) => sectionLabel(l.slice(2).trim()));
  if (pool.length === 0 || labels.length !== layout.length) return "";
  const byId = new Map(pool.map((b) => [b.id.toUpperCase(), b]));
  const blocks = labels.map((label, i) => ({ label, lines: byId.get((layout[i] ?? "").replace(/[^0-9AB]/gi, "").toUpperCase())?.lines ?? [] }));
  return blocks.some((b) => b.lines.length > 0) ? joinSections(blocks) : "";
}

function userText(job: WriterJob, pool: LyricBlock[]) {
  const scores = job.mode === "continue" && job.opening ? [`The fixed opening:\n${job.opening.abc}`, job.sources[0] ? `The full original score, for reference only:\n${job.sources[0].abc}` : ""] : job.sources.map((s, i) => `${job.sources.length > 1 ? `Song ${i === 0 ? "A" : "B"} score` : "Source score"} ("${s.title}"):\n${s.abc}`);
  return [
    taskText(job),
    `Style prompt:\n${job.style || "(empty)"}`,
    job.tempo ? `Tempo: ${job.tempo} BPM` : "",
    job.seconds ? `Length: about ${clock(job.seconds)}. Write the whole song out at that length, every section and every repeat in full, no repeat signs and no shortened sections.` : "",
    job.sliders.length ? `Genre and voice sliders the musician turned on, YuE2 applies them to the sound, let them shape the writing too: ${job.sliders.join(", ")}` : "",
    lyricsText(job, pool),
    ...scores,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function fixText(previous: string, answer: WriterAnswer, issues: AbcIssue[]) {
  const list = issues.map((i) => `- line ${i.line}: ${i.message}`).join("\n");
  return `${previous}\n\nYour last answer had problems:\n${list}\n\nHere is the score you wrote:\n${answer.abc}\n\nYour layout was: ${JSON.stringify(answer.layout)}\n\nFix those problems (every bar must add up to the meter, both parts of each section need the same number of bars, the song must be the full length, and the layout needs one entry per section), keep your music, and answer again with the full JSON.`;
}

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

async function askWriter(settings: Settings, provider: Yue2WriterProvider, user: string, signal?: AbortSignal): Promise<{ answer: WriterAnswer; model: string }> {
  if (provider === "anthropic") return { answer: await anthropicAsk(settings, { system: writerSystem, user, shape: WriterAnswer, effort: "medium", maxTokens: 32000 }, signal), model: modelOf(settings) };
  if (provider === "gemini") {
    const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system: writerSystem, parts: [{ text: user }], schema: writerSchema, signal, temperature: 0.8, models: geminiWriters }, WriterAnswer);
    return { answer: data, model };
  }
  if (provider === "agent") {
    const { endpoint, apiKey, model } = agentTarget(settings);
    const text = await remoteChatJson({ endpoint, apiKey, model, system: writerSystem, user, schema: writerSchema, temperature: 0.8, maxTokens: 24000, thinkingOff: false, signal });
    return { answer: parseAnswer(text, WriterAnswer), model };
  }
  const text = await openaiChat(settings, { system: writerSystem, user, schema: writerSchema, temperature: 0.8, maxTokens: 24000 }, signal);
  return { answer: parseAnswer(text, WriterAnswer), model: settings.openaiModel.trim() };
}

function shortBy(job: WriterJob, abc: string) {
  const seconds = abcSeconds(abc);
  return job.seconds && seconds !== null && seconds < job.seconds * shortRatio ? seconds : null;
}

function problems(job: WriterJob, abc: string, layout: string[], pool: LyricBlock[]): AbcIssue[] {
  const issues = abc ? [...checkAbc(abc).issues] : [];
  const short = shortBy(job, abc);
  if (short !== null && job.seconds) issues.push({ line: 1, message: `The score only runs ${clock(short)}, the song should be about ${clock(job.seconds)}, write every section in full` });
  const sections = abc.split("\n").filter((l) => l.startsWith("% ")).length;
  const given = givenBlocks(job).length;
  if (given > 0 && sections !== given) issues.push({ line: 1, message: `The score has ${sections} sections but the lyrics have ${given} blocks, write exactly one section per lyric block in order` });
  if (pool.length > 0 && !assemble(abc, layout, pool)) issues.push({ line: 1, message: `The layout has ${layout.length} entries but the score has ${sections} sections, give exactly one entry per section and name the lyric blocks the sung sections use` });
  return issues;
}

export async function writeScore(settings: Settings, job: WriterJob, signal?: AbortSignal): Promise<WrittenScore> {
  const provider = settings.yue2.writerProvider;
  const name = yue2WriterLabels[provider];
  if (!writerReady(settings, provider)) throw new AssistError(`${name} is not set up for the score writer yet, staff can add it under Settings, Connections`);
  const pool = lyricPool(job);
  const user = userText(job, pool);
  let { answer, model } = await askWriter(settings, provider, user, signal);
  let abc = tidy(answer.abc);
  let issues = problems(job, abc, answer.layout, pool);
  if (issues.length > 0) {
    const retry = await askWriter(settings, provider, fixText(user, { ...answer, abc }, issues), signal).catch(() => null);
    const fixed = retry ? tidy(retry.answer.abc) : "";
    const again = retry && fixed ? problems(job, fixed, retry.answer.layout, pool) : null;
    if (retry && again && again.length < issues.length) {
      answer = retry.answer;
      model = retry.model;
      abc = fixed;
      issues = again;
    }
  }
  if (!abc || !/^% /m.test(abc)) throw new AssistError(`${name} did not write a usable score`);
  const short = shortBy(job, abc);
  if (short !== null && job.seconds) throw new AssistError(`${name} wrote only ${clock(short)} of a ${clock(job.seconds)} song`);
  if (issues.length > brokenLimit) throw new AssistError(`${name} wrote a score with ${issues.length} broken bars`);
  const given = givenBlocks(job).length;
  if (given > 0 && abc.split("\n").filter((l) => l.startsWith("% ")).length !== given) throw new AssistError(`${name} wrote a score that does not line up with the lyrics`);
  const lyrics = job.lyricsGiven ? job.lyrics : assemble(abc, answer.layout, pool);
  if (!lyrics && pool.length > 0) throw new AssistError(`${name} did not say which words each mashup section sings`);
  return { abc, lyrics, notes: answer.notes.trim(), model };
}
