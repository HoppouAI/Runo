import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import { Activity, FileMusic, FolderInput, FolderPlus, Magnet, Plus, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuPopup, Menu } from "@/components/ui/menu";
import { useIsMobile } from "@/lib/use-mobile";
import { importFiles, importSongs, pickAudio, pickProject, say, showBusy, snapBeat } from "../actions";
import { IconButton } from "../controls";
import { addPlugins, pluginDrops } from "../engine/plugin-library";
import { liveNotes, useInput } from "../engine/recorder";
import { player } from "../engine/player";
import { dragPointer, useFrame, watchPinch } from "../frames";
import { rowsOf } from "../groups";
import { openMake, useMayMake } from "../make/open";
import { clamp, regionEnd, tint } from "../model";
import { OthersPlayheads } from "../people/on-timeline";
import { OthersTakes } from "../people/others-take";
import { useStudio } from "../studio-store";
import { addTrackItems } from "../add-track";
import { AutomationLane } from "./automation";
import { GroupRow } from "./group-row";
import { drawLiveNotes } from "./note-strip";
import { drawWave } from "./region-canvas";
import { inView, RegionView } from "./region-view";
import { LoopShade } from "./loop-bar";
import { DropLine } from "./row-drag";
import { Ruler } from "./ruler";
import { useSnapLines } from "./snap";
import { TrackHead } from "./track-head";
import { addFolder, addRegionAt, laneMenu } from "./track-menu";
import { beatAtPointer, fitCanvas, groupHeight, headWidth, readView, rowHeight, rulerHeight, timelineBeats, useView } from "./view";

export const songDrag = "application/x-runo-songs";

const lookMs = 1500;

function Playhead({ scroller }: { scroller: React.RefObject<HTMLDivElement | null> }) {
  const line = useRef<HTMLDivElement>(null);
  const last = useRef(-1);
  const rolling = useRef(false);
  const mine = useRef({ left: 0, movedAt: 0, holding: false, away: false, seeks: 0 });
  useEffect(() => {
    const el = scroller.current;
    const hold = (e: Event) => void (mine.current.holding = (e as globalThis.PointerEvent).clientX - (el?.getBoundingClientRect().left ?? 0) > headWidth);
    const release = () => void (mine.current.holding = false);
    const ends = ["pointerup", "pointercancel", "blur"];
    el?.addEventListener("pointerdown", hold, true);
    for (const end of ends) window.addEventListener(end, release, true);
    return () => {
      el?.removeEventListener("pointerdown", hold, true);
      for (const end of ends) window.removeEventListener(end, release, true);
    };
  }, [scroller]);
  useFrame(() => {
    const { pxPerBeat, follow, playing } = useStudio.getState();
    const x = player.position() * pxPerBeat;
    const moving = playing || rolling.current;
    const el = scroller.current;
    const look = mine.current;
    const now = performance.now();
    if (el && Math.abs(el.scrollLeft - look.left) > 1) Object.assign(look, { left: el.scrollLeft, movedAt: now });
    if (playing && (!rolling.current || look.seeks !== player.seeks)) Object.assign(look, { away: false, movedAt: 0 });
    look.seeks = player.seeks;
    rolling.current = playing;
    if (Math.abs(x - last.current) < 0.05 || !line.current) return;
    last.current = x;
    line.current.style.transform = `translateX(${headWidth + x}px)`;
    if (!el || !follow || !moving) return;
    const room = el.clientWidth - headWidth;
    const inside = x >= el.scrollLeft && x <= el.scrollLeft + room;
    const due = !inside || x > el.scrollLeft + room * 0.94;
    if (look.holding || look.movedAt === now) look.away = !inside;
    else if (inside && !due) look.away = false;
    if (!due || look.away || look.holding || now - look.movedAt < lookMs) return;
    el.scrollLeft = Math.max(0, x - room * 0.08);
    look.left = el.scrollLeft;
  });
  return <div ref={line} className="pointer-events-none absolute top-0 bottom-0 left-0 z-5 w-px bg-foreground-primary" />;
}

function SnapLines({ pxPerBeat }: { pxPerBeat: number }) {
  const lines = useSnapLines((s) => s.lines);
  return lines.map((beat) => <div key={beat} data-snap-line className="pointer-events-none absolute bottom-0 z-6 w-px bg-accent-brand" style={{ top: rulerHeight, left: headWidth + beat * pxPerBeat }} />);
}

