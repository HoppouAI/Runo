import type { QueueRunning } from "@runo/shared";
import type { SettingsRepo } from "../db/repos/settings";
import type { FlashSupervisor } from "./flash/supervisor";
import type { QueuedJob } from "./pipeline";
import type { QueueEta, Workload } from "./queue-eta";
import type { Need, RemoteServer } from "./servers";
import type { EngineSupervisor } from "./supervisor";
import { rvcReadyHere, voiceSetupHere } from "./voice-ready";
import { yue2Parallel } from "./yue2/run";

export type Run = { id: string; abort: AbortController; item: QueuedJob; startedAt: number; server: RemoteServer | null; local: boolean };
export type Spot = { server: RemoteServer | null; local: boolean };

type Deps = { engine: EngineSupervisor; flash: FlashSupervisor; settings: SettingsRepo; eta: QueueEta };

const plainFlash = (item: QueuedJob) => item.plan.engine === "flash" && !item.separation && item.plan.kind === "song" && !item.plan.flashKeep && !item.plan.needsLyrics && !item.plan.extras?.mashup_song_ids?.length;
const loraOf = (item: QueuedJob) => `${item.plan.flash?.lora ?? ""}|${item.plan.flash?.lora_scale ?? ""}|${item.plan.flash?.dit_lora ?? ""}|${item.plan.flash?.dit_lora_scale ?? ""}`;

export function fairOrder(queue: QueuedJob[], lastServed: Map<string, number>, from: number) {
  const served = new Map(lastServed);
  const left = [...queue];
  const out: QueuedJob[] = [];
  let turn = from;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if ((served.get(left[i]?.owner?.id ?? "") ?? -1) < (served.get(left[best]?.owner?.id ?? "") ?? -1)) best = i;
    }
    const [next] = left.splice(best, 1) as [QueuedJob];
    served.set(next.owner?.id ?? "", turn++);
    out.push(next);
  }
  return out;
}

export class Dispatch {
  readonly runs = new Map<string, Run>();

  constructor(
    private deps: Deps,
    private workload: (item: QueuedJob) => Workload,
  ) {}

  localRun() {
    return [...this.runs.values()].find((r) => r.local) ?? null;
  }

  making(serverId: string) {
    return [...this.runs.values()].filter((r) => r.server?.id === serverId).length;
  }

  workloadOn(item: QueuedJob, server: RemoteServer | null): Workload {
    const w = this.workload(item);
    return server ? { ...w, model: `${w.model}@${server.id}`, lm: `${w.lm}@${server.id}`, vae: `${w.vae}@${server.id}` } : w;
  }

  estimate(item: QueuedJob, server: RemoteServer | null) {
    return this.deps.eta.estimate(this.workloadOn(item, server));
  }

  private need(item: QueuedJob): Need {
    const { plan } = item;
    if (plan.engine === "flash") return { flash: true };
    const base = plan.base;
    return { dit: String(base.synth_model ?? ""), lm: plan.needsLm || plan.remix ? String(base.lm_model ?? "") : undefined, vae: base.vae_model || undefined, adapter: base.adapter || undefined };
  }

  private remote(item: QueuedJob) {
    const { plan } = item;
    if (item.separation || plan.engine === "yue2") return [];
    const rvc = item.conversion?.voice.kind === "rvc";
    if (item.conversion) return this.deps.engine.servers.all().filter((s) => s.usable("voice", { rvc }) && !item.avoid?.has(s.id));
    if (plan.engine === "ace" && !plan.base.synth_model) return [];
    return this.deps.engine.servers.able(this.need(item)).filter((s) => !item.avoid?.has(s.id));
  }

  private prepsHere(item: QueuedJob) {
    const { plan } = item;
    const split = item.conversion?.split;
    if (split) return !this.deps.engine.servers.usable("stems", { sep: split.models });
    if (yue2Parallel(this.deps)) return false;
    return plan.engine === "flash" && (plan.kind === "cover" || !!plan.flashKeep || (plan.extras?.mashup_song_ids?.length ?? 0) > 0);
  }

  private localCan(item: QueuedJob) {
    if (item.conversion) return item.conversion.voice.kind === "rvc" ? rvcReadyHere(this.deps.engine) : voiceSetupHere(this.deps.engine) === "ready";
    if (item.plan.engine === "flash") return this.deps.flash.status().state !== "missing";
    if (item.plan.engine === "yue2") return true;
    return this.deps.engine.canGenerate();
  }

  private lane(server: RemoteServer | null, item: QueuedJob) {
    if (!server) return "local";
    return server.both() ? `${server.id}|${item.plan.engine}` : server.id;
  }

  private options(item: QueuedJob): Spot[] {
    const servers = this.remote(item);
    const tied = this.prepsHere(item);
    const spots: Spot[] = servers.map((server) => ({ server, local: tied }));
    const here = this.localCan(item) || servers.length === 0;
    if (here && (servers.length === 0 || this.deps.settings.server().localSongs)) spots.push({ server: null, local: true });
    return spots;
  }

  joins(item: QueuedJob) {
    if (!plainFlash(item) || this.deps.flash.freeSlots() < 1) return false;
    const here = [...this.runs.values()].filter((r) => r.local);
    return here.length > 0 && here.every((r) => !r.server && r.item.plan.engine === "flash" && this.deps.flash.holding(r.id) && loraOf(r.item) === loraOf(item));
  }

  place(item: QueuedJob, localFree: boolean, join = false): Spot | null {
    const busy = new Set([...this.runs.values()].map((r) => this.lane(r.server, r.item)));
    if (join) busy.delete("local");
    const free = this.options(item).filter((s) => (!s.local || localFree) && !busy.has(this.lane(s.server, item)));
    let best: Spot | null = null;
    let bestTime = Infinity;
    for (const spot of free) {
      const untried = spot.server && !this.deps.eta.knows(this.workloadOn(item, spot.server));
      const time = untried ? 0 : this.estimate(item, spot.server);
      if (time < bestTime) {
        best = spot;
        bestTime = time;
      }
    }
    return best;
  }

  running(): QueueRunning[] {
    const now = Date.now();
    return [...this.runs.values()]
      .sort((a, b) => a.startedAt - b.startedAt)
      .map((r) => {
        const phases = this.deps.eta.phases(this.workloadOn(r.item, r.server));
        return { jobId: r.id, estimate: phases.reduce((t, p) => t + p.estimate, 0), elapsed: (now - r.startedAt) / 1000, phases, where: r.server?.name() ?? "" };
      });
  }

  waits(order: QueuedJob[]) {
    const now = Date.now();
    const clocks = new Map<string, number>();
    for (const r of this.runs.values()) {
      const left = Math.max(0, this.estimate(r.item, r.server) - (now - r.startedAt) / 1000);
      clocks.set(this.lane(r.server, r.item), left);
      if (r.local && r.server) clocks.set("local", Math.max(clocks.get("local") ?? 0, left));
    }
    return order.map((item) => {
      let best: { lane: string; start: number; end: number; local: boolean } | null = null;
      for (const spot of this.options(item)) {
        const lane = this.lane(spot.server, item);
        const start = Math.max(clocks.get(lane) ?? 0, spot.local ? (clocks.get("local") ?? 0) : 0);
        const end = start + this.estimate(item, spot.server);
        if (!best || end < best.end) best = { lane, start, end, local: spot.local };
      }
      if (!best) return 0;
      clocks.set(best.lane, best.end);
      if (best.local) clocks.set("local", best.end);
      return Math.round(best.start);
    });
  }
}
