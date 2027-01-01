import type { StudioMatchScore } from "@runo/shared";
import { effectsOf, eqBands, fitEq, fromUnit, mainNames, names, plain, stages, toUnit, uses, without, type Settings, type Stage } from "./chain";
import { evolution, seeded } from "./evolve";
import type { Tried } from "./hands";
import { follow, gaps, toneGap, type Gaps, type Sound } from "./measure";

export type Vectors = { name: string; parts: string[]; clip: number[][] }[];
export type Goal = { want: Sound; loud: number; together: boolean; bpm: number; vectors: Vectors | null; rounds?: number; size?: number; faint?: number };
export type Tools = { attempt: (effects: { type: string; params: Record<string, number> }[]) => Promise<Tried>; say: (progress: number) => void };
export type Try = { settings: Settings; sound: Sound; gaps: Gaps; along: number; apart: number; score: number };

const maxTone = 14;
const partWeights: Record<string, number> = { mid: 0.6, side: 0.4, stereo: 1 };

export function apart(a: Vectors, b: Vectors) {
  const each = a.map((model) => {
    const other = b.find((m) => m.name === model.name);
    if (!other) return 0;
    return model.parts.reduce((sum, part, p) => {
      const [x, y] = [model.clip[p] ?? [], other.clip[p] ?? []];
      return sum + (partWeights[part] ?? 1) * (1 - x.reduce((dot, v, i) => dot + v * (y[i] as number), 0));
    }, 0);
  });
  return each.length ? each.reduce((s, x) => s + x, 0) / each.length : 0;
}

const strain = (s: Settings) => {
  const eq = eqBands.reduce((sum, f) => sum + Math.abs(s[`b${f}`] as number), 0) / eqBands.length;
  return eq * 0.02 + (s.warmth as number) * 0.002 + (s.deess as number) * 0.001 + (s.double as number) * 0.0015 + (s.echo as number) * 0.003 + (s.plate as number) * 0.002 + Math.log2(s.ratio as number) * 0.03;
};

const better = (a: Try, b: Try) => (b.score < a.score ? b : a);

function testing({ want: goal, loud, together, bpm, vectors, faint = Infinity }: Goal, attempt: Tools["attempt"]) {
  const audible = (sound: Sound): Sound => {
    const floor = Math.max(...sound.tone) - faint;
    return { ...sound, tone: sound.tone.map((t) => Math.max(t, floor)) };
  };
  const want = audible(goal);
  const judge = (settings: Settings, { sound: all, vectors: heard }: Tried): Try => {
    const sound = audible(all);
    const g = gaps(want, sound);
    const along = together ? follow(want, sound) : 0;
    const far = vectors && heard ? apart(vectors, heard) : 0;
    const score = g.tone + 0.35 * g.width + 1.1 * g.levels + 0.9 * g.falls + 0.35 * g.punch + 1.5 * along + 7 * far + strain(settings);
    return { settings, sound, gaps: g, along, apart: far, score };
  };
  const test = (list: Settings[]) => Promise.all(list.map(async (s) => judge(s, await attempt(effectsOf(s, { loud, bpm })))));
  const one = async (s: Settings) => (await test([s]))[0] as Try;

  const nudge = (t: Try, by = 0.8): Settings => {
    const fix = fitEq(toneGap(want, t.sound).map((x) => Math.max(-maxTone, Math.min(maxTone, x))));
    return { ...t.settings, ...Object.fromEntries(eqBands.map((f, i) => [`b${f}`, Math.max(-14, Math.min(f > 8000 ? 12 : 14, (t.settings[`b${f}`] as number) + by * (fix[i] as number)))])) };
  };
  return { test, one, nudge };
}

const inUnits = (settings: Settings, moving: string[]) => moving.map((n) => toUnit(n, settings[n] as number));
const outside = (x: number[]) => x.reduce((sum, v) => sum + Math.max(0, -v, v - 1) ** 2, 0) * 4;

