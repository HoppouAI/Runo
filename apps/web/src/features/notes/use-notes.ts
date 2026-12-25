import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import type { NewNote, Note, NoteBlock, NoteKind } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api, ApiError } from "@/lib/api";
import { navigate } from "@/lib/navigate";
import { queryClient } from "@/lib/query-client";

const key = ["notes"] as const;
const saveDelay = 700;
const retryDelay = 5000;
const keepaliveChars = 20_000;

type SaveState = "saving" | "error";
type Slot = { timer?: ReturnType<typeof setTimeout>; dirty: boolean; busy: boolean };

const slots = new Map<string, Slot>();
const fresh = new Set<string>();
const useSaves = create<{ states: Record<string, SaveState | undefined> }>(() => ({ states: {} }));

export const useSaveState = (id: string) => useSaves((s) => s.states[id]);

const mark = (id: string, state: SaveState | undefined) => useSaves.setState((s) => (s.states[id] === state ? s : { states: { ...s.states, [id]: state } }));

const cached = () => queryClient.getQueryData<Note[]>(key);
const read = (id: string) => cached()?.find((n) => n.id === id);
const write = (change: (notes: Note[]) => Note[]) => queryClient.setQueryData<Note[]>(key, (notes) => change(notes ?? []));
const patch = (id: string, part: Partial<Note>) => write((notes) => notes.map((n) => (n.id === id ? { ...n, ...part } : n)));

export const isPending = (id: string) => {
  const slot = slots.get(id);
  return !!slot && (slot.dirty || slot.busy);
};

async function load() {
  const notes = await api.get<Note[]>("/notes");
  return notes.map((n) => {
    const mine = read(n.id);
    return mine && (isPending(n.id) || mine.updatedAt > n.updatedAt) ? mine : n;
  });
}

export const sortNotes = (notes: Note[]) => [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

export function useNotes(enabled = true) {
  return useQuery({ queryKey: key, queryFn: load, select: sortNotes, refetchOnWindowFocus: true, enabled });
}

export const blockId = () => `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
export const newBlock = (kind: NoteKind, text = ""): NoteBlock => ({ id: blockId(), kind, label: "", text });

async function push(id: string) {
  const slot = slots.get(id);
  const note = read(id);
  if (!slot || !note || !slot.dirty) return;
  clearTimeout(slot.timer);
  slot.dirty = false;
  slot.busy = true;
  const { title, blocks } = note;
  const size = title.length + blocks.reduce((n, b) => n + b.text.length + b.label.length + 100, 0);
  try {
    const saved = await api.put<Note>(`/notes/${id}`, { title, blocks }, { keepalive: size < keepaliveChars });
    if (slots.get(id) !== slot) return;
    slot.busy = false;
    if (slot.dirty) return plan(id, slot);
    patch(id, { updatedAt: saved.updatedAt });
    mark(id, undefined);
  } catch (err) {
    if (slots.get(id) !== slot) return;
    slot.busy = false;
    slot.dirty = true;
    mark(id, "error");
    if (err instanceof ApiError && err.status === 404) {
      slots.delete(id);
      return void revive(id);
    }
    plan(id, slot, retryDelay);
  }
}

async function revive(id: string) {
  const lost = read(id);
  if (!lost) return;
  const open = openId === id;
  const copy = await createNote({ title: lost.title, blocks: lost.blocks }).catch((err: Error) => void toast.error(err.message));
  if (!copy) return;
  mark(id, undefined);
  if (open) await navigate(`/notes/${copy.id}`, { replace: true });
  write((notes) => notes.filter((n) => n.id !== id));
  toast.info("That note was deleted somewhere else, so what you wrote is in a new note");
}

function plan(id: string, slot: Slot, delay = saveDelay) {
  clearTimeout(slot.timer);
  slot.timer = setTimeout(() => void push(id), delay);
}

export function editNote(id: string, part: Pick<Note, "title" | "blocks">) {
  const slot = slots.get(id) ?? { dirty: false, busy: false };
  slots.set(id, slot);
  slot.dirty = true;
  patch(id, { ...part, updatedAt: new Date().toISOString() });
  mark(id, "saving");
  if (!slot.busy) plan(id, slot);
}

function flushNotes(leaving = false) {
  for (const [id, slot] of slots) if (slot.dirty && (leaving || !slot.busy)) void push(id);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => flushNotes(true));
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushNotes());
  window.addEventListener("beforeunload", (e) => {
    const stuck = [...slots.keys()].some((id) => isPending(id) && (useSaves.getState().states[id] === "error" || JSON.stringify(read(id)?.blocks ?? []).length > keepaliveChars));
    flushNotes(true);
    if (stuck) e.preventDefault();
  });
}

export async function createNote(body: Partial<NewNote>, blank = false) {
  await queryClient.cancelQueries({ queryKey: key });
  const note = await api.post<Note>("/notes", body);
  if (blank) fresh.add(note.id);
  if (cached()) write((notes) => [note, ...notes]);
  else void queryClient.invalidateQueries({ queryKey: key });
  return note;
}

export async function pinNote(note: Note) {
  await queryClient.cancelQueries({ queryKey: key });
  patch(note.id, { pinned: !note.pinned });
  await api.put(`/notes/${note.id}`, { pinned: !note.pinned }).catch((err: Error) => {
    patch(note.id, { pinned: note.pinned });
    toast.error(err.message);
  });
}

export async function removeNote(id: string) {
  const gone = read(id);
  clearTimeout(slots.get(id)?.timer);
  slots.delete(id);
  fresh.delete(id);
  mark(id, undefined);
  await queryClient.cancelQueries({ queryKey: key });
  write((notes) => notes.filter((n) => n.id !== id));
  await api.del(`/notes/${id}`).catch((err: Error) => {
    if (gone) write((notes) => [...notes, gone]);
    toast.error(err.message);
  });
}

const isBlank = (note: Note) => !note.title.trim() && note.blocks.every((b) => !b.text.trim() && !b.label.trim());

export const isFresh = (id: string) => fresh.has(id);

let openId = "";

export function openNote(id: string) {
  openId = id;
  return () => {
    openId = "";
    setTimeout(() => {
      if (openId === id) return;
      const note = read(id);
      if (note && fresh.has(id) && isBlank(note)) return void removeNote(id);
      fresh.delete(id);
      const slot = slots.get(id);
      if (slot?.dirty && !slot.busy) void push(id);
    });
  };
}
