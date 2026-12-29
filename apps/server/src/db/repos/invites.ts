import { randomInt } from "node:crypto";
import { allSiteParts, Invite, normalizeInviteCode, seesEverything, siteParts, type CreateInvite, type InviteMember, type InvitePatch, type SitePart } from "@runo/shared";
import { bool, newId, nowIso, num, str, type Db, type Row } from "../database";
import type { UsersRepo } from "./users";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function freshCode() {
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

const packParts = (parts: SitePart[]) => (seesEverything(parts) ? "" : parts.join(","));

function readParts(value: unknown): SitePart[] {
  const kept = str(value).split(",");
  return str(value) ? siteParts.filter((part) => kept.includes(part)) : allSiteParts();
}

export type InviteTerms = { songLimit: number; parts: SitePart[]; createdBy: string; deleted: boolean };

export class InvitesRepo {
  constructor(private db: Db, private users: UsersRepo) {}

  private toInvite(row: Row): Invite {
    const id = str(row.id);
    const creator = this.users.get(str(row.created_by));
    const members = (this.db.prepare("SELECT id, songs_used, created_at FROM users WHERE invite_id = $id ORDER BY created_at ASC").all({ id }) as Row[]).flatMap((m): InviteMember[] => {
      const user = this.users.get(str(m.id));
      if (!user) return [];
      return [{ userId: user.id, nickname: user.nickname, displayName: user.displayName, username: user.username, avatarUrl: user.avatarUrl, guest: user.guest, role: user.role, promoted: user.promoted, songsUsed: num(m.songs_used), joinedAt: str(m.created_at), lastSeenAt: user.lastSeenAt }];
    });
    return Invite.parse({ id, code: str(row.code), createdBy: str(row.created_by), creatorName: creator?.displayName ?? "someone", note: str(row.note), songLimit: num(row.song_limit), parts: readParts(row.parts), revoked: bool(row.revoked), createdAt: str(row.created_at), members });
  }

  create(createdBy: string, { songLimit, note, parts }: CreateInvite): Invite {
    const id = newId();
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = freshCode();
      if (this.db.prepare("SELECT 1 FROM invites WHERE code = $code").get({ code })) continue;
      this.db.prepare("INSERT INTO invites (id, code, created_by, note, song_limit, parts, created_at) VALUES ($id, $code, $createdBy, $note, $songLimit, $parts, $now)").run({ id, code, createdBy, note, songLimit, parts: packParts(parts), now: nowIso() });
      return this.get(id) as Invite;
    }
    throw new Error("Could not make a unique invite code, try again");
  }

  get(id: string): Invite | null {
    const row = this.db.prepare("SELECT * FROM invites WHERE id = $id AND deleted_at IS NULL").get({ id }) as Row | undefined;
    return row ? this.toInvite(row) : null;
  }

  byCode(code: string): Invite | null {
    const row = this.db.prepare("SELECT * FROM invites WHERE code = $code AND deleted_at IS NULL").get({ code: normalizeInviteCode(code) }) as Row | undefined;
    return row ? this.toInvite(row) : null;
  }

  list(createdBy?: string): Invite[] {
    const rows = createdBy ? this.db.prepare("SELECT * FROM invites WHERE created_by = $createdBy AND deleted_at IS NULL ORDER BY created_at DESC").all({ createdBy }) : this.db.prepare("SELECT * FROM invites WHERE deleted_at IS NULL ORDER BY created_at DESC").all();
    return (rows as Row[]).map((r) => this.toInvite(r));
  }

  terms(id: string): InviteTerms | null {
    const row = this.db.prepare("SELECT song_limit, parts, created_by, deleted_at FROM invites WHERE id = $id").get({ id }) as Row | undefined;
    return row ? { songLimit: num(row.song_limit), parts: readParts(row.parts), createdBy: str(row.created_by), deleted: !!str(row.deleted_at) } : null;
  }

  remove(id: string) {
    const used = this.db.prepare("SELECT 1 FROM users WHERE invite_id = $id LIMIT 1").get({ id });
    if (used) this.db.prepare("UPDATE invites SET deleted_at = $now, revoked = 1 WHERE id = $id").run({ id, now: nowIso() });
    else this.db.prepare("DELETE FROM invites WHERE id = $id").run({ id });
  }

  update(id: string, patch: InvitePatch): Invite | null {
    if (patch.songLimit !== undefined) this.db.prepare("UPDATE invites SET song_limit = $v WHERE id = $id").run({ id, v: patch.songLimit });
    if (patch.note !== undefined) this.db.prepare("UPDATE invites SET note = $v WHERE id = $id").run({ id, v: patch.note });
    if (patch.parts !== undefined) this.db.prepare("UPDATE invites SET parts = $v WHERE id = $id").run({ id, v: packParts(patch.parts) });
    if (patch.revoked !== undefined) this.db.prepare("UPDATE invites SET revoked = $v WHERE id = $id").run({ id, v: patch.revoked ? 1 : 0 });
    return this.get(id);
  }
}