function LiveTake({ height, color, pxPerBeat }: { height: number; color: string; pxPerBeat: number }) {
  const live = useInput((s) => s.live);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const start = live?.start ?? player.position();
  const from = useRef(start);
  useFrame(() => {
    const width = Math.max(2, (player.position() - from.current) * pxPerBeat);
    if (box.current) box.current.style.width = `${width}px`;
    const keys = live ? null : liveNotes();
    if ((!live && !keys) || !canvas.current) return;
    const shown = Math.min(width, 1400);
    const g = fitCanvas(canvas.current, shown, height - 20);
    const spb = 60 / useStudio.getState().doc.bpm;
    if (g && keys) drawLiveNotes(g, [...keys.played, ...keys.held], from.current, width - shown, pxPerBeat, shown, height - 20, tint(color, 0.4));
    if (g && live) drawWave(g, live.peaks, player.ctx?.sampleRate ?? 48000, shown, height - 20, tint(color, 0.4), 1, (x) => ((x + width - shown) / pxPerBeat) * spb);
  });
  return (
    <div ref={box} className="absolute top-0.5 z-2 overflow-hidden rounded-md bg-accent-error/25 outline-1 outline-accent-error" style={{ left: from.current * pxPerBeat, height: height - 4 }}>
      <canvas ref={canvas} className="absolute top-3 right-0" />
    </div>
  );
}

function Lane({ track, selected, pxPerBeat, width, automation, quiet }: { track: StudioTrack; selected: boolean; pxPerBeat: number; width: number; automation: boolean; quiet: boolean }) {
  const left = useView((s) => s.left);
  const view = useView((s) => s.width);
  const picked = useStudio((s) => s.regionIds);
  const [menuAt, setMenuAt] = useState({ beat: 0 });
  const recording = useStudio((s) => s.recording && s.trackId === track.id);
  const add = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && track.type !== "audio") addRegionAt(track, beatAtPointer(e.clientX, pxPerBeat));
  };
  const openMenu = (e: React.MouseEvent) => {
    const { selectTrack, set } = useStudio.getState();
    selectTrack(track.id);
    set({ regionIds: [], noteIds: [] });
    setMenuAt({ beat: beatAtPointer(e.clientX, pxPerBeat) });
  };
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={<div data-lane={track.id} data-spot={`lane ${track.id}`} data-beats="1" onDoubleClick={add} onContextMenu={openMenu} className="relative z-1 shrink-0 border-b border-border-primary" style={{ width, height: rowHeight(track.collapsed), background: selected ? `color-mix(in srgb, ${track.color} 9%, transparent)` : undefined }} />}
      >
        {track.regions.filter((r) => inView(r, left, view, pxPerBeat)).map((r) => (
          <RegionView key={r.id} track={track} region={r} selected={picked.includes(r.id)} pxPerBeat={pxPerBeat} dim={automation || quiet} />
        ))}
        {recording && <LiveTake height={rowHeight(track.collapsed)} color={track.color} pxPerBeat={pxPerBeat} />}
        <OthersTakes trackId={track.id} height={rowHeight(track.collapsed)} color={track.color} pxPerBeat={pxPerBeat} />
        {automation && <AutomationLane track={track} pxPerBeat={pxPerBeat} width={width} />}
      </ContextMenu.Trigger>
      <ContextMenuPopup items={() => laneMenu(track, menuAt.beat)} />
    </ContextMenu.Root>
  );
}