const fixedOnce: Partial<Record<Stage, string[]>> = { compressor: ["attack", "release"], deess: ["bite"], double: ["spread"], echo: ["echoTime", "echoBack", "echoTone"], plate: ["decay", "plateTone", "pre"] };

export async function refine(goal: Goal, { attempt, say }: Tools, earlier: Settings[]) {
  const [main] = earlier as [Settings];
  const { test, one, nudge } = testing(goal, attempt);
  const list = Object.keys(stages) as Stage[];
  const owners = Object.fromEntries(list.map((stage) => [stage, earlier.find((s) => uses(s, stage))]));
  const fixed = new Set(list.flatMap((stage) => (owners[stage] ? (fixedOnce[stage] ?? []) : [])));
  const moving = names.filter((n) => !fixed.has(n));
  const from = list.reduce((s, stage) => ({ ...s, ...Object.fromEntries((fixedOnce[stage] ?? []).map((k) => [k, (owners[stage] ?? s)[k] as number])) }), main);
  say(0);
  const start = await one(main);
  const begin = { ...start, settings: from };
  let best = (await test([1, 0.7, 0.4].map((by) => nudge(begin, by)))).reduce(better, begin);
  const sharp = async (sounds: Settings[]) => {
    const plainly = await test(sounds);
    best = [...plainly, ...(await test(plainly.flatMap((t) => [nudge(t, 0.5), nudge(t, 0.9)])))].reduce(better, best);
  };
  await sharp([120, 220, 320, 430, 560, 750, 1000].map((low) => ({ ...best.settings, low })));
  await sharp([2500, 3500, 5000, 7000, 10000].map((high) => ({ ...best.settings, high })));
  const widen = (s: Settings) => [
    ...[20, 60, 120, 200, 320].map((cut) => ({ ...s, cut })),
    ...[0, 30, 60].map((double) => ({ ...s, double })),
    ...[40, 100, 160].map((width) => ({ ...s, width })),
    ...[0, 30, 60].map((warmth) => ({ ...s, warmth })),
    ...[0, 15, 35, 60].map((plate) => ({ ...s, plate })),
    ...[0, 15, 30].map((echo) => ({ ...s, echo })),
    ...[1, 3, 8].map((ratio) => ({ ...s, ratio })),
    ...[0, 6].map((push) => ({ ...s, push })),
  ];
  for (const pass of [0, 1]) {
    say(0.05 + pass * 0.15);
    const tries = await test(widen(best.settings));
    best = tries.reduce(better, best);
    best = (await test([0.5, 0.9].map((by) => nudge(best, by)))).reduce(better, best);
  }
  const rounds = goal.rounds ?? 6;
  const evolving = evolution(inUnits(best.settings, moving), { step: 0.1, size: 20, random: seeded(11) });
  for (let round = 0; round < rounds; round++) {
    say(0.35 + (0.55 * round) / rounds);
    const xs = evolving.ask();
    const tries = await test(xs.map((x) => ({ ...from, ...Object.fromEntries(moving.map((n, i) => [n, fromUnit(n, x[i] as number)])) })));
    evolving.tell(tries.map((t, i) => ({ x: xs[i] as number[], score: t.score + outside(xs[i] as number[]) })));
    best = tries.reduce(better, best);
  }
  best = (await test([0.35, 0.7].map((by) => nudge(best, by)))).reduce(better, best);
  say(0.92);
  const found = best;
  const likeMain = (some: Stage[]) => ({ ...found.settings, ...Object.fromEntries(some.flatMap((stage) => stages[stage].map((k) => [k, main[k] as number]))) });
  const backs = (await test(list.map((stage) => likeMain([stage])))).map((t, i) => ({ t, stage: list[i] as Stage })).filter(({ t }) => t.score < found.score * 1.01 + 0.02).sort((a, b) => a.t.score - b.t.score);
  const fewer = await test(backs.map((_, i) => likeMain(backs.slice(0, i + 1).map((b) => b.stage))));
  best = fewer.findLast((t) => t.score < found.score * 1.02 + 0.04) ?? found;
  return { start, best };
}

