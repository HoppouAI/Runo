import { useEffect } from "react";
import type { StudioRegion } from "@runo/shared";
import { findRegion, gridBeats, secondsPerBeat, snapTo } from "./model";
import { copySung, inRegion, moveSung, pasteSung, removeSung, sungNotes, sungTime, useEditorLook } from "./sung-edits";
import { nudgeTime } from "./sung-time";
import { transposed } from "./edits";
import { firstKey } from "./engine/kit-notes";
import { player } from "./engine/player";
import { pluginVoice } from "./engine/plugins";
import { addTrack, currentGrid, say, toggleCycle, togglePlay, toggleRecord } from "./actions";
import { saveProject } from "./use-project";
import { useStudio } from "./studio-store";

export const shortcutList: { group: string; items: [string, string][] }[] = [
  { group: "Transport", items: [["Play or stop", "Space"], ["Record", "R"], ["Back to the start", "Enter"], ["Cycle", "C"], ["Metronome", "M"]] },
  { group: "Edit", items: [["Slice at the playhead", "S"], ["Quantize notes", "Q"], ["Move the playhead or notes", "Left, Right"], ["Move notes up or down", "Up, Down"], ["Move notes an octave", "Shift+Up, Shift+Down"], ["Move sung notes one grid step", "Shift+Left, Shift+Right"],["Copy, cut, paste", "Ctrl+C, X, V"], ["Select all", "Ctrl+A"], ["Undo, redo", "Ctrl+Z, Ctrl+Shift+Z"], ["Duplicate a region or note", "Alt+drag"], ["Delete", "Delete"]] },
  { group: "Tracks", items: [["Add a track", "Shift+T"], ["Duplicate the track", "Shift+D"], ["Delete the track", "Shift+Delete"], ["Mute, solo", "Shift+M, Shift+S"], ["Play notes with the keyboard", "Ctrl+K"]] },
  { group: "Keyframes", items: [["Add one", "Click the line"], ["Move without snapping", "Ctrl+drag"], ["Exact time and value", "Right click"], ["Remove one", "Double click"]] },
  { group: "View", items:[["Zoom in, out", "Ctrl++, Ctrl+-"], ["Zoom with the mouse", "Ctrl+wheel"], ["Automation", "A"], ["Library", "L"], ["Snap to grid", "G"], ["Ignore snap", "hold Ctrl"], ["Save", "Ctrl+S"], ["This list", "Ctrl+/"]] },
];

const pianoKeys = "awsedftgyhujkolp;";
const drumKeys = "asdfghjk";
const padKeys = "vbnmfghjrtyu4567";

function typingIn(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable || target.closest('[role="dialog"],[role="menu"],[role="listbox"]') !== null;
}

function editNotes(change: Parameters<ReturnType<typeof useStudio.getState>["editRegion"]>[1], key: string) {
  const { regionIds, editRegion } = useStudio.getState();
  const id = regionIds[regionIds.length - 1];
  if (id) editRegion(id, change, key);
}

function onSung(e: KeyboardEvent, region: StudioRegion, ids: string[]) {
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    const by = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 12 : 1);
    moveSung(region, ids, by, "nudge");
    return true;
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const by = e.shiftKey ? gridBeats(useEditorLook.getState().grid, 4, 40) : 0.01 / secondsPerBeat(useStudio.getState().doc.bpm);
    nudgeTime(region, ids, e.key === "ArrowRight" ? by : -by);
    return true;
  }
  if (e.key !== "Delete" && e.key !== "Backspace") return false;
  removeSung(region, ids);
  return true;
}

function onNotes(e: KeyboardEvent) {
  const { noteIds, snap, doc, regionIds } = useStudio.getState();
  if (noteIds.length === 0) return false;
  const picked = new Set(noteIds);
  const region = findRegion(doc, regionIds[regionIds.length - 1] ?? "")?.region;
  if (region?.kind === "audio") return onSung(e, region, noteIds);
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    const by = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 12 : 1);
    editNotes((r) => transposed(r, by, picked), "nudge");
    return true;
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const by = (e.key === "ArrowRight" ? 1 : -1) * (snap ? currentGrid() : 0.05);
    editNotes((r) => ({ ...r, notes: r.notes.map((n) => (picked.has(n.id) ? { ...n, start: Math.max(0, n.start + by) } : n)) }), "nudge");
    return true;
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    editNotes((r) => ({ ...r, notes: r.notes.filter((n) => !picked.has(n.id)) }), "");
    useStudio.getState().set({ noteIds: [] });
    return true;
  }
  return false;
}

