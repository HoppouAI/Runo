import { createBrowserRouter, Navigate } from "react-router";
import { bindNavigate } from "@/lib/navigate";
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
import { StaffOnly } from "@/features/auth/staff-only";
import { StaffPage } from "@/features/staff/staff-page";
import { SharePage } from "@/features/share/share-page";
import { InvitePage } from "@/features/invites/invite-page";
import { InvitesPage } from "@/features/invites/invites-page";
import { RevisePage } from "@/features/revise/revise-page";
import { ConnectPage } from "@/features/connector/connect-page";

export const router = createBrowserRouter([
  { path: "/s/:token", Component: SharePage },
  { path: "/invite/:code", Component: InvitePage },
  { path: "/connect", Component: ConnectPage },
  { path: "/studio/join/:token", lazy: async () => ({ Component: (await import("@/features/studio/people/join-page")).StudioJoinPage }), HydrateFallback: () => <div className="h-dvh bg-background-primary" /> },
  { path: "/studio/preset/:token", lazy: async () => ({ Component: (await import("@/features/studio/preset-page")).StudioPresetPage }), HydrateFallback: () => <div className="h-dvh bg-background-primary" /> },
  { path: "/studio/:id", lazy: async () => ({ Component: (await import("@/features/studio/editor-page")).StudioEditorPage }), HydrateFallback: () => <div className="h-dvh bg-background-primary" /> },
  {
    path: "/",
    Component: Shell,
    children: [
      { index: true, element: <Navigate to="/create" replace /> },
      { path: "create", element: null },
      { path: "library", Component: LibraryPage },
      { path: "library/lyrics", element: <Navigate to="/notes" replace /> },
      { path: "library/:tab", Component: LibraryPage },
      { path: "voice", Component: VoicePage },
      { path: "voice/train", Component: VoicePage },
      { path: "notes", Component: NotesPage },
      { path: "notes/:id", Component: NotesPage },
      { path: "studio", lazy: async () => ({ Component: (await import("@/features/studio/studio-page")).StudioPage }) },
      { path: "guide", Component: GuidePage },
      { path: "guide/:tab", Component: GuidePage },
      { path: "song/:id", Component: SongPage },
      { path: "revise/:id", Component: RevisePage },
      { path: "playlist/:id", Component: PlaylistPage },
      { path: "lora-lab", element: <StaffOnly><LoraLabPage /></StaffOnly> },
      { path: "lora-lab/:tab", element: <StaffOnly><LoraLabPage /></StaffOnly> },
      { path: "invites", Component: InvitesPage },
      { path: "settings", Component: SettingsPage },
      { path: "settings/:tab", Component: SettingsPage },
      { path: "staff", element: <StaffOnly><StaffPage /></StaffOnly> },
      { path: "staff/:tab", element: <StaffOnly><StaffPage /></StaffOnly> },
      { path: "setup", element: <StaffOnly><SetupPage /></StaffOnly> },
      { path: "*", element: <Navigate to="/create" replace /> },
    ],
  },
]);

bindNavigate((to, options) => (typeof to === "number" ? router.navigate(to) : router.navigate(to, options)));
