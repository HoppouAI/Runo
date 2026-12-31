import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import type { StudioNote, StudioRegion, StudioTrack } from "@runo/shared";
import { say } from "../actions";
import { IconButton } from "../controls";
import { drumRows } from "../engine/drums";
import { isKit, kitPieceName } from "../engine/kit-notes";
import { player } from "../engine/player";
import { padPitch } from "../engine/schedule";
import { dragPointer, useFrame } from "../frames";
import { clamp, gridBeats, newNote, noteName, scaleNotes, snapTo, tint, uid } from "../model";
import { useSelectedRegion, useStudio } from "../studio-store";
import { drawRuler } from "../timeline/ruler";
import { fitCanvas } from "../timeline/view";
import { useBox } from "./audio-editor";
import { NoteTools, type RollView } from "./note-tools";

const keysWidth = 58;
const topHeight = 22;
const black = (p: number) => [1, 3, 6, 8, 10].includes(p % 12);

let remembered: RollView = { tool: "select", grid: "1/16", listen: true, fold: false, scaleOnly: false };

const onKit = (track: StudioTrack) => track.type === "instrument" && isKit(track.instrument);

function rowNames(track: StudioTrack, pitch: number) {
  if (track.type === "drums") return drumRows[drumRows.length - 1 - (pitch - padPitch)]?.label ?? "";
  if (track.type === "sampler" && track.samplerMode === "pads") return track.pads[pitch - padPitch]?.name || `Pad ${pitch - padPitch + 1}`;
  if (onKit(track)) return kitPieceName(track.instrument, pitch);
  return pitch % 12 === 0 ? noteName(pitch) : "";
}

export function PianoRoll({ track }: { track: StudioTrack }) {
  const region = useSelectedRegion();
  if (region?.kind !== "midi") return <div className="flex h-full items-center justify-center px-6 text-center text-sm text-foreground-tertiary">Double click the timeline on this track to make a region, then draw notes here</div>;
  return <Roll key={region.id} track={track} region={region} />;
}

