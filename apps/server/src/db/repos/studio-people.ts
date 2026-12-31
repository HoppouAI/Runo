import { randomBytes } from "node:crypto";
import { allStudioRights, noStudioRights, StudioRights, type StudioPerson } from "@runo/shared";
import { nowIso, str, type Db, type Row } from "../database";
import { UsersRepo } from "./users";

const readRights = (value: unknown) => StudioRights.parse(JSON.parse(str(value) || "{}"));

export class StudioPeopleRepo {
  private users: UsersRepo;

  constructor(private db: Db) {
    this.users = new UsersRepo(db);
  }

  person(id: string): StudioPerson {
    const user = this.users.get(id);
    return { id, name: user?.displayName || user?.username || "Someone", avatarUrl: user?.avatarUrl ?? "" };
  }

  owner(projectId: string) {
    const row = this.db.prepare("SELECT user_id FROM studio_projects WHERE id = $projectId").get({ projectId }) as Row | undefined;
    return row ? str(row.user_id) : "";
  }

  members(projectId: string) {
    return (this.db.prepare("SELECT user_id FROM studio_members WHERE project_id = $projectId ORDER BY joined_at, rowid").all({ projectId }) as Row[]).map((r) => str(r.user_id));
  }

  everyone(projectId: string) {
    return [this.owner(projectId), ...this.members(projectId)].filter(Boolean);
  }

  next(projectId: string) {
    return this.members(projectId).find((id) => this.canOwn(id)) ?? "";
  }

  canOwn(userId: string) {
    return !["banned", "pending", undefined].includes(this.users.get(userId)?.role);
  }

  giveTo(projectId: string, userId: string, stay: boolean) {
    if (stay)
      this.db
        .prepare("INSERT OR REPLACE INTO studio_members (project_id, user_id, folder_id, rights, joined_at) SELECT id, user_id, folder_id, $rights, $now FROM studio_projects WHERE id = $projectId")
        .run({ projectId, rights: JSON.stringify(allStudioRights), now: nowIso() });
    this.db
      .prepare("UPDATE studio_projects SET user_id = $userId, folder_id = COALESCE((SELECT folder_id FROM studio_members WHERE project_id = $projectId AND user_id = $userId), '') WHERE id = $projectId")
      .run({ projectId, userId });
    this.drop(projectId, userId);
  }

  add(projectId: string, userId: string) {
    this.db.prepare("INSERT OR IGNORE INTO studio_members (project_id, user_id, rights, joined_at) VALUES ($projectId, $userId, $rights, $now)").run({ projectId, userId, rights: JSON.stringify(this.linkRights(projectId)), now: nowIso() });
  }

  rights(projectId: string, userId: string): StudioRights {
    if (this.owner(projectId) === userId) return allStudioRights;
    const row = this.db.prepare("SELECT rights FROM studio_members WHERE project_id = $projectId AND user_id = $userId").get({ projectId, userId }) as Row | undefined;
    return row ? readRights(row.rights) : noStudioRights;
  }

  setRights(projectId: string, userId: string, rights: StudioRights) {
    return this.db.prepare("UPDATE studio_members SET rights = $rights WHERE project_id = $projectId AND user_id = $userId").run({ projectId, userId, rights: JSON.stringify(rights) }).changes > 0;
  }

  linkRights(projectId: string): StudioRights {
    return readRights((this.db.prepare("SELECT link_rights FROM studio_projects WHERE id = $projectId").get({ projectId }) as Row | undefined)?.link_rights);
  }

  setLinkRights(projectId: string, rights: StudioRights) {
    this.db.prepare("UPDATE studio_projects SET link_rights = $rights WHERE id = $projectId").run({ projectId, rights: JSON.stringify(rights) });
  }

  sharing(assetId: string, userId: string) {
    const rows = this.db
      .prepare("SELECT p.id FROM studio_shared_assets s JOIN studio_projects p ON p.id = s.project_id WHERE s.asset_id = $assetId AND (p.user_id = $userId OR (p.deleted_at IS NULL AND p.id IN (SELECT project_id FROM studio_members WHERE user_id = $userId)))")
      .all({ assetId, userId }) as Row[];
    return rows.map((r) => str(r.id));
  }

  drop(projectId: string, userId: string) {
    return this.db.prepare("DELETE FROM studio_members WHERE project_id = $projectId AND user_id = $userId").run({ projectId, userId }).changes > 0;
  }

  token(projectId: string) {
    return str((this.db.prepare("SELECT link_token FROM studio_projects WHERE id = $projectId").get({ projectId }) as Row | undefined)?.link_token);
  }

  newToken(projectId: string) {
    const token = randomBytes(18).toString("base64url");
    this.setToken(projectId, token);
    return token;
  }

  setToken(projectId: string, token: string | null) {
    this.db.prepare("UPDATE studio_projects SET link_token = $token WHERE id = $projectId").run({ projectId, token });
  }

  byToken(token: string) {
    const row = this.db.prepare("SELECT id, title, user_id FROM studio_projects WHERE link_token = $token AND deleted_at IS NULL").get({ token }) as Row | undefined;
    return row ? { id: str(row.id), title: str(row.title), ownerId: str(row.user_id) } : null;
  }

  isShared(projectId: string) {
    return !!this.token(projectId) || this.members(projectId).length > 0;
  }

  shareAsset(projectId: string, assetId: string) {
    this.db.prepare("INSERT OR IGNORE INTO studio_shared_assets (project_id, asset_id) VALUES ($projectId, $assetId)").run({ projectId, assetId });
  }

  sharedAssets(projectId: string) {
    return new Set((this.db.prepare("SELECT asset_id FROM studio_shared_assets WHERE project_id = $projectId").all({ projectId }) as Row[]).map((r) => str(r.asset_id)));
  }

  forget(projectId: string) {
    for (const table of ["studio_members", "studio_shared_assets"]) this.db.prepare(`DELETE FROM ${table} WHERE project_id = $projectId`).run({ projectId });
  }
}
