import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { atStrength, type Separator, type StudioMatchRequest, type StudioMatchResult, type StudioMatchSetup, type StudioMatchState, type StudioSplitStart, type StudioSplitState, type StudioTrack } from "@runo/shared";
import { api } from "@/lib/api";
import { applyPreset } from "./actions";
import { assetBuffer } from "./engine/assets";
import { newEffect } from "./engine/effects";
import { assetSaved, songAsset, songSeconds, uploadAsset } from "./engine/uploads";
import { secondsPerBeat } from "./model";
import { useStudio } from "./studio-store";

type Piece = StudioMatchRequest["target"][number];
export type Reference = { name: string } & ({ kind: "track"; trackId: string } | { kind: "song"; id: string; duration?: number } | { kind: "file"; file: File });
type Matched = { ids: string[]; result: StudioMatchResult };
type Running = { doing: string; progress: number };

class Stopped extends Error {}

export const useMatch = create<{ trackId: string; running: Running | null; matched: Record<string, Matched> }>(() => ({ trackId: "", running: null, matched: {} }));
export const openMatch = (trackId: string) => useMatch.setState({ trackId });

let current = 0;
export function closeMatch() {
  current++;
  useMatch.setState({ trackId: "", running: null });
}
export function stopMatch() {
  current++;
  useMatch.setState({ running: null });
}

export const useMatchSetup = () => useQuery({ queryKey: ["studio", "match-setup"], queryFn: () => api.get<StudioMatchSetup>("/studio/match/setup") });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function recordingsOf(track: StudioTrack | undefined): Piece[] {
  const spb = secondsPerBeat(useStudio.getState().doc.bpm);
  const clips = [...(track?.regions ?? [])].filter((r) => r.kind === "audio" && r.assetId).sort((a, b) => a.start - b.start);
  return clips.slice(0, 200).flatMap((r) => {
    const from = r.offset * r.rate;
    const whole = assetBuffer(r.assetId)?.duration ?? Infinity;
    const seconds = Math.min(r.length * spb * r.rate, whole - from);
    if (r.reversed) return [{ assetId: r.assetId as string, from: 0, seconds: 0 }];
    return seconds > 0.05 ? [{ assetId: r.assetId as string, from, seconds }] : [];
  });
}

async function vocalOf({ assetId, seconds }: Piece, name: string, separator: Separator, go: (doing: string, progress: number) => void, projectId: string) {
  go("Splitting out the vocal", 0.02);
  const { jobId, stems } = await api.post<StudioSplitStart>(`/studio/assets/${assetId}/separate`, { mode: "advanced", parts: ["vocals"], dry: false, separator, projectId, name: name.slice(0, 160), seconds });
  try {
    for (let misses = 0; ; ) {
      await wait(700);
      go("Splitting out the vocal", 0.06);
      const state = await api.get<StudioSplitState>(`/studio/splits/${jobId}`).catch((err: unknown) => {
        if (++misses > 10) throw err;
        return null;
      });
      if (!state) continue;
      misses = 0;
      if (state.stage === "failed" || state.stage === "cancelled") throw new Error(state.error || "The vocal could not be split out of that song");
      if (state.stage !== "done") continue;
      const vocal = stems.find((s) => s.label === "Vocals" && state.ready.includes(s.assetId));
      if (!vocal) throw new Error("There is no vocal in that song");
      return { assetId: vocal.assetId, from: 0, seconds: 0 };
    }
  } catch (err) {
    if (err instanceof Stopped) void api.post(`/jobs/${jobId}/cancel`).catch(() => undefined);
    throw err;
  }
}

async function piecesOf(reference: Reference): Promise<Piece[]> {
  if (reference.kind === "track") return recordingsOf(useStudio.getState().doc.tracks.find((t) => t.id === reference.trackId));
  if (reference.kind === "file") {
    const { asset, buffer } = await uploadAsset(reference.file, reference.file.name);
    return [{ assetId: asset.id, from: 0, seconds: buffer.duration }];
  }
  const { id } = await songAsset(reference.id);
  return [{ assetId: id, from: 0, seconds: await songSeconds(reference, id) }];
}

async function compare(body: StudioMatchRequest, go: (doing: string, progress: number) => void) {
  let state = await api.post<StudioMatchState>("/studio/match", body);
  const { id } = state;
  let misses = 0;
  try {
    while (state.stage === "waiting" || state.stage === "running") {
      go(state.stage === "waiting" ? "Waiting for another match to finish" : state.doing || "Starting", 0.1 + state.progress * 0.9);
      await wait(400);
      try {
        state = await api.get<StudioMatchState>(`/studio/match/${id}`);
        misses = 0;
      } catch (err) {
        if (++misses > 10) throw err;
      }
    }
  } finally {
    void api.del(`/studio/match/${id}`).catch(() => undefined);
  }
  if (!state.result) throw new Error(state.error || "The effects could not be matched");
  return state.result;
}

export async function matchEffects(trackId: string, reference: Reference, separator: Separator | null) {
  const run = ++current;
  const { projectId, doc } = useStudio.getState();
  const go = (doing: string, progress: number) => {
    if (run !== current || useStudio.getState().projectId !== projectId) throw new Stopped();
    useMatch.setState({ running: { doing, progress } });
  };
  try {
    go("Getting the audio", 0.01);
    const target = recordingsOf(doc.tracks.find((t) => t.id === trackId));
    if (target.length === 0) throw new Error("There is no recording on that track");
    const [pieces] = await Promise.all([piecesOf(reference), ...target.map((p) => assetSaved(p.assetId))]);
    await Promise.all(pieces.map((p) => assetSaved(p.assetId)));
    const [first] = pieces;
    if (!first) throw new Error("There is no recording on the reference track");
    const ref = separator ? [await vocalOf(first, reference.name, separator, go, projectId ?? "")] : pieces;
    const result = await compare({ reference: ref, target, bpm: doc.bpm }, go);
    go("Adding the effects", 1);
    if (!useStudio.getState().doc.tracks.some((t) => t.id === trackId)) throw new Error("That track is gone");
    const effects = result.effects.map((e) => newEffect(e.type, atStrength(e, 1)));
    applyPreset(trackId, { key: "", name: `Like ${reference.name}`.slice(0, 80), blurb: "", group: "", make: () => effects });
    useMatch.setState((s) => ({ matched: { ...s.matched, [trackId]: { ids: effects.map((e) => e.id), result } } }));
    return true;
  } catch (err) {
    if (err instanceof Stopped) return false;
    throw err;
  } finally {
    if (run === current) useMatch.setState({ running: null });
  }
}

export function strengthOf(track: StudioTrack, matched: Matched | undefined) {
  if (!matched) return null;
  const now = matched.ids.map((id) => track.effects.find((e) => e.id === id));
  if (now.some((e) => !e)) return null;
  const fits = (percent: number) => matched.result.effects.every((made, i) => Object.entries(atStrength(made, percent / 100)).every(([key, v]) => Math.abs((now[i]?.params[key] ?? NaN) - v) < 0.051));
  for (let percent = 100; percent >= 0; percent--) if (fits(percent)) return percent / 100;
  return null;
}

export function setStrength(track: StudioTrack, { ids, result }: Matched, strength: number) {
  const next = new Map(ids.map((id, i) => [id, result.effects[i]]));
  useStudio.getState().editTrack(
    track.id,
    (t) => ({
      ...t,
      effects: t.effects.map((e) => {
        const made = next.get(e.id);
        return made ? { ...e, params: { ...e.params, ...atStrength(made, strength) } } : e;
      }),
    }),
    "match",
  );
}
