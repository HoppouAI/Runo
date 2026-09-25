import { Playlist } from "@opensuno/shared";
import { newId, nowIso, num, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const select = `
  SELECT p.*,
    (SELECT COUNT(*) FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id WHERE ps.playlist_id = p.id AND s.deleted_at IS NULL) AS song_count
  FROM playlists p
`;

export class PlaylistsRepo {
  constructor(private db: Db) {}

  list(): Playlist[] {
    const rows = this.db.prepare(`${select} WHERE p.user_id = $uid ORDER BY p.updated_at DESC`).all({ uid: currentUserId() }) as Row[];
    return rows.map((r) => this.toPlaylist(r));
  }

  get(id: string): Playlist | null {
    const row = this.db.prepare(`${select} WHERE p.id = $id AND p.user_id = $uid`).get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? this.toPlaylist(row) : null;
  }

  create(name: string, description = ""): Playlist {
    const id = newId();
    const now = nowIso();
    this.db
      .prepare("INSERT INTO playlists (id, name, description, created_at, updated_at, user_id) VALUES ($id, $name, $description, $now, $now, $uid)")
      .run({ id, name, description, now, uid: currentUserId() });
    return this.get(id) as Playlist;
  }

  update(id: string, patch: { name?: string; description?: string }) {
    if (!this.get(id)) return null;
    if (patch.name !== undefined) this.db.prepare("UPDATE playlists SET name = $name, updated_at = $now WHERE id = $id").run({ id, name: patch.name, now: nowIso() });
    if (patch.description !== undefined) {
      this.db.prepare("UPDATE playlists SET description = $description, updated_at = $now WHERE id = $id").run({ id, description: patch.description, now: nowIso() });
    }
    return this.get(id);
  }

  remove(id: string) {
    if (!this.get(id)) return;
    this.db.prepare("DELETE FROM playlist_songs WHERE playlist_id = $id").run({ id });
    this.db.prepare("DELETE FROM playlists WHERE id = $id").run({ id });
  }

  songIds(id: string): string[] {
    if (!this.get(id)) return [];
    const rows = this.db.prepare("SELECT song_id FROM playlist_songs WHERE playlist_id = $id ORDER BY position ASC").all({ id }) as Row[];
    return rows.map((r) => str(r.song_id));
  }

  addSongs(id: string, songIds: string[]) {
    if (!this.get(id)) return null;
    const owned = this.db.prepare("SELECT 1 FROM songs WHERE id = $songId AND user_id = $uid");
    const uid = currentUserId();
    const existing = new Set(this.songIds(id));
    let position = existing.size;
    const insert = this.db.prepare("INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES ($id, $songId, $position)");
    for (const songId of songIds) {
      if (existing.has(songId) || !owned.get({ songId, uid })) continue;
      insert.run({ id, songId, position });
      existing.add(songId);
      position += 1;
    }
    this.touch(id);
    return this.get(id);
  }

  removeSong(id: string, songId: string) {
    if (!this.get(id)) return null;
    this.db.prepare("DELETE FROM playlist_songs WHERE playlist_id = $id AND song_id = $songId").run({ id, songId });
    this.reorder(id, this.songIds(id));
    return this.get(id);
  }

  reorder(id: string, songIds: string[]) {
    if (!this.get(id)) return null;
    const current = this.songIds(id);
    const ordered = [...songIds.filter((s) => current.includes(s)), ...current.filter((s) => !songIds.includes(s))];
    const update = this.db.prepare("UPDATE playlist_songs SET position = $position WHERE playlist_id = $id AND song_id = $songId");
    ordered.forEach((songId, position) => update.run({ id, songId, position }));
    this.touch(id);
    return this.get(id);
  }

  playlistsForSong(songId: string): string[] {
    const rows = this.db.prepare("SELECT ps.playlist_id FROM playlist_songs ps JOIN playlists p ON p.id = ps.playlist_id WHERE ps.song_id = $songId AND p.user_id = $uid").all({ songId, uid: currentUserId() }) as Row[];
    return rows.map((r) => str(r.playlist_id));
  }

  containing(songIds: string[]): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const songId of new Set(songIds)) {
      for (const playlistId of this.playlistsForSong(songId)) (out[playlistId] ??= []).push(songId);
    }
    return out;
  }

  private touch(id: string) {
    this.db.prepare("UPDATE playlists SET updated_at = $now WHERE id = $id").run({ id, now: nowIso() });
  }

  private toPlaylist(row: Row): Playlist {
    const id = str(row.id);
    const covers = this.db
      .prepare("SELECT s.art_seed FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id WHERE ps.playlist_id = $id AND s.deleted_at IS NULL ORDER BY ps.position ASC LIMIT 4")
      .all({ id }) as Row[];
    return Playlist.parse({
      id,
      name: str(row.name),
      description: str(row.description),
      songCount: num(row.song_count),
      coverSeeds: covers.map((c) => str(c.art_seed)),
      createdAt: str(row.created_at),
      updatedAt: str(row.updated_at),
    });
  }
}
