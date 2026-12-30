import type { StudioDoc, StudioEffect, StudioTrack } from "@runo/shared";
import { secondsPerBeat } from "../model";
import { valuesAt } from "./automation";
import { effectDef } from "./effects";
import type { FollowAsk } from "./follow-notes";
import type { FxNode } from "./fx-core";
import { hitsOf, sourceOf } from "./sources";

const early = 0.03;

export function scheduleFollow(node: FxNode, track: StudioTrack, effect: StudioEffect, doc: StudioDoc, from: number, to: number, at: (beat: number) => number, fresh: boolean) {
  const { follow, source: wish } = effectDef(effect.type) ?? {};
  const { follows } = node;
  if (!follow || !follows?.length) return;
  const source = sourceOf(track, effect, doc);
  const ask: FollowAsk = { from, to, spb: secondsPerBeat(doc.bpm), hits: source ? hitsOf(source, doc, wish?.notes) : [], heard: !!source, values: (beat) => valuesAt(track, effect, beat) };
  if (fresh) {
    const begin = Math.max(0, at(from) - (follow.hold ? early : 0));
    const first = follow.at(from, ask);
    follows.forEach((param, i) => {
      param.cancelScheduledValues(begin);
      param.setValueAtTime(first[i] ?? follow.rest, begin);
    });
  }
  const stops = [...new Set([...follow.stops(ask), ...(follow.hold ? (fresh ? [] : [from]) : [to])])].sort((a, b) => a - b);
  for (const beat of stops) {
    const values = follow.at(beat, ask);
    const time = Math.max(0, at(beat));
    follows.forEach((param, i) => {
      if (follow.hold) param.setValueAtTime(values[i] ?? follow.rest, time);
      else param.linearRampToValueAtTime(values[i] ?? follow.rest, time);
    });
  }
}

export function restFollow(node: FxNode, type: string, now: number) {
  const follow = effectDef(type)?.follow;
  if (!follow) return;
  for (const param of node.follows ?? []) {
    param.cancelScheduledValues(now);
    if (follow.hold) param.setValueAtTime(follow.rest, now);
    else param.setTargetAtTime(follow.rest, now, 0.01);
  }
}
