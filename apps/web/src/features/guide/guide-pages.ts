import type { JSX } from "react";
import { StartSection } from "./sections/start";
import { CreateSection } from "./sections/create";
import { CoversSection } from "./sections/covers";
import { LibrarySection } from "./sections/library";
import { PlayerSection } from "./sections/player";
import { VoicesSection } from "./sections/voices";
import { VoiceConversionSection } from "./sections/voice-conversion";
import { ModelsSection } from "./sections/models";
import { StudioSection } from "./sections/studio";
import { ConnectorSection } from "./sections/connector";
import { SettingsSection } from "./sections/settings";
import { FaqSection } from "./sections/faq";

export const guidePages = [
  { value: "start", label: "Start here", group: "Getting started", description: "What Runo is, how to make your first song, and what the engine badge is telling you.", Section: StartSection },
  { value: "create", label: "Create", group: "Making music", description: "Every part of the Create page, from the song description and lyrics to More Options.", Section: CreateSection },
  { value: "covers", label: "Covers and edits", group: "Making music", description: "Covers, extends, stems, added parts and quick edits made from songs you already have.", Section: CoversSection },
  { value: "voices", label: "Voices", group: "Making music", description: "Turn a song into a reusable voice and have it sing new songs.", Section: VoicesSection },
  { value: "voice-conversion", label: "Voice Conversion", group: "Making music", description: "Sing a song or a vocal again with a voice you trained, on its own page or in Studio.", Section: VoiceConversionSection },
  { value: "models", label: "Models", group: "Making music", description: "How a song gets made, which model fits which job, and how much video memory each one needs.", Section: ModelsSection },
  { value: "studio", label: "Studio", group: "Using Runo", description: "Folders, working together, tuning vocals, automation, VST plugins and SoundFonts.", Section: StudioSection },
  { value: "library", label: "Library", group: "Using Runo", description: "Finding, sorting and managing everything you have made or uploaded.", Section: LibrarySection },
  { value: "player", label: "Player", group: "Using Runo", description: "The player bar, the queue, downloads and keyboard shortcuts.", Section: PlayerSection },
  { value: "connector", label: "Connector", group: "Using Runo", description: "Let Claude, ChatGPT and other AI apps make songs and work in Studio for you.", Section: ConnectorSection },
  { value: "settings", label: "Settings", group: "Using Runo", description: "What each Settings page controls and how to reset things.", Section: SettingsSection },
  { value: "faq", label: "FAQ", group: "Help", description: "Answers to the usual questions about sound, lyrics, covers and hardware.", Section: FaqSection },
] as const satisfies readonly { value: string; label: string; group: string; description: string; Section: () => JSX.Element }[];

export type GuideTab = (typeof guidePages)[number]["value"];
export type GuidePage = (typeof guidePages)[number];

export const guideGroups = [...new Set(guidePages.map((p) => p.group))];

export const guidePath = (page: GuideTab, anchor?: string) => `${page === "start" ? "/guide" : `/guide/${page}`}${anchor ? `#${anchor}` : ""}`;
