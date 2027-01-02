import { create } from "zustand";
import { maxLiveNotes, type StudioLiveKeys, type StudioTakePart } from "@runo/shared";
import { player } from "../engine/player";
import { liveNotes } from "../engine/recorder";
import { useStudio } from "../studio-store";
import { useHere } from "./use-people";

const againMs = 2000;
const lostMs = 6000;
const wholeNotes = maxLiveNotes - 128;
const noStep = 1;

export const useTheirKeys = create<{ keys: Record<string, StudioLiveKeys & { at: number }> }>(() => ({ keys: {} }));

export function hearKeys(from: string, next: StudioLiveKeys | null) {
  const { [from]: old, ...rest } = useTheirKeys.getState().keys;
  if (!next?.pitches.length) return void (old && useTheirKeys.setState({ keys: rest }));
  useTheirKeys.setState({ keys: { ...rest, [from]: { ...next, at: performance.now() } } });
}

export function watchKeys(soon: () => void) {
  const held = new Set<number>();
  const struck = new Set<number>();
  let trackId = "";
  let due = false;
  const tell = () => {
    due = true;
    soon();
  };
  const off = player.onNote((note) => {
    if (note.trackId !== trackId) {
      if (!note.on) return;
      held.clear();
      struck.clear();
      trackId = note.trackId;
    }
    if (note.on) {
      held.add(note.pitch);
      struck.add(note.pitch);
    } else held.delete(note.pitch);
    tell();
  });
  const again = setInterval(() => {
    if (held.size > 0) tell();
    for (const [id, { at }] of Object.entries(useTheirKeys.getState().keys)) if (performance.now() - at > lostMs) hearKeys(id, null);
  }, againMs);
  const offPeople = useHere.subscribe(({ here }) => {
    for (const id of Object.keys(useTheirKeys.getState().keys)) if (!here.some((h) => h.clientId === id)) hearKeys(id, null);
  });
  return {
    waiting: () => due,
    next: (): StudioLiveKeys | undefined => {
      if (!due) return undefined;
      const pitches = [...new Set([...held, ...struck])];
      due = [...struck].some((p) => !held.has(p));
      struck.clear();
      return { trackId, pitches };
    },
    stop: () => {
      off();
      offPeople();
      clearInterval(again);
      useTheirKeys.setState({ keys: {} });
    },
  };
}

export function watchNotes(send: (take: StudioTakePart) => void) {
  let now: { id: string; trackId: string; start: number; end: number; beat: number; sent: number } | null = null;
  let seen = new Set<string>();
  const part = (rest: Partial<StudioTakePart>): StudioTakePart | null => now && { id: now.id, trackId: now.trackId, start: now.start, beats: now.end - now.start, step: noStep, from: now.sent, peaks: [], done: false, ...rest };
  return () => {
    const live = liveNotes();
    const others = new Set(useHere.getState().here.map((h) => h.clientId));
    if (!live) {
      const last = part({ done: true });
      now = null;
      if (last) send(last);
      return;
    }
    now ??= { id: crypto.randomUUID(), trackId: live.trackId, start: live.start, end: live.start, beat: live.now, sent: 0 };
    if (live.now < now.beat - 0.5) now.start = Math.min(now.start, useStudio.getState().doc.cycle.start);
    now.beat = live.now;
    now.end = Math.max(now.end, live.now);
    if ([...others].some((id) => !seen.has(id))) now.sent = 0;
    seen = others;
    const fresh = live.played.slice(now.sent, now.sent + wholeNotes);
    const next = part({ notes: now.sent + fresh.length < live.played.length ? fresh : [...fresh, ...live.held] });
    now.sent += fresh.length;
    if (next) send(next);
  };
}
