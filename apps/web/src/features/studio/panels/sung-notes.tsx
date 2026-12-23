import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import type { StudioRegion, StudioSungNote, StudioTrack } from "@runo/shared";
import { IconButton } from "../controls";
import { loadReading, useAssets, voiceReading } from "../engine/assets";
import { player } from "../engine/player";
import { dragPointer, useFrame } from "../frames";
import { clamp, scaleNotes, secondsPerBeat, tint } from "../model";
import { useStudio } from "../studio-store";
import { hearNote, inRegion, moved, nearestNote, splitNote, sungNotes, sungTime, type EditorLook } from "../sung-edits";
import { drawRuler } from "../timeline/ruler";
import { fitCanvas } from "../timeline/view";
import { useBox } from "./audio-editor";
import { drawNotes, drawRows, highest, keysWidth, lowest, rowY, topHeight, type SungView } from "./sung-draw";

export function SungNotes({ track, region, look }: { track: StudioTrack; region: StudioRegion; look: EditorLook }) {
  const version = useAssets((s) => s.version);
  const bpm = useStudio((s) => s.doc.bpm);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const noteIds = useStudio((s) => s.noteIds);
  const [ref, box] = useBox();
  const grid = useRef<HTMLCanvasElement>(null);
  const keys = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(0);
  const [row, setRow] = useState(17);
  const [draft, setDraft] = useState<StudioSungNote[] | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [error, setError] = useState("");
  const { assetId } = region;
  const reading = assetId ? voiceReading(assetId) : null;
  const spb = secondsPerBeat(bpm);
  const span = region.loop || region.length;
  const width = Math.max(1, box.width - keysWidth);
  const px = zoom || clamp(width / span, 1, 300);
  const time = useMemo(() => sungTime(region, spb), [region, spb, version]);
  const notes = draft ?? sungNotes(region);
  const shown = useMemo(() => notes?.filter((n) => inRegion(region, n, time)) ?? [], [notes, region, time]);
  const loudest = useMemo(() => Math.max(0.01, reading?.level.reduce((m, x) => Math.max(m, x), 0) ?? 0), [reading]);
  const ready = !!reading;

  useEffect(() => {
    setError("");
    if (assetId) loadReading(assetId).catch((err: unknown) => setError(err instanceof Error ? err.message : "The notes could not be read"));
  }, [assetId]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !box.height || shown.length === 0) return;
    const pitches = shown.map((n) => n.pitch + n.shift + region.semitones).sort((a, b) => a - b);
    const middle = pitches[pitches.length >> 1] as number;
    el.scrollTop = Math.max(0, (highest + 0.5 - middle) * row - (box.height - topHeight) / 2);
  }, [ref, box.height > 0, ready, region.id]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setScroll({ x: el.scrollLeft, y: el.scrollTop });
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.altKey) return;
      e.preventDefault();
      const bounds = el.getBoundingClientRect();
      if (e.altKey) {
        const y = e.clientY - bounds.top - topHeight;
        const next = clamp(row * Math.exp(-e.deltaY * 0.002), 7, 48);
        const line = (el.scrollTop + y) / row;
        setRow(next);
        requestAnimationFrame(() => (el.scrollTop = line * next - y));
        return;
      }
      const x = e.clientX - bounds.left - keysWidth;
      const next = clamp(px * Math.exp(-e.deltaY * 0.002), Math.min(8, width / span), 1200);
      const beat = (el.scrollLeft + x) / px;
      setZoom(next);
      requestAnimationFrame(() => (el.scrollLeft = beat * next - x));
    };
    el.addEventListener("scroll", read, { passive: true });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("scroll", read);
      el.removeEventListener("wheel", wheel);
    };
  }, [ref, px, row, width, span]);

  const xOf = (seconds: number) => time.beatOf(seconds) * px - scroll.x;

  useEffect(() => {
    if (!grid.current || !keys.current || !box.width) return;
    const g = fitCanvas(grid.current, width, box.height);
    const k = fitCanvas(keys.current, keysWidth, box.height);
    if (!g || !k) return;
    const view: SungView = { width, height: box.height, row, top: scroll.y, xOf, semitones: region.semitones };
    drawRows(g, k, view, key === null ? null : scaleNotes(key, scale));
    const first = Math.ceil((region.start + scroll.x / px) - 1e-6);
    for (let beat = first; (beat - region.start) * px < scroll.x + width && px > 5; beat++) {
      g.fillStyle = `rgba(255,248,235,${beat % beatsPerBar === 0 ? 0.2 : 0.07})`;
      g.fillRect(Math.round((beat - region.start) * px - scroll.x), topHeight, 1, box.height);
    }
    if (reading) drawNotes(g, view, reading, { notes: shown, picked: new Set(noteIds), ink: tint(track.color, 0.1), loudest });
    const end = span * px - scroll.x;
    g.fillStyle = "#0f0e11";
    if (end < width) g.fillRect(end, topHeight, width - end, box.height);
    g.fillStyle = "#1b1a1d";
    g.fillRect(0, 0, width, topHeight);
    drawRuler(g, scroll.x + region.start * px, width, topHeight, px, beatsPerBar);
    k.fillStyle = "#1b1a1d";
    k.fillRect(0, 0, keysWidth, topHeight);
  }, [box, width, scroll, row, px, region, reading, shown, noteIds, key, scale, track.color, beatsPerBar, span, loudest, time]);

  useFrame(() => {
    if (!head.current) return;
    const at = player.position() - region.start;
    const x = (region.loop ? at % region.loop : at) * px - scroll.x;
    head.current.style.opacity = at >= 0 && at <= region.length && x >= 0 && x <= width ? "1" : "0";
    head.current.style.transform = `translateX(${keysWidth + x}px)`;
  });

  const place = (e: { clientX: number; clientY: number }, el: HTMLElement) => {
    const bounds = el.getBoundingClientRect();
    return { x: e.clientX - bounds.left - keysWidth, y: e.clientY - bounds.top };
  };
  const under = (x: number, y: number) => {
    const view = { row, top: scroll.y };
    let best: StudioSungNote | null = null;
    let far = Math.max(row * 0.9, 9);
    for (const n of shown) {
      const [a, b] = [xOf(n.start), xOf(n.end)];
      const away = Math.abs(rowY(view, n.pitch + n.shift + region.semitones) - y);
      if (x < Math.min(a, b) || x > Math.max(a, b) || away >= far) continue;
      best = n;
      far = away;
    }
    return best;
  };

  const pick = (e: PointerEvent, el: HTMLElement, x: number, y: number) => {
    const before = e.shiftKey ? noteIds : [];
    const { set } = useStudio.getState();
    if (!e.shiftKey) set({ noteIds: [] });
    dragPointer(
      e,
      (_dx, _dy, event) => {
        const to = place(event, el);
        const area = { x: Math.min(x, to.x), y: Math.min(y, to.y), w: Math.abs(to.x - x), h: Math.abs(to.y - y) };
        setMarquee(area);
        const view = { row, top: scroll.y };
        const hits = shown.filter((n) => {
          const [a, b] = [xOf(n.start), xOf(n.end)];
          const at = rowY(view, n.pitch + n.shift + region.semitones);
          return Math.max(a, b) > area.x && Math.min(a, b) < area.x + area.w && at > area.y && at < area.y + area.h;
        });
        set({ noteIds: [...new Set([...before, ...hits.map((n) => n.id)])] });
      },
      () => setMarquee(null),
    );
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (e.button !== 0 || !el) return;
    const { x, y } = place(e, el);
    if (x + keysWidth > el.clientWidth || y > el.clientHeight || x < 0) return;
    e.preventDefault();
    if (y < topHeight) return player.seek(region.start + clamp((x + scroll.x) / px, 0, span));
    const hit = under(x, y);
    if (!hit || !notes) return pick(e, el, x, y);
    const { set, doc, editRegion } = useStudio.getState();
    if (e.shiftKey && noteIds.includes(hit.id)) return set({ noteIds: noteIds.filter((id) => id !== hit.id) });
    const ids = noteIds.includes(hit.id) ? noteIds : e.shiftKey ? [...noteIds, hit.id] : [hit.id];
    set({ noteIds: ids });
    const group = new Set(ids);
    let next: StudioSungNote[] | null = null;
    dragPointer(
      e,
      (_dx, dy, event) => {
        const wanted = hit.pitch + hit.shift + region.semitones - dy / row;
        const free = !look.snap || event.ctrlKey || event.altKey;
        const by = (free ? wanted : nearestNote(wanted, doc)) - hit.pitch - hit.shift - region.semitones;
        next = notes.map((n) => (group.has(n.id) ? moved(n, by) : n));
        setDraft(next);
      },
      () => {
        if (next) editRegion(region.id, { sung: next });
        setDraft(null);
        if (look.listen) void hearNote(region.id, hit.id);
      },
    );
  };

  const double = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const { x, y } = place(e, el);
    const hit = x > 0 && y > topHeight ? under(x, y) : null;
    if (hit) splitNote(region, hit.id, time.secondsOf((x + scroll.x) / px));
  };

  const step = (by: number) => {
    const el = ref.current;
    const next = clamp(px * by, Math.min(8, width / span), 1200);
    const middle = (scroll.x + width / 2) / px;
    setZoom(next);
    if (el) requestAnimationFrame(() => (el.scrollLeft = middle * next - width / 2));
  };

  return (
    <div className="relative size-full overflow-hidden border-l border-border-primary bg-background-base">
      <div className="pointer-events-none absolute inset-0">
        <canvas ref={keys} className="absolute top-0 left-0" />
        <canvas ref={grid} className="absolute top-0" style={{ left: keysWidth }} />
        <div ref={head} className="absolute top-0 bottom-0 left-0 w-px bg-foreground-primary" />
        {marquee && <div className="absolute rounded-sm border border-accent-brand bg-accent-brand/15" style={{ left: marquee.x + keysWidth, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      </div>
      <div ref={ref} aria-label="Sung notes" onPointerDown={down} onDoubleClick={double} className="size-full overflow-auto">
        <div style={{ width: keysWidth + span * px, height: topHeight + (highest - lowest + 1) * row }} />
      </div>
      {(!ready || shown.length === 0) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-foreground-secondary">{error || (ready ? "No sung notes were found in this region" : "Finding the notes")}</div>
      )}
      <div className="absolute top-0 right-0 flex rounded-bl-lg bg-background-tertiary">
        <IconButton label="Zoom out" className="h-6" onClick={() => step(1 / 1.5)}>
          <ZoomOut size={13} />
        </IconButton>
        <IconButton label="Zoom in" className="h-6" onClick={() => step(1.5)}>
          <ZoomIn size={13} />
        </IconButton>
      </div>
    </div>
  );
}