function Roll({ track, region }: { track: StudioTrack; region: StudioRegion }) {
  const [view, setView] = useState(remembered);
  const change = (patch: Partial<RollView>) => setView((v) => (remembered = { ...v, ...patch }));
  const [ref, box] = useBox();
  const [zoom, setZoom] = useState(0);
  const [rowHeight, setRowHeight] = useState(13);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const noteIds = useStudio((s) => s.noteIds);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const key = useStudio((s) => s.doc.key);
  const scaleName = useStudio((s) => s.doc.scale);
  const grid = useRef<HTMLCanvasElement>(null);
  const keys = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const picked = useMemo(() => new Set(noteIds), [noteIds]);
  const span = region.loop || region.length;
  const width = Math.max(1, box.width - keysWidth);
  const px = zoom || clamp(width / Math.min(span, 16), 24, 200);
  const step = gridBeats(view.grid, 4, 40);

  const rows = useMemo(() => {
    const drums = track.type === "drums" || (track.type === "sampler" && track.samplerMode === "pads");
    const all = drums ? Array.from({ length: track.type === "drums" ? 8 : 16 }, (_, i) => padPitch + i) : Array.from({ length: 97 }, (_, i) => 15 + i);
    const used = new Set(region.notes.map((n) => n.pitch));
    const inKey = scaleNotes(key ?? 0, scaleName);
    const kept = view.fold && used.size > 0 ? all.filter((p) => used.has(p)) : view.scaleOnly && !drums ? all.filter((p) => inKey.has(p % 12) || used.has(p)) : all;
    return kept.reverse();
  }, [track.type, track.samplerMode, region.notes, view.fold, view.scaleOnly, key, scaleName]);
  const rowOf = useMemo(() => new Map(rows.map((p, i) => [p, i])), [rows]);
  const innerWidth = (region.offset + span + beatsPerBar) * px;
  const innerHeight = rows.length * rowHeight;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !box.height) return;
    const pitches = region.notes.map((n) => n.pitch).sort((a, b) => a - b);
    const [low = 60, high = 60] = [pitches[Math.floor(pitches.length * 0.02)], pitches[Math.floor(pitches.length * 0.98)]];
    const middle = pitches.length > 0 ? (low + high) / 2 : onKit(track) ? 44 : 60;
    const row = rows.findIndex((p) => p <= middle);
    el.scrollTop = Math.max(0, row * rowHeight - (box.height - topHeight) / 2);
    el.scrollLeft = Math.max(0, region.offset * px - 8);
  }, [ref, box.height > 0, view.fold, view.scaleOnly]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setScroll({ x: el.scrollLeft, y: el.scrollTop });
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.altKey) return;
      e.preventDefault();
      if (e.altKey) return setRowHeight((h) => clamp(h * Math.exp(-e.deltaY * 0.002), 7, 30));
      const x = e.clientX - el.getBoundingClientRect().left - keysWidth;
      const next = clamp(px * Math.exp(-e.deltaY * 0.002), 8, 500);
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
  }, [ref, px]);

  useEffect(() => {
    if (!grid.current || !keys.current || !box.width) return;
    const height = box.height;
    const g = fitCanvas(grid.current, width, height);
    const k = fitCanvas(keys.current, keysWidth, height);
    if (!g || !k) return;
    const y0 = topHeight - scroll.y;
    const inKey = key === null ? null : scaleNotes(key, scaleName);
    for (let i = Math.max(0, Math.floor(scroll.y / rowHeight)); i < rows.length && y0 + i * rowHeight < height; i++) {
      const pitch = rows[i] as number;
      const y = y0 + i * rowHeight;
      g.fillStyle = black(pitch) ? "#141316" : inKey && !inKey.has(pitch % 12) ? "#19181b" : "#201e22";
      g.fillRect(0, y, width, rowHeight - 0.5);
      if (pitch % 12 === 0) {
        g.fillStyle = "rgba(255,248,235,0.16)";
        g.fillRect(0, y + rowHeight - 1, width, 1);
      }
      const kit = onKit(track);
      const dark = black(pitch) && !kit;
      k.fillStyle = dark ? "#242226" : "#e1dcd4";
      k.fillRect(0, y, dark ? keysWidth * 0.62 : keysWidth - 1, rowHeight - 0.5);
      const name = rowNames(track, pitch);
      if (!name || rowHeight < 8) continue;
      k.fillStyle = dark ? "#f3efe6" : "#37353a";
      k.font = "600 10px 'Hanken Grotesk Variable', sans-serif";
      k.textBaseline = "middle";
      k.fillText(name, pitch % 12 === 0 && track.type === "instrument" && !kit ? keysWidth - 24 : 4, y + rowHeight / 2, keysWidth - 6);
    }
    for (let beat = Math.floor(scroll.x / px / step) * step; beat * px < scroll.x + width; beat += step) {
      if (step * px < 5) break;
      const strong = Math.abs(beat / beatsPerBar - Math.round(beat / beatsPerBar)) < 1e-6;
      const whole = Math.abs(beat - Math.round(beat)) < 1e-6;
      g.fillStyle = `rgba(255,248,235,${strong ? 0.22 : whole ? 0.1 : 0.045})`;
      g.fillRect(Math.round(beat * px - scroll.x), topHeight, 1, height);
    }
    const ink = tint(track.color, 0.06);
    for (const n of region.notes) {
      const row = rowOf.get(n.pitch);
      const x = n.start * px - scroll.x;
      if (row === undefined || x > width || x + n.length * px < 0) continue;
      const y = y0 + row * rowHeight;
      const w = Math.max(3, n.length * px - 1);
      g.globalAlpha = 0.4 + n.velocity * 0.6;
      g.fillStyle = ink;
      g.beginPath();
      g.roundRect(x, y + 0.5, w, rowHeight - 1.5, 2.5);
      g.fill();
      g.globalAlpha = 1;
      if (view.tool === "velocity") {
        g.fillStyle = "#121114";
        g.fillRect(x + 2, y + rowHeight / 2 - 1, Math.max(0, (w - 4) * n.velocity), 2);
      }
      if (!picked.has(n.id)) continue;
      g.strokeStyle = "#f3efe6";
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.fillStyle = "rgba(11,10,12,0.6)";
    const start = region.offset * px - scroll.x;
    const end = (region.offset + span) * px - scroll.x;
    if (start > 0) g.fillRect(0, topHeight, start, height);
    if (end < width) g.fillRect(end, topHeight, width - end, height);
    g.fillStyle = "#1b1a1d";
    g.fillRect(0, 0, width, topHeight);
    drawRuler(g, scroll.x + (region.start - region.offset) * px, width, topHeight, px, beatsPerBar);
    k.fillStyle = "#1b1a1d";
    k.fillRect(0, 0, keysWidth, topHeight);
  }, [box, scroll, rows, rowOf, region, picked, px, rowHeight, step, view.tool, track, beatsPerBar, key, scaleName, span, width]);

  useFrame(() => {
    if (!head.current) return;
    const at = player.position() - region.start;
    const inside = at >= 0 && at <= region.length;
    const x = (region.offset + (region.loop ? at % region.loop : at)) * px - scroll.x;
    head.current.style.opacity = inside && x >= 0 && x <= width ? "1" : "0";
    head.current.style.transform = `translateX(${keysWidth + x}px)`;
  });

  const save = (fn: (notes: StudioNote[]) => StudioNote[], merge: string) =>
    useStudio.getState().editRegion(region.id, (r) => {
      const notes = fn(r.notes);
      const last = Math.max(0, ...notes.map((n) => n.start + n.length));
      const grow = !r.loop && last > r.offset + r.length + 0.001 ? Math.ceil((last - r.offset) / beatsPerBar - 0.001) * beatsPerBar : r.length;
      return { ...r, notes, length: grow };
    }, merge);
  const listen = (pitch: number, velocity = 0.8) => view.listen && !player.playing && void player.tap(track.id, pitch, velocity, 0.3).catch(say);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (e.button !== 0 || !el) return;
    const bounds = el.getBoundingClientRect();
    const place = (cx: number, cy: number) => ({ beat: Math.max(0, (cx - bounds.left - keysWidth + el.scrollLeft) / px), row: Math.floor((cy - bounds.top - topHeight + el.scrollTop) / rowHeight), x: cx - bounds.left, y: cy - bounds.top });
    const at = place(e.clientX, e.clientY);
    if (at.x > el.clientWidth || at.y > el.clientHeight) return;
    e.preventDefault();
    if (at.y < topHeight) return player.seek(Math.max(0, region.start + at.beat - region.offset));
    const pitch = rows[at.row];
    if (pitch === undefined) return;
    if (at.x < keysWidth) {
      void player.noteOn(track.id, pitch, 0.8).catch(say);
      window.addEventListener("pointerup", () => player.noteOff(track.id, pitch), { once: true });
      return;
    }
    const { set } = useStudio.getState();
    const merge = `!notes${uid()}`;
    const free = e.ctrlKey || e.metaKey;
    const snap = (beat: number, off: boolean) => (off ? beat : snapTo(beat, step));
    const hit = [...region.notes].reverse().find((n) => n.pitch === pitch && at.beat >= n.start && at.beat < n.start + Math.max(n.length, 4 / px));
    if (!hit) {
      if (view.tool === "draw" || (view.tool === "select" && free)) {
        const note = newNote(pitch, free ? at.beat : Math.floor(at.beat / step) * step, step);
        save((notes) => [...notes, note], merge);
        set({ noteIds: [note.id] });
        listen(pitch);
        dragPointer(e, (dx, _dy, event) => save((notes) => notes.map((n) => (n.id === note.id ? { ...n, length: Math.max(step / 2, snap(step + dx / px, event.ctrlKey)) } : n)), merge));
        return;
      }
      const before = e.shiftKey ? noteIds : [];
      if (!e.shiftKey) set({ noteIds: [] });
      const y0 = at.y + el.scrollTop;
      const x0 = at.x + el.scrollLeft;
      dragPointer(
        e,
        (_dx, _dy, event) => {
          const now = place(event.clientX, event.clientY);
          const x1 = Math.max(keysWidth, now.x) + el.scrollLeft;
          const y1 = now.y + el.scrollTop;
          setMarquee({ x: Math.min(x0, x1) - el.scrollLeft, y: Math.min(y0, y1) - el.scrollTop, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
          const [b0, b1] = [Math.min(at.beat, now.beat), Math.max(at.beat, now.beat)];
          const [r0, r1] = [Math.min(at.row, now.row), Math.max(at.row, now.row)];
          const found = region.notes.filter((n) => n.start < b1 && n.start + n.length > b0 && (rowOf.get(n.pitch) ?? -1) >= r0 && (rowOf.get(n.pitch) ?? -1) <= r1).map((n) => n.id);
          set({ noteIds: [...new Set([...before, ...found])] });
        },
        () => setMarquee(null),
      );
      return;
    }
    const chosen = picked.has(hit.id) ? noteIds : e.shiftKey ? [...noteIds, hit.id] : [hit.id];
    if (e.shiftKey && picked.has(hit.id)) return set({ noteIds: noteIds.filter((n) => n !== hit.id) });
    set({ noteIds: chosen });
    const group = new Set(chosen);
    const original = region.notes;
    if (view.tool === "velocity") {
      dragPointer(e, (_dx, dy) => save(() => original.map((n) => (group.has(n.id) ? { ...n, velocity: clamp(n.velocity - dy / 120, 0.05, 1) } : n)), merge), () => listen(hit.pitch, hit.velocity));
      return;
    }
    listen(hit.pitch, hit.velocity);
    if ((hit.start + hit.length - at.beat) * px < Math.min(8, hit.length * px * 0.35)) {
      dragPointer(e, (dx, _dy, event) => {
        const by = snap(hit.start + hit.length + dx / px, event.ctrlKey) - hit.start - hit.length;
        save(() => original.map((n) => (group.has(n.id) ? { ...n, length: Math.max(0.03, n.length + by) } : n)), merge);
      });
      return;
    }
    let heard = hit.pitch;
    let copied = false;
    const copyIds = new Map(chosen.map((id) => [id, uid()]));
    dragPointer(e, (dx, dy, event) => {
      if (event.altKey) copied = true;
      const by = snap(hit.start + dx / px, event.ctrlKey) - hit.start;
      const shift = Math.max(by, -Math.min(...original.filter((n) => group.has(n.id)).map((n) => n.start)));
      const jump = Math.round(dy / rowHeight);
      const moved = original.filter((n) => group.has(n.id)).map((n) => ({ ...n, start: n.start + shift, pitch: rows[clamp((rowOf.get(n.pitch) ?? 0) + jump, 0, rows.length - 1)] ?? n.pitch }));
      const rest = original.filter((n) => !group.has(n.id));
      const stay = copied ? original.filter((n) => group.has(n.id)).map((n) => ({ ...n, id: copyIds.get(n.id) ?? n.id })) : [];
      save(() => [...rest, ...stay, ...moved], merge);
      const pitchNow = moved.find((n) => n.id === hit.id)?.pitch ?? heard;
      if (pitchNow !== heard) listen(pitchNow, hit.velocity);
      heard = pitchNow;
    });
  };

  const double = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el || view.tool !== "select") return;
    const bounds = el.getBoundingClientRect();
    const beat = (e.clientX - bounds.left - keysWidth + el.scrollLeft) / px;
    const pitch = rows[Math.floor((e.clientY - bounds.top - topHeight + el.scrollTop) / rowHeight)];
    if (pitch === undefined || beat < 0 || e.clientY - bounds.top < topHeight || e.clientX - bounds.left < keysWidth) return;
    const hit = region.notes.find((n) => n.pitch === pitch && beat >= n.start && beat < n.start + n.length);
    if (hit) return save((notes) => notes.filter((n) => n.id !== hit.id), "");
    const note = newNote(pitch, Math.floor(beat / step) * step, step);
    save((notes) => [...notes, note], "");
    useStudio.getState().set({ noteIds: [note.id] });
    listen(pitch);
  };

  return (
    <div className="flex h-full min-w-0 gap-4 p-4 max-md:flex-col max-md:overflow-y-auto max-md:p-3">
      <NoteTools region={region} view={view} change={change} />
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-xl bg-background-base max-md:order-first max-md:h-76 max-md:flex-none">
        <div className="pointer-events-none absolute inset-0">
          <canvas ref={keys} className="absolute top-0 left-0" />
          <canvas ref={grid} className="absolute top-0" style={{ left: keysWidth }} />
          <div ref={head} className="absolute top-0 bottom-0 left-0 w-px bg-foreground-primary" />
          {marquee && <div className="absolute rounded-sm border border-accent-brand bg-accent-brand/15" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
        </div>
        <div ref={ref} data-mouse-view aria-label="Note editor" onPointerDown={down} onDoubleClick={double} className={view.tool === "draw" ? "size-full cursor-crosshair overflow-auto" : "size-full overflow-auto"}>
          <div data-spot={`notes ${region.id}`} data-lead={keysWidth} style={{ width: keysWidth + innerWidth, height: topHeight + innerHeight }} />
        </div>
        <div className="absolute top-0 right-0 flex rounded-bl-lg bg-background-tertiary">
          <IconButton label="Zoom out" className="h-6" onClick={() => setZoom(clamp(px / 1.4, 8, 500))}>
            <ZoomOut size={13} />
          </IconButton>
          <IconButton label="Zoom in" className="h-6" onClick={() => setZoom(clamp(px * 1.4, 8, 500))}>
            <ZoomIn size={13} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
