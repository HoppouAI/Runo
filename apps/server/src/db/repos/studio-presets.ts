import { randomBytes } from "node:crypto";
import { StudioPresetSave, type StudioPreset, type StudioPresetPatch, type StudioSharedPreset } from "@runo/shared";
import { currentUserId } from "../../auth/scope";
import { newId, nowIso, str, type Db, type Row } from "../database";
import type { StudioPeopleRepo } from "./studio-people";

const toPreset = (r: Row): StudioPreset => ({
  id: str(r.id),
  link: str(r.link_token),
  ...StudioPresetSave.parse({ name: str(r.name), blurb: str(r.blurb), group: StudioPresetSave.shape.group.catch("").parse(str(r.category)), effects: JSON.parse(str(r.effects_json)) }),
});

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

  save({ name, blurb, group, effects }: StudioPresetSave): StudioPreset {
    const row = this.db
      .prepare(
        "INSERT INTO studio_presets (id, user_id, name, blurb, category, effects_json, updated_at) VALUES ($id, $uid, $name, $blurb, $group, $effects, $now) ON CONFLICT(user_id, name) DO UPDATE SET name = excluded.name, blurb = excluded.blurb, category = excluded.category, effects_json = excluded.effects_json, updated_at = excluded.updated_at RETURNING *",
      )
      .get({ id: newId(), uid: currentUserId(), name, blurb, group, effects: JSON.stringify(effects), now: nowIso() }) as Row;
    return toPreset(row);
  }

  update(preset: StudioPreset, patch: StudioPresetPatch): StudioPreset {
    const { name, blurb, group } = { ...preset, ...patch };
    const row = this.db
      .prepare("UPDATE studio_presets SET name = $name, blurb = $blurb, category = $group, updated_at = $now WHERE id = $id AND user_id = $uid RETURNING *")
      .get({ id: preset.id, uid: currentUserId(), name, blurb, group, now: nowIso() }) as Row;
    return toPreset(row);
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM studio_presets WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  makeLink(id: string): StudioPreset | null {
    this.db.prepare("UPDATE studio_presets SET link_token = $token WHERE id = $id AND user_id = $uid AND link_token IS NULL").run({ id, uid: currentUserId(), token: randomBytes(18).toString("base64url") });
    return this.get(id);
  }

  closeLink(id: string) {
    this.db.prepare("UPDATE studio_presets SET link_token = NULL WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  byLink(token: string): { preset: StudioPreset; about: StudioSharedPreset } | null {
    const row = this.db.prepare("SELECT p.* FROM studio_presets p WHERE p.link_token = $token AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id AND u.role = 'banned')").get({ token }) as Row | undefined;
    if (!row) return null;
    const preset = toPreset(row);
    const maker = str(row.user_id);
    const effects = preset.effects.map(({ type, name }) => ({ type, ...(name && { name }) }));
    return { preset, about: { name: preset.name, blurb: preset.blurb, by: this.people.person(maker), mine: maker === currentUserId(), effects } };
  }
}
