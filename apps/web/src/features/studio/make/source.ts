import { create } from "zustand";
import type { Settings, Song, StudioDoc, StudioRegion, StudioTrack } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { queryClient } from "@/lib/query-client";
import { settingsKeys } from "@/features/setup/use-setup";
import { jobKeys, songKeys } from "@/features/songs/use-songs";
import { audioFile, say } from "../actions";
import { assetBuffer, splitOf } from "../engine/assets";
import { partToSong, type ProjectPart } from "../exports";
import { findRegion, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { followNotes, forms, useMake } from "./make-store";
import { barBefore, noteFacts, type NoteFacts } from "./note-facts";

export type Source = {
  key: string;
  projectId: string;
  kind: ProjectPart["kind"] | "song";
  id: string;
  title: string;
  start: number | null;
  muteTrack: string;
  mark: string;
  songId: string | null;
  filled: boolean;
  words?: string;
  notes?: NoteFacts;
};

export const useSource = create<{ source: Source | null; working: string }>(() => ({ source: null, working: "" }));

const token = () => crypto.randomUUID();
const isCurrent = (key: string) => useSource.getState().source?.key === key;

const soundOf = ({ name: _n, color: _c, mute: _m, solo: _s, collapsed: _o, groupId: _g, ...rest }: StudioTrack) => rest;

function markOf(doc: StudioDoc, kind: Source["kind"], id: string) {
  if (kind === "song") return "";
  if (kind === "clip") return JSON.stringify([doc.bpm, { ...findRegion(doc, id)?.region, name: "", start: 0 }]);
  if (kind === "track") return JSON.stringify([doc.bpm, doc.tracks.filter((t) => t.id === id).map(soundOf)]);
  return JSON.stringify([doc.bpm, doc.master, doc.groups, doc.tracks]);
}

export const sourceGone = (doc: StudioDoc, { kind, id }: Source) => (kind === "track" ? !doc.tracks.some((t) => t.id === id) : kind === "clip" && !findRegion(doc, id));
export const sourceChanged = (doc: StudioDoc, source: Source) => source.kind !== "song" && !sourceGone(doc, source) && markOf(doc, source.kind, source.id) !== source.mark;

function untouched(region: StudioRegion | undefined, bpm: number) {
  if (region?.kind !== "audio" || !region.assetId) return "";
  const seconds = assetBuffer(region.assetId)?.duration;
  const plain = region.offset < 0.01 && region.rate === 1 && region.semitones === 0 && !region.reversed && region.loop === 0 && !region.sung;
  return plain && seconds && region.length * secondsPerBeat(bpm) > seconds - 0.25 ? region.assetId : "";
}

function wholeSong(doc: StudioDoc, part: ProjectPart) {
  if (part.kind === "clip") return untouched(findRegion(doc, part.id)?.region, doc.bpm);
  const track = part.kind === "track" ? doc.tracks.find((t) => t.id === part.id) : undefined;
  if (!track || track.regions.length !== 1 || track.tune.on || track.reverb > 0 || Object.keys(track.automation).length > 0) return "";
  return track.effectsOn && track.effects.some((e) => e.on) ? "" : untouched(track.regions[0], doc.bpm);
}

const songOfAsset = (id: string) => api.get<{ songId: string | null }>(`/studio/assets/${id}/song`).then((r) => r.songId, () => null);

async function knownWords(doc: StudioDoc, part: ProjectPart) {
  const clip = part.kind === "clip" ? findRegion(doc, part.id)?.region : undefined;
  const clips = clip ? [clip] : (doc.tracks.find((t) => t.id === part.id)?.regions ?? []);
  const [first] = clips;
  if (!first?.assetId || clips.some((r) => r.kind !== "audio" || r.assetId !== first.assetId || r.reversed)) return undefined;
  const songId = await songOfAsset(first.assetId);
  const song = songId ? (await api.get<{ song: Song }>(`/songs/${songId}`).catch(() => null))?.song : undefined;
  if (!song || song.instrumental || !song.lyrics.trim()) return undefined;
  const heard = clips.reduce((sum, r) => sum + r.length * secondsPerBeat(doc.bpm) * r.rate, 0);
  return heard >= song.duration * 0.6 ? song.lyrics : undefined;
}

const firstBeat = (tracks: StudioTrack[]) => Math.min(...tracks.flatMap((t) => t.regions.map((r) => r.start)));

export function projectPart(kind: ProjectPart["kind"], id = ""): (ProjectPart & { muteTrack: string }) | null {
  const { doc, title } = useStudio.getState();
  if (kind === "mix") return { kind, id: "", title: `${title} (the whole mix)`, start: 0, muteTrack: "" };
  const found = kind === "clip" ? findRegion(doc, id) : null;
  const track = found?.track ?? doc.tracks.find((t) => t.id === id);
  if (!track || track.regions.length === 0) return null;
  if (found) return { kind, id, title: found.region.name || track.name, start: found.region.start, muteTrack: track.regions.length === 1 ? track.id : "" };
  return { kind, id, title: track.name, start: firstBeat([track]), muteTrack: track.id };
}

const skipsListening = () => queryClient.getQueryData<Settings>(settingsKeys.all)?.uploadAnalysis === "skip";

function refresh() {
  void queryClient.invalidateQueries({ queryKey: songKeys.all });
  void queryClient.invalidateQueries({ queryKey: jobKeys.all });
}

function begin(source: Omit<Source, "key" | "projectId" | "filled" | "mark">, working = "") {
  const { doc, projectId, side, set } = useStudio.getState();
  const key = token();
  const last = useSource.getState().source;
  const again = !!source.notes && !!last?.notes && last.projectId === projectId && last.kind === source.kind && last.id === source.id;
  if (!again) followNotes(!!source.notes);
  useSource.setState({ source: { ...source, key, projectId, filled: false, mark: markOf(doc, source.kind, source.id) }, working });
  forms.cover.getState().set({ duration: 0 });
  useMake.setState({ tab: "cover" });
  if (side !== "make") set({ side: "make", ...(matchMedia("(max-width: 767px)").matches ? { bottom: null } : {}) });
  return key;
}

function settle(key: string, songId: string | null) {
  if (!isCurrent(key)) return;
  if (!songId) followNotes(false);
  useSource.setState((s) => ({ working: "", source: songId && s.source ? { ...s.source, songId } : null }));
}

export function dropSource() {
  followNotes(false);
  useSource.setState({ source: null, working: "" });
}

export const coverSong = ({ id, title }: Pick<Song, "id" | "title">) => void begin({ kind: "song", id, title, start: null, muteTrack: "", songId: id });

const mixed = new Map<string, string>();

async function songOfPart(part: ProjectPart, notes: NoteFacts | undefined) {
  const mark = () => {
    const { projectId, doc } = useStudio.getState();
    return `${projectId} ${part.kind} ${part.start} ${JSON.stringify(notes)} ${markOf(doc, part.kind, part.id)}`;
  };
  const before = mark();
  const last = mixed.get(before);
  const kept = last && (await api.get<{ song: Song }>(`/songs/${last}`).catch(() => null))?.song;
  if (kept && kept.status !== "failed" && kept.status !== "cancelled") return kept.id;
  const song = await partToSong(part, skipsListening(), notes);
  if (song && mark() === before) mixed.set(before, song.id);
  return song?.id ?? null;
}

export async function coverPart(kind: ProjectPart["kind"], id = "") {
  const part = projectPart(kind, id);
  const { doc } = useStudio.getState();
  if (!part) return say(new Error("There is nothing on that track yet"));
  const notes = noteFacts(doc, kind, id);
  const { muteTrack, ...rest } = notes ? { ...part, start: barBefore(doc, part.start) } : part;
  const key = begin({ kind, id, title: rest.title, start: rest.start, muteTrack, songId: null, notes }, "Getting it ready");
  try {
    const assetId = wholeSong(doc, part);
    const known = assetId ? await songOfAsset(assetId) : null;
    const words = known ? undefined : await knownWords(doc, part);
    if (!isCurrent(key)) return;
    if (words) useSource.setState((s) => ({ source: s.source && { ...s.source, words } }));
    const songId = known ?? (await songOfPart(rest, notes));
    if (!known) void queryClient.invalidateQueries({ queryKey: jobKeys.all });
    settle(key, songId);
  } catch (err) {
    settle(key, null);
    say(err);
  }
}

export async function coverFile(file: File) {
  if (!audioFile(file)) return say(new Error("That is not an audio file"));
  const title = (file.name.replace(/\.[^.]+$/, "").trim() || "Upload").slice(0, 120);
  const key = begin({ kind: "song", id: "", title, start: null, muteTrack: "", songId: null }, "Uploading");
  try {
    const chunkId = await uploadChunked(file, file.name, ({ ratio }) => isCurrent(key) && useSource.setState({ working: ratio >= 1 ? "Finishing upload" : `Uploading ${Math.round(ratio * 100)}%` }));
    if (!isCurrent(key)) return;
    const { song } = await api.post<{ song: Song }>("/uploads/chunked", { chunkId, title, skipAnalysis: skipsListening(), normalize: false });
    refresh();
    settle(key, song.id);
  } catch (err) {
    settle(key, null);
    say(err);
  }
}

export function fillForm(song: Song) {
  const { source } = useSource.getState();
  if (!source || source.filled || source.songId !== song.id || song.status !== "done") return;
  useSource.setState({ source: { ...source, filled: true } });
  const { filledWords, filledStyle } = useMake.getState();
  const { lyrics, styles, set } = forms.cover.getState();
  if (!styles.trim() || styles === filledStyle) {
    const style = song.caption.slice(0, 1000);
    set({ styles: style });
    useMake.setState({ filledStyle: style });
  }
  if (lyrics.trim() && lyrics !== filledWords) return;
  const known = source.words ?? song.lyrics;
  const words = (song.instrumental && !source.words) || known.trim() === "[Instrumental]" ? "" : known.slice(0, 5000);
  set({ lyrics: words, instrumental: (song.instrumental || !!source.notes) && !source.words });
  useMake.setState({ filledWords: words });
}

export function holdSource(song: Song | null) {
  const form = forms.cover.getState();
  if (song && form.audio?.songId !== song.id) form.attachAudio(song, "cover", true);
  else if (!song && form.audio) form.set({ audio: null });
}

export const coverable = (track: StudioTrack) => track.regions.length > 0 && !track.regions.some((r) => !!splitOf(r));
