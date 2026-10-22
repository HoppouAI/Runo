import { ScoreProposal, ScoreRevision } from "@opensuno/shared";
import { newId, nowIso, str, type Db, type Row } from "../database";
import { currentUserId } from "../../auth/scope";

function toRevision(row: Row): ScoreRevision {
  let proposal: unknown = {};
  try {
    proposal = JSON.parse(str(row.proposal_json));
  } catch {
    proposal = {};
  }
  return ScoreRevision.parse({
    id: str(row.id),
    rootId: str(row.root_id),
    baseId: str(row.base_id),
    feedback: str(row.feedback),
    proposal: ScoreProposal.parse(proposal),
    songId: row.song_id === null ? null : str(row.song_id),
    model: str(row.model),
    createdAt: str(row.created_at),
  });
}

export class RevisionsRepo {
  constructor(private db: Db) {}

  get(id: string): ScoreRevision | null {
    const row = this.db.prepare("SELECT * FROM score_revisions WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toRevision(row) : null;
  }

  rootOf(songId: string) {
    const row = this.db.prepare("SELECT root_id FROM score_revisions WHERE song_id = $songId AND user_id = $uid LIMIT 1").get({ songId, uid: currentUserId() }) as Row | undefined;
    return row ? str(row.root_id) : songId;
  }

  list(rootId: string): ScoreRevision[] {
    const rows = this.db.prepare("SELECT * FROM score_revisions WHERE root_id = $rootId AND user_id = $uid ORDER BY created_at").all({ rootId, uid: currentUserId() }) as Row[];
    return rows.map(toRevision);
  }

  create(input: { rootId: string; baseId: string; feedback: string; proposal: ScoreProposal; model: string }): ScoreRevision {
    const id = newId();
    this.db
      .prepare("INSERT INTO score_revisions (id, user_id, root_id, base_id, feedback, proposal_json, model, created_at) VALUES ($id, $uid, $rootId, $baseId, $feedback, $proposal, $model, $createdAt)")
      .run({ id, uid: currentUserId(), rootId: input.rootId, baseId: input.baseId, feedback: input.feedback, proposal: JSON.stringify(input.proposal), model: input.model, createdAt: nowIso() });
    return this.get(id) as ScoreRevision;
  }

  attach(id: string, songId: string) {
    this.db.prepare("UPDATE score_revisions SET song_id = $songId WHERE id = $id AND user_id = $uid").run({ id, songId, uid: currentUserId() });
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM score_revisions WHERE id = $id AND user_id = $uid AND song_id IS NULL").run({ id, uid: currentUserId() });
  }
}
