import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { LoaderCircle } from "lucide-react";
import { pageArrived } from "@/app/crossing";
import { Toaster } from "@/components/ui/toaster";
import { AuthGate } from "@/features/auth/auth-gate";
import { usePlayer } from "@/features/player/player-store";
import { useIsMobile } from "@/lib/use-mobile";
import { usePageTitle } from "@/lib/use-page-title";
import { useServerEvents } from "@/lib/use-server-events";
import { StarterDialog } from "./add-track";
import { BottomPanel, Footer } from "./bottom-panel";
import { StudioDialogs } from "./dialogs";
import { EffectPicker } from "./effect-picker";
import { watchTracks } from "./engine/freeze";
import { watchMidi } from "./engine/midi-input";
import { stopLyrics } from "./lyrics/lyrics-work";
import { StudioMatchDialog } from "./match-dialog";
import { StudioMidiDialog } from "./midi-dialog";
import { MobileSettings, MobileTransport } from "./mobile-bars";
import { useLive } from "./people/live";
import { OthersMice } from "./people/mice";
import { usePluginNews } from "./panels/plugin-news";
import { SidePanel } from "./side-panels";
import { StudioSplits } from "./split-dialog";
import { StudioReverbDialog } from "./reverb-dialog";
import { StudioVoiceDialog } from "./voice-dialog";
import { useStudio } from "./studio-store";
import { Timeline } from "./timeline/timeline";
import { MobileBusy, TitleBar, type StudioDialog } from "./title-bar";
import { Transport } from "./transport";
import { useOpenProject } from "./use-project";
import { useStudioShortcuts } from "./use-shortcuts";

function Editor({ id }: { id: string }) {
  const { status, message } = useOpenProject(id);
  const title = useStudio((s) => s.title);
  const [dialog, setDialog] = useState<StudioDialog | null>(null);
  const mobile = useIsMobile();
  usePageTitle(status === "ready" ? title : "Studio");
  useServerEvents();
  usePluginNews();
  useStudioShortcuts(useCallback((what) => setDialog(what), []));
  useEffect(() => {
    usePlayer.setState({ playing: false });
    return watchTracks();
  }, []);
  useEffect(watchMidi, []);
  useEffect(() => stopLyrics, [id]);
  useLive(id);
  useEffect(() => {
    if (status !== "loading") pageArrived();
  }, [status]);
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
      <TitleBar open={setDialog} />
      {mobile && <MobileBusy />}
      {mobile ? <MobileSettings /> : <Transport />}
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <Timeline key={mobile ? "small" : "wide"} />
          <BottomPanel />
        </div>
        <SidePanel />
      </div>
      {mobile && <MobileTransport />}
      <Footer />
      <StarterDialog />
      <StudioDialogs open={dialog} close={() => setDialog(null)} />
      <StudioSplits />
      <StudioVoiceDialog />
      <StudioReverbDialog />
      <StudioMatchDialog />
      <StudioMidiDialog />
      <EffectPicker />
      <OthersMice />
    </div>
  );
}

export function StudioEditorPage() {
  const { id = "" } = useParams();
  return (
    <AuthGate>
      <Editor key={id} id={id} />
      <Toaster className="bottom-16 max-md:bottom-30" />
    </AuthGate>
  );
}
