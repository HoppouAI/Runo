import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import type { HeardTrack, StudioMidiMode, StudioMidiRequest, StudioMidiSetup, StudioMidiState, StudioRegion, StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { say } from "./actions";
import { assetBuffer } from "./engine/assets";
import { assetSaved } from "./engine/uploads";
import { partsFrom, withMidi, type HeardPart, type MidiKind } from "./midi-tracks";
import { secondsPerBeat } from "./model";
import { noClips, pickClips, type Clips } from "./remake";
import { maxTracks } from "./split-doc";
import { mayEdit, useStudio } from "./studio-store";
import { notesOfVoice } from "./sung-midi";

type Running = { run: symbol; doing: string; progress: number };
type Go = (doing: string, progress: number) => void;

const pad = 0.25;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Stopped extends Error {}

export const useMidiDialog = create<Clips>(() => noClips);
export const openMidiDialog = (track: StudioTrack, regionId?: string) => useMidiDialog.setState(pickClips(track, regionId));
export const closeMidiDialog = () => useMidiDialog.setState(noClips);

export const useMidiRuns = create<Record<string, Running>>(() => ({}));

const drop = (run: symbol) => useMidiRuns.setState((s) => Object.fromEntries(Object.entries(s).filter(([, r]) => r.run !== run)), true);

export function stopMidi(regionId: string) {
  const { [regionId]: own } = useMidiRuns.getState();
  if (own) drop(own.run);
}

export const useMidiSetup = () => useQuery({ queryKey: ["studio", "midi-setup"], queryFn: () => api.get<StudioMidiSetup>("/studio/midi/setup") });

const clipsNow = ({ trackId, ids }: Clips) => useStudio.getState().doc.tracks.find((t) => t.id === trackId)?.regions.filter((r) => ids.includes(r.id) && r.assetId) ?? [];
const secondsOf = (assetId: string) => assetBuffer(assetId)?.duration ?? 0;

function wantedOf(regions: StudioRegion[], mode: StudioMidiMode): Required<StudioMidiRequest>[] {
  const spb = secondsPerBeat(useStudio.getState().doc.bpm);
  const spans = new Map<string, [number, number]>();
  for (const r of regions) {
    const id = r.assetId as string;
    const whole = secondsOf(id);
    const from = r.offset * r.rate;
    const to = from + (r.loop || r.length) * spb * r.rate;
    const [a, b] = r.reversed && whole ? [whole - to, whole - from] : [from, to];
    const [low, high] = spans.get(id) ?? [Infinity, 0];
    spans.set(id, [Math.min(low, a), Math.max(high, b)]);
  }
  return [...spans].map(([assetId, [a, b]]) => {
    const from = Math.max(0, a - pad);
    return { assetId, from, seconds: Math.max(0.2, b + pad - from), mode };
  });
}

async function hear(wish: StudioMidiRequest, go: (doing: string, progress: number) => void): Promise<HeardTrack[]> {
  let state = await api.post<StudioMidiState>("/studio/midi", wish);
  const { id } = state;
  let misses = 0;
  try {
    while (state.stage === "waiting" || state.stage === "running") {
      go(state.stage === "waiting" ? "In line" : "Finding notes", state.progress);
      await wait(250);
      try {
        state = await api.get<StudioMidiState>(`/studio/midi/${id}`);
        misses = 0;
      } catch (err) {
        if (++misses > 10) throw err;
      }
    }
  } finally {
    void api.del(`/studio/midi/${id}`).catch(() => undefined);
  }
  if (state.stage === "failed") throw new Error(state.error || "The notes could not be found");
  return state.tracks;
}

async function listen(clips: Clips, mode: StudioMidiMode, go: Go): Promise<HeardPart[]> {
  const wanted = wantedOf(clipsNow(clips), mode);
  const heard = new Map<string, HeardTrack[]>();
  for (const [i, wish] of wanted.entries()) {
    const show: Go = (doing, progress) => go(doing, (i + progress) / wanted.length);
    show("Finding notes", 0);
    await assetSaved(wish.assetId);
    heard.set(wish.assetId, await hear(wish, show));
  }
  go("Finding notes", 1);
  return partsFrom(clipsNow(clips), heard, secondsPerBeat(useStudio.getState().doc.bpm), secondsOf);
}

async function follow(clips: Clips, go: Go): Promise<HeardPart[]> {
  const notes: HeardPart["notes"] = new Map();
  for (const [i, { id }] of clipsNow(clips).entries()) {
    go("Finding notes", i / clips.ids.length);
    const sung = await notesOfVoice(id);
    if (sung && sung.length > 0) notes.set(id, sung);
  }
  go("Finding notes", 1);
  return notes.size > 0 ? [{ name: "voice", program: 0, drums: false, notes }] : [];
}

const nothing: Record<MidiKind, string> = {
  voice: "No sung notes were found in there",
  notes: "No notes were found in there",
  drums: "No drum hits were found in there",
  mix: "No notes were found in there",
};

export async function makeMidiTracks(clips: Clips, kind: MidiKind, mute: boolean) {
  if (!mayEdit()) return;
  const run = Symbol(kind);
  const { projectId, doc } = useStudio.getState();
  if (doc.tracks.length >= maxTracks) return void say(new Error(`A project can have ${maxTracks} tracks, remove some first`));
  const show: Go = (doing, progress) => useMidiRuns.setState(Object.fromEntries(clips.ids.map((id) => [id, { run, doing, progress }])));
  const go: Go = (doing, progress) => {
    const mine = Object.values(useMidiRuns.getState()).some((r) => r.run === run);
    if (!mine || useStudio.getState().projectId !== projectId || clipsNow(clips).length === 0) throw new Stopped();
    show(doing, progress);
  };
  show("Finding notes", 0);
  try {
    const parts = kind === "voice" ? await follow(clips, go) : await listen(clips, kind, go);
    if (!mayEdit()) return;
    if (parts.length === 0) return void toast.info(nothing[kind]);
    let made: StudioTrack[] = [];
    useStudio.getState().edit((now) => {
      const next = withMidi(now, clips.trackId, parts, { kind, mute });
      made = next.made;
      return next.doc;
    });
    const [first] = made;
    if (!first) return;
    const { selectTrack, set } = useStudio.getState();
    selectTrack(first.id);
    set({ regionIds: first.regions.slice(0, 1).map((r) => r.id), noteIds: [], bottom: "midi" });
    const count = made.reduce((sum, t) => sum + t.regions.reduce((n, r) => n + r.notes.length, 0), 0);
    toast.success(`${count.toLocaleString("en-US")} ${count === 1 ? "note" : "notes"} on ${made.length === 1 ? "a new instrument track" : `${made.length} new tracks`}${mute ? ". The original track is muted" : ""}`);
  } catch (err) {
    if (!(err instanceof Stopped)) say(err);
  } finally {
    drop(run);
  }
}