export async function search(goal: Goal, { attempt, say }: { attempt: Tools["attempt"]; say: (doing: string, progress: number) => void }) {
  const { rounds = 16, size = 24 } = goal;
  const { test, one, nudge } = testing(goal, attempt);
  const none =(Object.keys(stages) as Stage[]).reduce((s, stage) => without(s, stage), plain());

  say("Listening", 0.05);
  const start = await one(none);
  let best = start;
  best = (await test([1, 0.7, 0.4].map((by) => nudge(start, by)))).reduce(better, best);

  const sweeps: ((s: Settings) => Settings[])[] = [
    (s) => [30, 70, 100, 140, 190, 260].map((cut) => ({ ...s, cut })),
    (s) => [2, 4, 8].flatMap((ratio) => [-16, -8, 0].flatMap((threshold) => ([[2, 70], [15, 250]] as const).map(([attack, release]) => ({ ...s, ratio, threshold, attack, release })))),
    (s) => [12, 28, 50].flatMap((plate) => [0.7, 1.6, 3.2].map((decay) => ({ ...s, plate, decay }))),
    (s) => [90, 125, 167, 214, 250, 300, 375, 430, 500, 600, 750].map((echoTime) => ({ ...s, echo: 25, echoTime })),
    (s) => [...[25, 60].map((double) => ({ ...s, double })), ...[25, 55].map((warmth) => ({ ...s, warmth })), ...[40, 80].map((deess) => ({ ...s, deess })), ...[4, 8].map((push) => ({ ...s, push }))],
  ];
  let step = 0;
  for (const pass of [0, 1]) {
    for (const sweep of sweeps) {
      say("Trying effects", 0.08 + (0.32 * step++) / (sweeps.length * 2));
      const lead = (await test(sweep(best.settings))).reduce(better);
      if (lead.score < best.score) best = lead;
      else if (pass === 0) continue;
      best = (await test([0.5, 0.9].map((by) => nudge(best, by)))).reduce(better, best);
    }
  }

  const evolving = evolution(inUnits(best.settings, mainNames), { step: 0.12, size, random: seeded(7) });
  for (let round = 0; round < rounds; round++) {
    say("Getting closer", 0.4 + (0.5 * round) / rounds);
    const xs = evolving.ask();
    const tries = await test(xs.map((x) => ({ ...none, ...Object.fromEntries(mainNames.map((n, i) => [n, fromUnit(n, x[i] as number)])) })));
    evolving.tell(tries.map((t, i) => ({ x: xs[i] as number[], score: t.score + outside(xs[i] as number[]) })));
    best = tries.reduce(better, best);
    if (round % 4 === 3) {
      const old = best;
      best = (await test([0.35, 0.7].map((by) => nudge(old, by)))).reduce(better, old);
      if (best !== old) {
        const [to, from] = [inUnits(best.settings, mainNames), inUnits(old.settings, mainNames)];
        evolving.move((x, i) => x + (to[i] as number) - (from[i] as number));
      }
    }
  }

  say("Cleaning up", 0.92);
  for (const stage of (Object.keys(stages) as Stage[]).filter((s) => s !== "eq")) {
    if (!uses(best.settings, stage)) continue;
    const bare = await one(without(best.settings, stage));
    if (bare.score < best.score * 1.01 + 0.02) best = bare;
  }
  return { start, best };
}

export const scoreFor = (t: Try): StudioMatchScore => {
  const r = (x: number) => Math.round(x * 100) / 100;
  return { tone: r(t.gaps.tone), width: r(t.gaps.width), dynamics: r((t.gaps.levels + t.gaps.punch) / 2), space: r(t.gaps.falls) };
};
