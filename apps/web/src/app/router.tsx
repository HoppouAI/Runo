import { createBrowserRouter, Navigate } from "react-router";
import { bindNavigate } from "@/lib/navigate";
import { useSees } from "@/features/auth/use-parts";
import { cross } from "./crossing";
import { Shell } from "./shell";
import { LibraryPage } from "@/features/library/library-page";
import { VoicePage } from "@/features/voice-models/voice-page";
import { NotesPage } from "@/features/notes/notes-page";
import { GuidePage } from "@/features/guide/guide-page";
import { SongPage } from "@/features/song/song-page";
import { PlaylistPage } from "@/features/playlist/playlist-page";
import { LoraLabPage } from "@/features/loras/lora-lab-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { SetupPage } from "@/features/setup/setup-page";
import { GoHome, PartOnly } from "@/features/auth/part-only";
import { StaffOnly } from "@/features/auth/staff-only";
import { StaffPage } from "@/features/staff/staff-page";
import { SharePage } from "@/features/share/share-page";
import { InvitePage } from "@/features/invites/invite-page";
import { InvitesPage } from "@/features/invites/invites-page";
import { RevisePage } from "@/features/revise/revise-page";
import { ConnectPage } from "@/features/connector/connect-page";

function CreateRoute() {
  const sees = useSees();
  return sees("create") ? null : <GoHome />;
}

const blank = () => <div className="h-dvh bg-background-primary" />;
let before = (): string | null => null;
const project = /^\/studio\/[^/]+\/?$/;

async function goIn(): Promise<null> {
  const from = before();
  if (from !== null && !project.test(from)) await cross("in");
  return null;
}

async function goOut(): Promise<null> {
  const from = before();
  if (from !== null && project.test(from)) await cross("out");
  return null;
}

export const router = createBrowserRouter([
  { path: "/s/:token", Component: SharePage },
  { path: "/invite/:code", Component: InvitePage },
  { path: "/connect", Component: ConnectPage },
  { path: "/studio/join/:token", lazy: async () => ({ Component: (await import("@/features/studio/people/join-page")).StudioJoinPage }), HydrateFallback: blank },
  { path: "/studio/preset/:token", lazy: async () => ({ Component: (await import("@/features/studio/preset-page")).StudioPresetPage }), HydrateFallback: blank },
  { path: "/studio/:id", loader: goIn, lazy: async () => {
    const { StudioEditorPage } = await import("@/features/studio/editor-page");
    return { element: <PartOnly part="studio"><StudioEditorPage /></PartOnly> };
  }, HydrateFallback: blank },
  {
    path: "/",
    Component: Shell,
    loader: goOut,
    shouldRevalidate: () => false,
    HydrateFallback: blank,
    children: [
      { index: true, element: <GoHome /> },
      { path: "create", element: <CreateRoute /> },
      { path: "library", element: <PartOnly part="library"><LibraryPage /></PartOnly> },
      { path: "library/lyrics", element: <Navigate to="/notes" replace /> },
      { path: "library/:tab", element: <PartOnly part="library"><LibraryPage /></PartOnly> },
      { path: "voice", element: <PartOnly part="voice"><VoicePage /></PartOnly> },
      { path: "voice/train", element: <PartOnly part="voice"><VoicePage /></PartOnly> },
      { path: "notes", element: <PartOnly part="notes"><NotesPage /></PartOnly> },
      { path: "notes/:id", element: <PartOnly part="notes"><NotesPage /></PartOnly> },
      {
        path: "studio",
        lazy: async () => {
          const { StudioPage } = await import("@/features/studio/studio-page");
          return { element: <PartOnly part="studio"><StudioPage /></PartOnly> };
        },
      },
      { path: "guide", element: <PartOnly part="guide"><GuidePage /></PartOnly> },
      { path: "guide/:tab", element: <PartOnly part="guide"><GuidePage /></PartOnly> },
      { path: "song/:id", Component: SongPage },
      { path: "revise/:id", element: <PartOnly part="create"><RevisePage /></PartOnly> },
      { path: "playlist/:id", element: <PartOnly part="library"><PlaylistPage /></PartOnly> },
      { path: "lora-lab", element: <StaffOnly><LoraLabPage /></StaffOnly> },
      { path: "lora-lab/:tab", element: <StaffOnly><LoraLabPage /></StaffOnly> },
      { path: "invites", Component: InvitesPage },
      { path: "settings", Component: SettingsPage },
      { path: "settings/:tab", Component: SettingsPage },
      { path: "staff", element: <StaffOnly><StaffPage /></StaffOnly> },
      { path: "staff/:tab", element: <StaffOnly><StaffPage /></StaffOnly> },
      { path: "setup", element: <StaffOnly><SetupPage /></StaffOnly> },
      { path: "*", element: <GoHome /> },
    ],
  },
]);

before = () => (router.state.initialized ? router.state.location.pathname : null);
bindNavigate((to, options) => (typeof to === "number" ? router.navigate(to) : router.navigate(to, options)));
