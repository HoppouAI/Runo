import { StudioDoc, studioAssetIds, type StudioAsset, type StudioProject, type StudioProjectSummary } from "@runo/shared";
import { newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

export type StoredAsset = StudioAsset & { ext: string };

export class StudioRepo {
  constructor(private db: Db) {}

  list(): StudioProjectSummary[] {
    const rows = this.db.prepare("SELECT id, title, bpm, track_count, created_at, updated_at FROM studio_projects WHERE user_id = $uid ORDER BY updated_at DESC").all({ uid: currentUserId() }) as Row[];
    return rows.map(toSummary);
  }

  get(id: string): StudioProject | null {
    const row = this.db.prepare("SELECT * FROM studio_projects WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    if (!row) return null;
    const doc = StudioDoc.parse(JSON.parse(str(row.doc_json)));
    const assets = studioAssetIds(doc).flatMap((assetId) => {
      const asset = this.asset(assetId);
      return asset ? [{ id: asset.id, name: asset.name, bytes: asset.bytes, createdAt: asset.createdAt }] : [];
    });
    return { ...toSummary(row), doc, assets };
  }

  create(title: string, doc: StudioDoc): StudioProject {
    const id = newId();
    this.db
      .prepare("INSERT INTO studio_projects (id, user_id, title, bpm, track_count, doc_json, created_at, updated_at) VALUES ($id, $uid, $title, $bpm, $tracks, $doc, $now, $now)")
      .run({ id, uid: currentUserId(), title, bpm: doc.bpm, tracks: doc.tracks.length, doc: JSON.stringify(doc), now: nowIso() });
    return this.get(id) as StudioProject;
  }

  save(id: string, patch: { title?: string; doc?: StudioDoc }): StudioProjectSummary | null {
    const uid = currentUserId();
    const now = nowIso();
    if (patch.title !== undefined) this.db.prepare("UPDATE studio_projects SET title = $title, updated_at = $now WHERE id = $id AND user_id = $uid").run({ id, uid, title: patch.title, now });
    if (patch.doc) {
      this.db
        .prepare("UPDATE studio_projects SET doc_json = $doc, bpm = $bpm, track_count = $tracks, updated_at = $now WHERE id = $id AND user_id = $uid")
        .run({ id, uid, doc: JSON.stringify(patch.doc), bpm: patch.doc.bpm, tracks: patch.doc.tracks.length, now });
    }
    const row = this.db.prepare("SELECT id, title, bpm, track_count, created_at, updated_at FROM studio_projects WHERE id = $id AND user_id = $uid").get({ id, uid }) as Row | undefined;
    return row ? toSummary(row) : null;
  }

  remove(id: string): StoredAsset[] {
    const project = this.get(id);
    if (!project) return [];
    const uid = currentUserId();
    this.db.prepare("DELETE FROM studio_projects WHERE id = $id AND user_id = $uid").run({ id, uid });
    const orphans = project.assets.flatMap((a) => (this.inUse(a.id) ? [] : [this.asset(a.id)])).filter((a) => a !== null);
    for (const asset of orphans) this.db.prepare("DELETE FROM studio_assets WHERE id = $id AND user_id = $uid").run({ id: asset.id, uid });
    return orphans;
  }

  addAsset(asset: { id: string; name: string; ext: string; bytes: number }): StudioAsset {
    const createdAt = nowIso();
    this.db
      .prepare("INSERT INTO studio_assets (id, user_id, name, ext, bytes, created_at) VALUES ($id, $uid, $name, $ext, $bytes, $createdAt)")
      .run({ ...asset, uid: currentUserId(), createdAt });
    return { id: asset.id, name: asset.name, bytes: asset.bytes, createdAt };
  }

  inUse(assetId: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_projects WHERE user_id = $uid AND instr(doc_json, $assetId) > 0 LIMIT 1").get({ uid: currentUserId(), assetId });
  }

  assetTaken(id: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_assets WHERE id = $id").get({ id });
  }

  asset(id: string): StoredAsset | null {
    const row = this.db.prepare("SELECT * FROM studio_assets WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? { id: str(row.id), name: str(row.name), ext: str(row.ext), bytes: num(row.bytes), createdAt: str(row.created_at) } : null;
  }
}

function toSummary(row: Row): StudioProjectSummary {
  return { id: str(row.id), title: str(row.title), bpm: num(row.bpm), tracks: num(row.track_count), createdAt: str(row.created_at), updatedAt: str(row.updated_at) };
}
