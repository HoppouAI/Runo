import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import type { StudioRegion, StudioSungNote, StudioTrack } from "@runo/shared";
import { ContextMenu, ContextMenuPopup } from "@/components/ui/menu";
import { IconButton } from "../controls";
import { loadReading, useAssets, voiceReading } from "../engine/assets";
import { player } from "../engine/player";
import { endOf, lengthOf, placeOf } from "../engine/voice-time";
import { dragScroll, useFrame } from "../frames";
import { clamp, gridBeats, scaleNotes, secondsPerBeat, tint } from "../model";
import { useStudio } from "../studio-store";
import { hearNote, highest, inRegion, lowest, moveAll, moveRoom, snappedMove, splitNote, sungNotes, sungTime, type EditorLook } from "../sung-edits";
import { regionBounds, shiftNotes, sizeNote, sizeRoom, snapSeconds, timeRoom, type Side } from "../sung-time";
import { drawRuler } from "../timeline/ruler";
import { fitCanvas } from "../timeline/view";
import { useBox } from "./audio-editor";
import { drawName, drawNotes, drawRows, keysWidth, pitchAt, rowY, topHeight, type SungView } from "./sung-draw";
import { sungMenu } from "./sung-menu";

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
  const [held, setHeld] = useState<{ id: string; text: string } | null>(null);
  const [menuAt, setMenuAt] = useState({ id: "", beat: 0 });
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
    if (!el || !box.height || shown.length === 0) return;
    const picked = shown.filter((n) => noteIds.includes(n.id));
    const lines = (picked.length > 0 ? picked : shown).map((n) => (highest + 0.5 - n.pitch - n.shift - region.semitones) * row).sort((a, b) => a - b);
    const room = el.clientHeight - topHeight;
    const [first, last, middle] = [(lines[0] as number) - row, (lines[lines.length - 1] as number) + row, lines[lines.length >> 1] as number];
    if (last - first > room) {
      if (middle < el.scrollTop || middle > el.scrollTop + room) el.scrollTop = middle - room / 2;
    } else el.scrollTop = clamp(el.scrollTop, last - room, first);
    if (picked.length === 0) return;
    const sides = picked.flatMap((n) => [time.beatOf(placeOf(n)) * px, time.beatOf(endOf(n)) * px]);
    const [left, right] = [Math.min(...sides) - 12, Math.max(...sides) + 12];
    if (right - left < width) el.scrollLeft = clamp(el.scrollLeft, right - width, left);
    else if (right < el.scrollLeft || left > el.scrollLeft + width) el.scrollLeft = left;
  }, [region.sung, region.semitones]);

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
    const fine = gridBeats(look.grid, 4, 40);
    const between = look.snap && fine * px >= 9 ? fine : 1;
    const whole = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;
    for (let i = Math.ceil((region.start + scroll.x / px) / between - 1e-6); (i * between - region.start) * px < scroll.x + width && px > 5; i++) {
      const beat = i * between;
      g.fillStyle = `rgba(255,248,235,${whole(beat / beatsPerBar) ? 0.2 : whole(beat) ? 0.09 : 0.035})`;
      g.fillRect(Math.round((beat - region.start) * px - scroll.x), topHeight, 1, box.height);
    }
    if (reading) drawNotes(g, view, reading, { notes: shown, picked: new Set(noteIds), ink: tint(track.color, 0.1), loudest });
    const named = held && shown.find((n) => n.id === held.id);
    if (named) drawName(g, view, named, held.text);
    const end = span * px - scroll.x;
    g.fillStyle = "#0f0e11";
    if (end < width) g.fillRect(end, topHeight, width - end, box.height);
    g.fillStyle = "#1b1a1d";
    g.fillRect(0, 0, width, topHeight);
    drawRuler(g, scroll.x + region.start * px, width, topHeight, px, beatsPerBar);
    k.fillStyle = "#1b1a1d";
    k.fillRect(0, 0, keysWidth, topHeight);
  }, [box, width, scroll, row, px, region, reading, shown, held, noteIds, key, scale, track.color, beatsPerBar, span, loudest, time, look.grid, look.snap]);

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
      const [a, b] = [xOf(placeOf(n)), xOf(endOf(n))];
      const away = Math.abs(rowY(view, n.pitch + n.shift + region.semitones) - y);
      if (x < Math.min(a, b) || x > Math.max(a, b) || away > far) continue;
      best = n;
      far = away;
    }
    return best;
  };
  const sideAt = (n: StudioSungNote, x: number): Side | null => {
    const [a, b] = [xOf(placeOf(n)), xOf(endOf(n))];
    const grip = Math.min(7, Math.abs(b - a) / 4);
    return Math.abs(b - a) < 12 ? null : Math.abs(x - a) < grip ? "start" : Math.abs(x - b) < grip ? "end" : null;
  };

  const pick = (e: PointerEvent, el: HTMLElement, x: number, y: number) => {
    const before = e.shiftKey ? noteIds : [];
    const { set } = useStudio.getState();
    if (!e.shiftKey) set({ noteIds: [] });
    const [x0, y0] = [x + el.scrollLeft, y + el.scrollTop];
    dragScroll(
      e,
      el,
      { left: keysWidth, top: topHeight, sideways: true, upright: true },
      (event) => {
        const to = place(event, el);
        const [x1, y1] = [to.x + el.scrollLeft, to.y + el.scrollTop];
        const area = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
        setMarquee({ ...area, x: area.x - el.scrollLeft, y: area.y - el.scrollTop });
        const hits = shown.filter((n) => {
          const [a, b] = [time.beatOf(placeOf(n)) * px, time.beatOf(endOf(n)) * px];
          const at = rowY({ row, top: 0 }, n.pitch + n.shift + region.semitones);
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
    const from = hit.pitch + hit.shift + region.semitones;
    const grab = from - pitchAt({ row, top: el.scrollTop }, y);
    const room = moveRoom(notes.filter((n) => group.has(n.id)), region.semitones);
    const edge = { left: keysWidth, top: topHeight, sideways: false, upright: true };
    const side = sideAt(hit, x);
    const bounds = regionBounds(region, time);
    const x0 = x + el.scrollLeft;
    const snap = snapSeconds(region, time, look.grid);
    let way: "pitch" | "time" | Side | null = side;
    let next: StudioSungNote[] | null = null;
    const inTime = (delta: number, free: boolean) => {
      if (way !== "time" && way !== "start" && way !== "end") return;
      const front = way === "end" || (way === "time" && region.reversed) ? endOf(hit) : placeOf(hit);
      const by = clamp((free ? front + delta : snap(front + delta)) - front, ...(way === "time" ? timeRoom(notes, group, bounds) : sizeRoom(notes, hit.id, way, bounds)));
      next = way === "time" ? shiftNotes(notes, group, by) : sizeNote(notes, hit.id, way, by);
      const ms = Math.round((by * 1000) / region.rate) * (region.reversed ? -1 : 1);
      setHeld({ id: hit.id, text: way === "time" ? `${ms > 0 ? "+" : ""}${ms} ms` : `${(((lengthOf(hit) + (way === "end" ? by : -by)) / region.rate) * 1000).toFixed(0)} ms long` });
    };
    dragScroll(
      e,
      el,
      edge,
      (event) => {
        const at = place(event, el);
        const free = !look.snap || event.ctrlKey || event.altKey;
        const [across, along] = [Math.abs(at.x + el.scrollLeft - x0), Math.abs(at.y - y)];
        if (!way && Math.max(across, along) < 6) return;
        way ??= across > along ? "time" : "pitch";
        edge.sideways = way !== "pitch";
        edge.upright = way === "pitch";
        if (way === "pitch") {
          const wanted = pitchAt({ row, top: el.scrollTop }, at.y) + grab;
          next = moveAll(notes, group, free ? clamp(wanted - from, ...room) : snappedMove(from, wanted, room, doc));
          setHeld({ id: hit.id, text: "" });
        } else inTime(time.secondsOf((at.x + el.scrollLeft) / px) - time.secondsOf(x0 / px), free);
        setDraft(next);
      },
      () => {
        if (next) editRegion(region.id, { sung: next });
        setDraft(null);
        setHeld(null);
        if (look.listen) void hearNote(region.id, hit.id);
      },
    );
  };

  const hover = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.buttons) return;
    const { x, y } = place(e, el);
    const hit = x > 0 && y > topHeight ? under(x, y) : null;
    el.style.cursor = !hit ? "" : sideAt(hit, x) ? "ew-resize" : "move";
  };

  const menu = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const { x, y } = place(e, el);
    const hit = x > 0 && y > topHeight ? under(x, y) : null;
    if (hit && !noteIds.includes(hit.id)) useStudio.getState().set({ noteIds: [hit.id] });
    setMenuAt({ id: hit?.id ?? "", beat: clamp((x + scroll.x) / px, 0, span) });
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
      <ContextMenu.Root>
        <ContextMenu.Trigger render={<div ref={ref} aria-label="Sung notes" onPointerDown={down} onPointerMove={hover} onDoubleClick={double} onContextMenu={menu} className="size-full overflow-auto overscroll-contain" />}>
          <div style={{ width: keysWidth + span * px, height: topHeight + (highest - lowest + 1) * row }} />
        </ContextMenu.Trigger>
        <ContextMenuPopup items={sungMenu(track, region, menuAt)} />
      </ContextMenu.Root>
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
