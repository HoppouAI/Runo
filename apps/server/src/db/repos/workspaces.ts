import { Workspace } from "@runo/shared";
import { bool, newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const select = `
  SELECT w.*, COUNT(s.id) AS song_count, MAX(s.created_at) AS last_activity_at,
    (SELECT art_seed FROM songs c WHERE c.workspace_id = w.id AND c.user_id = w.user_id AND c.deleted_at IS NULL AND c.hidden = 0 ORDER BY c.created_at DESC LIMIT 1) AS cover_seed
  FROM workspaces w
  LEFT JOIN songs s ON s.workspace_id = w.id AND s.user_id = w.user_id AND s.deleted_at IS NULL AND s.hidden = 0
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
  private ready = new Set<string>();

  constructor(private db: Db) {}

  private uid() {
    const uid = currentUserId();
    if (!this.ready.has(uid)) {
      this.db.prepare("INSERT OR IGNORE INTO workspaces (user_id, id, name, archived, created_at) VALUES ($uid, 'default', 'My Workspace', 0, $now)").run({ uid, now: nowIso() });
      this.ready.add(uid);
    }
    return uid;
  }

  list(): Workspace[] {
    const rows = this.db.prepare(`${select} WHERE w.user_id = $uid GROUP BY w.id ORDER BY w.created_at ASC`).all({ uid: this.uid() }) as Row[];
    return rows.map(toWorkspace);
  }

  get(id: string): Workspace | null {
    const row = this.db.prepare(`${select} WHERE w.id = $id AND w.user_id = $uid GROUP BY w.id`).get({ id, uid: this.uid() }) as Row | undefined;
    return row ? toWorkspace(row) : null;
  }

  create(name: string): Workspace {
    const id = newId();
    this.db.prepare("INSERT INTO workspaces (user_id, id, name, archived, created_at) VALUES ($uid, $id, $name, 0, $createdAt)").run({ uid: this.uid(), id, name, createdAt: nowIso() });
    return this.get(id) as Workspace;
  }

  rename(id: string, name: string) {
    this.db.prepare("UPDATE workspaces SET name = $name WHERE id = $id AND user_id = $uid").run({ id, name, uid: this.uid() });
    return this.get(id);
  }

  setArchived(id: string, archived: boolean) {
    this.db.prepare("UPDATE workspaces SET archived = $archived WHERE id = $id AND user_id = $uid").run({ id, archived: archived ? 1 : 0, uid: this.uid() });
    return this.get(id);
  }

  remove(id: string) {
    if (id === "default") return false;
    const uid = this.uid();
    this.db.prepare("UPDATE songs SET workspace_id = 'default' WHERE workspace_id = $id AND user_id = $uid").run({ id, uid });
    this.db.prepare("DELETE FROM workspaces WHERE id = $id AND user_id = $uid").run({ id, uid });
    return true;
  }
}
