import { StudioPresetSave, type StudioPreset, type StudioPresetPatch, type StudioSharedPreset } from "@runo/shared";
import { currentUserId } from "../../auth/scope";
import { newId, nowIso, num, str, type Db, type Row } from "../database";
import type { StudioPeopleRepo } from "./studio-people";

const maxListed = 1000;
const inUse = "p.shared = 1 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id AND u.role = 'banned')";

const about = (r: Row) => ({ name: str(r.name), blurb: str(r.blurb), group: StudioPresetSave.shape.group.catch("").parse(str(r.category)) });
const toPreset = (r: Row): StudioPreset => ({ id: str(r.id), ...StudioPresetSave.parse({ ...about(r), shared: num(r.shared) === 1, effects: JSON.parse(str(r.effects_json)) }) });

export class StudioPresetsRepo {
  constructor(
    private db: Db,
    private people: StudioPeopleRepo,
  ) {}

  list(): StudioPreset[] {
    return (this.db.prepare("SELECT * FROM studio_presets WHERE user_id = $uid ORDER BY name").all({ uid: currentUserId() }) as Row[]).map(toPreset);
  }

  get(id: string): StudioPreset | null {
    const row = this.db.prepare("SELECT * FROM studio_presets WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toPreset(row) : null;
  }

  save({ name, blurb, group, shared, effects }: StudioPresetSave): StudioPreset {
    const row = this.db
      .prepare(
        "INSERT INTO studio_presets (id, user_id, name, blurb, category, shared, effects_json, updated_at) VALUES ($id, $uid, $name, $blurb, $group, $shared, $effects, $now) ON CONFLICT(user_id, name) DO UPDATE SET name = excluded.name, blurb = excluded.blurb, category = excluded.category, shared = excluded.shared, effects_json = excluded.effects_json, updated_at = excluded.updated_at RETURNING *",
      )
      .get({ id: newId(), uid: currentUserId(), name, blurb, group, shared: Number(shared), effects: JSON.stringify(effects), now: nowIso() }) as Row;
    return toPreset(row);
  }

  update(preset: StudioPreset, patch: StudioPresetPatch): StudioPreset {
    const { name, blurb, group, shared } = { ...preset, ...patch };
    const row = this.db
      .prepare("UPDATE studio_presets SET name = $name, blurb = $blurb, category = $group, shared = $shared, updated_at = $now WHERE id = $id AND user_id = $uid RETURNING *")
      .get({ id: preset.id, uid: currentUserId(), name, blurb, group, shared: Number(shared), now: nowIso() }) as Row;
    return toPreset(row);
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM studio_presets WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  shared(): StudioSharedPreset[] {
    const parts = "(SELECT json_group_array(json_object('type', json_extract(e.value, '$.type'), 'name', json_extract(e.value, '$.name'))) FROM json_each(p.effects_json) e)";
    const rows = this.db.prepare(`SELECT p.id, p.user_id, p.name, p.blurb, p.category, ${parts} AS parts FROM studio_presets p WHERE ${inUse} AND p.user_id != $uid ORDER BY p.updated_at DESC LIMIT ${maxListed}`).all({ uid: currentUserId() }) as Row[];
    const makers = new Map([...new Set(rows.map((r) => str(r.user_id)))].map((id) => [id, this.people.person(id)]));
    return rows.map((r) => ({
      id: str(r.id),
      ...about(r),
      by: makers.get(str(r.user_id)) ?? this.people.person(str(r.user_id)),
      effects: (JSON.parse(str(r.parts)) as { type: string; name: string | null }[]).map(({ type, name }) => ({ type, ...(name && { name }) })),
    }));
  }

  openShared(id: string): StudioPreset | null {
    const row = this.db.prepare(`SELECT p.* FROM studio_presets p WHERE p.id = $id AND ${inUse}`).get({ id }) as Row | undefined;
    return row ? toPreset(row) : null;
  }

  takeDown(id: string) {
    return this.db.prepare("UPDATE studio_presets SET shared = 0 WHERE id = $id AND shared = 1").run({ id }).changes > 0;
  }
}
