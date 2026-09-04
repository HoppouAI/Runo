import { Workspace } from "@opensuno/shared";
import { bool, newId, nowIso, num, str, type Db, type Row } from "../database";

const select = `
  SELECT w.*, COUNT(s.id) AS song_count, MAX(s.created_at) AS last_activity_at,
    (SELECT art_seed FROM songs c WHERE c.workspace_id = w.id AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 1) AS cover_seed
  FROM workspaces w
  LEFT JOIN songs s ON s.workspace_id = w.id AND s.deleted_at IS NULL
`;

function toWorkspace(row: Row): Workspace {
  return Workspace.parse({
    id: str(row.id),
    name: str(row.name),
    songCount: num(row.song_count),
    lastActivityAt: row.last_activity_at == null ? null : str(row.last_activity_at),
    coverSeed: row.cover_seed == null ? null : str(row.cover_seed),
    createdAt: str(row.created_at),
    archived: bool(row.archived),
  });
}

export class WorkspacesRepo {
  constructor(private db: Db) {}

  list(): Workspace[] {
    const rows = this.db.prepare(`${select} GROUP BY w.id ORDER BY w.created_at ASC`).all() as Row[];
    return rows.map(toWorkspace);
  }

  get(id: string): Workspace | null {
    const row = this.db.prepare(`${select} WHERE w.id = $id GROUP BY w.id`).get({ id }) as Row | undefined;
    return row ? toWorkspace(row) : null;
  }

  create(name: string): Workspace {
    const id = newId();
    this.db.prepare("INSERT INTO workspaces (id, name, archived, created_at) VALUES ($id, $name, 0, $createdAt)").run({ id, name, createdAt: nowIso() });
    return this.get(id) as Workspace;
  }

  rename(id: string, name: string) {
    this.db.prepare("UPDATE workspaces SET name = $name WHERE id = $id").run({ id, name });
    return this.get(id);
  }

  setArchived(id: string, archived: boolean) {
    this.db.prepare("UPDATE workspaces SET archived = $archived WHERE id = $id").run({ id, archived: archived ? 1 : 0 });
    return this.get(id);
  }

  remove(id: string) {
    if (id === "default") return false;
    this.db.prepare("UPDATE songs SET workspace_id = 'default' WHERE workspace_id = $id").run({ id });
    this.db.prepare("DELETE FROM workspaces WHERE id = $id").run({ id });
    return true;
  }
}
