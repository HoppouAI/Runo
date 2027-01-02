import { useEffect } from "react";
import { create } from "zustand";
import type { StudioLive, StudioLiveNote, StudioMouse, StudioTakePart } from "@runo/shared";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { peakStep } from "../engine/peaks";
import { player } from "../engine/player";
import { useInput } from "../engine/recorder";
import { useStudio } from "../studio-store";
import { hearKeys, watchKeys, watchNotes } from "./live-notes";
import { clientId, useHere } from "./use-people";
import { hearWriting, watchWriting } from "./writing";

const mouseMs = 80;
const takeMs = 200;
const lostMs = 6000;
const grouped = 8;
const mostSent = 400;

export type OthersTake = Omit<StudioTakePart, "from" | "peaks" | "notes"> & { clientId: string; levels: number[]; notes: StudioLiveNote[]; before: string[]; had: number; at: number };

export const useMice = create<{ mice: Record<string, StudioMouse> }>(() => ({ mice: {} }));
export const useTakes = create<{ takes: OthersTake[] }>(() => ({ takes: [] }));

export const soundsOn = (trackId: string) => useStudio.getState().doc.tracks.find((t) => t.id === trackId)?.regions.flatMap((r) => r.assetId ?? []) ?? [];
const notesOn = (trackId: string) => useStudio.getState().doc.tracks.find((t) => t.id === trackId)?.regions.reduce((sum, r) => sum + r.notes.length, 0) ?? 0;

export function takeLanded({ done, trackId, beats, notes, had, before }: OthersTake) {
  if (!done) return false;
  return beats === undefined ? soundsOn(trackId).some((id) => !before.includes(id)) : notes.length === 0 || notesOn(trackId) > had;
}

function noteMouse(from: string, mouse: StudioMouse | null) {
  const { [from]: _, ...mice } = useMice.getState().mice;
  useMice.setState({ mice: mouse ? { ...mice, [from]: mouse } : mice });
}

function noteTake(from: string, { from: first, peaks, notes: fresh, ...part }: StudioTakePart) {
  const { takes } = useTakes.getState();
  const old = takes.find((t) => t.clientId === from && t.id === part.id);
  if (!old && part.done) return;
  const before = takes.find((t) => t.clientId === from && t.trackId === part.trackId)?.before ?? soundsOn(part.trackId);
  const had = old?.had ?? notesOn(part.trackId);
  const notes = fresh ? [...(old?.notes.slice(0, first) ?? []), ...fresh] : (old?.notes ?? []);
  const levels = old?.levels ?? [];
  while (!fresh && !part.done && levels.length < first) levels.push(0);
  peaks.forEach((level, i) => (levels[first + i] = level));
  useTakes.setState({ takes: [...takes.filter((t) => t.clientId !== from), { ...part, clientId: from, levels, notes, before, had, at: performance.now() }] });
}

export function spotSize(el: HTMLElement) {
  const box = el.getBoundingClientRect();
  const lead = Number(el.dataset.lead ?? 0);
  return { left: box.left + lead, top: box.top, wide: el.dataset.beats === undefined ? Math.max(1, box.width - lead) : useStudio.getState().pxPerBeat, tall: Math.max(1, box.height) };
}

function mouseAt(point: { x: number; y: number }): StudioMouse | null {
  const el = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-spot]");
  if (!el) return null;
  const { left, top, wide, tall } = spotSize(el);
  const near = (n: number) => Math.round(n * 10_000) / 10_000;
  return { spot: el.dataset.spot ?? "", x: near((point.x - left) / wide), y: near((point.y - top) / tall) };
}

