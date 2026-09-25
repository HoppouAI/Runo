import { Job, type JobStage } from "@opensuno/shared";
import { nowIso, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const activeStages = "('queued', 'lm', 'encode', 'synth', 'decode', 'post')";

export class JobsRepo {
  constructor(private db: Db) {}

  insert(id: string, label: string, payload: unknown): Job {
    const createdAt = nowIso();
    this.db
      .prepare("INSERT INTO jobs (id, stage, label, payload_json, created_at, user_id) VALUES ($id, 'queued', $label, $payload, $createdAt, $uid)")
      .run({ id, label, payload: JSON.stringify(payload), createdAt, uid: currentUserId() });
    return this.get(id) as Job;
  }

  get(id: string): Job | null {
    const row = this.db.prepare("SELECT * FROM jobs WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? this.toJob(row) : null;
  }

  payload<T>(id: string): T | null {
    const row = this.db.prepare("SELECT payload_json FROM jobs WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? (JSON.parse(str(row.payload_json)) as T) : null;
  }

  setStage(id: string, stage: JobStage, error = ""): Job | null {
    const now = nowIso();
    const finished = stage === "done" || stage === "failed" || stage === "cancelled";
    this.db
      .prepare(
        "UPDATE jobs SET stage = $stage, error = $error, started_at = COALESCE(started_at, $now), finished_at = CASE WHEN $finished = 1 THEN $now ELSE finished_at END WHERE id = $id AND user_id = $uid",
      )
      .run({ id, stage, error, now, finished: finished ? 1 : 0, uid: currentUserId() });
    return this.get(id);
  }

  active(): Job[] {
    const rows = this.db.prepare(`SELECT * FROM jobs WHERE stage IN ${activeStages} AND user_id = $uid ORDER BY created_at ASC`).all({ uid: currentUserId() }) as Row[];
    return rows.map((r) => this.toJob(r));
  }

  recent(limit = 20): Job[] {
    const rows = this.db.prepare("SELECT * FROM jobs WHERE user_id = $uid ORDER BY created_at DESC LIMIT $limit").all({ limit, uid: currentUserId() }) as Row[];
    return rows.map((r) => this.toJob(r));
  }

  markStaleAsFailed() {
    this.db
      .prepare(`UPDATE jobs SET stage = 'failed', error = 'OpenSuno was restarted while this job was running', finished_at = $now WHERE stage IN ${activeStages}`)
      .run({ now: nowIso() });
  }

  private toJob(row: Row): Job {
    const id = str(row.id);
    const ids = this.db.prepare("SELECT id FROM songs WHERE job_id = $id ORDER BY created_at ASC").all({ id }) as Row[];
    return Job.parse({
      id,
      stage: str(row.stage),
      songIds: ids.map((r) => str(r.id)),
      label: str(row.label),
      error: str(row.error),
      createdAt: str(row.created_at),
      startedAt: row.started_at == null ? null : str(row.started_at),
      finishedAt: row.finished_at == null ? null : str(row.finished_at),
    });
  }
}
