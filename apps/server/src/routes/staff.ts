import { Hono } from "hono";
import type { JobStage, QueueLane, ServerMonitor, SongKind, StaffJob, StaffJobs } from "@runo/shared";
import type { AppContext } from "../context";
import { requireStaff } from "../auth/scope";
import { str, type Row } from "../db/database";

const activeStages = "('queued', 'lm', 'encode', 'synth', 'decode', 'post')";

export function staffRoutes(ctx: AppContext) {
  const app = new Hono();

  app.use("*", async (_c, next) => {
    requireStaff();
    await next();
  });

  const toJobs = (rows: Row[]): StaffJob[] => {
    const users = new Map(ctx.auth.users.list().map((u) => [u.id, u]));
    const queue = ctx.pipeline.snapshot();
    const progress = new Map(ctx.progress.snapshot().map((p) => [p.jobId, p]));
    const songInfo = ctx.db.prepare("SELECT kind, model_tier, COUNT(*) AS n FROM songs WHERE job_id = $id GROUP BY job_id");
    const place = (lane: QueueLane, id: string) => {
      const run = [lane.running, ...lane.also].find((r) => r?.jobId === id);
      if (run) return { position: 0, estimate: run.estimate, elapsed: run.elapsed, where: run.where };
      const i = lane.waiting.findIndex((w) => w.jobId === id);
      return i >= 0 ? { position: i + 1, estimate: lane.waiting[i]?.estimate ?? 0, elapsed: 0, where: "" } : null;
    };
    return rows.map((r) => {
      const id = str(r.id);
      const info = songInfo.get({ id }) as Row | undefined;
      const kind = info ? (str(info.kind) as SongKind) : null;
      const imported = place(queue.imports, id);
      const spot = place(queue, id) ?? imported ?? place(queue.side, id) ?? place(queue.yue2, id) ?? { position: -1, estimate: 0, elapsed: 0, where: "" };
      return {
        id,
        label: str(r.label),
        stage: str(r.stage) as JobStage,
        error: str(r.error),
        owner: users.get(str(r.user_id)) ?? null,
        kind,
        modelTier: info ? str(info.model_tier) : "",
        songs: info ? Number(info.n) : 0,
        lane: imported || kind === "upload" ? "import" : "create",
        ...spot,
        progress: progress.get(id) ?? null,
        createdAt: str(r.created_at),
        startedAt: r.started_at == null ? null : str(r.started_at),
        finishedAt: r.finished_at == null ? null : str(r.finished_at),
      };
    });
  };

  app.get("/jobs", (c) => {
    const active = ctx.db.prepare(`SELECT * FROM jobs WHERE stage IN ${activeStages} ORDER BY created_at ASC`).all() as Row[];
    const recent = ctx.db.prepare(`SELECT * FROM jobs WHERE stage NOT IN ${activeStages} ORDER BY COALESCE(finished_at, created_at) DESC LIMIT 40`).all() as Row[];
    const jobs = toJobs(active).sort((a, b) => (a.position < 0 ? 1e9 : a.position) - (b.position < 0 ? 1e9 : b.position) || (a.lane === b.lane ? 0 : a.lane === "create" ? -1 : 1));
    return c.json({ active: jobs, recent: toJobs(recent) } satisfies StaffJobs);
  });

  app.post("/jobs/:id/cancel", (c) => c.json({ ok: ctx.pipeline.cancel(c.req.param("id")) }));

  app.get("/monitor", (c) => {
    const hours = Math.min(24 * 90, Math.max(1, Number(c.req.query("hours")) || 24));
    const since = new Date(Date.now() - hours * 3600_000).toISOString();
    const engine = ctx.engine.status();
    const yue2 = ctx.yue2.status();
    const mem = process.memoryUsage();
    const body: ServerMonitor = {
      uptime: Math.round(process.uptime()),
      memory: { rss: mem.rss, heap: mem.heapUsed },
      engine: { state: engine.state, message: engine.message },
      yue2: { state: yue2.state, message: yue2.message },
      window: { hours, ...ctx.incidents.jobCounts(since) },
      failures: ctx.incidents.failures(since),
      incidents: ctx.incidents.recent(100),
    };
    return c.json(body);
  });

  app.delete("/incidents", (c) => {
    ctx.incidents.clear();
    return c.json({ ok: true });
  });

  return app;
}
