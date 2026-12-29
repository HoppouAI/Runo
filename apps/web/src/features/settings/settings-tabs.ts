import { AudioWaveform, Cable, HardDrive, ListChecks, MicVocal, Monitor, Music4, Server, Sparkles, Split, Users, Wand2, Zap, type LucideIcon } from "lucide-react";
import type { Settings } from "@runo/shared";

export type SettingsScope = "you" | "server";

export type TabProps = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

type TabDef = { id: string; label: string; blurb: string; icon: LucideIcon; scope: SettingsScope; group: string };

export const settingsTabs = [
  { id: "general", group: "Personal", label: "Personal", icon: Sparkles, scope: "you", blurb: "Your own defaults for creating, uploads and covers. They only change your songs." },
  { id: "connector", group: "Connector", label: "Connector", icon: Cable, scope: "you", blurb: "Use Runo from Claude, ChatGPT and other AI apps." },
  { id: "flash", group: "Models", label: "ACE Music Flash", icon: Zap, scope: "server", blurb: "Flash's language model, how it writes songs, and how covers hear the original." },
  { id: "ace", group: "Models", label: "ACE-Step", icon: AudioWaveform, scope: "server", blurb: "ACE-Step's sound models and composers, the values every song uses, and how it uses the graphics card." },
  { id: "yue2", group: "Models", label: "YuE2", icon: Music4, scope: "server", blurb: "The model that writes a lead sheet before it sings: its parts, defaults and memory." },
  { id: "stems", group: "Models", label: "Stem splitting", icon: Split, scope: "server", blurb: "The model that pulls songs apart into vocals, drums, bass and the rest, for Extract Stems and Studio." },
  { id: "voice", group: "Models", label: "Voice conversion", icon: MicVocal, scope: "server", blurb: "The file Voice Conversion and Convert Voice in Studio run on." },
  { id: "picker", group: "Models", label: "Model picker", icon: ListChecks, scope: "server", blurb: "The default model, and which models people can pick on Create." },
  { id: "system", group: "Server", label: "Engine", icon: Monitor, scope: "server", blurb: "The Runo engine every model runs in, the graphics card it uses, its memory and the log." },
  { id: "servers", group: "Server", label: "Servers", icon: Server, scope: "server", blurb: "Other computers that make songs for this one, and how the queue is shared between them." },
  { id: "storage", group: "Server", label: "Storage", icon: HardDrive, scope: "server", blurb: "What takes up space on this computer, and where models and LoRAs live." },
  { id: "ai", group: "AI", label: "AI", icon: Wand2, scope: "server", blurb: "Who listens to imports and writes styles and lyrics, plus every key, server and local model they can use." },
  { id: "access", group: "Access", label: "Access", icon: Users, scope: "server", blurb: "The site name and icon, Discord sign in, limits and everyone who uses this server." },
] as const satisfies readonly TabDef[];

export type SettingsTabId = (typeof settingsTabs)[number]["id"];

export const tabAliases: Record<string, SettingsTabId> = {
  advanced: "general",
  covers: "general",
  models: "flash",
  generation: "ace",
  engine: "ace",
  offload: "servers",
  helpers: "ai",
  connections: "ai",
  integrations: "ai",
  mcp: "connector",
  connectors: "connector",
  site: "access",
  people: "access",
  accounts: "access",
};

export const tabPath = (id: SettingsTabId) => (id === "general" ? "/settings" : `/settings/${id}`);
