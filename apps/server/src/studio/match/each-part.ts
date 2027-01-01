import type { StudioMatchPart } from "@runo/shared";
import type { Settings } from "./chain";
import { listenTo } from "./ears";
import type { Effects, HandSetup, Tried } from "./hand";
import { measure, type Stereo } from "./measure";
import type { Part } from "./parts";
import { busiest, cutOut } from "./pieces";
import { lowPass } from "./quick";
import { refine, type Try } from "./search";

type Crew = { ready: (setup: HandSetup) => void; attempt: (effects: Effects) => Promise<Tried> };
type Main = { best: Try; ownLoud: number; wantLoud: number };
type Song = { own: Stereo; ref: Stereo; lag: number; bpm: number; lowered: number };

const pieceSeconds = 5.5;
const shortest = 3;
const worth = 0.9;
const louder = 1.5;
const mostChange = 12;
const faint = 34;

export const spansOf = (parts: Part[], group: number) => parts.filter((p) => p.group === group);
export const lengthOf = (spans: { from: number; to: number }[]) => spans.reduce((sum, s) => sum + s.to - s.from, 0);

function piecesIn(own: Stereo, parts: Part[], group: number) {
  const spans = spansOf(parts, group);
  const longest = spans.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const seconds = Math.min(pieceSeconds, longest.to - longest.from);
  const found = busiest(own, seconds, lengthOf(spans) > pieceSeconds * 4 ? 2 : 1, spans);
  return found.length ? found : [{ from: longest.from, to: longest.from + seconds }];
}

export async function matchParts(crew: Crew, parts: Part[], { own, ref, lag, bpm, lowered }: Song, main: Main, setup: Omit<HandSetup, "source">, say: (doing: string, progress: number) => void) {
  const sounds: { group: number; settings: Settings; change: number }[] = [{ group: 0, settings: main.best.settings, change: 0 }];
  const others = [...new Set(parts.map((p) => p.group))].filter((g) => g > 0).sort((a, b) => a - b);
  for (const [i, group] of others.entries()) {
    const spans = piecesIn(own, parts, group);
    if (lengthOf(spans) < shortest) continue;
    const [source, goal] = [cutOut(own, spans), cutOut(ref, spans, lag)];
    const want = measure(goal, setup.bands);
    const vectors = setup.engine ? await listenTo(setup.engine, setup.models, [lowered ? lowPass(goal, lowered) : goal], true).then(([v]) => v ?? null, () => null) : null;
    crew.ready({ ...setup, source, engine: vectors ? setup.engine : "" });
    const { start, best } = await refine(
      { want, loud: main.ownLoud, together: true, bpm, vectors, faint },
      { attempt: crew.attempt, say: (part) => say(`Other parts, ${i + 1} of ${others.length}`, (i + part) / others.length) },
      sounds.map((s) => s.settings),
    );
    const helps = best.score < start.score * worth;
    const kept = helps ? best : start;
    const change = Math.max(-mostChange, Math.min(mostChange, want.loud - main.wantLoud - (kept.sound.loud - main.best.sound.loud)));
    if (helps || Math.abs(change) >= louder) sounds.push({ group, settings: helps ? best.settings : main.best.settings, change });
  }
  const soundOf = (group: number) => Math.max(0, sounds.findIndex((s) => s.group === group));
  const joined: StudioMatchPart[] = [];
  for (const { from, to, group } of parts) {
    const last = joined.at(-1);
    if (last?.sound === soundOf(group)) last.to = to;
    else joined.push({ from, to, sound: soundOf(group) });
  }
  return { sounds: sounds.map((s) => ({ ...s, spans: spansOf(parts, s.group) })), parts: joined };
}
