import { create } from "zustand";
import { textEdits, writingContext, type StudioWriting } from "@runo/shared";
import { notesBox } from "../notes-box";
import { useStudio } from "../studio-store";
import { useHere } from "./use-people";

const typingMs = 1500;
const leastContext = 3;

export type Writer = StudioWriting & { at: number };
export const useWriters = create<{ writers: Record<string, Writer> }>(() => ({ writers: {} }));

export function hearWriting(from: string, writing: StudioWriting | null) {
  const { [from]: _, ...writers } = useWriters.getState().writers;
  useWriters.setState({ writers: writing ? { ...writers, [from]: { ...writing, at: performance.now() } } : writers });
}

function nearest(text: string, words: string, near: number) {
  let best = -1;
  for (let at = text.indexOf(words); at >= 0; at = text.indexOf(words, at + 1)) {
    if (best < 0 || Math.abs(at - near) < Math.abs(best - near)) best = at;
    if (at > near) break;
  }
  return best;
}

export function placeIn(text: string, spot: number, before: string) {
  if (text.slice(Math.max(0, spot - before.length), spot) === before) return spot;
  for (let size = before.length; size >= leastContext; size--) {
    const at = nearest(text, before.slice(0, size), spot - before.length);
    if (at >= 0) return at + size;
  }
  return Math.min(spot, text.length);
}

export const placesOf = (text: string, { start, end, before, from }: StudioWriting) => {
  const caret = placeIn(text, end, before);
  return { caret, from: start === end ? caret : Math.min(caret, placeIn(text, start, from)), to: start === end ? caret : Math.max(caret, placeIn(text, start, from)) };
};

function moved(spot: number, edits: ReturnType<typeof textEdits>) {
  let by = 0;
  for (const { at, cut, add } of edits) if (at < spot) by += add.length - Math.min(cut, spot - at);
  return spot + by;
}

function followText(from: string, to: string) {
  const { writers } = useWriters.getState();
  if (Object.keys(writers).length === 0) return;
  const edits = textEdits(from, to);
  useWriters.setState({ writers: Object.fromEntries(Object.entries(writers).map(([id, w]) => [id, { ...w, start: moved(w.start, edits), end: moved(w.end, edits) }])) });
}

export function watchWriting(soon: () => void) {
  let shown = "null";
  let typedAt = -Infinity;
  let quiet: ReturnType<typeof setTimeout> | null = null;
  const look = (): StudioWriting | null => {
    const box = notesBox();
    if (!box || box !== document.activeElement) return null;
    const back = box.selectionDirection === "backward";
    const [start, end] = back ? [box.selectionEnd, box.selectionStart] : [box.selectionStart, box.selectionEnd];
    const context = (at: number) => box.value.slice(Math.max(0, at - writingContext), at);
    return { start, end, before: context(end), from: start === end ? "" : context(start), typing: performance.now() - typedAt < typingMs };
  };
  const typed = (e: Event) => {
    if (e.target !== notesBox()) return;
    typedAt = performance.now();
    if (quiet) clearTimeout(quiet);
    quiet = setTimeout(soon, typingMs + 20);
    soon();
  };
  const events = ["selectionchange", "focusin", "focusout"] as const;
  for (const event of events) document.addEventListener(event, soon);
  document.addEventListener("input", typed);
  const offText = useStudio.subscribe((s, p) => {
    if (s.doc.notes === p.doc.notes) return;
    followText(p.doc.notes, s.doc.notes);
    soon();
  });
  const offPeople = useHere.subscribe(({ here }, { here: old }) => {
    if (here.some((h) => !old.some((o) => o.clientId === h.clientId))) {
      shown = "null";
      soon();
    }
    const gone = Object.keys(useWriters.getState().writers).filter((id) => !here.some((h) => h.clientId === id));
    for (const id of gone) hearWriting(id, null);
  });
  return {
    waiting: () => JSON.stringify(look()) !== shown,
    next: () => {
      const now = look();
      const text = JSON.stringify(now);
      if (text === shown) return undefined;
      shown = text;
      return now;
    },
    stop: () => {
      for (const event of events) document.removeEventListener(event, soon);
      document.removeEventListener("input", typed);
      if (quiet) clearTimeout(quiet);
      offText();
      offPeople();
      useWriters.setState({ writers: {} });
    },
  };
}
