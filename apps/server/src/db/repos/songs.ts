import { Song, toSongSummary, type SongFlag, type SongQuery, type SongPage, type SongStatus } from "@runo/shared";
import { bool, nowIso, num, str, type Db, type Row } from "../database";
import { refreshSearch, searchClauses, searchColumns } from "../search";
import { currentUserId } from "../../auth/scope";

const songTier = (tier: string, model: string) => (tier === "xl-studio" && model.includes("+turbo_studio") ? "turbo-studio" : tier);

const columns = [
  "id",
  "title",
  "caption",
  "lyrics",
  "instrumental",
  "kind",
  "task_type",
  "status",
  "error",
  "parent_id",
  "track",
  "workspace_id",
  "voice_id",
  "model_tier",
  "model_name",
  "duration",
  "bpm",
  "keyscale",
  "timesignature",
  "vocal_language",
  "seed",
  "liked",
  "disliked",
  "play_count",
  "has_latent",
  "art_seed",
  "request_json",
  "job_id",
  "created_at",
  "deleted_at",
  "hidden",
] as const;

const snake = (key: string) => key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

function rowToSong(row: Row): Song {
  return Song.parse({
    id: str(row.id),
    title: str(row.title),
    caption: str(row.caption),
    lyrics: str(row.lyrics),
    instrumental: bool(row.instrumental),
    kind: str(row.kind),
    taskType: str(row.task_type),
    status: str(row.status),
    error: str(row.error),
    parentId: row.parent_id == null ? null : str(row.parent_id),
    track: str(row.track),
    workspaceId: str(row.workspace_id),
    voiceId: row.voice_id == null ? null : str(row.voice_id),
    modelTier: row.model_tier == null ? null : songTier(str(row.model_tier), str(row.model_name)),
    modelName: str(row.model_name),
    duration: num(row.duration),
    bpm: num(row.bpm),
    keyscale: str(row.keyscale),
    timesignature: str(row.timesignature),
    vocalLanguage: str(row.vocal_language),
    seed: num(row.seed),
    liked: bool(row.liked),
    disliked: bool(row.disliked),
    playCount: num(row.play_count),
    hasLatent: bool(row.has_latent),
    artSeed: str(row.art_seed),
    createdAt: str(row.created_at),
    deletedAt: row.deleted_at == null ? null : str(row.deleted_at),
    requestJson: str(row.request_json),
    jobId: row.job_id == null ? null : str(row.job_id),
    ...(bool(row.hidden) ? { hidden: true } : {}),
  });
}

function toParam(value: unknown) {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === undefined) return null;
  return value as string | number | null;
}

const filterSql: Record<SongQuery["filter"], string> = {
  all: "deleted_at IS NULL",
  liked: "deleted_at IS NULL AND liked = 1",
  uploads: "deleted_at IS NULL AND kind = 'upload'",
  covers: "deleted_at IS NULL AND kind IN ('cover', 'remaster')",
  extensions: "deleted_at IS NULL AND kind IN ('extend', 'replace')",
  stems: "deleted_at IS NULL AND kind IN ('stem', 'layer')",
  trash: "deleted_at IS NOT NULL",
};

const sortSql: Record<SongQuery["sort"], string> = {
  newest: "created_at DESC",
  oldest: "created_at ASC",
  title: "title COLLATE NOCASE ASC, created_at DESC",
  duration: "duration DESC, created_at DESC",
  liked: "liked DESC, created_at DESC",
};

const kindFlags: Partial<Record<SongFlag, string[]>> = {
  uploads: ["upload"],
  songs: ["song"],
  covers: ["cover"],
  remasters: ["remaster"],
  extensions: ["extend", "replace"],
  stems: ["stem", "layer"],
  voices: ["voice"],
};

function flagClauses(query: SongQuery, params: Record<string, string | number>) {
  const where: string[] = [];
  const flags = new Set(query.flags);
  const kinds = query.flags.flatMap((f) => kindFlags[f] ?? []);
  if (kinds.length) {
    kinds.forEach((k, i) => (params[`kind${i}`] = k));
    where.push(`kind IN (${kinds.map((_, i) => `$kind${i}`).join(", ")})`);
  }
  if (flags.has("liked")) where.push("liked = 1");
  if (flags.has("disliked")) where.push("disliked = 1");
  if (flags.has("instrumental")) where.push("instrumental = 1");
  if (flags.has("vocals")) where.push("instrumental = 0");
  if (query.hideDisliked && !flags.has("disliked")) where.push("disliked = 0");
  if (query.hideStems && !flags.has("stems")) where.push("kind NOT IN ('stem', 'layer')");
  return where;
}

export class SongsRepo {
  constructor(private db: Db) {}

  insert(song: Song, jobId: string | null) {
    const values: Record<string, string | number | null> = { job_id: jobId, user_id: currentUserId(), hidden: 0 };
    for (const [key, value] of Object.entries(song)) if (key !== "jobId") values[snake(key)] = toParam(value);
    Object.assign(values, searchColumns(song));
    const all = [...columns, "search_title", "search_body", "user_id"];
    const names = all.join(", ");
    const params = all.map((c) => `$${c}`).join(", ");
    this.db.prepare(`INSERT INTO songs (${names}) VALUES (${params})`).run(values);
    return song;
  }

