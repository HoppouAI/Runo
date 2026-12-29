import { VoiceTraining, VoiceTrainRequest, voiceTrainActive } from "@runo/shared";
import type { z } from "zod";
import { currentUserId } from "../../auth/scope";
import { num, str, type Db, type Row } from "../database";

export type TrainRequest = z.output<typeof VoiceTrainRequest>;
export type StoredTraining = { training: VoiceTraining; request: TrainRequest; userId: string };

const toStored = (row: Row): StoredTraining => ({
  training: VoiceTraining.parse({ ...(JSON.parse(str(row.state_json)) as object), id: str(row.id), voiceId: row.voice_id == null ? null : str(row.voice_id), createdAt: str(row.created_at) }),
  request: VoiceTrainRequest.parse({ kind: "hsvc", ...(JSON.parse(str(row.request_json)) as object) }),
  userId: str(row.user_id),
});

const active = voiceTrainActive.map((s) => `'${s}'`).join(", ");

export class VoiceTrainingsRepo {
  constructor(private db: Db) {}

  list(): VoiceTraining[] {
    const rows = this.db.prepare("SELECT * FROM voice_trainings WHERE user_id = $uid ORDER BY created_at DESC LIMIT 50").all({ uid: currentUserId() }) as Row[];
    return rows.map((r) => toStored(r).training);
  }

  get(id: string): StoredTraining | null {
    const row = this.db.prepare("SELECT * FROM voice_trainings WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toStored(row) : null;
  }

  unfinished(): StoredTraining[] {
    const rows = this.db.prepare(`SELECT * FROM voice_trainings WHERE status IN (${active}) ORDER BY queued_at`).all() as Row[];
    return rows.map(toStored);
  }

  waiting() {
    const row = this.db.prepare(`SELECT COUNT(*) AS n FROM voice_trainings WHERE user_id = $uid AND status IN (${active})`).get({ uid: currentUserId() }) as Row;
    return num(row.n);
  }

  ids(): Set<string> {
    return new Set((this.db.prepare("SELECT id FROM voice_trainings").all() as Row[]).map((r) => str(r.id)));
  }

  add(training: VoiceTraining, request: TrainRequest) {
    this.db
      .prepare("INSERT INTO voice_trainings (id, user_id, status, request_json, state_json, voice_id, created_at, queued_at) VALUES ($id, $uid, $status, $request, $state, NULL, $at, $at)")
      .run({ id: training.id, uid: currentUserId(), status: training.status, request: JSON.stringify(request), state: JSON.stringify(training), at: training.createdAt });
  }

  save(training: VoiceTraining) {
    this.db
      .prepare("UPDATE voice_trainings SET status = $status, state_json = $state, voice_id = $voice WHERE id = $id")
      .run({ id: training.id, status: training.status, state: JSON.stringify(training), voice: training.voiceId });
  }

  requeue(id: string, at: string) {
    this.db.prepare("UPDATE voice_trainings SET queued_at = $at WHERE id = $id").run({ id, at });
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM voice_trainings WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }
}
