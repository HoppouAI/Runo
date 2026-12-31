import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { pageArrived } from "./crossing";
import { useUi } from "./ui-store";
import { Sidebar } from "./sidebar";
import { PlayerBar } from "@/features/player/player-bar";
import { QueuePanel } from "@/features/player/queue-panel";
import { DetailsPanel } from "@/features/player/details-panel";
import { useKeyboardShortcuts } from "@/features/player/use-keyboard-shortcuts";
import { DropUpload } from "@/features/uploads/drop-upload";
import { UploadChoiceDialog } from "@/features/uploads/upload-choice";
import { Toaster } from "@/components/ui/toaster";
import { ArchiveTray } from "@/features/downloads/archive-tray";
import { OverwriteDialog } from "@/features/create/overwrite-guard";
import { MashupLyricsDialog } from "@/features/create/mashup-lyrics";
import { FillDialog } from "@/features/notes/use-in-create";
import { useServerEvents } from "@/lib/use-server-events";
import { AuthGate } from "@/features/auth/auth-gate";
import { useAudioElement } from "@/features/player/use-audio-element";
import { MiniPlayer, MobileSheets } from "@/features/player/mobile-player";
import { useIsMobile } from "@/lib/use-mobile";
import { MaintenanceBanner } from "@/features/maintenance/maintenance-banner";
import { MobileNav, MoreSheet } from "./mobile-nav";
import { SetupRedirect } from "@/features/setup/setup-redirect";
import { KeptCreatePage } from "@/features/create/create-page";

export function Shell() {
  return (
    <AuthGate>
      <SignedInShell />
    </AuthGate>
  );
}

function SignedInShell() {
  useServerEvents();
  useKeyboardShortcuts();
  useAudioElement();
  useEffect(pageArrived, []);
  const mobile = useIsMobile();
  if (mobile) return <MobileShell />;
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background-primary text-foreground-primary">
      <SetupRedirect />
      <MaintenanceBanner />
      <div className="relative flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <KeptCreatePage />
          <Outlet />
        </main>
        <QueuePanel />
        <DetailsPanel />
      </div>
      <PlayerBar />
      <DropUpload />
      <UploadChoiceDialog />
      <Toaster className="bottom-20">
        <ArchiveTray />
      </Toaster>
      <OverwriteDialog />
      <MashupLyricsDialog />
      <FillDialog />
    </div>
  );
}

function MobileShell() {
  const location = useLocation();
  const setSheet = useUi((s) => s.setMobileSheet);
  useEffect(() => setSheet(null), [location.key, setSheet]);
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background-primary pt-[env(safe-area-inset-top)] text-foreground-primary">
      <SetupRedirect />
      <MaintenanceBanner />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <KeptCreatePage />
        <Outlet />
      </main>
      <MiniPlayer />
      <MobileNav />
      <MobileSheets />
      <MoreSheet />
      <DropUpload />
      <UploadChoiceDialog />
      <Toaster className="bottom-[calc(8.5rem+env(safe-area-inset-bottom))]">
        <ArchiveTray />
      </Toaster>
      <OverwriteDialog />
      <MashupLyricsDialog />
      <FillDialog />
    </div>
  );
}
