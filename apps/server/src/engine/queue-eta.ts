import type { Db, Row } from "../db/database";
import type { Plan } from "./plan";

const storeKey = "queue-eta";
const fallbackSeconds = 60;

function exact(plan: Plan) {
  const cover = plan.base.task_type ?? "text2music";
  return `${plan.engine}|${plan.tier}|${plan.kind}|${cover}|${plan.needsLm ? 1 : 0}|${plan.clips}`;
}

function loose(plan: Plan) {
  return `${plan.engine}|${plan.tier}`;
}

export class QueueEta {
  private seconds: Record<string, number> = {};

  constructor(private db: Db) {
    try {
      const row = db.prepare("SELECT value FROM settings WHERE key = $key").get({ key: storeKey }) as Row | undefined;
      if (row) this.seconds = JSON.parse(String(row.value)) as Record<string, number>;
    } catch {
      this.seconds = {};
    }
  }

  estimate(plan: Plan) {
    return Math.round(this.seconds[exact(plan)] ?? this.seconds[loose(plan)] ?? this.seconds.all ?? fallbackSeconds);
  }

  record(plan: Plan, seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    for (const key of [exact(plan), loose(plan), "all"]) {
      const prev = this.seconds[key];
      this.seconds[key] = prev === undefined ? seconds : prev * 0.6 + seconds * 0.4;
    }
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run({ key: storeKey, value: JSON.stringify(this.seconds) });
  }
}