function watchTake(send: (take: StudioTakePart) => void) {
  let now: { id: string; trackId: string; start: number; first: number; sent: number; beat: number } | null = null;
  let seen = new Set<string>();
  const step = () => (grouped * peakStep) / (player.ctx?.sampleRate ?? 48000);
  const part = (peaks: number[], done: boolean): StudioTakePart | null => now && { id: now.id, trackId: now.trackId, start: now.start, step: step(), from: now.sent, peaks, done };
  return () => {
    const { live } = useInput.getState();
    const { trackId, recording } = useStudio.getState();
    const others = new Set(useHere.getState().here.map((h) => h.clientId));
    if (!live || !recording) {
      const last = part([], true);
      now = null;
      if (last) send(last);
      return;
    }
    const beat = player.position();
    const first = Math.floor(live.version / grouped);
    if (!now) now = { id: crypto.randomUUID(), trackId: trackId ?? "", start: live.start, first: 0, sent: 0, beat };
    else if (beat < now.beat - 0.5) now = { ...now, id: crypto.randomUUID(), start: useStudio.getState().doc.cycle.start, first, sent: 0 };
    now.beat = beat;
    if ([...others].some((id) => !seen.has(id))) now.sent = 0;
    seen = others;
    const peaks: number[] = [];
    for (let i = now.first + now.sent; i < first && peaks.length < mostSent; i++) {
      let top = 0;
      for (let k = i * grouped; k < (i + 1) * grouped; k++) top = Math.max(top, live.peaks.max[k] ?? 0, -(live.peaks.min[k] ?? 0));
      peaks.push(Math.min(100, Math.round(top * 100)));
    }
    const next = part(peaks, false);
    now.sent += peaks.length;
    if (next) send(next);
  };
}

export function useLive(id: string) {
  const together = useHere((s) => s.here.length > 0);
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type !== "studioLive" || event.projectId !== id || event.clientId === clientId) return;
        if (event.mouse !== undefined) noteMouse(event.clientId, event.mouse);
        if (event.take) noteTake(event.clientId, event.take);
        if (event.keys) hearKeys(event.clientId, event.keys);
        if (event.writing !== undefined) hearWriting(event.clientId, event.writing);
      }),
    [id],
  );
  useEffect(() => {
    if (!together) return;
    let point: { x: number; y: number } | null = null;
    let moved = false;
    let shown = "null";
    const takes: StudioTakePart[] = [];
    let busy = false;
    let sentAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (busy) return;
      const mouse = moved ? point && mouseAt(point) : undefined;
      const fresh = mouse !== undefined && JSON.stringify(mouse) !== shown;
      moved = false;
      const writing = writer.next();
      const keys = keyboard.next();
      if (!fresh && takes.length === 0 && writing === undefined && !keys) return;
      busy = true;
      sentAt = performance.now();
      if (fresh) shown = JSON.stringify(mouse);
      const body: StudioLive = { clientId, mouse: fresh ? mouse : undefined, take: takes.shift(), keys, writing };
      void api.post(`/studio/projects/${id}/live`, body).catch(() => undefined).finally(() => {
        busy = false;
        if (moved || takes.length > 0 || writer.waiting() || keyboard.waiting()) soon();
      });
    };
    const soon = () => (timer ??= setTimeout(flush, Math.max(0, mouseMs - (performance.now() - sentAt))));
    const writer = watchWriting(soon);
    const keyboard = watchKeys(soon);
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      point = { x: e.clientX, y: e.clientY };
      moved = true;
      soon();
    };
    const scrolled = () => {
      if (!point) return;
      moved = true;
      soon();
    };
    const out = () => {
      point = null;
      moved = true;
      soon();
    };
    const queue = (part: StudioTakePart) => {
      takes.push(part);
      soon();
    };
    const watches = [watchTake(queue), watchNotes(queue)];
    const ticking = setInterval(() => {
      if (takes.length === 0) for (const look of watches) look();
      const now = performance.now();
      const { takes: theirs } = useTakes.getState();
      const kept = theirs.filter((t) => now - t.at < lostMs);
      if (kept.length !== theirs.length) useTakes.setState({ takes: kept });
    }, takeMs);
    window.addEventListener("pointermove", move, { capture: true, passive: true });
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    window.addEventListener("blur", out);
    return () => {
      clearInterval(ticking);
      writer.stop();
      keyboard.stop();
      if (timer) clearTimeout(timer);
      window.removeEventListener("pointermove", move, { capture: true });
      window.removeEventListener("scroll", scrolled, { capture: true });
      document.documentElement.removeEventListener("pointerleave", out);
      window.removeEventListener("blur", out);
      useMice.setState({ mice: {} });
      useTakes.setState({ takes: [] });
    };
  }, [id, together]);
}
