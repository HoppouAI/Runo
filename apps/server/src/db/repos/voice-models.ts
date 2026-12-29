import { VoiceModel, type VoiceModelPatch } from "@runo/shared";
import { currentUserId } from "../../auth/scope";
import { bool, nowIso, num, str, type Db, type Row } from "../database";

export type NewVoiceModel = Pick<VoiceModel, "id" | "kind" | "name" | "speakers" | "indexed" | "epoch" | "step" | "trainedOn" | "bytes">;

const toVoice = (row: Row): VoiceModel =>
  VoiceModel.parse({
    id: str(row.id),
    kind: str(row.kind),
    name: str(row.name),
    notes: str(row.notes),
    speakers: JSON.parse(str(row.speakers_json)),
    indexed: bool(row.indexed),
    epoch: num(row.epoch),
    step: num(row.step),
    trainedOn: num(row.trained_on),
    bytes: num(row.bytes),
    favorite: bool(row.favorite),
    uses: num(row.uses),
    createdAt: str(row.created_at),
  });

export class VoiceModelsRepo {
  constructor(private db: Db) {}

  list(): VoiceModel[] {
    const rows = this.db.prepare("SELECT * FROM voice_models WHERE user_id = $uid ORDER BY favorite DESC, created_at DESC").all({ uid: currentUserId() }) as Row[];
    return rows.map(toVoice);
  }

  get(id: string): VoiceModel | null {
    const row = this.db.prepare("SELECT * FROM voice_models WHERE id = $id AND user_id = $uid").get({ id, uid: currentUserId() }) as Row | undefined;
    return row ? toVoice(row) : null;
  }

  add({ speakers, indexed, trainedOn, ...voice }: NewVoiceModel): VoiceModel {
    this.db
      .prepare(
        "INSERT INTO voice_models (id, kind, user_id, name, speakers_json, indexed, epoch, step, trained_on, bytes, created_at) VALUES ($id, $kind, $uid, $name, $speakers, $indexed, $epoch, $step, $trainedOn, $bytes, $now)",
      )
      .run({ ...voice, uid: currentUserId(), speakers: JSON.stringify(speakers), indexed: indexed ? 1 : 0, trainedOn, now: nowIso() });
    return this.get(voice.id) as VoiceModel;
  }

  update(id: string, patch: VoiceModelPatch) {
    const voice = this.get(id);
    if (!voice) return null;
    const next = { ...voice, ...patch };
    this.db
      .prepare("UPDATE voice_models SET name = $name, notes = $notes, favorite = $favorite WHERE id = $id AND user_id = $uid")
      .run({ id, uid: currentUserId(), name: next.name, notes: next.notes, favorite: next.favorite ? 1 : 0 });
    return this.get(id);
  }

  renew(id: string, facts: Pick<NewVoiceModel, "kind" | "speakers" | "indexed" | "epoch" | "step" | "trainedOn" | "bytes">) {
    this.db
      .prepare("UPDATE voice_models SET kind = $kind, speakers_json = $speakers, indexed = $indexed, epoch = $epoch, step = $step, trained_on = $trainedOn, bytes = $bytes WHERE id = $id AND user_id = $uid")
      .run({ id, kind: facts.kind, uid: currentUserId(), speakers: JSON.stringify(facts.speakers), indexed: facts.indexed ? 1 : 0, epoch: facts.epoch, step: facts.step, trainedOn: facts.trainedOn, bytes: facts.bytes });
    return this.get(id) as VoiceModel;
  }

  used(id: string) {
    this.db.prepare("UPDATE voice_models SET uses = uses + 1 WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM voice_models WHERE id = $id AND user_id = $uid").run({ id, uid: currentUserId() });
  }
}
