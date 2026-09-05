import { bool, nowIso, str, type Db, type Row } from "../database";

export type LoraMeta = { id: string; name: string; notes: string; favorite: boolean; createdAt: string };

function toMeta(row: Row): LoraMeta {
  return { id: str(row.id), name: str(row.name), notes: str(row.notes), favorite: bool(row.favorite), createdAt: str(row.created_at) };
}

export class LorasRepo {
  constructor(private db: Db) {}

  all(): Map<string, LoraMeta> {
    const rows = this.db.prepare("SELECT * FROM loras").all() as Row[];
    return new Map(rows.map((r) => [str(r.id), toMeta(r)]));
  }

  get(id: string): LoraMeta | null {
    const row = this.db.prepare("SELECT * FROM loras WHERE id = $id").get({ id }) as Row | undefined;
    return row ? toMeta(row) : null;
  }

  ensure(id: string, name: string): LoraMeta {
    this.db.prepare("INSERT OR IGNORE INTO loras (id, name, notes, favorite, created_at) VALUES ($id, $name, '', 0, $createdAt)").run({ id, name, createdAt: nowIso() });
    return this.get(id) as LoraMeta;
  }

  update(id: string, patch: { name?: string; notes?: string; favorite?: boolean }) {
    if (patch.name !== undefined) this.db.prepare("UPDATE loras SET name = $name WHERE id = $id").run({ id, name: patch.name });
    if (patch.notes !== undefined) this.db.prepare("UPDATE loras SET notes = $notes WHERE id = $id").run({ id, notes: patch.notes });
    if (patch.favorite !== undefined) this.db.prepare("UPDATE loras SET favorite = $favorite WHERE id = $id").run({ id, favorite: patch.favorite ? 1 : 0 });
    return this.get(id);
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM loras WHERE id = $id").run({ id });
  }
}
