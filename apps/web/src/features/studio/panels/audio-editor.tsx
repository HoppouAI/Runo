import { useEffect, useRef, useState, type ReactNode } from "react";
import { FlipHorizontal2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { IconButton, LineSlider, Stepper } from "../controls";
import { flipped, normalized, withPitch, withSpeed } from "../edits";
import { regionWave, useAssets } from "../engine/assets";
import { player } from "../engine/player";
import { useFrame } from "../frames";
import { dbToGain, formatDb, secondsPerBeat, tint } from "../model";
import { useSelectedRegion, useStudio } from "../studio-store";
import { useEditorLook, type EditorLook } from "../sung-edits";
import { drawWave } from "../timeline/region-canvas";
import { useRegionSplit } from "../timeline/region-loading";
import { readTempo } from "../timeline/region-menu";
import { drawRuler } from "../timeline/ruler";
import { fitCanvas } from "../timeline/view";
import { TypeIn } from "../type-in";
import { SungNotes } from "./sung-notes";
import { SungTools } from "./sung-tools";

export function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

export function AudioEditor({ track }: { track: StudioTrack }) {
  const region = useSelectedRegion();
  const look = useEditorLook();
  const splitting = useRegionSplit(region);
  if (splitting) return <div className="flex h-full items-center justify-center text-sm text-foreground-tertiary">You can edit this part once the split is done</div>;
  if (region?.kind !== "audio") return <div className="flex h-full items-center justify-center px-6 text-center text-sm text-foreground-tertiary">Pick an audio region on the timeline to edit it here</div>;
  const views = (
    <SlideTabs<EditorLook["view"]>
      ariaLabel="Editor view"
      className="shrink-0"
      value={look.view}
      options={[
        { value: "wave", label: "Waveform" },
        { value: "notes", label: "Notes" },
      ]}
      onChange={(view) => {
        useEditorLook.setState({ view });
        useStudio.getState().set({ noteIds: [] });
      }}
    />
  );
  if (look.view === "wave") return <WaveEditor track={track} views={views} />;
  return (
    <div className="flex h-full min-w-0 max-md:flex-col max-md:overflow-y-auto">
      <div className="flex w-64 shrink-0 flex-col gap-2.5 overflow-y-auto p-3 max-md:w-full max-md:overflow-visible">
        {views}
        <SungTools region={region} look={look} />
      </div>
      <div className="min-w-0 flex-1 max-md:order-first max-md:h-72 max-md:flex-none">
        <SungNotes key={region.id} track={track} region={region} look={look} />
      </div>
    </div>
  );
}

function WaveEditor({ track, views }: { track: StudioTrack; views: ReactNode }) {
  const region = useSelectedRegion();
  const bpm = useStudio((s) => s.doc.bpm);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const version = useAssets((s) => s.version);
  const [ref, box] = useBox();
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const spb = secondsPerBeat(bpm);
  const audio = region?.kind === "audio" ? region : null;
  const px = audio && box.width ? (box.width / audio.length) * zoom : 0;
  const inner = audio ? audio.length * px : 0;

  useEffect(() => setZoom(1), [audio?.id]);

  useEffect(() => {
    if (!canvas.current || !audio || !px) return;
    const el = ref.current;
    const draw = () => {
      if (!canvas.current || !el) return;
      const left = el.scrollLeft;
      const g = fitCanvas(canvas.current, box.width, box.height);
      canvas.current.style.transform = `translateX(${left}px)`;
      if (!g) return;
      drawRuler(g, left + audio.start * px, box.width, 22, px, beatsPerBar);
      const wave = regionWave(audio);
      if (!wave) return;
      const height = box.height - 26;
      const timeAt = (x: number) => {
        const beat = (left + x) / px;
        return beat > audio.length ? -1 : audio.offset + (audio.loop ? beat % audio.loop : beat) * spb;
      };
      g.save();
      g.translate(0, 24);
      drawWave(g, wave.peaks, wave.sampleRate, box.width, height, tint(track.color, 0.15), dbToGain(audio.gain), timeAt, wave.at);
      g.fillStyle = "rgba(11,10,12,0.5)";
      for (const [at, to] of [[0, audio.fadeIn], [audio.length, audio.length - audio.fadeOut]] as const) {
        if (at === to) continue;
        g.beginPath();
        g.moveTo(at * px - left, 0);
        g.lineTo(to * px - left, 0);
        g.lineTo(at * px - left, height);
        g.fill();
      }
      g.restore();
    };
    draw();
    el?.addEventListener("scroll", draw);
    return () => el?.removeEventListener("scroll", draw);
  }, [audio, px, box, version, track.color, spb, beatsPerBar, ref]);

  useFrame(() => {
    if (!head.current || !audio) return;
    const at = player.position() - audio.start;
    head.current.style.opacity = at >= 0 && at <= audio.length ? "1" : "0";
    head.current.style.transform = `translateX(${at * px}px)`;
  });

  if (!audio) return null;
  const edit = (change: Parameters<ReturnType<typeof useStudio.getState>["editRegion"]>[1], key?: string) => useStudio.getState().editRegion(audio.id, change, key);
  return (
    <div className="flex h-full min-w-0 max-md:flex-col max-md:overflow-y-auto">
      <div className="flex w-64 shrink-0 flex-col gap-2 overflow-y-auto p-3 max-md:w-full max-md:overflow-visible">
        {views}
        <Stepper label="Pitch Shift" value={audio.semitones} min={-24} max={24} step={1} format={(v) => `${v > 0 ? "+" : ""}${v} st`} onChange={(v) => edit((r) => withPitch(r, v))} />
        <Stepper label="Playback Rate (Speed)" value={audio.rate} min={0.25} max={4} step={0.05} format={(v) => `${v.toFixed(2)}x`} onChange={(v) => edit((r) => withSpeed(r, Math.round(v * 100) / 100))} />
        <div className="flex flex-col gap-1">
          <span className="flex justify-between text-[13px] text-foreground-secondary">
            Region Gain <TypeIn label="Region Gain" min={-24} max={24} value={audio.gain} onChange={(gain) => edit({ gain }, "gain")} format={formatDb} className="text-foreground-tertiary" />
          </span>
          <LineSlider label="Region Gain" min={-24} max={24} step={0.1} reset={0} value={audio.gain} onChange={(gain) => edit({ gain }, "gain")} format={formatDb} />
        </div>
        <div className="flex gap-1.5">
          <Button size="xs" variant="standard" className="flex-1" onClick={() => edit((r) => normalized(r, spb))}>
            Normalize
          </Button>
          <Button size="xs" variant="standard" className="flex-1" onClick={() => readTempo(audio)}>
            Read tempo
          </Button>
        </div>
        <div className="flex gap-1.5">
          <Button size="xs" variant="standard" className="flex-1" onClick={() => edit((r) => flipped(r, spb))}>
            <FlipHorizontal2 size={14} /> {audio.reversed ? "Forward" : "Reverse"}
          </Button>
          <Button size="xs" variant="standard" className="flex-1" onClick={() => edit((r) => ({ ...withSpeed(r.reversed ? flipped(r, spb) : r, 1), semitones: 0, gain: 0, fadeIn: 0, fadeOut: 0 }))}>
            <RotateCcw size={14} /> Reset
          </Button>
        </div>
      </div>
      <div className="relative min-w-0 flex-1 max-md:order-first max-md:h-72 max-md:flex-none">
        <div ref={ref} data-mouse-view className="relative size-full overflow-x-auto overflow-y-hidden border-l border-border-primary bg-background-base">
          <div data-spot={`sound ${region?.id}`} className="relative h-full" style={{ width: Math.max(1, inner) }} onPointerDown={(e) => player.seek(audio.start + (e.clientX - e.currentTarget.getBoundingClientRect().left) / px)}>
            <canvas ref={canvas} className="absolute top-0 left-0" />
            <div ref={head} className="pointer-events-none absolute top-0 bottom-0 left-0 w-px bg-foreground-primary" />
          </div>
        </div>
        <div className="absolute top-0 right-0 flex rounded-bl-lg bg-background-tertiary">
          <IconButton label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.6))}>
            <ZoomOut size={14} />
          </IconButton>
          <IconButton label="Zoom in" disabled={zoom > 60} onClick={() => setZoom((z) => z * 1.6)}>
            <ZoomIn size={14} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
