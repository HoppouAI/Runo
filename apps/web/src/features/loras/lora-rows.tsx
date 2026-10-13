import { useState } from "react";
import { Blend, ChevronDown, X } from "lucide-react";
import { Link } from "react-router";
import { bakedLoraClash, loraDisplayName, loraFamilyLabels, loraScaleDefault, loraScaleMax, tierInfo, type Lora } from "@opensuno/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { Row, SliderRow } from "@/features/create/option-rows";
import { useActiveCustomModel } from "@/features/create/use-custom-models";
import { useSettings } from "@/features/setup/use-setup";
import { FamilyBadge } from "./lora-card";
import { LoraBrowser } from "./lora-browser";
import { useLoras } from "./use-loras";

function strengthLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 50) return "Subtle";
  if (v < 90) return "Light";
  if (v <= 110) return "As trained";
  if (v <= 130) return "Strong";
  return "Overdriven";
}

export function LoraBlockedRow() {
  const lora = useCreateStore((s) => s.lora);
  const set = useCreateStore((s) => s.set);
  if (!lora) return null;
  return (
    <Row label="LoRA" hint="YuE2 does not use LoRAs, remove it or pick an ACE-Step model">
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <span className="truncate text-xs text-foreground-tertiary">{loraDisplayName(lora.id)}</span>
        <Button variant="tertiary" size="icon-sm" aria-label="Remove LoRA" onClick={() => set({ lora: null })}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
    </Row>
  );
}

export function LoraRows() {
  const lora = useCreateStore((s) => s.lora);
  const set = useCreateStore((s) => s.set);
  const settings = useSettings();
  const list = useLoras();
  const [open, setOpen] = useState(false);
  const custom = useActiveCustomModel();
  const baked = bakedLoraClash(lora?.id, custom);
  const family = tierInfo[settings.data?.modelTier ?? "fast"].family;
  const picked = lora ? (list.data?.loras ?? []).find((l) => l.id === lora.id) ?? null : null;
  const missing = !!lora && !!list.data && !picked;
  const old = picked?.family === "v1";
  const wrong = !!picked && !old && picked.family !== "unknown" && family !== "none" && picked.family !== family;
  const familyName = family === "none" ? "" : loraFamilyLabels[family];

  const choose = (l: Lora) => {
    set({ lora: { id: l.id, scale: lora?.scale ?? loraScaleDefault } });
    setOpen(false);
  };

  return (
    <>
      <Row label="LoRA" hint="A small add-on trained on top of a sound model that pulls the result toward what it learned. Pick one, then set how hard it pushes with the strength slider">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
          {picked && <FamilyBadge family={picked.family} />}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn("flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors hover:text-foreground-primary", lora ? "bg-background-fog-thick text-foreground-primary" : "text-foreground-tertiary")}
          >
            <span className="truncate">{picked?.name ?? lora?.id ?? "None"}</span>
            <ChevronDown size={12} strokeWidth={2} className="shrink-0" />
          </button>
          {lora && (
            <Button variant="tertiary" size="icon-xs" aria-label="Remove LoRA" onClick={() => set({ lora: null })}>
              <X size={12} strokeWidth={2} />
            </Button>
          )}
        </div>
      </Row>
      {missing && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">That LoRA is gone from the folder, pick another one or remove it.</p>}
      {old && picked && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">{picked.name} was made for ACE-Step 1.0 and the engine only runs 1.5 models. Pick another LoRA before creating.</p>}
      {wrong && picked && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">{picked.name} was made for the {loraFamilyLabels[picked.family]} models, the picked sound model is {familyName}. Switch the model or the LoRA before creating.</p>}
      {baked && custom && (
        <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">
          {custom.name} already has {picked?.name ?? "this LoRA"} baked in, adding it again stacks it twice. Remove the LoRA or pick the plain {tierInfo[custom.tier].label} model.
        </p>
      )}
      {lora && (
        <SliderRow
          label="LoRA Strength"
          hint="100% is how the LoRA was trained. Lower blends it in gently, above 100 pushes harder and can add artifacts"
          value={lora.scale}
          max={loraScaleMax}
          ticks={7}
          defaultValue={loraScaleDefault}
          onChange={(v) => set({ lora: { ...lora, scale: v } })}
          thresholdLabel={strengthLabel}
        />
      )}
      <DialogShell open={open} onOpenChange={setOpen} label="Pick a LoRA" className="h-[80dvh] max-w-3xl rounded-2xl">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <div className="flex flex-col">
            <h2 className="text-lg font-medium">Pick a LoRA</h2>
            <p className="text-xs text-foreground-tertiary">Greyed cards do not fit the sound model picked on Create, hover one to see why.</p>
          </div>
          <div className="flex items-center gap-2">
            {lora && (
              <Button variant="secondary" size="sm" onClick={() => set({ lora: null })}>
                Use none
              </Button>
            )}
            <Link to="/lora-lab" onClick={() => setOpen(false)} className={buttonClass("secondary", "sm", "pill")}>
              <Blend size={14} strokeWidth={1.75} />
              LoRA Lab
            </Link>
            <DialogClose />
          </div>
        </div>
        <LoraBrowser selectedId={lora?.id ?? null} onSelect={choose} family={family === "none" ? undefined : family} baked={custom} columns="grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]" className="min-h-0 flex-1" />
      </DialogShell>
    </>
  );
}
