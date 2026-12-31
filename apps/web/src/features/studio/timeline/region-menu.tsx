import { AudioWaveform, Check, Copy, CopyPlus, Download, FileMusic, FlipHorizontal2, Gauge, Layers, ListX, MicVocal, Pencil, Repeat, Scissors, SlidersHorizontal, SquareSplitHorizontal, Timer, Trash2, Volume2, Waves, X } from "lucide-react";
import { studioPatternNames, type StudioRegion, type StudioTrack } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { setCycleTo } from "../actions";
import { flipped, guessTempo, normalized, transposed, withPitch, withSpeed } from "../edits";
import { splitOf } from "../engine/assets";
import { player } from "../engine/player";
import { saveBlob } from "../engine/render";
import { exportFormats } from "../export-format";
import { exportRegion } from "../exports";
import { useEffectPicker } from "../keyframes";
import { coverItems } from "../make/open";
import { openMidiDialog, stopMidi, useMidiRuns } from "../make-midi";
import { gridBeats, regionEnd, secondsPerBeat, snapTo } from "../model";
import { openReverbDialog } from "../reverb-dialog";
import { cancelSplit, clipsWith, splitWords, useSplitDialog } from "../splits";
import { useStudio } from "../studio-store";
import { openVoiceDialog } from "../voice-dialog";
import { useEditorLook } from "../sung-edits";
import { onlyTake, removeTake, switchTake, takeName } from "../takes";

export function readTempo(region: StudioRegion) {
  const found = guessTempo(region);
  if (!found) return toast.error("No steady beat was found in that region");
  const { doc, setTempo, editRegion } = useStudio.getState();
  const bpm = Math.round(found * 100) / 100;
  if (doc.tracks.flatMap((t) => t.regions).length === 1) {
    setTempo(bpm);
    toast.success(`About ${bpm} bpm, the project tempo was changed to match`);
    return;
  }
  editRegion(region.id, (r) => withSpeed(r, (r.rate * doc.bpm) / bpm));
  toast.success(`About ${bpm} bpm, the region was fitted to ${Math.round(doc.bpm * 100) / 100} bpm`);
}

export function takeItems(region: StudioRegion): MenuItemSpec[] {
  const change = (fn: (r: StudioRegion) => StudioRegion) => () => useStudio.getState().editRegion(region.id, fn);
  return [
    ...region.takes.map((t, i): MenuItemSpec => ({ label: takeName(t, i), icon: <Check className={t.id === region.take ? "text-accent-brand" : "opacity-0"} />, onClick: change((r) => switchTake(r, t.id)) })),
    { type: "separator" },
    { label: "Delete This Take", icon: <Trash2 />, danger: true, onClick: change((r) => removeTake(r, r.take)) },
    { label: "Keep Only This Take", icon: <ListX />, onClick: change(onlyTake) },
  ];
}