function withControl(e: KeyboardEvent, open: (what: "shortcuts") => void) {
  const s = useStudio.getState();
  const key = e.key.toLowerCase();
  const region = s.doc.tracks.find((t) => t.id === s.trackId)?.regions.find((r) => r.id === s.regionIds[s.regionIds.length - 1]);
  if (key === "z") return e.shiftKey ? s.redo() : s.undo(), true;
  if (key === "y") return s.redo(), true;
  if (key === "s") return void saveProject(), true;
  if (key === "k") return s.set({ typing: !s.typing }), true;
  if (key === "/") return open("shortcuts"), true;
  if (key === "=" || key === "+") return s.set({ pxPerBeat: Math.min(400, s.pxPerBeat * 1.4) }), true;
  if (key === "-") return s.set({ pxPerBeat: Math.max(1.5, s.pxPerBeat / 1.4) }), true;
  if (key === "a") {
    const time = region && sungTime(region, secondsPerBeat(s.doc.bpm));
    if (s.bottom === "midi" && region) s.set({ noteIds: region.notes.map((n) => n.id) });
    else if (s.bottom === "editor" && useEditorLook.getState().view === "notes" && region?.kind === "audio" && time) s.set({ noteIds: (sungNotes(region) ?? []).filter((n) => inRegion(region, n, time)).map((n) => n.id) });
    else s.set({ regionIds: s.doc.tracks.flatMap((t) => t.regions.map((r) => r.id)) });
    return true;
  }
  if (key === "c" || key === "x") {
    if (copySung(region, key === "x")) return true;
    if (s.noteIds.length > 0 && region?.kind === "midi") {
      const picked = new Set(s.noteIds);
      useStudio.setState({ noteClipboard: region.notes.filter((n) => picked.has(n.id)), clipboard: [], sungClip: null });
      if (key === "x") onNotes(new KeyboardEvent("keydown", { key: "Delete" }));
    } else {
      useStudio.setState({ noteClipboard: [] });
      s.copyRegions();
      if (key === "x") s.removeRegions();
    }
    return true;
  }
  if (key === "v") {
    if (pasteSung(region, s.trackId)) return true;
    if (s.noteClipboard.length > 0 && region?.kind === "midi") {
      const first = Math.min(...s.noteClipboard.map((n) => n.start));
      const at = Math.max(0, player.position() - region.start + region.offset);
      const added = s.noteClipboard.map((n) => ({ ...n, id: crypto.randomUUID().slice(0, 13), start: n.start - first + at }));
      s.editRegion(region.id, (r) => ({ ...r, notes: [...r.notes, ...added] }));
      s.set({ noteIds: added.map((n) => n.id) });
    } else s.pasteRegions(player.position());
    return true;
  }
  return false;
}

function plain(e: KeyboardEvent) {
  const s = useStudio.getState();
  const key = e.key.toLowerCase();
  const track = s.doc.tracks.find((t) => t.id === s.trackId);
  if (key === " ") return togglePlay(), true;
  if (key === "enter") return player.seek(s.doc.cycle.on ? s.doc.cycle.start : 0), true;
  if (e.shiftKey) {
    if (key === "t") return addTrack("audio"), true;
    if (!track) return false;
    if (key === "d") return s.duplicateTrack(track.id), true;
    if (key === "delete" || key === "backspace") return s.removeTrack(track.id), true;
    if (key === "m") return s.lookTrack(track.id, { mute: !track.mute }), true;
    if (key === "s") return s.lookTrack(track.id, { solo: !track.solo }), true;
  }
  if (onNotes(e)) return true;
  if (key === "arrowleft" || key === "arrowright") {
    const step = s.snap ? currentGrid() : 0.1;
    const at = player.position() + (key === "arrowright" ? step : -step);
    return player.seek(s.snap ? snapTo(at, step) : at), true;
  }
  if (key === "arrowup" || key === "arrowdown") {
    const index = s.doc.tracks.findIndex((t) => t.id === s.trackId);
    const next = s.doc.tracks[index + (key === "arrowdown" ? 1 : -1)];
    if (next) s.selectTrack(next.id);
    return true;
  }
  if (key === "delete" || key === "backspace") return s.removeRegions(), true;
  if (key === "escape") return s.set({ noteIds: [], regionIds: [] }), true;
  if (key === "s") return s.slice(player.position()), true;
  if (key === "r") return toggleRecord(), true;
  if (key === "c") return toggleCycle(), true;
  if (key === "m") return s.set({ metronome: !s.metronome }), true;
  if (key === "g") return s.set({ snap: !s.snap }), true;
  if (key === "a") return s.set({ automation: !s.automation }), true;
  if (key === "l") return s.set({ side: s.side === "library" ? null : "library" }), true;
  if (key === "q" && s.noteIds.length > 0) {
    const picked = new Set(s.noteIds);
    editNotes((r) => ({ ...r, notes: r.notes.map((n) => (picked.has(n.id) ? { ...n, start: snapTo(n.start, currentGrid()) } : n)) }), "");
    return true;
  }
  return false;
}

export function useStudioShortcuts(open: (what: "shortcuts") => void) {
  useEffect(() => {
    const held = new Map<string, { trackId: string; pitch: number }>();
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || typingIn(e.target)) return;
      const { typing, trackId, octave, doc, set } = useStudio.getState();
      const key = e.key.toLowerCase();
      if (typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const track = doc.tracks.find((t) => t.id === trackId);
        const pads = track?.type === "sampler" && track.samplerMode === "pads";
        const at = (pads ? padKeys : track?.type === "drums" ? drumKeys : pianoKeys).indexOf(key);
        if (!pads && (key === "z" || key === "x")) {
          set({ octave: Math.min(8, Math.max(0, octave + (key === "x" ? 1 : -1))) });
          return e.preventDefault();
        }
        if (at >= 0 && key.length === 1 && track && track.type !== "audio") {
          e.preventDefault();
          if (e.repeat || held.has(key)) return;
          const pitch = track.type === "drums" || pads ? 36 + at : firstKey(pluginVoice(track) ? "" : track.instrument, octave) + at;
          if (pitch > 127) return;
          held.set(key, { trackId: track.id, pitch });
          void player.noteOn(track.id, pitch, 0.8).catch(say);
          return;
        }
      }
      if (e.target instanceof HTMLElement && e.target.tagName === "BUTTON" && key === " ") e.target.blur();
      const handled = e.ctrlKey || e.metaKey ? withControl(e, open) : !e.altKey && plain(e);
      if (handled) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const note = held.get(e.key.toLowerCase());
      if (!note) return;
      held.delete(e.key.toLowerCase());
      player.noteOff(note.trackId, note.pitch);
    };
    const release = () => {
      for (const note of held.values()) player.noteOff(note.trackId, note.pitch);
      held.clear();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      release();
    };
  }, [open]);
}
