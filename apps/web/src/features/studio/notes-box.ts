import type { MergedText } from "@runo/shared";

let box: HTMLTextAreaElement | null = null;
let next: { text: string; start: number; end: number; back: boolean; top: number } | null = null;

export const holdNotesBox = (el: HTMLTextAreaElement | null) => void (box = el);

export const notesBox = () => box;

export const notesCaret = (text: string) => (box && box === document.activeElement && box.value === text ? box.selectionEnd : -1);

export function keepNotesCaret({ text, at }: MergedText) {
  next = box && { text, start: at(box.selectionStart), end: at(box.selectionEnd), back: box.selectionDirection === "backward", top: box.scrollTop };
}

export function settleNotesCaret() {
  if (box && next?.text === box.value) {
    if (box === document.activeElement) box.setSelectionRange(next.start, next.end, next.back ? "backward" : "forward");
    box.scrollTop = next.top;
  }
  next = null;
}
