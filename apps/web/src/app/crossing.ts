import { create } from "zustand";

export type Way = "in" | "out";

export const laneMs = 230;
export const laneGapMs = 14;
export const sweepMs = laneMs + laneGapMs * 6;
const holdMs = 240;
const longestMs = 1500;

export const useCrossing = create<{ way: Way | null; leaving: boolean; run: number }>(() => ({ way: null, leaving: false, run: 0 }));

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const painted = () => Promise.race([new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))), wait(200)]);

let arrived = () => {};
export const pageArrived = () => arrived();

export async function cross(way: Way) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const run = useCrossing.getState().run + 1;
  const here = new Promise<void>((done) => (arrived = done));
  useCrossing.setState({ way, leaving: false, run });
  await wait(sweepMs);
  void uncover(run, here);
}

async function uncover(run: number, here: Promise<void>) {
  const set = (next: { way?: null; leaving: boolean }) => useCrossing.getState().run === run && useCrossing.setState(next);
  await Promise.all([wait(holdMs), Promise.race([here, wait(longestMs)])]);
  await painted();
  set({ leaving: true });
  await wait(sweepMs + 40);
  set({ way: null, leaving: false });
}
