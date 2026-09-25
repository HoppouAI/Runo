import { Voice } from "@opensuno/shared";
import { bool, newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const select = `
  SELECT v.*, COALESCE(s.title, '') AS source_title,
    (SELECT COUNT(*) FROM songs u WHERE u.voice_id = v.id AND u.user_id = v.user_id AND u.deleted_at IS NULL) AS song_count
  FROM voices v
  LEFT JOIN songs s ON s.id = v.source_song_id AND s.user_id = v.user_id AND s.deleted_at IS NULL
`;

function toVoice(row: Row): Voice {
  return Voice.parse({
    id: str(row.id),
    name: str(row.name),
    description: str(row.description),
    sourceSongId: row.source_song_id == null ? null : str(row.source_song_id),
    sourceTitle: str(row.source_title),
    artSeed: str(row.art_seed) || str(row.id),
    songCount: num(row.song_count),
    favorite: bool(row.favorite),
    createdAt: str(row.created_at),
  });
}

export class VoicesRepo {
  constructor(private db: Db) {}

  list(): Voice[] {
    const rows = this.db.prepare(`${select} WHERE v.user_id = $uid ORDER BY v.created_at DESC`).all({ uid: currentUserId() }) as Row[];
    return rows.map(toVoice);
  }

  get(id: string): Voice | null {
    const row = this.db.prepare(`${select} WHERE v.id = $id AND v.user_id = $uid`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toVoice(row) : null;
  }

  create(input: { name: string; description: string; sourceSongId: string; artSeed: string }): Voice {
    const id = newId();
    this.db
      .prepare("INSERT INTO voices (id, name, source_song_id, upload_id, description, art_seed, created_at, user_id) VALUES ($id, $name, $sourceSongId, NULL, $description, $artSeed, $createdAt, $uid)")
      .run({ uid: currentUserId(), id, name: input.name, sourceSongId: input.sourceSongId, description: input.description, artSeed: input.artSeed, createdAt: nowIso() });
    return this.get(id) as Voice;
  }

  update(id: string, patch: { name?: string; description?: string; favorite?: boolean }) {
    if (!this.get(id)) return null;
    if (patch.name !== undefined) this.db.prepare("UPDATE voices SET name = $name WHERE id = $id").run({ id, name: patch.name });
    if (patch.description !== undefined) this.db.prepare("UPDATE voices SET description = $description WHERE id = $id").run({ id, description: patch.description });
    if (patch.favorite !== undefined) this.db.prepare("UPDATE voices SET favorite = $favorite WHERE id = $id").run({ id, favorite: patch.favorite ? 1 : 0 });
    return this.get(id);
  }

  remove(id: string) {
    if (!this.get(id)) return;
    this.db.prepare("UPDATE songs SET voice_id = NULL WHERE voice_id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
    this.db.prepare("DELETE FROM voices WHERE id = $id").run({ id });
  }
}
