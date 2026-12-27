import { useEffect, useState } from "react";
import { Blend, ChevronDown, X } from "lucide-react";
import { Link } from "react-router";
import { bakedLoraClash, loraFamilyLabels, loraScaleDefault, loraScaleMax, tierInfo, type Lora, type LoraFamily } from "@runo/shared";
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

type Slot = "lora" | "ditLora";

const slotText: Record<Slot, { label: string; hint: string }> = {
  lora: { label: "LoRA", hint: "A small add-on trained on top of a sound model that pulls the result toward what it learned. Pick one, then set how hard it pushes with the strength slider" },
  ditLora: { label: "DiT LoRA", hint: "An add-on for the part of Flash that turns the written song into sound. It changes the instruments, mix and voice tone, while the melody, words and structure stay with the composer. Works together with the LoRA above" },
};

function strengthLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 50) return "Subtle";
  if (v < 90) return "Light";
  if (v <= 110) return "As trained";
  if (v <= 130) return "Strong";
  return "Overdriven";
}

export function LoraRows({ ditHeard }: { ditHeard: boolean }) {
  const settings = useSettings();
  const flash = tierInfo[settings.data?.modelTier ?? "fast"].family === "flash";
  return (
    <>
      <LoraRow slot="lora" />
      {flash && <LoraRow slot="ditLora" silent={!ditHeard} />}
    </>
  );
}

function LoraRow({ slot, silent = false }: { slot: Slot; silent?: boolean }) {
  const lora = useCreateStore((s) => s[slot]);
  const set = useCreateStore((s) => s.set);
  const settings = useSettings();
  const list = useLoras();
  const [open, setOpen] = useState(false);
  const custom = useActiveCustomModel();
  const baked = bakedLoraClash(lora?.id, custom);
  const text = slotText[slot];
  const tierFamily = tierInfo[settings.data?.modelTier ?? "fast"].family;
  const family: LoraFamily | "none" = slot === "ditLora" ? "flash-dit" : tierFamily;
  const picked = lora ? (list.data?.loras ?? []).find((l) => l.id === lora.id) ?? null : null;
  const missing = !!lora && !!list.data && !picked;
  const old = picked?.family === "v1";
  const wrong = !!picked && !old && picked.family !== "unknown" && family !== "none" && picked.family !== family;
  const familyName = family === "none" ? "" : loraFamilyLabels[family];
  useEffect(() => {
    if (missing) set({ [slot]: null });
  }, [missing, set, slot]);

  const choose = (l: Lora) => {
    set({ [slot]: { id: l.id, scale: lora?.scale ?? loraScaleDefault } });
    setOpen(false);
  };

  return (
    <>
      <Row label={text.label} hint={text.hint}>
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
            <Button variant="tertiary" size="icon-xs" aria-label={`Remove ${text.label}`} onClick={() => set({ [slot]: null })}>
              <X size={12} strokeWidth={2} />
            </Button>
          )}
        </div>
      </Row>
      {old && picked && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">{picked.name} was made for ACE-Step 1.0 and the engine only runs 1.5 models. Pick another LoRA before creating.</p>}
      {wrong && picked && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">{picked.name} was made for the {loraFamilyLabels[picked.family]} models, the picked sound model is {familyName}. Switch the model or the LoRA before creating.</p>}
      {silent && lora && <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">This song renders with YuE2, so a DiT LoRA does nothing on it. Turn off Render with YuE2 in Settings under Flash to hear it.</p>}
      {baked && custom && (
        <p className="-mt-1 px-1 text-xs wrap-anywhere text-accent-warning">
          {custom.name} already has {picked?.name ?? "this LoRA"} baked in, adding it again stacks it twice. Remove the LoRA or pick the plain {tierInfo[custom.tier].label} model.
        </p>
      )}
      {lora && (
        <SliderRow
          label={`${text.label} Strength`}
          hint="100% is how the LoRA was trained. Lower blends it in gently, above 100 pushes harder and can add artifacts"
          value={lora.scale}
          max={loraScaleMax}
          ticks={7}
          defaultValue={loraScaleDefault}
          onChange={(v) => set({ [slot]: { ...lora, scale: v } })}
          thresholdLabel={strengthLabel}
        />
      )}
      <DialogShell open={open} onOpenChange={setOpen} label={`Pick a ${text.label}`} className="h-[80dvh] max-w-3xl rounded-2xl">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <div className="flex flex-col">
            <h2 className="text-lg font-medium">Pick a {text.label}</h2>
            <p className="text-xs text-foreground-tertiary">{slot === "ditLora" ? "LoRAs that change how Flash sounds, not what it writes." : familyName ? `LoRAs made for ${familyName}, the sound model picked on Create.` : "LoRAs for the sound model picked on Create."}</p>
          </div>
          <div className="flex items-center gap-2">
            {lora && (
              <Button variant="secondary" size="sm" onClick={() => set({ [slot]: null })}>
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
        <LoraBrowser selectedId={lora?.id ?? null} onSelect={choose} family={family === "none" ? undefined : family} baked={custom} onlyFitting tierLabel={tierInfo[settings.data?.modelTier ?? "fast"].label} columns="grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]" className="min-h-0 flex-1" />
      </DialogShell>
    </>
  );
}
