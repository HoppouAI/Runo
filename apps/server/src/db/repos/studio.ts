import { gunzipSync, gzipSync } from "node:zlib";
import { mergeStudioDocs, sameValue, StudioDoc, StudioPresetSave, studioAssetIds, type StudioAsset, type StudioHistoryEntry, type StudioPreset, type StudioProject, type StudioProjectSummary } from "@runo/shared";
import { newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

export type StoredAsset = StudioAsset & { ext: string };
type Change = { source: string; label: string };

const summaryColumns = "id, title, bpm, track_count, rev, created_at, updated_at";
const historyKept = 40;
export const fontExt = ".sf2";

const pack = (doc: StudioDoc) => gzipSync(JSON.stringify(doc), { level: 4 });
const unpack = (blob: unknown) => StudioDoc.parse(JSON.parse(gunzipSync(blob as Uint8Array).toString("utf8")));

export class StudioRepo {
  constructor(private db: Db) {}

  list(): StudioProjectSummary[] {
    const rows = this.db.prepare(`SELECT ${summaryColumns} FROM studio_projects WHERE user_id = $uid ORDER BY updated_at DESC`).all({ uid: currentUserId() }) as Row[];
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

  save(id: string, patch: { title?: string; doc?: StudioDoc; base?: number }): StudioProjectSummary | "changed" | null {
    const row = this.summary(id);
    if (!row) return null;
    if (patch.base !== undefined && patch.base !== row.rev) return "changed";
    this.write(id, patch);
    return this.summary(id);
  }

  change(id: string, change: (doc: StudioDoc) => StudioDoc, log?: Change): StudioProject | null {
    const now = this.get(id);
    if (!now) return null;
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
    const rows = this.db.prepare("SELECT id, label, before_doc, after_doc FROM studio_history WHERE project_id = $id AND user_id = $uid AND undone = 0 ORDER BY id DESC LIMIT $steps").all({ id, uid: currentUserId(), steps }) as Row[];
    if (rows.length === 0) return { project, labels: [] };
    const doc = rows.reduce((now, r) => mergeStudioDocs(unpack(r.after_doc), now, unpack(r.before_doc)), project.doc);
    this.write(id, { doc: StudioDoc.parse(doc) });
    for (const r of rows) this.db.prepare("UPDATE studio_history SET undone = 1 WHERE id = $id").run({ id: num(r.id) });
    return { project: this.get(id) as StudioProject, labels: rows.map((r) => str(r.label)) };
  }

  private summary(id: string) {
    const row = this.db.prepare(`SELECT ${summaryColumns} FROM studio_projects WHERE id = $id AND user_id = $uid`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toSummary(row) : null;
  }

  private write(id: string, { title, doc }: { title?: string; doc?: StudioDoc }) {
    const where = { id, uid: currentUserId(), now: nowIso() };
    if (title !== undefined) this.db.prepare("UPDATE studio_projects SET title = $title, updated_at = $now WHERE id = $id AND user_id = $uid").run({ ...where, title });
    if (doc)
      this.db
        .prepare("UPDATE studio_projects SET doc_json = $doc, bpm = $bpm, track_count = $tracks, updated_at = $now WHERE id = $id AND user_id = $uid")
        .run({ ...where, doc: JSON.stringify(doc), bpm: doc.bpm, tracks: doc.tracks.length });
    this.db.prepare("UPDATE studio_projects SET rev = rev + 1 WHERE id = $id AND user_id = $uid").run({ id, uid: where.uid });
  }

  remove(id: string): StoredAsset[] {
    const project = this.get(id);
    if (!project) return [];
    const uid = currentUserId();
    this.db.prepare("DELETE FROM studio_projects WHERE id = $id AND user_id = $uid").run({ id, uid });
    this.db.prepare("DELETE FROM studio_history WHERE project_id = $id AND user_id = $uid").run({ id, uid });
    const orphans = project.assets.flatMap((a) => (this.inUse(a.id) ? [] : [this.asset(a.id)])).filter((a) => a !== null && a.ext !== fontExt) as StoredAsset[];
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

  fonts(): StoredAsset[] {
    const rows = this.db.prepare("SELECT * FROM studio_assets WHERE user_id = $uid AND ext = $ext ORDER BY name COLLATE NOCASE").all({ uid: currentUserId(), ext: fontExt }) as Row[];
    return rows.map(toAsset);
  }

  removeAsset(id: string) {
    this.db.prepare("DELETE FROM studio_assets WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  assetTaken(id: string) {
    return !!this.db.prepare("SELECT 1 FROM studio_assets WHERE id = $id").get({ id });
  }

  presets(): StudioPreset[] {
    const rows = this.db.prepare("SELECT * FROM studio_presets WHERE user_id = $uid ORDER BY name").all({ uid: currentUserId() }) as Row[];
    return rows.map((r) => ({ id: str(r.id), ...StudioPresetSave.parse({ name: str(r.name), blurb: str(r.blurb), effects: JSON.parse(str(r.effects_json)) }) }));
  }

  savePreset(preset: StudioPresetSave): StudioPreset {
    const { name, blurb, effects } = preset;
    this.db
      .prepare(
        "INSERT INTO studio_presets (id, user_id, name, blurb, effects_json, updated_at) VALUES ($id, $uid, $name, $blurb, $effects, $now) ON CONFLICT(user_id, name) DO UPDATE SET name = excluded.name, blurb = excluded.blurb, effects_json = excluded.effects_json, updated_at = excluded.updated_at",
      )
      .run({ id: newId(), uid: currentUserId(), name, blurb, effects: JSON.stringify(effects), now: nowIso() });
    const row = this.db.prepare("SELECT id FROM studio_presets WHERE user_id = $uid AND name = $name").get({ uid: currentUserId(), name }) as Row;
    return { id: str(row.id), ...preset };
  }

  removePreset(id: string) {
    this.db.prepare("DELETE FROM studio_presets WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  asset(id: string): StoredAsset | null {
    const row = this.db.prepare("SELECT * FROM studio_assets WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toAsset(row) : null;
  }
}

const toAsset = (row: Row): StoredAsset => ({ id: str(row.id), name: str(row.name), ext: str(row.ext), bytes: num(row.bytes), createdAt: str(row.created_at) });

function toSummary(row: Row): StudioProjectSummary {
  return { id: str(row.id), title: str(row.title), bpm: num(row.bpm), tracks: num(row.track_count), rev: num(row.rev), createdAt: str(row.created_at), updatedAt: str(row.updated_at) };
}
