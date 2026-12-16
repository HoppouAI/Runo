import { AudioWaveform, Globe, HardDrive, KeyRound, ListChecks, Monitor, Music4, Server, SlidersHorizontal, Sparkles, Users, Wand2, Zap, type LucideIcon } from "lucide-react";
import type { Settings } from "@runo/shared";

export type SettingsScope = "you" | "server";

export type TabProps = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

type TabDef = { id: string; label: string; blurb: string; icon: LucideIcon; scope: SettingsScope; group: string };

export const settingsTabs = [
  { id: "general", group: "Personal", label: "General", icon: Sparkles, scope: "you", blurb: "Defaults for the Create page and for audio you bring in." },
  { id: "advanced", group: "Personal", label: "Advanced", icon: SlidersHorizontal, scope: "you", blurb: "Finer control over how your songs get made: what covers borrow from the original, and how songs are planned." },
  { id: "ace", group: "Models", label: "ACE-Step", icon: AudioWaveform, scope: "server", blurb: "ACE-Step's sound models and composers, the values every song uses, and how it uses the graphics card." },
  { id: "yue2", group: "Models", label: "YuE2", icon: Music4, scope: "server", blurb: "The model that writes a lead sheet before it sings: its parts, defaults and memory." },
  { id: "flash", group: "Models", label: "ACE Music Flash", icon: Zap, scope: "server", blurb: "Flash's language model, how it writes songs, and how covers hear the original." },
  { id: "picker", group: "Models", label: "Model picker", icon: ListChecks, scope: "server", blurb: "The default model, and which models people can pick on Create." },
  { id: "system", group: "Server", label: "Engine", icon: Monitor, scope: "server", blurb: "The Runo engine every model runs in, the graphics card it uses, extra features and the log." },
  { id: "servers", group: "Server", label: "Servers", icon: Server, scope: "server", blurb: "Other computers that make songs for this one, and how the queue is shared between them." },
  { id: "storage", group: "Server", label: "Storage", icon: HardDrive, scope: "server", blurb: "What takes up space on this computer, and where models and LoRAs live." },
  { id: "helpers", group: "AI", label: "AI helpers", icon: Wand2, scope: "server", blurb: "Who listens to imported songs, and who writes styles and lyrics when someone asks." },
  { id: "connections", group: "AI", label: "Connections", icon: KeyRound, scope: "server", blurb: "API keys, servers and local models the AI helpers can use." },
  { id: "site", group: "Access", label: "Site and sign in", icon: Globe, scope: "server", blurb: "The site name and icon, the public address and Discord sign in." },
  { id: "people", group: "Access", label: "People", icon: Users, scope: "server", blurb: "Roles and limits for everyone who uses this server." },
] as const satisfies readonly TabDef[];

export type SettingsTabId = (typeof settingsTabs)[number]["id"];

export const tabAliases: Record<string, SettingsTabId> = { covers: "advanced", models: "ace", generation: "ace", engine: "ace", integrations: "helpers", accounts: "people", offload: "servers" };

export const tabPath = (id: SettingsTabId) => (id === "general" ? "/settings" : `/settings/${id}`);
