import { AlignLeft, MicVocal, Music2, type LucideIcon } from "lucide-react";
import { isSectionTag, noteLimits, type NewNote, type Note, type NoteBlock, type NoteKind } from "@runo/shared";
import { newBlock } from "./use-notes";

export const kinds: Record<NoteKind, { name: string; icon: LucideIcon; placeholder: string; max?: number }> = {
  text: { name: "Text", icon: AlignLeft, placeholder: "Write anything" },
  lyrics: { name: "Lyrics", icon: MicVocal, placeholder: "[Verse]\nStart writing lyrics", max: 5000 },
  style: { name: "Style prompt", icon: Music2, placeholder: "Genre, mood, instruments, vocals", max: 1000 },
};

const lines = (note: Note) => note.blocks.flatMap((b) => b.text.split("\n").map((l) => l.trim())).filter((l) => l && !isSectionTag(l));

export const noteTitle = (note: Note) => note.title.trim() || lines(note)[0]?.slice(0, 80) || "New note";

export function notePreview(note: Note) {
  const all = lines(note);
  return (note.title.trim() ? all : all.slice(1)).slice(0, 4).join(" ").slice(0, 160);
}

export const hasKind = (note: Note, kind: NoteKind) => note.blocks.some((b) => b.kind === kind && b.text.trim());
export const firstOf = (note: Note, kind: NoteKind) => note.blocks.find((b) => b.kind === kind && b.text.trim())?.text.trim() ?? "";

export function matches(note: Note, query: string) {
  const q = query.trim().toLowerCase();
  return !q || note.title.toLowerCase().includes(q) || note.blocks.some((b) => b.text.toLowerCase().includes(q) || b.label.toLowerCase().includes(q));
}

const labelOf = (block: NoteBlock) => block.label.trim() || (block.kind === "text" ? "" : kinds[block.kind].name);

export function noteAsText(note: Note) {
  const parts = note.blocks.filter((b) => b.text.trim()).map((b) => [labelOf(b), b.text.trim()].filter(Boolean).join("\n"));
  return [note.title.trim(), ...parts].filter(Boolean).join("\n\n");
}

export function noteFrom({ title, lyrics, style }: { title: string; lyrics: string; style: string }): NewNote {
  const words = lyrics.trim();
  const blocks: NoteBlock[] = [];
  if (style.trim()) blocks.push(newBlock("style", style.trim().slice(0, noteLimits.text)));
  if (words && words !== "[Instrumental]") blocks.push(newBlock("lyrics", words.slice(0, noteLimits.text)));
  return { title: title.trim().slice(0, noteLimits.title), blocks };
}