  get(id: string): Song | null {
    const row = this.db.prepare("SELECT * FROM songs WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? rowToSong(row) : null;
  }

  update(id: string, patch: Partial<Omit<Song, "id">>): Song | null {
    const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return this.get(id);
    const sets = entries.map(([k]) => `${snake(k)} = $${k}`).join(", ");
    const params: Record<string, string | number | null> = { id, uid: currentUserId() };
    for (const [k, v] of entries) params[k] = toParam(v);
    this.db.prepare(`UPDATE songs SET ${sets} WHERE id = $id AND user_id = $uid`).run(params);
    if (entries.some(([k]) => k === "title" || k === "caption" || k === "lyrics")) refreshSearch(this.db, id);
    return this.get(id);
  }

  setStatus(id: string, status: SongStatus, error = "") {
    return this.update(id, { status, error });
  }

  list(query: SongQuery): SongPage {
    const where = [filterSql[query.filter], "songs.user_id = $uid", "songs.hidden = 0"];
    const params: Record<string, string | number> = { uid: currentUserId() };
    if (query.workspaceId) {
      where.push("workspace_id = $workspaceId");
      params.workspaceId = query.workspaceId;
    }
    where.push(...flagClauses(query, params));
    const search = searchClauses(query.search, params);
    if (search) where.push(...search.where);
    let from = "songs";
    if (query.playlistId) {
      from = "songs JOIN playlist_songs ps ON ps.song_id = songs.id";
      where.push("ps.playlist_id = $playlistId");
      params.playlistId = query.playlistId;
    }
    const sorted = query.playlistId ? "ps.position ASC" : sortSql[query.sort];
    const ranked = !!search && !query.playlistId && query.sort === "newest";
    const order = ranked ? `${search.rank}, ${sorted}` : sorted;
    const clause = where.join(" AND ");
    const total = num((this.db.prepare(`SELECT COUNT(*) AS n FROM ${from} WHERE ${clause}`).get(params) as Row).n);
    const rows = this.db
      .prepare(`SELECT songs.* FROM ${from} WHERE ${clause} ORDER BY ${order} LIMIT $limit OFFSET $offset`)
      .all({ ...(ranked ? search.rankParams : params), limit: query.pageSize, offset: (query.page - 1) * query.pageSize }) as Row[];
    return { items: rows.map((row) => toSongSummary(rowToSong(row))), total, page: query.page, pageSize: query.pageSize };
  }

  byJob(jobId: string): Song[] {
    const rows = this.db.prepare("SELECT * FROM songs WHERE job_id = $jobId AND user_id = $uid ORDER BY created_at ASC").all({ jobId, uid: currentUserId() }) as Row[];
    return rows.map(rowToSong);
  }

  children(parentId: string): Song[] {
    const rows = this.db.prepare("SELECT * FROM songs WHERE parent_id = $parentId AND user_id = $uid AND deleted_at IS NULL ORDER BY created_at DESC").all({ parentId, uid: currentUserId() }) as Row[];
    return rows.map(rowToSong);
  }

  softDelete(id: string) {
    return this.update(id, { deletedAt: nowIso() });
  }

  trashedIds(workspaceId?: string): string[] {
    const where = workspaceId ? " AND workspace_id = $workspaceId" : "";
    const rows = this.db.prepare(`SELECT id FROM songs WHERE user_id = $uid AND deleted_at IS NOT NULL${where}`).all({ uid: currentUserId(), ...(workspaceId ? { workspaceId } : {}) }) as Row[];
    return rows.map((r) => String(r.id));
  }

  restore(id: string) {
    return this.update(id, { deletedAt: null });
  }

  hardDelete(id: string) {
    if (!this.get(id)) return;
    this.db.prepare("DELETE FROM playlist_songs WHERE song_id = $id").run({ id });
    this.db.prepare("DELETE FROM song_shares WHERE song_id = $id").run({ id });
    this.db.prepare("DELETE FROM songs WHERE id = $id").run({ id });
  }

  incrementPlay(id: string) {
    this.db.prepare("UPDATE songs SET play_count = play_count + 1 WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  endedBefore(cutoff: string): { id: string; userId: string }[] {
    const rows = this.db
      .prepare("SELECT s.id, s.user_id FROM songs s LEFT JOIN jobs j ON j.id = s.job_id WHERE s.status IN ('failed', 'cancelled') AND COALESCE(j.finished_at, s.created_at) < $cutoff")
      .all({ cutoff }) as Row[];
    return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id) }));
  }

  unusedHidden(cutoff: string): { id: string; userId: string }[] {
    const rows = this.db
      .prepare("SELECT s.id, s.user_id FROM songs s WHERE s.hidden = 1 AND s.status = 'done' AND s.created_at < $cutoff AND NOT EXISTS (SELECT 1 FROM songs c WHERE c.parent_id = s.id)")
      .all({ cutoff }) as Row[];
    return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id) }));
  }

  markStaleAsFailed() {
    this.db
      .prepare("UPDATE songs SET status = 'failed', error = 'Runo was restarted while this song was generating' WHERE status IN ('queued', 'planning', 'generating', 'finishing')")
      .run();
  }
}
