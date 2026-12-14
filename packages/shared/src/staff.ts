import type { User } from "./auth";
import type { EngineState } from "./engine";
import type { Progress } from "./events";
import type { JobStage, SongKind } from "./song";

export type StaffJob = {
  id: string;
  label: string;
  stage: JobStage;
  error: string;
  owner: User | null;
  kind: SongKind | null;
  modelTier: string;
  songs: number;
  lane: "create" | "import";
  position: number;
  estimate: number;
  elapsed: number;
  where: string;
  progress: Progress | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type StaffJobs = { active: StaffJob[]; recent: StaffJob[] };

export type IncidentSource = "engine" | "yue2" | "flash" | "server";

export type Incident = {
  id: number;
  at: string;
  source: IncidentSource;
  kind: string;
  message: string;
  detail: string;
};

export type FailureGroup = {
  reason: string;
  count: number;
  lastSeen: string;
  example: string;
  users: number;
};

export type ProcessHealth = { state: EngineState; message: string };

export type ServerMonitor = {
  uptime: number;
  memory: { rss: number; heap: number };
  engine: ProcessHealth;
  yue2: ProcessHealth;
  window: { hours: number; done: number; failed: number; cancelled: number };
  failures: FailureGroup[];
  incidents: Incident[];
};
