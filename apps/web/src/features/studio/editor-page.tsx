import { useCallback, useEffect, useState, type PointerEvent } from "react";
import { Link, useParams } from "react-router";
import { AudioWaveform, Drum, Grid3x3, Library, LoaderCircle, MicVocal, NotebookPen, Piano, SlidersHorizontal, SquarePen, X } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { Toaster } from "@/components/ui/toaster";
import { AuthGate } from "@/features/auth/auth-gate";
import { usePlayer } from "@/features/player/player-store";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/use-mobile";
import { usePageTitle } from "@/lib/use-page-title";
import { StarterDialog } from "./add-track";
import { IconButton } from "./controls";
import { StudioDialogs } from "./dialogs";
import { dragPointer } from "./frames";
import { clamp } from "./model";
import { AudioEditor } from "./panels/audio-editor";
import { DrumPanel } from "./panels/drum-panel";
import { EffectsPanel } from "./panels/effects-panel";
import { InstrumentPanel } from "./panels/instrument-panel";
import { PianoRoll } from "./panels/piano-roll";
import { SamplerPanel } from "./panels/sampler-panel";
import { TunePanel } from "./panels/tune-panel";
import { SidePanel } from "./side-panels";
import { tabsFor, useSelectedTrack, useStudio, type BottomTab, type SideTab } from "./studio-store";
import { Timeline } from "./timeline/timeline";
import { trackIcons } from "./timeline/track-head";
import { TitleBar, type StudioDialog } from "./title-bar";
import { Transport } from "./transport";
import { useOpenProject } from "./use-project";
import { useStudioShortcuts } from "./use-shortcuts";

const tabLooks: Record<BottomTab, { label: string; icon: typeof Drum }> = {
  tune: { label: "Record and Tune", icon: MicVocal },
  effects: { label: "Effects", icon: SlidersHorizontal },
  editor: { label: "Editor", icon: AudioWaveform },
  instrument: { label: "Instrument", icon: Piano },
  drums: { label: "Drum Machine", icon: Drum },
  sampler: { label: "Sampler", icon: Grid3x3 },
  midi: { label: "Note Editor", icon: SquarePen },
};

const sideLooks: { tab: SideTab; label: string; icon: typeof Drum }[] = [
  { tab: "notes", label: "Lyrics and Notes", icon: NotebookPen },
  { tab: "library", label: "Library", icon: Library },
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

function BottomPanel() {
  const track = useSelectedTrack();
  const tab = useStudio((s) => s.bottom);
  const [height, setHeight] = useState(330);
  if (!track || !tab) return null;
  const Icon = trackIcons[track.type];
  const resize = (e: PointerEvent) => {
    e.preventDefault();
    dragPointer(e, (_dx, dy) => setHeight(clamp(height - dy, 240, Math.max(260, window.innerHeight - 320))));
  };
  return (
    <section aria-label={tabLooks[tab].label} className="relative flex shrink-0 flex-col border-t border-border-secondary bg-background-secondary" style={{ height }}>
      <div onPointerDown={resize} className="absolute inset-x-0 -top-1 z-10 h-2 cursor-ns-resize touch-none" />
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border-primary pr-4 pl-2">
        <IconButton label="Close the panel" className="h-6" onClick={() => useStudio.getState().set({ bottom: null })}>
          <X size={15} />
        </IconButton>
        <Icon size={14} style={{ color: track.color }} />
        <span className="truncate text-xs font-semibold">{track.name}</span>
      </div>
      <div className="min-h-0 flex-1">
        <PanelBody track={track} tab={tab} />
      </div>
    </section>
  );
}

function Footer() {
  const track = useSelectedTrack();
  const { bottom, side, set } = useStudio();
  const button = (active: boolean) => cn("flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium", active ? "bg-background-glass-thick text-foreground-primary" : "text-foreground-tertiary hover:text-foreground-primary");
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-t border-border-primary bg-background-primary px-3">
      {track &&
        tabsFor(track).map((tab) => {
          const { label, icon: Icon } = tabLooks[tab];
          return (
            <button key={tab} type="button" aria-pressed={bottom === tab} onClick={() => set({ bottom: bottom === tab ? null : tab })} className={button(bottom === tab)}>
              <Icon size={16} /> {label}
            </button>
          );
        })}
      <span className="flex-1" />
      {sideLooks.map(({ tab, label, icon: Icon }) => (
        <button key={tab} type="button" aria-pressed={side === tab} onClick={() => set({ side: side === tab ? null : tab })} className={button(side === tab)}>
          <Icon size={16} /> {label}
        </button>
      ))}
    </div>
  );
}

function Editor({ id }: { id: string }) {
  const { status, message } = useOpenProject(id);
  const title = useStudio((s) => s.title);
  const [dialog, setDialog] = useState<StudioDialog | null>(null);
  const mobile = useIsMobile();
  usePageTitle(status === "ready" ? title : "Studio");
  useStudioShortcuts(useCallback((what) => setDialog(what), []));
  useEffect(() => {
    usePlayer.setState({ playing: false });
  }, []);
  if (status !== "ready") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-background-primary text-foreground-primary">
        {status === "loading" ? <LoaderCircle className="animate-spin text-foreground-tertiary" /> : <p>{message}</p>}
        {status === "error" && (
          <Link to="/studio" className="text-sm text-accent-brand hover:underline">
            Back to your projects
          </Link>
        )}
      </div>
    );
  }
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background-primary text-foreground-primary select-none">
      {mobile && <p className="bg-accent-warning/15 px-3 py-2 text-xs text-accent-warning">Studio is made for a computer screen for now. Your project is safe to look at here.</p>}
      <TitleBar open={setDialog} />
      <Transport />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <Timeline />
          <BottomPanel />
        </div>
        <SidePanel />
      </div>
      <Footer />
      <StarterDialog />
      <StudioDialogs open={dialog} close={() => setDialog(null)} />
    </div>
  );
}

export function StudioEditorPage() {
  const { id = "" } = useParams();
  return (
    <AuthGate>
      <Editor key={id} id={id} />
      <Toaster className="bottom-16" />
    </AuthGate>
  );
}
