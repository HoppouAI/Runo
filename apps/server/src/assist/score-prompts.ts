import { z } from "zod";
import type { AbcIssue, ScoreRevision } from "@runo/shared";

export const scoreSchema = {
  type: "object",
  properties: {
    notes: { type: "string", description: "Two to four plain sentences for the musician, saying what you changed and why. Mention anything you could not do." },
    abc: { type: "string", description: "The complete revised ABC score, every header line and every section, even when it did not change. Use \\n line breaks." },
    style: { type: "string", description: "The complete style prompt YuE2 should render with, comma separated, even when it did not change." },
    lyrics: { type: "string", description: "The complete lyrics with [Section] labels on their own lines, even when they did not change." },
    title: { type: "string", description: "A new song title only when the user asked for one or the song changed language, otherwise an empty string." },
  },
  required: ["notes", "abc", "style", "lyrics", "title"],
};

export const ScoreAnswer = z.object({ notes: z.string(), abc: z.string(), style: z.string(), lyrics: z.string(), title: z.string().default("") });
export type ScoreAnswer = z.infer<typeof ScoreAnswer>;

export const abcRules = `How YuE2 scores are written
- Header lines in this order: X:1, T:, M: (meter), L:1/16, Q:1/4=<bpm>, then two voice declarations exactly like these, then K: (key).
  V: Vocal clef=treble name="Vocal Melody" snm="Vocal"
  V: Ins clef=treble name="Ins Melody" snm="Inst."
- The body is a list of sections. Each section starts with a comment line like % intro, % verse, % chorus, % bridge, % outro, in the same order as the lyric sections. Inside a section the lines alternate V: Vocal then V: Ins, and both parts of one section must have exactly the same number of bars.
- Every bar must add up to the meter. With L:1/16 a number after a note is its length in sixteenths, so in 4/4 every bar is 16 (a4 is a quarter note, c8 a half note). z is a rest, Z is one whole bar of rest, Z4 is four bars of rest. A - after a note ties it into the next one.
- Pitches: C is middle C, c the octave above, c' the one above that, C, the one below. ^ is sharp, _ is flat, = is natural.
- Chord symbols go in double quotes right before the note or rest they start on, only in the Vocal part, for example "Am"a4"F"f4. A melody only score has no chord symbols at all.
- Vocal is the sung melody, roughly one note per syllable of the lyrics. Ins is the lead instrument line: riffs, fills, countermelodies and solos. When Vocal sings, Ins usually rests or plays small fills.
- Never put lyrics in the score, no w: lines.`;

export const scoreSystem = `You are the arranger and editor for YuE2, a song model. YuE2 renders a full song (vocals and band) from three things: a style prompt, the lyrics, and an ABC lead sheet that it sings from. The musician tells you what they want changed, you return the revised score, style and lyrics, and YuE2 renders the next version. They will hear the result, so make changes that are audible and musical.

${abcRules}

How to edit
- Change only what was asked. Keep everything else note for note.
- Reharmonizing: keep every melody pitch and rhythm, only change chord symbols, and check that sustained melody notes fit the new chords.
- Solos and new parts: write them in the Ins part, as real melodic lines with rhythm, not scales. Keep the bar counts of Vocal and Ins equal by adding rests to the other part.
- Adding or removing a section: change the score and the lyrics together so the sections still line up.
- Sound, genre, instruments, singer, production: that lives in the style prompt, a comma separated description such as "Jazz, expressive lead vocal, piano, tenor saxophone, upright bass, brushed drums, no guitar". The score can stay as it is.
- Words or language: rewrite the lyrics, keep the [Section] labels, keep about the same syllables per line so the melody still fits, and adjust the Vocal rhythm if the syllables change.
- If there is no score yet and the request needs musical changes, write a complete new score for the lyrics.
- Always return the complete score, style and lyrics, even the parts that did not change.`;

type Current = { abc: string; style: string; lyrics: string; title: string; chords: boolean };

export function scoreUser(current: Current, feedback: string, history: ScoreRevision[]) {
  const past = history
    .slice(-6)
    .map((r, i) => `${i + 1}. The musician asked: ${r.feedback}\n   You answered: ${r.proposal.notes || "(no notes)"}${r.songId ? "" : " (not rendered)"}`)
    .join("\n");
  return [
    past ? `Earlier in this session:\n${past}` : "",
    `Song title: ${current.title || "Untitled"}`,
    `Style prompt:\n${current.style || "(empty)"}`,
    `Lyrics:\n${current.lyrics || "[Instrumental]"}`,
    current.abc ? `Current score (${current.chords ? "melody and chords" : "melody only, no chord symbols, keep it that way unless chords are asked for"}):\n${current.abc}` : "Current score: none yet, YuE2 planned this song itself.",
    `What the musician wants now:\n${feedback}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function scoreFixUser(previous: string, answer: ScoreAnswer, issues: AbcIssue[]) {
  const list = issues.map((i) => `- line ${i.line}: ${i.message}`).join("\n");
  return `${previous}\n\nYour last answer had a score that YuE2 cannot read cleanly:\n${list}\n\nHere is the score you wrote:\n${answer.abc}\n\nFix those bars so every bar adds up to the meter and both parts of each section have the same number of bars, keep your musical changes, and answer again with the full JSON.`;
}
