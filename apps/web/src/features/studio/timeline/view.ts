import { create } from "zustand";
import { maxFolderDepth, type StudioDoc } from "@runo/shared";
import { isMobile } from "@/lib/use-mobile";
import { docLength } from "../model";

const widths = { small: 124, wide: 284 };
export let headWidth = isMobile() ? widths.small : widths.wide;
window.addEventListener("resize", () => (headWidth = isMobile() ? widths.small : widths.wide));
export const loopHeight = 20;
export const rulerHeight = loopHeight + 26;
export const groupHeight = 38;
export const indentOf = (depth: number) => Math.min(depth, maxFolderDepth) * (isMobile() ? 6 : 12);
export const rowHeight = (collapsed: boolean) => (collapsed ? 38 : 86);
const chunk = 256;

export const useView = create<{ left: number; width: number; scroller: HTMLElement | null }>(() => ({ left: 0, width: 1600, scroller: null }));

export function readView(el: HTMLElement) {
  const left = Math.max(0, Math.floor(el.scrollLeft / chunk) * chunk - chunk);
  const width = Math.ceil((el.clientWidth - headWidth) / chunk) * chunk + chunk * 3;
  const old = useView.getState();
  if (old.left !== left || old.width !== width || old.scroller !== el) useView.setState({ left, width, scroller: el });
}

export const timelineBeats = (doc: StudioDoc) => Math.max(docLength(doc) + doc.beatsPerBar * 24, doc.beatsPerBar * 64);

export function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const g = canvas.getContext("2d");
  g?.setTransform(ratio, 0, 0, ratio, 0, 0);
  g?.clearRect(0, 0, width, height);
  return g;
}

export function beatAtPointer(clientX: number, pxPerBeat: number) {
  const { scroller } = useView.getState();
  if (!scroller) return 0;
  const box = scroller.getBoundingClientRect();
  return Math.max(0, (clientX - box.left - headWidth + scroller.scrollLeft) / pxPerBeat);
}

export function labelStep(pxPerBeat: number, beatsPerBar: number) {
  let bars = 1;
  while (bars * beatsPerBar * pxPerBeat < 44) bars *= 2;
  return bars;
}