export function regionMenu(track: StudioTrack, region: StudioRegion, on: { rename: () => void; edit: () => void }): MenuItemSpec[] {
  const s = useStudio.getState;
  const jobId = splitOf(region);
  if (jobId) {
    return [
      { label: splitWords[s().doc.splits.find((x) => x.jobId === jobId)?.kind ?? "split"].cancel, icon: <X />, onClick: () => void cancelSplit(jobId) },
      { type: "separator" },
      { label: "Rename", icon: <Pencil />, onClick: on.rename },
      { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => s().removeRegions() },
    ];
  }
  const change = (fn: (r: StudioRegion) => StudioRegion) => () => s().editRegion(region.id, fn);
  const spb = secondsPerBeat(s().doc.bpm);
  const effectHere = () => {
    const picked = new Set([region.id, ...s().regionIds]);
    const spans = s().doc.tracks.flatMap((t) => t.regions.filter((r) => picked.has(r.id)).map((r) => ({ trackId: t.id, from: r.start, to: regionEnd(r) })));
    useEffectPicker.setState({ trackId: "", spans });
  };
  const basic: MenuItemSpec[] = [
    { label: "Cut", icon: <Scissors />, onClick: () => (s().copyRegions(), s().removeRegions()) },
    { label: "Copy", icon: <Copy />, onClick: () => (useStudio.setState({ noteClipboard: [] }), s().copyRegions()) },
    { label: "Duplicate", icon: <CopyPlus />, onClick: () => (useStudio.setState({ noteClipboard: [] }), s().copyRegions(), s().pasteRegions(region.start + region.length)) },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => s().removeRegions() },
    { label: "Slice at Playhead", icon: <SquareSplitHorizontal />, onClick: () => s().slice(player.position()) },
    { type: "separator" },
    { label: region.kind === "audio" ? "Open Editor" : "Edit", icon: <AudioWaveform />, onClick: on.edit },
    ...(region.kind === "audio" ? [{ label: "Edit Sung Notes", icon: <MicVocal />, onClick: () => (useEditorLook.setState({ view: "notes" }), on.edit()) }] : []),
    { label: "Rename", icon: <Pencil />, onClick: on.rename },
    ...(region.takes.length > 1 ? [{ type: "submenu" as const, label: "Takes", icon: <Layers />, items: takeItems(region) }] : []),
    { label: "Add Effect to This Part", icon: <SlidersHorizontal />, onClick: effectHere },
    { label: "Set Cycle to Region", icon: <Repeat />, onClick: () => setCycleTo(region) },
    ...coverItems(track, region.id),
    { type: "submenu", label: "Export as", icon: <Download />, disabled: !s().rights.export, items: exportFormats.map(({ value, label }) => ({ label, onClick: () => void exportRegion(region.id, value) })) },
  ];
  if (region.kind === "pattern") {
    return [...basic, { type: "separator" }, { type: "submenu", label: "Pattern", items: studioPatternNames.map((p) => ({ label: `Pattern ${p}`, onClick: change((r) => ({ ...r, pattern: p, name: p })) })) }];
  }
  if (region.kind === "midi") {
    const grids = ["1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32", "1/32T"] as const;
    return [
      ...basic,
      {
        label: "Export as MIDI",
        disabled: !s().rights.export,
        onClick: () =>
          void import("../midi-file").then(({ midiBlob }) =>
            saveBlob(midiBlob(region.notes.filter((n) => n.start >= region.offset).map((n) => ({ ...n, start: n.start - region.offset })), s().doc.bpm), `${region.name}.mid`),
          ),
      },
      { type: "separator" },
      { type: "submenu", label: "Transpose", items: [12, 1, -1, -12].map((by) => ({ label: `${by > 0 ? "+" : ""}${by} semitone${Math.abs(by) === 1 ? "" : "s"}`, onClick: change((r) => transposed(r, by)) })) },
      { type: "submenu", label: "Quantize", items: grids.map((g) => ({ label: g, onClick: change((r) => ({ ...r, notes: r.notes.map((n) => ({ ...n, start: Math.max(0, snapTo(n.start, gridBeats(g, 4, 40))) })) })) })) },
    ];
  }
  return [
    ...basic,
    { type: "separator" },
    {
      type: "submenu",
      label: "Pitch and Speed",
      icon: <Gauge />,
      items: [
        { label: "+1 semitone", onClick: change((r) => withPitch(r, r.semitones + 1)) },
        { label: "-1 semitone", onClick: change((r) => withPitch(r, r.semitones - 1)) },
        { label: "+10% speed", onClick: change((r) => withSpeed(r, r.rate * 1.1)) },
        { label: "-10% speed", onClick: change((r) => withSpeed(r, r.rate * 0.9)) },
        { label: "Put back to normal", onClick: change((r) => withSpeed({ ...r, semitones: 0 }, 1)) },
      ],
    },
    { label: "Split Into Stems", icon: <Layers />, onClick: () => useSplitDialog.setState({ ids: clipsWith(track, region) }) },
    { label: "Convert Voice", icon: <MicVocal />, onClick: () => openVoiceDialog(track, region.id) },
    { label: "Remove Reverb and Echo", icon: <Waves />, onClick: () => openReverbDialog(track, region.id) },
    useMidiRuns.getState()[region.id] ? { label: "Stop Finding Notes", icon: <X />, onClick: () => stopMidi(region.id) } : { label: "Turn Into MIDI", icon: <FileMusic />, onClick: () => openMidiDialog(track, region.id) },
    { label: "Read Tempo", icon: <Timer />, onClick: () => readTempo(region) },
    { label: "Reverse", icon: <FlipHorizontal2 />, onClick: change((r) => flipped(r, spb)) },
    { label: "Normalize", icon: <Volume2 />, onClick: change((r) => normalized(r, spb)) },
  ];
}
