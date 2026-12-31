import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { User, UserStats } from "@runo/shared";
import { num, str, type Db, type Row } from "../database";
import { paths } from "../../config";
import { localUserId } from "../../auth/scope";
import { usersRoot } from "../../auth/folders";

const kindColumn: Record<string, keyof UserStats> = { song: "songs", cover: "covers", remaster: "remasters", extend: "extends", replace: "edits", edit: "edits", stem: "stems", layer: "stems", upload: "uploads" };
const storageTtlMs = 60_000;

async function du(dir: string): Promise<number> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let bytes = 0;
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) bytes += await du(full);
    else if (entry.isFile()) bytes += await stat(full).then((s) => s.size, () => 0);
  }
  return bytes;
}

export class StatsRepo {
  private storage = new Map<string, { bytes: number; at: number }>();

  constructor(private db: Db) {}

  private async storageFor(uid: string) {
    const hit = this.storage.get(uid);
    if (hit && Date.now() - hit.at < storageTtlMs) return hit.bytes;
    const dirs = uid === localUserId ? [paths.songs, paths.voices, paths.uploads, paths.studio, paths.voiceModels, paths.voiceTraining] : [resolve(usersRoot(), uid)];
    const bytes = (await Promise.all(dirs.map(du))).reduce((a, b) => a + b, 0);
    this.storage.set(uid, { bytes, at: Date.now() });
    return bytes;
  }

  async all(users: User[]): Promise<UserStats[]> {
    const blank = (user: User): UserStats => ({ user, songs: 0, covers: 0, remasters: 0, extends: 0, edits: 0, stems: 0, uploads: 0, liked: 0, failed: 0, trashed: 0, minutes: 0, playlists: 0, voices: 0, activeJobs: 0, lastSongAt: null, storageBytes: 0 });
    const out = new Map(users.map((u) => [u.id, blank(u)]));
    const kinds = this.db.prepare("SELECT user_id, kind, COUNT(*) AS n, SUM(duration) AS secs FROM songs WHERE deleted_at IS NULL AND hidden = 0 AND status = 'done' GROUP BY user_id, kind").all() as Row[];
    for (const r of kinds) {
      const s = out.get(str(r.user_id));
      const col = kindColumn[str(r.kind)];
      if (!s) continue;
      if (col) (s[col] as number) += num(r.n);
      s.minutes += num(r.secs) / 60;
    }
    const misc = this.db
      .prepare(
        `SELECT user_id,
          SUM(CASE WHEN deleted_at IS NULL AND liked = 1 THEN 1 ELSE 0 END) AS liked,
          SUM(CASE WHEN deleted_at IS NULL AND status = 'failed' THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS trashed,
          MAX(created_at) AS last
        FROM songs GROUP BY user_id`,
      )
      .all() as Row[];
    for (const r of misc) {
      const s = out.get(str(r.user_id));
      if (!s) continue;
      s.liked = num(r.liked);
      s.failed = num(r.failed);
      s.trashed = num(r.trashed);
      s.lastSongAt = r.last == null ? null : str(r.last);
    }
    const counts: [string, keyof UserStats][] = [
      ["SELECT user_id, COUNT(*) AS n FROM playlists GROUP BY user_id", "playlists"],
      ["SELECT user_id, COUNT(*) AS n FROM voices GROUP BY user_id", "voices"],
      ["SELECT user_id, COUNT(*) AS n FROM jobs WHERE stage IN ('queued', 'lm', 'encode', 'synth', 'decode', 'post') GROUP BY user_id", "activeJobs"],
    ];
    for (const [sql, col] of counts) {
      for (const r of this.db.prepare(sql).all() as Row[]) {
        const s = out.get(str(r.user_id));
        if (s) (s[col] as number) = num(r.n);
      }
    }
    await Promise.all([...out.values()].map(async (s) => (s.storageBytes = await this.storageFor(s.user.id))));
    return [...out.values()].map((s) => ({ ...s, minutes: Math.round(s.minutes) }));
  }
}
