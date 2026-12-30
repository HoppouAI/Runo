import { useState, type PointerEvent } from "react";
import { AudioWaveform, Drum, Grid3x3, Library, MicVocal, NotebookPen, Piano, SlidersHorizontal, Sparkles, SquarePen, X } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/use-mobile";
import { IconButton } from "./controls";
import { dragPointer } from "./frames";
import { useMayMake } from "./make/open";
import { clamp } from "./model";
import { AudioEditor } from "./panels/audio-editor";
import { DrumPanel } from "./panels/drum-panel";
import { EffectsPanel } from "./panels/effects-panel";
import { InstrumentPanel } from "./panels/instrument-panel";
import { PianoRoll } from "./panels/piano-roll";
import { SamplerPanel } from "./panels/sampler-panel";
import { TunePanel } from "./panels/tune-panel";
import { useSelectedTrack, useStudio, type BottomTab, type SideTab } from "./studio-store";
import { tabsFor } from "./tabs";
import { trackIcons } from "./timeline/track-head";

const tabLooks: Record<BottomTab, { label: string; short: string; icon: typeof Drum }> = {
  tune: { label: "Pitch", short: "Pitch", icon: MicVocal },
  effects: { label: "Effects", short: "Effects", icon: SlidersHorizontal },
  editor: { label: "Editor", short: "Editor", icon: AudioWaveform },
  instrument: { label: "Instrument", short: "Sound", icon: Piano },
  drums: { label: "Drum Machine", short: "Drums", icon: Drum },
  sampler: { label: "Sampler", short: "Sampler", icon: Grid3x3 },
  midi: { label: "Note Editor", short: "Notes", icon: SquarePen },
};

const sideLooks: { tab: SideTab; label: string; short: string; icon: typeof Drum }[] = [
  { tab: "make", label: "Generate", short: "Generate", icon: Sparkles },
  { tab: "notes", label: "Lyrics and Notes", short: "Lyrics", icon: NotebookPen },
  { tab: "library", label: "Library", short: "Library", icon: Library },
];

function PanelBody({ track, tab }: { track: StudioTrack; tab: BottomTab }) {
  if (tab === "effects") return <EffectsPanel track={track} />;
  if (tab === "tune") return <TunePanel track={track} />;
  if (tab === "editor") return <AudioEditor track={track} />;
  if (tab === "instrument") return <InstrumentPanel track={track} />;
  if (tab === "drums") return <DrumPanel track={track} />;
  if (tab === "sampler") return <SamplerPanel track={track} />;
  return <PianoRoll track={track} />;
}

export function BottomPanel() {
  const track = useSelectedTrack();
  const tab = useStudio((s) => s.bottom);
  const mobile = useIsMobile();
  const [height, setHeight] = useState(374);
  if (!track || !tab) return null;
  const Icon = trackIcons[track.type];
  const resize = (e: PointerEvent) => {
    e.preventDefault();
    dragPointer(e, (_dx, dy) => setHeight(clamp(height - dy, 240, Math.max(260, window.innerHeight - 320))));
  };
  return (
    <section data-spot={`${tab} ${track.id}`} aria-label={tabLooks[tab].label} className="relative flex shrink-0 flex-col border-t border-border-secondary bg-background-secondary max-md:absolute max-md:inset-0 max-md:z-30 max-md:border-t-0" style={mobile ? undefined : { height }}>
      <div onPointerDown={resize} className="absolute inset-x-0 -top-1 z-10 h-2 cursor-ns-resize touch-none max-md:hidden" />
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border-primary px-3">
        <IconButton label="Close the panel" className="size-8 rounded-full bg-background-glass-thick p-0" onClick={() => useStudio.getState().set({ bottom: null })}>
          <X size={17} />
        </IconButton>
        <Icon size={17} className="shrink-0" style={{ color: track.color }} />
        <span className="truncate text-[15px] font-semibold">{track.name}</span>
      </div>
      <div className="min-h-0 flex-1">
        <PanelBody track={track} tab={tab} />
      </div>
    </section>
  );
}

export function Footer() {
  const track = useSelectedTrack();
  const { bottom, side, set } = useStudio();
  const mobile = useIsMobile();
  const mayMake = useMayMake();
  const openTab = (tab: BottomTab) => set({ bottom: bottom === tab ? null : tab, ...(mobile ? { side: null } : {}) });
  const openSide = (tab: SideTab) => set({ side: side === tab ? null : tab, ...(mobile ? { bottom: null } : {}) });
  const button = (active: boolean) =>
    cn(
      "flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold max-md:h-full max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:justify-center max-md:gap-1 max-md:rounded-none max-md:px-0 max-md:text-[11px] max-md:font-medium",
      active ? "bg-ink-300 text-foreground-primary ring-1 ring-ink-400 max-md:bg-transparent max-md:ring-0" : "text-foreground-tertiary hover:text-foreground-primary",
    );
  const pill = "flex rounded-full bg-background-tertiary max-md:contents";
  const words = (look: { label: string; short: string }) => (mobile ? look.short : look.label);
  return (
    <div data-spot={mobile ? undefined : "footer"} className="flex h-13 shrink-0 items-center gap-1 bg-background-secondary px-3 max-md:h-14 max-md:gap-0 max-md:border-t max-md:border-border-primary max-md:px-1">
      {track && (
        <div className={pill}>
          {tabsFor(track).map((tab) => {
            const { icon: Icon } = tabLooks[tab];
            return (
              <button key={tab} type="button" aria-pressed={bottom === tab} onClick={() => openTab(tab)} className={button(bottom === tab)}>
                <Icon size={mobile ? 19 : 16} /> {words(tabLooks[tab])}
              </button>
            );
          })}
        </div>
      )}
      <span className="flex-1 max-md:hidden" />
      <div className={pill}>
        {sideLooks.filter((look) => look.tab !== "make" || mayMake).map((look) => (
          <button key={look.tab} type="button" aria-pressed={side === look.tab} onClick={() => openSide(look.tab)} className={button(side === look.tab)}>
            <look.icon size={mobile ? 19 : 16} /> {words(look)}
          </button>
        ))}
      </div>
    </div>
  );
}
