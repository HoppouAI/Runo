import { randomBytes } from "node:crypto";
import { defaultShareOptions, type SharePatch, type SongShare } from "@opensuno/shared";
import { bool, nowIso, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

const flags = { allowDownload: "allow_download", allowRemix: "allow_remix", showPrompt: "show_prompt", showOrigin: "show_origin" } as const;

function rowToShare(row: Row): SongShare {
  return {
    token: str(row.token),
    songId: str(row.song_id),
    createdAt: str(row.created_at),
    allowDownload: bool(row.allow_download),
    allowRemix: bool(row.allow_remix),
    showPrompt: bool(row.show_prompt),
    showOrigin: bool(row.show_origin),
  };
}

const newToken = () => randomBytes(12).toString("base64url");

export class SharesRepo {
  constructor(private db: Db) {}

  forSong(songId: string): SongShare | null {
    const row = this.db.prepare("SELECT * FROM song_shares WHERE song_id = $songId AND user_id = $uid").get({ songId, uid: currentUserId() }) as Row | undefined;
    return row ? rowToShare(row) : null;
  }

  byToken(token: string): (SongShare & { userId: string }) | null {
    const row = this.db.prepare("SELECT * FROM song_shares WHERE token = $token").get({ token }) as Row | undefined;
    return row ? { ...rowToShare(row), userId: str(row.user_id) } : null;
  }

  tokenForSong(songId: string, userId: string): string | null {
    const row = this.db.prepare("SELECT token FROM song_shares WHERE song_id = $songId AND user_id = $userId").get({ songId, userId }) as Row | undefined;
    return row ? str(row.token) : null;
  }

  upsert(songId: string, patch: SharePatch): SongShare {
    if (!this.forSong(songId)) {
      const opts = { ...defaultShareOptions, ...patch };
      this.db
        .prepare("INSERT INTO song_shares (song_id, user_id, token, allow_download, allow_remix, show_prompt, show_origin, created_at) VALUES ($songId, $uid, $token, $d, $r, $p, $o, $at)")
        .run({ songId, uid: currentUserId(), token: newToken(), d: +opts.allowDownload, r: +opts.allowRemix, p: +opts.showPrompt, o: +opts.showOrigin, at: nowIso() });
      return this.forSong(songId) as SongShare;
    }
    const entries = Object.entries(patch).filter(([, v]) => v !== undefined) as [keyof typeof flags, boolean][];
    if (entries.length) {
      const sets = entries.map(([k]) => `${flags[k]} = $${k}`).join(", ");
      const params: Record<string, string | number> = { songId, uid: currentUserId() };
      for (const [k, v] of entries) params[k] = +v;
      this.db.prepare(`UPDATE song_shares SET ${sets} WHERE song_id = $songId AND user_id = $uid`).run(params);
    }
    return this.forSong(songId) as SongShare;
  }

  resetToken(songId: string): SongShare | null {
    this.db.prepare("UPDATE song_shares SET token = $token WHERE song_id = $songId AND user_id = $uid").run({ token: newToken(), songId, uid: currentUserId() });
    return this.forSong(songId);
  }

  remove(songId: string) {
    this.db.prepare("DELETE FROM song_shares WHERE song_id = $songId AND user_id = $uid").run({ songId, uid: currentUserId() });
  }
}
