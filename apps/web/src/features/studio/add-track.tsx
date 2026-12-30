import { create } from "zustand";
import { Drum, Grid3x3, Guitar, MicVocal, Music2, Piano } from "lucide-react";
import { StudioPad } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { addTrack, starterTrack } from "./actions";
import { beatStarters, drumRows } from "./engine/drums";
import { makeItems } from "./make/open";

export const useStarters = create<{ open: boolean }>(() => ({ open: false }));

export function addTrackItems(): MenuItemSpec[] {
  const pads = Array.from({ length: 16 }, () => StudioPad.parse({}));
  return [
    ...makeItems(),
    { label: "Voice or Audio", icon: <MicVocal />, onClick: () => addTrack("audio") },
    { label: "Instrument", icon: <Piano />, onClick: () => addTrack("instrument", { name: "Studio Piano" }) },
    { label: "Drum Machine", icon: <Drum />, onClick: () => useStarters.setState({ open: true }) },
    {
      type: "submenu",
      label: "Sampler",
      icon: <Grid3x3 />,
      items: [
        { label: "Pads", onClick: () => addTrack("sampler", { samplerMode: "pads", pads }) },
        { label: "Keyboard", onClick: () => addTrack("sampler", { samplerMode: "keys", pads }) },
      ],
    },
    { label: "Guitar", icon: <Guitar />, onClick: () => addTrack("guitar") },
    { label: "Bass", icon: <Music2 />, onClick: () => addTrack("bass") },
  ];
}

export function StarterDialog() {
  const open = useStarters((s) => s.open);
  const close = () => useStarters.setState({ open: false });
  const pick = (starter: (typeof beatStarters)[number] | null) => {
    close();
    starterTrack(starter);
  };
  return (
    <DialogShell open={open} onOpenChange={(o) => !o && close()} label="Beat starters" className="max-w-3xl rounded-2xl border border-border-primary p-6">
      <div className="flex items-start justify-between pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold">Pick a beat to start from</h2>
          <p className="text-sm text-foreground-tertiary">Everything can be changed after.</p>
        </div>
        <DialogClose />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {beatStarters.map((s) => (
          <button key={s.name} type="button" onClick={() => pick(s)} className="flex flex-col gap-3 rounded-xl bg-background-tertiary p-4 text-left hover:bg-background-quaternary">
            <span className="grid grid-cols-16 gap-0.5" aria-hidden>
              {drumRows.filter((r) => s.a.steps[r.key]).flatMap((r) => (s.a.steps[r.key] ?? []).map((v, i) => <span key={`${r.key}${i}`} className="h-2.5 rounded-[2px]" style={{ background: v > 0 ? "var(--color-accent-brand)" : "var(--color-background-glass-thin)", opacity: v > 0 ? 0.4 + v * 0.6 : 1 }} />))}
            </span>
            <span className="flex items-baseline justify-between">
              <span className="font-medium">{s.name}</span>
              <span className="font-mono text-xs text-foreground-tertiary">{s.bpm} bpm</span>
            </span>
          </button>
        ))}
        <button type="button" onClick={() => pick(null)} className="flex min-h-24 items-center justify-center rounded-xl border-2 border-dashed border-border-secondary text-sm font-medium text-foreground-secondary hover:text-foreground-primary">
          Empty
        </button>
      </div>
    </DialogShell>
  );
}
