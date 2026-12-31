import { memo, useState, type PointerEvent } from "react";
import { ChevronDown, RotateCw, TriangleAlert } from "lucide-react";
import type { StudioRegion, StudioTrack } from "@runo/shared";
import { ContextMenu, ContextMenuPopup, Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { inkOn } from "@/lib/color";
import { loopTo, moveRegions, trimEnd, trimStart } from "../edits";
import { assetFailed, useAssets } from "../engine/assets";
import { dragPointer, dragScroll } from "../frames";
import { clamp, findRegion, regionEnd, secondsPerBeat, tint, uid } from "../model";
import { useStudio } from "../studio-store";
import { NameText } from "./head-parts";
import { RegionCanvas } from "./region-canvas";
import { AudioLoading, MidiLoading, RegionLoading, useRegionSplit } from "./region-loading";
import { regionMenu, takeItems } from "./region-menu";
import { edgeSnapper, moveSnapper, showEdges, showLines } from "./snap";
import { beatAtPointer, headWidth, rowHeight, rulerHeight, useView } from "./view";

const titleHeight = 16;

function rowsMoved(from: number, dy: number, clientY: number) {
  const { doc } = useStudio.getState();
  const { scroller } = useView.getState();
  if (!scroller || Math.abs(dy) < 12) return 0;
  const lanes = [...scroller.querySelectorAll<HTMLElement>("[data-lane]")];
  const over = lanes.find((lane) => {
    const box = lane.getBoundingClientRect();
    return clientY >= box.top && clientY < box.bottom;
  });
  const hit = doc.tracks.findIndex((t) => t.id === over?.dataset.lane);
  return hit < 0 ? 0 : hit - from;
}

type Props = { track: StudioTrack; region: StudioRegion; selected: boolean; pxPerBeat: number; dim: boolean };

export const RegionView = memo(function RegionView({ track, region, selected, pxPerBeat, dim }: Props) {
  const [renaming, setRenaming] = useState(false);
  const failed = useAssets((s) => assetFailed(region, s.failed));
  const jobId = useRegionSplit(region);
  const height = rowHeight(track.collapsed) - 4;
  const width = Math.max(3, region.length * pxPerBeat);

  const startMove = (e: PointerEvent<HTMLElement>) => {
    const { scroller } = useView.getState();
    if (e.button !== 0 || renaming || !scroller) return;
    e.stopPropagation();
    if (e.pointerType === "touch" && !selected) return dragPointer(e, () => undefined, (moved) => void (!moved && useStudio.getState().selectRegion(region.id)));
    const store = useStudio.getState();
    const only = e.shiftKey || e.ctrlKey;
    const wasPicked = store.regionIds.includes(region.id);
    store.selectRegion(region.id, only);
    const ids = useStudio.getState().regionIds;
    if (!ids.includes(region.id)) return;
    const { base } = store;
    const row = base.tracks.findIndex((t) => t.id === track.id);
    const key = `!move${uid()}`;
    const grabbed = beatAtPointer(e.clientX, pxPerBeat);
    const top = e.clientY + scroller.scrollTop;
    let from = { doc: base, ids };
    let snapped = moveSnapper(base, ids, region);
    dragScroll(
      e,
      scroller,
      { left: headWidth, top: rulerHeight, sideways: true, upright: true },
      (event) => {
        if (event.altKey && from.doc === base) {
          const picked = new Set(ids);
          const made: string[] = [];
          from = {
            ids: made,
            doc: {
              ...base,
              tracks: base.tracks.map((t) => {
                const extra = t.regions.filter((r) => picked.has(r.id)).map((r) => ({ ...r, id: uid() }));
                made.push(...extra.map((r) => r.id));
                return extra.length > 0 ? { ...t, regions: [...t.regions, ...extra] } : t;
              }),
            },
          };
          useStudio.setState({ regionIds: made });
          snapped = moveSnapper(from.doc, made, region);
        }
        const rows = rowsMoved(row, event.clientY + scroller.scrollTop - top, event.clientY);
        const { by, lines } = snapped(beatAtPointer(event.clientX, pxPerBeat) - grabbed, rows, event.ctrlKey);
        useStudio.getState().edit(() => moveRegions(from.doc, from.ids, by, rows), key);
        showLines(lines);
      },
      (moved) => {
        showLines([]);
        if (!moved && !only && wasPicked) useStudio.setState({ regionIds: [region.id] });
        const last = useStudio.getState().regionIds.at(-1);
        const now = last && findRegion(useStudio.getState().doc, last);
        if (moved && now) useStudio.getState().selectTrack(now.track.id);
      },
    );
  };

  const startEdge = (change: (r: StudioRegion, beat: number, spb: number) => StudioRegion) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const { selectRegion, doc } = useStudio.getState();
    selectRegion(region.id);
    const key = `!edge${uid()}`;
    const spb = secondsPerBeat(doc.bpm);
    const snapped = edgeSnapper(doc, region);
    dragPointer(
      e,
      (_dx, _dy, event) => {
        const { beat, marks } = snapped(beatAtPointer(event.clientX, pxPerBeat), event.ctrlKey);
        const next = change(region, beat, spb);
        useStudio.getState().editRegion(region.id, () => next, key);
        showEdges(next, marks.filter((m) => Math.abs(m - beat) < 1e-3));
      },
      () => showLines([]),
    );
  };

  const startFade = (side: "in" | "out") => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const key = `!fade${uid()}`;
    dragPointer(e, (dx) => {
      const by = dx / pxPerBeat;
      const patch = side === "in" ? { fadeIn: clamp(region.fadeIn + by, 0, region.length - region.fadeOut) } : { fadeOut: clamp(region.fadeOut - by, 0, region.length - region.fadeIn) };
      useStudio.getState().editRegion(region.id, patch, key);
    });
  };

  const openEditor = () => {
    const { set, selectRegion } = useStudio.getState();
    selectRegion(region.id);
    set({ bottom: region.kind === "audio" ? "editor" : region.kind === "pattern" ? "drums" : "midi" });
  };

  const ink = inkOn(track.color);
  const wide = width > 34;
  const canFade = region.kind === "audio" && selected && wide && !track.collapsed;
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <div
            data-region={region.id}
            onPointerDown={startMove}
            onContextMenu={(e) => {
              e.stopPropagation();
              if (!selected) useStudio.getState().selectRegion(region.id);
            }}
            onDoubleClick={openEditor}
            className={cn("group/region absolute top-0.5 cursor-grab overflow-clip rounded-md select-none active:cursor-grabbing", selected ? "z-2 touch-none outline-2 -outline-offset-1 outline-foreground-primary" : "z-1", (dim || track.mute) && "opacity-45")}
            style={{ left: region.start * pxPerBeat, width, height, background: `color-mix(in srgb, ${track.color} 26%, #17151a)` }}
          />
        }
      >
        <div className="absolute inset-x-0 top-0 flex items-center gap-1 px-1.5" style={{ height: titleHeight, background: `color-mix(in srgb, ${track.color} ${selected ? 92 : 68}%, #17151a)`, color: ink }}>
          {renaming ? (
            <input
              autoFocus
              defaultValue={region.name}
              onPointerDown={(e) => e.stopPropagation()}
              onBlur={(e) => {
                setRenaming(false);
                const name = e.target.value.trim();
                if (name && name !== region.name) useStudio.getState().editRegion(region.id, { name });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setRenaming(false);
              }}
              className="w-full bg-transparent text-[11px] font-medium outline-none"
            />
          ) : (
            <NameText name={region.name} className="flex-1 text-[11px] leading-4 font-medium" />
          )}
          {region.takes.length > 1 && width > 90 && !renaming && (
            <Menu
              align="start"
              trigger={
                <button type="button" title="Pick a take" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} className="mr-4 flex h-3.5 shrink-0 items-center gap-0.5 rounded-[3px] bg-current/20 px-1 text-[10px] font-semibold hover:bg-current/35">
                  Take {region.takes.findIndex((t) => t.id === region.take) + 1} of {region.takes.length}
                  <ChevronDown size={10} strokeWidth={2.5} />
                </button>
              }
              items={takeItems(region)}
            />
          )}
        </div>
        <RegionCanvas track={track} region={region} height={height - titleHeight} pxPerBeat={pxPerBeat} ink={tint(track.color, 0.32)} />
        {jobId && <RegionLoading jobId={jobId} region={region} color={track.color} top={titleHeight} width={width} pxPerBeat={pxPerBeat} />}
        {region.kind === "audio" && !jobId && !failed && <AudioLoading region={region} color={track.color} top={titleHeight} width={width} />}
        {region.kind === "audio" && <MidiLoading region={region} color={track.color} top={titleHeight} width={width} />}
        {failed && !jobId && (
          <span className="absolute bottom-1 left-1.5 flex items-center gap-1 text-[11px] text-accent-error" title={failed}>
            <TriangleAlert size={12} /> Audio missing
          </span>
        )}
        {!region.loop && <span onPointerDown={startEdge(trimStart)} className="absolute bottom-0 left-0 w-1.5 cursor-ew-resize hover:bg-foreground-primary/40" style={{ top: titleHeight }} />}
        <span onPointerDown={startEdge(trimEnd)} className="absolute right-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-foreground-primary/40" style={{ top: titleHeight }} />
        {wide && region.kind !== "pattern" && (
          <span title="Drag to repeat" onPointerDown={startEdge((r, beat) => loopTo(r, beat))} className="absolute top-0 right-0 flex h-4 w-5 cursor-e-resize items-center justify-center opacity-0 group-hover/region:opacity-100" style={{ background: `color-mix(in srgb, ${track.color} 92%, #17151a)`, color: ink }}>
            <RotateCw size={11} strokeWidth={2.5} />
          </span>
        )}
        {canFade && (
          <>
            <span title="Fade in" onPointerDown={startFade("in")} className="absolute size-2.5 cursor-ew-resize rounded-[2px] bg-foreground-primary shadow" style={{ top: titleHeight, left: Math.max(1, region.fadeIn * pxPerBeat - 5) }} />
            <span title="Fade out" onPointerDown={startFade("out")} className="absolute size-2.5 cursor-ew-resize rounded-[2px] bg-foreground-primary shadow" style={{ top: titleHeight, right: Math.max(1, region.fadeOut * pxPerBeat - 5) }} />
          </>
        )}
      </ContextMenu.Trigger>
      <ContextMenuPopup items={regionMenu(track, region, { rename: () => setTimeout(() => setRenaming(true), 60), edit: openEditor })} />
    </ContextMenu.Root>
  );
});

export const inView = (region: StudioRegion, left: number, width: number, pxPerBeat: number) => regionEnd(region) * pxPerBeat >= left && region.start * pxPerBeat <= left + width;