export function Timeline() {
  const scroller = useRef<HTMLDivElement>(null);
  const doc = useStudio((s) => s.doc);
  const { trackId, pxPerBeat, snap, automation } = useStudio();
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const mayMake = useMayMake();
  const zoomFrom = useRef<{ beat: number; x: number } | null>(null);
  const width = timelineBeats(doc) * pxPerBeat;
  const lastZoom = useRef(pxPerBeat);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => readView(el);
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const s = useStudio.getState();
      zoomFrom.current = { beat: beatAtPointer(e.clientX, s.pxPerBeat), x: e.clientX - el.getBoundingClientRect().left - headWidth };
      s.set({ pxPerBeat: clamp(s.pxPerBeat * Math.exp(-e.deltaY * 0.0018), 1.5, 400) });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const unpinch = watchPinch(el, (x, by) => {
      const s = useStudio.getState();
      zoomFrom.current = { beat: beatAtPointer(x, s.pxPerBeat), x: x - el.getBoundingClientRect().left - headWidth };
      s.set({ pxPerBeat: clamp(s.pxPerBeat * by, 1.5, 400) });
    });
    return () => {
      el.removeEventListener("scroll", read);
      el.removeEventListener("wheel", wheel);
      unpinch();
      ro.disconnect();
      useView.setState({ scroller: null });
    };
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || lastZoom.current === pxPerBeat) return;
    const room = el.clientWidth - headWidth;
    const head = player.position();
    const headX = head * lastZoom.current - el.scrollLeft;
    const anchor = zoomFrom.current ?? (headX >= 0 && headX <= room ? { beat: head, x: headX } : { beat: (el.scrollLeft + room / 2) / lastZoom.current, x: room / 2 });
    zoomFrom.current = null;
    lastZoom.current = pxPerBeat;
    el.scrollLeft = Math.max(0, anchor.beat * pxPerBeat - anchor.x);
    readView(el);
  }, [pxPerBeat]);

  const zoom = (by: number) => useStudio.getState().set({ pxPerBeat: clamp(pxPerBeat * by, 1.5, 400) });

  const downOnEmpty = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.button !== 0 || target.closest("[data-region]") || (!target.dataset.lane && !target.dataset.empty)) return;
    const el = scroller.current;
    if (!el) return;
    const s = useStudio.getState();
    if (e.pointerType === "touch") {
      dragPointer(e, () => undefined, (moved) => {
        if (moved) return;
        if (target.dataset.lane) s.selectTrack(target.dataset.lane);
        s.set({ regionIds: [], noteIds: [] });
      });
      return;
    }
    if (target.dataset.lane) s.selectTrack(target.dataset.lane);
    if (!e.shiftKey) s.set({ regionIds: [], noteIds: [] });
    const box = el.getBoundingClientRect();
    const x0 = e.clientX - box.left + el.scrollLeft;
    const y0 = e.clientY - box.top + el.scrollTop;
    const before = e.shiftKey ? s.regionIds : [];
    dragPointer(
      e,
      (_dx, _dy, event) => {
        const x1 = Math.max(headWidth, event.clientX - box.left + el.scrollLeft);
        const y1 = event.clientY - box.top + el.scrollTop;
        const area = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
        setMarquee(area);
        const from = (area.x - headWidth) / pxPerBeat;
        const to = from + area.w / pxPerBeat;
        let top = rulerHeight;
        const hits: string[] = [];
        for (const row of rowsOf(useStudio.getState().doc)) {
          const inside = "track" in row ? [row.track] : row.group.collapsed ? row.tracks : [];
          const h = "track" in row ? rowHeight(row.track.collapsed) : groupHeight;
          if (top < area.y + area.h && top + h > area.y) hits.push(...inside.flatMap((t) => t.regions.filter((r) => r.start < to && regionEnd(r) > from).map((r) => r.id)));
          top += h;
        }
        s.set({ regionIds: [...new Set([...before, ...hits])] });
      },
      () => setMarquee(null),
    );
  };

  const wanted = (e: DragEvent) => e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes(songDrag);
  const drop = (e: DragEvent) => {
    if (!wanted(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropping(false);
    const lane = (e.target as HTMLElement).closest<HTMLElement>("[data-lane]")?.dataset.lane ?? (e.target as HTMLElement).closest<HTMLElement>("[data-region]")?.parentElement?.dataset.lane;
    const where = { trackId: lane ?? null, beat: snapBeat(beatAtPointer(e.clientX, pxPerBeat)) };
    const songs = e.dataTransfer.getData(songDrag);
    if (songs) void importSongs(JSON.parse(songs) as { id: string; title: string }[], where);
    else {
      const plugins = pluginDrops(e.dataTransfer);
      const files = Array.from(e.dataTransfer.files).filter((f) => !plugins.some((p) => p.name === f.name));
      if (plugins.length > 0) void addPlugins(plugins, showBusy).catch(say);
      if (files.length > 0) void importFiles(files, where);
    }
  };

  const beatPx = pxPerBeat;
  const barPx = pxPerBeat * doc.beatsPerBar;
  const lines = [
    `repeating-linear-gradient(90deg, rgba(255,248,235,0.09) 0 1px, transparent 1px ${barPx}px)`,
    ...(beatPx > 11 ? [`repeating-linear-gradient(90deg, rgba(255,248,235,0.04) 0 1px, transparent 1px ${beatPx}px)`] : []),
    ...(barPx > 9 ? [`repeating-linear-gradient(90deg, rgba(255,248,235,0.022) 0 ${barPx}px, transparent ${barPx}px ${barPx * 2}px)`] : []),
  ].join(",");
  const empty = doc.tracks.length === 0;
  const busy = useStudio((s) => s.busy !== "");
  const mobile = useIsMobile();

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1" data-audio-drop>
      <div
        ref={scroller}
        className="relative min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain bg-background-base"
        onPointerDown={downOnEmpty}
        onDragOver={(e) => {
          if (!wanted(e)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          setDropping(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)}
        onDrop={drop}
      >
        <div className="relative flex min-h-full flex-col" style={{ width: headWidth + width }}>
          <div className="sticky top-0 z-20 flex shrink-0 border-b border-border-primary">
            <div className="sticky left-0 z-20 flex shrink-0 items-center gap-1 border-r border-border-primary bg-background-secondary px-2" style={{ width: headWidth, height: rulerHeight }}>
              <Menu
                align="start"
                trigger={
                  <button type="button" className="flex h-7 items-center gap-1.5 rounded-full bg-foreground-primary px-3 text-xs font-semibold text-ink-50 hover:bg-ink-800">
                    <Plus size={14} strokeWidth={2.5} /> <span className="whitespace-nowrap">Add Track</span>
                  </button>
                }
                popupClassName="min-w-72"
                items={() => [...addTrackItems(), { type: "separator" }, { label: "Folder", icon: <FolderPlus />, onClick: () => addFolder() }]}
              />
              <span className="flex-1" />
              <IconButton label="Automation" keys="A" className="max-md:hidden" active={automation} onClick={() => useStudio.getState().set({ automation: !automation })}>
                <Activity size={16} />
              </IconButton>
            </div>
            <Ruler />
          </div>
          <div className="absolute z-0" style={{ left: headWidth, right: 0, top: rulerHeight, bottom: 0, backgroundImage: lines }} data-empty="1" />
          {rowsOf(doc).map((row) =>
            "track" in row ? (
              <div key={row.track.id} className="relative flex">
                <TrackHead track={row.track} index={row.index} depth={row.depth} selected={row.track.id === trackId} automation={automation} />
                <Lane track={row.track} selected={row.track.id === trackId} pxPerBeat={pxPerBeat} width={width} automation={automation} quiet={row.quiet} />
              </div>
            ) : (
              <GroupRow key={row.group.id} group={row.group} tracks={row.tracks} depth={row.depth} pxPerBeat={pxPerBeat} width={width} />
            ),
          )}
          <div className="relative flex min-h-24 flex-1">
            <div className="sticky left-0 z-10 shrink-0 border-r border-border-primary bg-background-secondary" style={{ width: headWidth }} />
            <div data-empty="1" data-spot="below" data-beats="1" className="flex-1" />
          </div>
          <LoopShade pxPerBeat={pxPerBeat} style={{ top: rulerHeight, bottom: 0 }} />
          <DropLine />
          <SnapLines pxPerBeat={pxPerBeat} />
          <OthersPlayheads />
          <Playhead scroller={scroller} />
          {marquee && <div className="pointer-events-none absolute z-6 rounded-sm border border-accent-brand bg-accent-brand/15" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
        </div>
      </div>
      <div className="absolute top-0 right-3 z-25 flex items-center max-md:hidden rounded-b-lg bg-background-tertiary px-1 shadow-card" style={{ height: rulerHeight - 4 }}>
        <IconButton label="Snap to grid" keys="G" active={snap} onClick={() => useStudio.getState().set({ snap: !snap })}>
          <Magnet size={15} />
        </IconButton>
        <IconButton label="Zoom out" keys="Ctrl+-" onClick={() => zoom(1 / 1.4)}>
          <ZoomOut size={15} />
        </IconButton>
        <IconButton label="Zoom in" keys="Ctrl++" onClick={() => zoom(1.4)}>
          <ZoomIn size={15} />
        </IconButton>
      </div>
      {(empty || dropping) && (
        <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center" style={{ left: headWidth, top: rulerHeight }}>
          <div className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-12 py-9 text-center max-md:mx-3 max-md:px-4 max-md:py-6 ${dropping ? "border-accent-brand bg-background-secondary/90" : "border-border-secondary"}`}>
            <FileMusic size={26} strokeWidth={1.5} className="text-foreground-tertiary" />
            <span className="text-sm font-medium">{dropping ? "Drop it where it should start" : mobile ? "Nothing here yet" : "Drop an audio or MIDI file here"}</span>
            {!dropping && (
              <button type="button" onClick={() => pickAudio()} className="pointer-events-auto text-xs text-accent-brand hover:underline">
                {mobile ? "Add a sound from this phone" : "or pick one from this computer"}
              </button>
            )}
            {!dropping && (
              <span className="mt-3 flex flex-wrap justify-center gap-1">
                {mayMake && (
                  <Button variant="tertiary" size="sm" className="pointer-events-auto" onClick={openMake}>
                    <Sparkles size={15} /> Generate a song
                  </Button>
                )}
                <Button variant="tertiary" size="sm" className="pointer-events-auto" disabled={busy} onClick={() => pickProject(showBusy)} title="Opens a .runo or .bandlab file here">
                  <FolderInput size={15} /> Import project
                </Button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
