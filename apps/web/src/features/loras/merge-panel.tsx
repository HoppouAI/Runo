import { useMemo, useState } from "react";
import { ArrowRight, Blend, Loader2, Plus, Sparkles, Trash2, TriangleAlert, X } from "lucide-react";
import { loraFamilyLabels, mergeWeightMax, type Lora, type LoraFamily, type LoraMergeMode } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TickSlider } from "@/components/ui/tick-slider";
import { toast } from "@/components/ui/toaster";
import { formatBytes } from "@/lib/format";
import { FamilyBadge } from "./lora-card";
import { useLoraMutations, useLoras, useMergeAvailable } from "./use-loras";

type Slot = { id: string; weight: number };

const modeOptions: { value: LoraMergeMode; label: string; description: string }[] = [
  { value: "concat", label: "Stack (exact)", description: "Keeps every trained direction, ranks add up" },
  { value: "svd", label: "Compress (SVD)", description: "Squeezes back to one rank, loses some detail" },
];

function weightLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 50) return "Trace";
  if (v < 90) return "Gentle";
  if (v <= 110) return "As trained";
  if (v <= 150) return "Strong";
  return "Overdriven";
}

export function MergePanel() {
  const list = useLoras();
  const available = useMergeAvailable();
  const { merge } = useLoraMutations();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<LoraMergeMode>("concat");
  const [rank, setRank] = useState("");

  const loras = useMemo(() => (list.data?.loras ?? []).filter((l) => l.layout === "file" && l.family !== "v1"), [list.data]);
  const byId = useMemo(() => new Map(loras.map((l) => [l.id, l])), [loras]);
  const picked = slots.map((s) => byId.get(s.id)).filter(Boolean) as Lora[];

  const families = new Set(picked.map((l) => l.family).filter((f) => f !== "unknown"));
  const familyClash = families.size > 1;
  const family: LoraFamily | null = families.size === 1 ? ([...families][0] as LoraFamily) : null;
  const stackedRank = picked.reduce((sum, l) => sum + (l.rank || 0), 0);
  const targetRank = Number(rank) || (picked[0]?.rank ?? 0);
  const lossy = mode === "svd" && stackedRank > 0 && targetRank > 0 && targetRank < stackedRank;

  const canAdd = slots.length < 6;
  const remaining = loras.filter((l) => !slots.some((s) => s.id === l.id));
  const ready = slots.length >= 2 && slots.every((s) => byId.has(s.id)) && !!name.trim() && !familyClash && !merge.isPending;

  const addSlot = () => {
    const next = remaining[0];
    if (next) setSlots([...slots, { id: next.id, weight: 100 }]);
  };
  const setSlot = (i: number, patch: Partial<Slot>) => setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const dropSlot = (i: number) => setSlots(slots.filter((_, j) => j !== i));

  const submit = () =>
    merge.mutate(
      { name: name.trim(), inputs: slots.map((s) => ({ id: s.id, weight: s.weight })), mode, rank: mode === "svd" && Number(rank) ? Number(rank) : null },
      {
        onSuccess: (res) => {
          toast.success(`Merged into ${res.id} at rank ${res.rank}`);
          setSlots([]);
          setName("");
          setRank("");
        },
        onError: (err) => toast.error(err.message),
      },
    );

  if (available.data && !available.data.available) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-background-tertiary text-accent-warning">
          <TriangleAlert size={22} strokeWidth={1.75} />
        </span>
        <p className="text-sm font-medium text-foreground-primary">Merging needs uv installed</p>
        <p className="max-w-md text-sm text-foreground-tertiary">The merge runs in a small Python helper that uv launches for you. Install uv from astral.sh, restart OpenSuno, and this page will light up. Nothing else needs setting up, uv fetches its own Python.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pt-4 pb-6">
      <div className="flex items-start gap-3 rounded-2xl border border-border-primary bg-background-glass-thin p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background-tertiary text-accent-brand">
          <Blend size={18} strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-foreground-primary">Blend two or more LoRAs into one file</p>
          <p className="text-sm text-foreground-tertiary">
            OpenSuno runs one LoRA at a time, so combining styles means writing a new file. Pick the parts, set how hard each one pushes, and the merge lands in your adapters folder ready to use.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {slots.map((slot, i) => {
          const lora = byId.get(slot.id);
          return (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border border-border-primary bg-background-glass-thin p-3">
              <div className="flex items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background-tertiary font-mono text-xs text-foreground-tertiary">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Select
                    ariaLabel={`LoRA ${i + 1}`}
                    value={slot.id}
                    onChange={(id) => setSlot(i, { id })}
                    options={loras.map((l) => ({ value: l.id, label: l.name, description: `${loraFamilyLabels[l.family]} · rank ${l.rank || "?"} · ${formatBytes(l.bytes)}` }))}
                  />
                </div>
                {lora && <FamilyBadge family={lora.family} />}
                <Button variant="tertiary" size="icon-xs" aria-label={`Remove slot ${i + 1}`} onClick={() => dropSlot(i)}>
                  <X size={14} strokeWidth={2} />
                </Button>
              </div>
              <div className="flex items-center gap-3 pl-9">
                <span className="w-20 shrink-0 text-xs text-foreground-tertiary">Strength</span>
                <TickSlider label={`LoRA ${i + 1} strength`} value={slot.weight} max={mergeWeightMax} ticks={9} onChange={(v) => setSlot(i, { weight: v })} thresholdLabel={weightLabel} />
                <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-foreground-secondary">{slot.weight}%</span>
              </div>
            </div>
          );
        })}

        <Button variant="secondary" size="md" onClick={addSlot} disabled={!canAdd || remaining.length === 0} className="gap-1.5 self-start">
          <Plus size={16} strokeWidth={2} />
          {slots.length === 0 ? "Pick the first LoRA" : "Add another"}
        </Button>
      </div>

      {familyClash && (
        <p className="flex items-center gap-2 rounded-xl bg-accent-warning/10 px-3 py-2 text-xs text-accent-warning">
          <TriangleAlert size={14} strokeWidth={2} className="shrink-0" />
          These were made for different sound models ({[...families].map((f) => loraFamilyLabels[f as LoraFamily]).join(" and ")}). Merging across families does not work, swap one out.
        </p>
      )}

      {slots.length >= 2 && !familyClash && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border-primary bg-background-glass-thin p-4">
          <Field label="Name the result" hint="Saved into your adapters folder as a .safetensors file">
            <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="desi-piano-blend" />
          </Field>
          <Field label="How to combine them">
            <Select ariaLabel="Merge mode" value={mode} onChange={(v) => setMode(v as LoraMergeMode)} options={modeOptions} />
          </Field>
          {mode === "svd" && (
            <Field label="Output rank" hint={stackedRank > 0 ? `Stacking would give rank ${stackedRank}. Leave empty to keep rank ${picked[0]?.rank || "?"}.` : "Leave empty to keep the first LoRA's rank"}>
              <Input value={rank} inputMode="numeric" onChange={(e) => setRank(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder={String(picked[0]?.rank ?? "")} />
            </Field>
          )}
          <div className="flex items-center gap-2 rounded-xl bg-background-glass-thin px-3 py-2 text-xs text-foreground-tertiary">
            <span className="flex items-center gap-1.5 text-foreground-secondary">
              {picked.map((l) => `rank ${l.rank || "?"}`).join(" + ")}
            </span>
            <ArrowRight size={13} strokeWidth={2} className="shrink-0" />
            <span className="font-medium text-foreground-primary">rank {mode === "concat" ? stackedRank || "?" : targetRank || "?"}</span>
            {family && <FamilyBadge family={family} className="ml-auto" />}
          </div>
          {mode === "concat" && (
            <p className="text-xs text-foreground-tertiary">Stacking is lossless. The file is roughly the size of both parts added together and every trained direction survives.</p>
          )}
          {lossy && (
            <p className="flex items-start gap-2 rounded-xl bg-accent-warning/10 px-3 py-2 text-xs text-accent-warning">
              <TriangleAlert size={14} strokeWidth={2} className="mt-px shrink-0" />
              Rank {targetRank} cannot hold everything rank {stackedRank} carries, so some of what these LoRAs learned is thrown away. Use Stack unless the file size really matters.
            </p>
          )}
          <Button variant="primary" size="md" onClick={submit} disabled={!ready} className="gap-1.5 self-start">
            {merge.isPending ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} strokeWidth={2} />}
            {merge.isPending ? "Merging..." : "Merge"}
          </Button>
        </div>
      )}

      {slots.length > 0 && (
        <Button variant="ghost" size="sm" onClick={() => setSlots([])} className="gap-1.5 self-start">
          <Trash2 size={14} strokeWidth={1.75} />
          Clear
        </Button>
      )}
    </div>
  );
}
