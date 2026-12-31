import { gunzipSync, gzipSync } from "node:zlib";
import { mergeStudioDocs, sameValue, StudioDoc, studioAssetIds, type StudioAsset, type StudioHistoryEntry, type StudioPerson, type StudioProject, type StudioProjectSummary, type StudioRight, studioRefusals } from "@runo/shared";
import { HTTPException } from "hono/http-exception";
import { newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";
import { StudioFoldersRepo } from "./studio-folders";
import { StudioPeopleRepo } from "./studio-people";
import { StudioPresetsRepo } from "./studio-presets";

export type StoredAsset = StudioAsset & { ext: string; userId: string };
type Change = { source: string; label: string };

const summaryColumns =
  "id, user_id, title, bpm, track_count, rev, created_at, updated_at, deleted_at, CASE WHEN user_id = $uid THEN folder_id ELSE (SELECT m.folder_id FROM studio_members m WHERE m.project_id = studio_projects.id AND m.user_id = $uid) END AS place";
const joined = "id IN (SELECT project_id FROM studio_members WHERE user_id = $uid)";
const reachable = `deleted_at IS NULL AND (user_id = $uid OR ${joined})`;
const readable = `(user_id = $uid OR id IN (SELECT s.asset_id FROM studio_shared_assets s JOIN studio_projects p ON p.id = s.project_id WHERE p.user_id = $uid OR (p.deleted_at IS NULL AND p.id IN (SELECT project_id FROM studio_members WHERE user_id = $uid))))`;
const historyKept = 40;
export const fontExt = ".sf2";

const pack = (doc: StudioDoc) => gzipSync(JSON.stringify(doc), { level: 4 });
const unpack = (blob: unknown) => StudioDoc.parse(JSON.parse(gunzipSync(blob as Uint8Array).toString("utf8")));

export class StudioRepo {
  readonly folders: StudioFoldersRepo;
  readonly people: StudioPeopleRepo;
  readonly presets: StudioPresetsRepo;
  onAsset: (projectId: string, assetId: string) => void = () => undefined;

  constructor(private db: Db) {
    this.folders = new StudioFoldersRepo(db);
    this.people = new StudioPeopleRepo(db);
    this.presets = new StudioPresetsRepo(db, this.people);
  }

  list(): StudioProjectSummary[] {
    const rows = this.db.prepare(`SELECT ${summaryColumns} FROM studio_projects WHERE ${reachable} ORDER BY updated_at DESC`).all({ uid: currentUserId() }) as Row[];
    return this.summaries(rows);
  }

  trash(): StudioProjectSummary[] {
    const rows = this.db.prepare(`SELECT ${summaryColumns} FROM studio_projects WHERE user_id = $uid AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`).all({ uid: currentUserId() }) as Row[];
    return this.summaries(rows);
  }

  can(id: string) {
    return !!this.db.prepare(`SELECT 1 FROM studio_projects WHERE id = $id AND ${reachable}`).get({ id, uid: currentUserId() });
  }

  may(id: string, right: StudioRight) {
    return this.people.rights(id, currentUserId())[right];
  }

  need(id: string, right: StudioRight) {
    if (this.can(id) && !this.may(id, right)) throw new HTTPException(403, { message: studioRefusals[right] });
  }

  mayUse(assetId: string, right: StudioRight) {
    const uid = currentUserId();
    return this.asset(assetId)?.userId === uid || this.people.sharing(assetId, uid).some((id) => this.may(id, right));
  }

  owns(id: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_projects WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() });
  }

  get(id: string): StudioProject | null {
    const row = this.db.prepare(`SELECT ${summaryColumns}, doc_json FROM studio_projects WHERE id = $id AND ${reachable}`).get({ id, uid: currentUserId() }) as Row | undefined;
    if (!row) return null;
    const doc = StudioDoc.parse(JSON.parse(str(row.doc_json)));
    const assets = studioAssetIds(doc).flatMap((assetId) => {
      const asset = this.asset(assetId);
      return asset ? [{ id: asset.id, name: asset.name, bytes: asset.bytes, createdAt: asset.createdAt }] : [];
    });
    return { ...(this.summaries([row])[0] as StudioProjectSummary), doc, assets };
  }

  create(title: string, doc: StudioDoc, folderId = ""): StudioProject {
    const id = newId();
    this.db
      .prepare("INSERT INTO studio_projects (id, user_id, title, bpm, track_count, doc_json, folder_id, created_at, updated_at) VALUES ($id, $uid, $title, $bpm, $tracks, $doc, $folderId, $now, $now)")
      .run({ id, folderId, uid: currentUserId(), title, bpm: doc.bpm, tracks: doc.tracks.length, doc: JSON.stringify(doc), now: nowIso() });
    return this.get(id) as StudioProject;
  }

  save(id: string, patch: { title?: string; doc?: StudioDoc; base?: number }): StudioProjectSummary | "changed" | null {
    const row = this.summary(id);
    if (!row) return null;
    this.need(id, "edit");
    if (patch.base !== undefined && patch.base !== row.rev) return "changed";
    this.write(id, patch);
    return this.summary(id);
  }

  change(id: string, change: (doc: StudioDoc) => StudioDoc, log?: Change): StudioProject | null {
    const now = this.get(id);
    if (!now) return null;
    this.need(id, "edit");
    const doc = StudioDoc.parse(change(now.doc));
    if (sameValue(doc, now.doc)) return now;
    this.write(id, { doc });
    if (log) {
      const uid = currentUserId();
      this.db.prepare("DELETE FROM studio_history WHERE project_id = $id AND user_id = $uid AND undone = 1").run({ id, uid });
      this.db
        .prepare("INSERT INTO studio_history (project_id, user_id, source, label, before_doc, after_doc, created_at) VALUES ($id, $uid, $source, $label, $before, $after, $now)")
        .run({ id, uid, ...log, before: pack(now.doc), after: pack(doc), now: nowIso() });
      this.db.prepare("DELETE FROM studio_history WHERE project_id = $id AND id NOT IN (SELECT id FROM studio_history WHERE project_id = $id ORDER BY id DESC LIMIT $kept)").run({ id, kept: historyKept });
    }
    return this.get(id);
  }

  history(id: string): StudioHistoryEntry[] {
    const rows = this.db.prepare("SELECT id, source, label, undone, created_at FROM studio_history WHERE project_id = $id AND user_id = $uid ORDER BY id DESC").all({ id, uid: currentUserId() }) as Row[];
    return rows.map((r) => ({ id: num(r.id), label: str(r.label), source: str(r.source), undone: num(r.undone) === 1, at: str(r.created_at) }));
  }

  undo(id: string, steps: number): { project: StudioProject; labels: string[] } | null {
    const project = this.get(id);
    if (!project) return null;
    this.need(id, "edit");
    const rows = this.db.prepare("SELECT id, label, before_doc, after_doc FROM studio_history WHERE project_id = $id AND user_id = $uid AND undone = 0 ORDER BY id DESC LIMIT $steps").all({ id, uid: currentUserId(), steps }) as Row[];
    if (rows.length === 0) return { project, labels: [] };
    const doc = rows.reduce((now, r) => mergeStudioDocs(unpack(r.after_doc), now, unpack(r.before_doc)), project.doc);
    this.write(id, { doc: StudioDoc.parse(doc) });
    for (const r of rows) this.db.prepare("UPDATE studio_history SET undone = 1 WHERE id = $id").run({ id: num(r.id) });
    return { project: this.get(id) as StudioProject, labels: rows.map((r) => str(r.label)) };
  }

  private summary(id: string) {
    const row = this.db.prepare(`SELECT ${summaryColumns} FROM studio_projects WHERE id = $id AND ${reachable}`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? (this.summaries([row])[0] ?? null) : null;
  }

  private summaries(rows: Row[]): StudioProjectSummary[] {
    const uid = currentUserId();
    const known = new Map<string, StudioPerson>();
    const person = (id: string) => known.get(id) ?? (known.set(id, this.people.person(id)).get(id) as StudioPerson);
    return rows.map((row) => {
      const everyone = this.people.everyone(str(row.id));
      return { ...toSummary(row), owner: str(row.user_id) === uid ? null : person(str(row.user_id)), rights: this.people.rights(str(row.id), uid), people: everyone.length > 1 ? everyone.map(person) : [] };
    });
  }

  private write(id: string, { title, doc }: { title?: string; doc?: StudioDoc }) {
    const where = { id, now: nowIso() };
    if (title !== undefined) this.db.prepare("UPDATE studio_projects SET title = $title, updated_at = $now WHERE id = $id").run({ ...where, title });
    if (doc)
      this.db
        .prepare("UPDATE studio_projects SET doc_json = $doc, bpm = $bpm, track_count = $tracks, updated_at = $now WHERE id = $id")
        .run({ ...where, doc: JSON.stringify(doc), bpm: doc.bpm, tracks: doc.tracks.length });
    this.db.prepare("UPDATE studio_projects SET rev = rev + 1 WHERE id = $id").run({ id });
    if (doc && this.people.isShared(id)) this.shareAssets(id, doc);
  }

  private shareAssets(id: string, doc: StudioDoc) {
    const shared = this.people.sharedAssets(id);
    for (const assetId of studioAssetIds(doc)) if (!shared.has(assetId) && this.asset(assetId)) this.people.shareAsset(id, assetId);
  }

  openLink(id: string, fresh: boolean) {
    const project = this.get(id);
    if (!project) return "";
    this.shareAssets(id, project.doc);
    return (!fresh && this.people.token(id)) || this.people.newToken(id);
  }

  place(id: string, folderId: string) {
    const where = { id, uid: currentUserId(), folderId };
    if (this.owns(id)) this.db.prepare("UPDATE studio_projects SET folder_id = $folderId WHERE id = $id AND user_id = $uid").run(where);
    else this.db.prepare("UPDATE studio_members SET folder_id = $folderId WHERE project_id = $id AND user_id = $uid").run(where);
  }

  handOver(id: string, next = this.people.next(id), stay = false) {
    const project = this.owns(id) ? this.get(id) : null;
    if (!project || !this.people.members(id).includes(next) || !this.people.canOwn(next)) return false;
    this.shareAssets(id, project.doc);
    this.people.giveTo(id, next, stay);
    return true;
  }

  throwAway(id: string) {
    return this.db.prepare("UPDATE studio_projects SET deleted_at = $now WHERE id = $id AND user_id = $uid AND deleted_at IS NULL").run({ id, uid: currentUserId(), now: nowIso() }).changes > 0;
  }

  restore(id: string) {
    return this.db.prepare("UPDATE studio_projects SET deleted_at = NULL WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() }).changes > 0;
  }

  thrownBefore(iso: string) {
    return (this.db.prepare("SELECT id FROM studio_projects WHERE deleted_at IS NOT NULL AND deleted_at < $iso").all({ iso }) as Row[]).map((r) => str(r.id));
  }

  purge(id: string): StoredAsset[] {
    const row = this.db.prepare("SELECT user_id, doc_json FROM studio_projects WHERE id = $id AND deleted_at IS NOT NULL").get({ id }) as Row | undefined;
    if (!row) return [];
    const shared = this.people.sharedAssets(id);
    this.people.forget(id);
    this.db.prepare("DELETE FROM studio_projects WHERE id = $id").run({ id });
    this.db.prepare("DELETE FROM studio_history WHERE project_id = $id").run({ id });
    const orphans = studioAssetIds(StudioDoc.parse(JSON.parse(str(row.doc_json)))).flatMap((assetId) => {
      const found = this.db.prepare("SELECT * FROM studio_assets WHERE id = $assetId").get({ assetId }) as Row | undefined;
      const asset = found && toAsset(found);
      return asset && asset.ext !== fontExt && (asset.userId === str(row.user_id) || shared.has(assetId)) && !this.inUse(assetId) ? [asset] : [];
    });
    for (const asset of orphans) this.db.prepare("DELETE FROM studio_assets WHERE id = $id").run({ id: asset.id });
    return orphans;
  }

  splitOwner(jobId: string) {
    const row = this.db.prepare(`SELECT 1 FROM studio_projects WHERE instr(doc_json, $jobId) > 0 AND ${reachable} LIMIT 1`).get({ jobId, uid: currentUserId() });
    const job = row && (this.db.prepare("SELECT user_id FROM jobs WHERE id = $jobId").get({ jobId }) as Row | undefined);
    return job ? str(job.user_id) : "";
  }

  songMaker(songId: string) {
    const row = this.db.prepare("SELECT s.user_id, json_extract(j.payload_json, '$.studioId') AS project_id FROM songs s JOIN jobs j ON j.id = s.job_id WHERE s.id = $songId").get({ songId }) as Row | undefined;
    return row?.project_id == null ? null : { userId: str(row.user_id), projectId: str(row.project_id) };
  }

  addAsset(asset: { id: string; name: string; ext: string; bytes: number; songId?: string }): StudioAsset {
    const createdAt = nowIso();
    this.db
      .prepare("INSERT INTO studio_assets (id, user_id, name, ext, bytes, created_at, song_id) VALUES ($id, $uid, $name, $ext, $bytes, $createdAt, $songId)")
      .run({ songId: "", ...asset, uid: currentUserId(), createdAt });
    const waiting = this.db.prepare(`SELECT id FROM studio_projects WHERE instr(doc_json, $assetId) > 0 AND ${reachable}`).all({ assetId: asset.id, uid: currentUserId() }) as Row[];
    for (const projectId of waiting.map((r) => str(r.id))) {
      if (!this.people.isShared(projectId)) continue;
      this.people.shareAsset(projectId, asset.id);
      this.onAsset(projectId, asset.id);
    }
    return { id: asset.id, name: asset.name, bytes: asset.bytes, createdAt };
  }

  inUse(assetId: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_projects WHERE instr(doc_json, $assetId) > 0 AND (user_id = $uid OR user_id IN (SELECT user_id FROM studio_assets WHERE id = $assetId) OR id IN (SELECT project_id FROM studio_shared_assets WHERE asset_id = $assetId)) LIMIT 1").get({ uid: currentUserId(), assetId });
  }

  fonts(): StoredAsset[] {
    const rows = this.db.prepare(`SELECT * FROM studio_assets WHERE ext = $ext AND ${readable} ORDER BY name COLLATE NOCASE`).all({ uid: currentUserId(), ext: fontExt }) as Row[];
    return rows.map(toAsset);
  }

  removeAsset(id: string) {
    this.db.prepare("DELETE FROM studio_assets WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  assetTaken(id: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_assets WHERE id = $id").get({ id });
  }

  asset(id: string): StoredAsset | null {
    const row = this.db.prepare(`SELECT * FROM studio_assets WHERE id = $id AND ${readable}`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toAsset(row) : null;
  }

  assetSong(id: string) {
    const row = this.db.prepare(`SELECT song_id FROM studio_assets WHERE id = $id AND ${readable}`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? str(row.song_id) : "";
  }

  songCopy(songId: string, bytes: number, changedAt: string): StoredAsset | null {
    const row = this.db
      .prepare("SELECT * FROM studio_assets WHERE song_id = $songId AND id <> $songId AND user_id = $uid AND bytes = $bytes AND created_at > $changedAt ORDER BY created_at DESC LIMIT 1")
      .get({ songId, uid: currentUserId(), bytes, changedAt }) as Row | undefined;
    return row ? toAsset(row) : null;
  }
}

const toAsset = (row: Row): StoredAsset => ({ id: str(row.id), userId: str(row.user_id), name: str(row.name), ext: str(row.ext), bytes: num(row.bytes), createdAt: str(row.created_at) });

function toSummary(row: Row) {
  return { id: str(row.id), title: str(row.title), bpm: num(row.bpm), tracks: num(row.track_count), rev: num(row.rev), createdAt: str(row.created_at), updatedAt: str(row.updated_at), folderId: str(row.place), deletedAt: row.deleted_at == null ? null : str(row.deleted_at) };
}
