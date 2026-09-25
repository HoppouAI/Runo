import { Outlet } from "react-router";
import { Sidebar } from "./sidebar";
import { PlayerBar } from "@/features/player/player-bar";
import { QueuePanel } from "@/features/player/queue-panel";
import { DetailsPanel } from "@/features/player/details-panel";
import { useKeyboardShortcuts } from "@/features/player/use-keyboard-shortcuts";
import { DropUpload } from "@/features/uploads/drop-upload";
import { UploadChoiceDialog } from "@/features/uploads/upload-choice";
import { Toaster } from "@/components/ui/toaster";
import { OverwriteDialog } from "@/features/create/overwrite-guard";
import { useServerEvents } from "@/lib/use-server-events";
import { AuthGate } from "@/features/auth/auth-gate";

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
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background-primary text-foreground-primary">
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <Outlet />
        </main>
        <QueuePanel />
        <DetailsPanel />
      </div>
      <PlayerBar />
      <DropUpload />
      <UploadChoiceDialog />
      <Toaster />
      <OverwriteDialog />
    </div>
  );
}
