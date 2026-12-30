import { useState } from "react";
import { Blend, ChevronDown, X } from "lucide-react";
import { loraScaleDefault, loraScaleMax, type LoraFamily } from "@runo/shared";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { LoraBrowser } from "@/features/loras/lora-browser";
import { useLoras } from "@/features/loras/use-loras";
import { useSettings } from "@/features/setup/use-setup";
import { IconButton, LineSlider } from "../controls";
import { useMake, type Draft, type MakeKind } from "./make-store";

type Slot = "lora" | "ditLora";

const slots: { slot: Slot; family: LoraFamily; label: string; hint: string }[] = [
  { slot: "lora", family: "flash", label: "LoRA", hint: "Changes how the song is written" },
  { slot: "ditLora", family: "flash-dit", label: "Sound LoRA", hint: "Changes how the song sounds" },
];

export function MakeLoras({ kind, draft }: { kind: MakeKind; draft: Draft }) {
  const list = useLoras().data?.loras ?? [];
  const change = useMake((s) => s.change);
  const elsewhere = !!useSettings().data?.flash.yue2Render;
  const [open, setOpen] = useState<Slot | null>(null);
  const shown = slots.filter(({ slot, family }) => draft[slot] || (list.some((l) => l.family === family) && !(slot === "ditLora" && elsewhere)));
  const picking = slots.find((s) => s.slot === open);
  return (
    <>
      {shown.map(({ slot, label, hint }) => {
        const pick = draft[slot];
        const name = pick ? (list.find((l) => l.id === pick.id)?.name ?? pick.id) : "None";
        return (
          <div key={slot} className="flex flex-col gap-1">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <span className="flex shrink-0 flex-col">
                <span className="text-[13px]">{label}</span>
                {!pick && <span className="text-xs text-foreground-tertiary">{hint}</span>}
              </span>
              <span className="flex min-w-0 items-center">
                <button type="button" onClick={() => setOpen(slot)} className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg bg-background-glass-thin px-2.5 text-xs font-medium hover:bg-background-glass-thick">
                  <Blend size={13} className="shrink-0" />
                  <span className="truncate">{name}</span>
                  <ChevronDown size={12} className="shrink-0" />
                </button>
                {pick && (
                  <IconButton label={`Remove ${label}`} onClick={() => change(kind, { [slot]: null })}>
                    <X size={14} />
                  </IconButton>
                )}
              </span>
            </div>
            {pick && (
              <span className="flex items-center gap-3 text-xs text-foreground-tertiary">
                Strength
                <LineSlider label={`${label} strength`} min={0} max={loraScaleMax} step={5} reset={loraScaleDefault} value={pick.scale} onChange={(scale) => change(kind, { [slot]: { ...pick, scale } })} format={(v) => `${v}%`} />
                <span className="w-9 text-right font-mono">{pick.scale}%</span>
              </span>
            )}
          </div>
        );
      })}
      <DialogShell open={!!picking} onOpenChange={(o) => !o && setOpen(null)} label={`Pick a ${picking?.label ?? "LoRA"}`} className="h-[80dvh] max-w-3xl rounded-2xl">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h2 className="text-lg font-medium">Pick a {picking?.label ?? "LoRA"}</h2>
          <DialogClose />
        </div>
        {picking && (
          <LoraBrowser
            selectedId={draft[picking.slot]?.id ?? null}
            onSelect={(l) => {
              change(kind, { [picking.slot]: { id: l.id, scale: draft[picking.slot]?.scale ?? loraScaleDefault } });
              setOpen(null);
            }}
            family={picking.family}
            onlyFitting
            tierLabel="ACE Music Flash"
            columns="grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
            className="min-h-0 flex-1"
          />
        )}
      </DialogShell>
    </>
  );
}
