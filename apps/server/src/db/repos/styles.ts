import { SavedStyle } from "@opensuno/shared";
import { newId, nowIso, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

function toStyle(row: Row): SavedStyle {
  return SavedStyle.parse({ id: str(row.id), name: str(row.name), body: str(row.body), createdAt: str(row.created_at) });
}

export class StylesRepo {
  constructor(private db: Db) {}

  list(): SavedStyle[] {
    const rows = this.db.prepare("SELECT * FROM saved_styles WHERE user_id = $uid ORDER BY created_at DESC").all({ uid: currentUserId() }) as Row[];
    return rows.map(toStyle);
  }

  get(id: string): SavedStyle | null {
    const row = this.db.prepare("SELECT * FROM saved_styles WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toStyle(row) : null;
  }

  create(input: { name: string; body: string }): SavedStyle {
    const id = newId();
    this.db.prepare("INSERT INTO saved_styles (id, name, body, created_at, user_id) VALUES ($id, $name, $body, $createdAt, $uid)").run({ uid: currentUserId(), id, name: input.name, body: input.body, createdAt: nowIso() });
    return this.get(id) as SavedStyle;
  }

  update(id: string, patch: { name?: string; body?: string }) {
    if (!this.get(id)) return null;
    if (patch.name !== undefined) this.db.prepare("UPDATE saved_styles SET name = $name WHERE id = $id").run({ id, name: patch.name });
    if (patch.body !== undefined) this.db.prepare("UPDATE saved_styles SET body = $body WHERE id = $id").run({ id, body: patch.body });
    return this.get(id);
  }

  remove(id: string) {
    if (!this.get(id)) return;
    this.db.prepare("DELETE FROM saved_styles WHERE id = $id").run({ id });
  }
}
