import { StudioFolderKind, type StudioFolder, type StudioFolderCreate, type StudioFolderPatch } from "@runo/shared";
import type { z } from "zod";
import { newId, nowIso, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const deepest = 8;

const toFolder = (row: Row): StudioFolder => ({ id: str(row.id), name: str(row.name), kind: StudioFolderKind.parse(str(row.kind)), parentId: str(row.parent_id), color: str(row.color), createdAt: str(row.created_at) });

export class StudioFoldersRepo {
  constructor(private db: Db) {}

  list(): StudioFolder[] {
    return (this.db.prepare("SELECT * FROM studio_folders WHERE user_id = $uid ORDER BY name COLLATE NOCASE").all({ uid: currentUserId() }) as Row[]).map(toFolder);
  }

  get(id: string) {
    const row = this.db.prepare("SELECT * FROM studio_folders WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toFolder(row) : null;
  }

  problem(parentId: string, moving?: StudioFolder) {
    if (!parentId) return "";
    const all = new Map(this.list().map((f) => [f.id, f]));
    const parent = all.get(parentId);
    if (!parent) return "That folder is gone";
    if (parent.kind === "group") return "Groups only hold projects, pick a folder";
    let depth = 1;
    for (let at: StudioFolder | undefined = parent; at; at = all.get(at.parentId)) {
      if (at.id === moving?.id) return "A folder can't go inside itself";
      if (++depth > deepest) return `Folders can go ${deepest} levels deep`;
    }
    return "";
  }

  create({ name, kind, parentId, color }: z.output<typeof StudioFolderCreate>): StudioFolder {
    const id = newId();
    this.db
      .prepare("INSERT INTO studio_folders (id, user_id, kind, name, color, parent_id, created_at) VALUES ($id, $uid, $kind, $name, $color, $parentId, $now)")
      .run({ id, uid: currentUserId(), kind, name, color, parentId, now: nowIso() });
    return this.get(id) as StudioFolder;
  }

  update(id: string, patch: StudioFolderPatch): StudioFolder | null {
    const old = this.get(id);
    if (!old) return null;
    const { name, color, parentId } = { ...old, ...patch };
    this.db.prepare("UPDATE studio_folders SET name = $name, color = $color, parent_id = $parentId WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId(), name, color, parentId });
    return this.get(id);
  }

  remove(id: string) {
    const old = this.get(id);
    if (!old) return;
    const where = { id, uid: currentUserId(), up: old.parentId };
    for (const [table, column] of [["studio_folders", "parent_id"], ["studio_projects", "folder_id"], ["studio_members", "folder_id"]]) this.db.prepare(`UPDATE ${table} SET ${column} = $up WHERE ${column} = $id AND user_id = $uid`).run(where);
    this.db.prepare("DELETE FROM studio_folders WHERE id = $id AND user_id = $uid").run({ id, uid: where.uid });
  }
}
