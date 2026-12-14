import { Boxes, Cpu, Disc3, Globe, HardDrive, KeyRound, ListChecks, Server, SlidersHorizontal, Sparkles, Users, Wand2, type LucideIcon } from "lucide-react";
import type { Settings } from "@runo/shared";

export type SettingsScope = "you" | "server";

export type TabProps = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

type TabDef = { id: string; label: string; blurb: string; icon: LucideIcon; scope: SettingsScope };

export const settingsTabs = [
  { id: "general", label: "General", icon: Sparkles, scope: "you", blurb: "Defaults for the Create page and for audio you bring in." },
  { id: "covers", label: "Covers and YuE2", icon: Disc3, scope: "you", blurb: "What covers borrow from the original, and how YuE2 plans your songs." },
  { id: "models", label: "Models", icon: Boxes, scope: "server", blurb: "Download and pick the sound model, composer and decoder this server renders with." },
  { id: "generation", label: "Generation", icon: SlidersHorizontal, scope: "server", blurb: "Fixed values for the sampler and the composer on every song anyone makes on this server." },
  { id: "picker", label: "Model picker", icon: ListChecks, scope: "server", blurb: "Choose which models people can pick on Create and what the picker says about each one." },
  { id: "engine", label: "Engine", icon: Cpu, scope: "server", blurb: "Start, stop and tune the engines that render songs." },
  { id: "servers", label: "Servers", icon: Server, scope: "server", blurb: "Other computers that make songs for this one, and how the queue is shared between them." },
  { id: "helpers", label: "AI helpers", icon: Wand2, scope: "server", blurb: "Who listens to imported songs, and who writes styles and lyrics when someone asks." },
  { id: "connections", label: "Connections", icon: KeyRound, scope: "server", blurb: "API keys, servers and local models the AI helpers can use." },
  { id: "storage", label: "Storage", icon: HardDrive, scope: "server", blurb: "What takes up space on this computer, and where models and LoRAs live." },
  { id: "site", label: "Site and sign in", icon: Globe, scope: "server", blurb: "The site name and icon, the public address and Discord sign in." },
  { id: "people", label: "People", icon: Users, scope: "server", blurb: "Roles and limits for everyone who uses this server." },
] as const satisfies readonly TabDef[];

export type SettingsTabId = (typeof settingsTabs)[number]["id"];

export const tabAliases: Record<string, SettingsTabId> = { advanced: "generation", integrations: "helpers", accounts: "people", offload: "servers" };

export const tabPath = (id: SettingsTabId) => (id === "general" ? "/settings" : `/settings/${id}`);
