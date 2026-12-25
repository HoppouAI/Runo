import { Note, type NewNote, type NoteSave } from "@runo/shared";
import { bool, newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

function toNote(row: Row): Note {
  return Note.parse({ id: str(row.id), title: str(row.title), blocks: JSON.parse(str(row.blocks_json)), pinned: bool(row.pinned), createdAt: str(row.created_at), updatedAt: str(row.updated_at) });
}

export class NotesRepo {
  constructor(private db: Db) {}

  list(): Note[] {
    const rows = this.db.prepare("SELECT * FROM notes WHERE user_id = $uid ORDER BY pinned DESC, updated_at DESC").all({ uid: currentUserId() }) as Row[];
    return rows.map(toNote);
  }

  count() {
    return num((this.db.prepare("SELECT COUNT(*) AS n FROM notes WHERE user_id = $uid").get({ uid: currentUserId() }) as Row).n);
  }

  get(id: string): Note | null {
    const row = this.db.prepare("SELECT * FROM notes WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toNote(row) : null;
  }

  create({ title, blocks }: NewNote): Note {
    const id = newId();
    this.db
      .prepare("INSERT INTO notes (id, user_id, title, blocks_json, created_at, updated_at) VALUES ($id, $uid, $title, $blocks, $now, $now)")
      .run({ id, uid: currentUserId(), title, blocks: JSON.stringify(blocks), now: nowIso() });
    return this.get(id) as Note;
  }

  save(id: string, patch: NoteSave): Note | null {
    const note = this.get(id);
    if (!note) return null;
    const next = { ...note, ...patch };
    const wrote = patch.title !== undefined || patch.blocks !== undefined;
    this.db
      .prepare("UPDATE notes SET title = $title, blocks_json = $blocks, pinned = $pinned, updated_at = $updated WHERE id = $id AND user_id = $uid")
      .run({ id, uid: currentUserId(), title: next.title, blocks: JSON.stringify(next.blocks), pinned: next.pinned ? 1 : 0, updated: wrote ? nowIso() : note.updatedAt });
    return this.get(id);
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM notes WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }
}
