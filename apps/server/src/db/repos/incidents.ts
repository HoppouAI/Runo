import type { FailureGroup, Incident, IncidentSource } from "@opensuno/shared";
import { nowIso, str, type Db, type Row } from "../database";

const keep = 500;

export function failureKey(error: string) {
  return error
    .replace(/[A-Za-z]:\\[^\s,)]+|\/[\w./-]+\/[\w.-]+/g, "<path>")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "<id>")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

export class IncidentsRepo {
  constructor(private db: Db) {}

  record(source: IncidentSource, kind: string, message: string, detail = "") {
    this.db.prepare("INSERT INTO incidents (at, source, kind, message, detail) VALUES ($at, $source, $kind, $message, $detail)").run({ at: nowIso(), source, kind, message: message.slice(0, 1000), detail: detail.slice(0, 60000) });
    this.db.prepare("DELETE FROM incidents WHERE id <= (SELECT MAX(id) FROM incidents) - $keep").run({ keep });
  }

  recent(limit = 100): Incident[] {
    const rows = this.db.prepare("SELECT * FROM incidents ORDER BY id DESC LIMIT $limit").all({ limit }) as Row[];
    return rows.map((r) => ({ id: Number(r.id), at: str(r.at), source: str(r.source) as IncidentSource, kind: str(r.kind), message: str(r.message), detail: str(r.detail) }));
  }

  clear() {
    this.db.exec("DELETE FROM incidents");
  }

  jobCounts(since: string) {
    const rows = this.db.prepare("SELECT stage, COUNT(*) AS n FROM jobs WHERE finished_at >= $since GROUP BY stage").all({ since }) as Row[];
    const count = (stage: string) => Number(rows.find((r) => r.stage === stage)?.n ?? 0);
    return { done: count("done"), failed: count("failed"), cancelled: count("cancelled") };
  }

  failures(since: string): FailureGroup[] {
    const rows = this.db.prepare("SELECT error, user_id, finished_at FROM jobs WHERE stage = 'failed' AND finished_at >= $since ORDER BY finished_at DESC").all({ since }) as Row[];
    const groups = new Map<string, FailureGroup & { owners: Set<string> }>();
    for (const r of rows) {
      const error = str(r.error) || "No reason was recorded";
      const key = failureKey(error);
      const g = groups.get(key) ?? { reason: key, count: 0, lastSeen: str(r.finished_at), example: error, users: 0, owners: new Set<string>() };
      g.count += 1;
      g.owners.add(str(r.user_id));
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 25).map(({ owners, ...g }) => ({ ...g, users: owners.size }));
  }
}
