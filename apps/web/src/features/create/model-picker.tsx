import { useEffect, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown, Trash2 } from "lucide-react";
import { bakedLoraClash, byEnginePriority, customModelBlurb, pickerBlurb, pickerCustomKey, pickerName, pickerShown, pickerTierKey, tierInfo, type CustomModel, type ModelTier } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { chevronFlip, MenuArrow } from "@/components/ui/menu";
import { formatBytes } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { useCustomModels, useDeleteCustomModel } from "./use-custom-models";
import { useCreateStore } from "./create-store";
import { useIsStaff } from "@/features/auth/use-auth";

const itemClass = "group flex cursor-default items-start gap-2 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-disabled:opacity-40 data-highlighted:bg-background-glass-thick";

function GroupLabel({ children }: { children: string }) {
  return <div className="px-2.5 pt-2.5 pb-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{children}</div>;
}

export function ModelPicker() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const engine = useEngineStatus();
  const customs = useCustomModels();
  const remove = useDeleteCustomModel();
  const [confirm, setConfirm] = useState<CustomModel | null>(null);
  const staff = useIsStaff();
  const [open, setOpen] = useState(false);

  const installed = engine.data?.installedTiers ?? [];
  const tier = settings.data?.modelTier ?? "fast";
  const picks = settings.data?.pickerModels ?? {};
  const mine = (customs.data ?? []).filter((m) => pickerShown(picks, pickerCustomKey(m.file)));
  const tiers = byEnginePriority((Object.keys(tierInfo) as ModelTier[]).filter((t) => installed.includes(t) && pickerShown(picks, pickerTierKey(t))));
  const active = (customs.data ?? []).find((m) => m.file === settings.data?.customModel && m.tier === tier) ?? null;
  const label = active ? pickerName(picks, pickerCustomKey(active.file), active.name) : pickerName(picks, pickerTierKey(tier), tierInfo[tier].label);
  const turnedOff = !!settings.data && customs.isSuccess && !pickerShown(picks, active ? pickerCustomKey(active.file) : pickerTierKey(tier));
  const fallback = tiers[0] ?? mine[0] ?? null;

  const pickTier = (t: ModelTier) => update.mutate({ modelTier: t, customModel: "" });
  const pickCustom = (m: CustomModel) => {
    const store = useCreateStore.getState();
    if (bakedLoraClash(store.lora?.id, m)) {
      store.set({ lora: null });
      toast.info(`Took the LoRA off, ${m.name} already has it baked in`);
    }
    update.mutate({ modelTier: m.tier, customModel: m.file });
  };

  useEffect(() => {
    if (!turnedOff || !fallback || update.isPending) return;
    if (typeof fallback === "string") update.mutate({ modelTier: fallback, customModel: "" });
    else update.mutate({ modelTier: fallback.tier, customModel: fallback.file });
  }, [turnedOff, fallback, update]);

  return (
    <>
      <Menu.Root open={open} onOpenChange={setOpen}>
        <Menu.Trigger
          aria-label="Model"
          className="group inline-flex h-10 max-w-52 min-w-0 items-center gap-2 rounded-full bg-transparent px-4 text-xs max-md:px-3 font-medium text-foreground-primary glass-border outline-none select-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/60"
        >
          <span className="truncate">{label}</span>
          <ChevronDown size={14} className={cn("shrink-0 text-foreground-tertiary", chevronFlip)} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={10} className="z-50 outline-none">
            <Menu.Popup className="popup max-h-(--available-height) w-76 overflow-y-auto p-1">
              <MenuArrow />
              {tiers.length === 0 && mine.length === 0 && <p className="px-2.5 py-3 text-sm text-foreground-tertiary">{engine.isLoading ? "Checking which models are installed" : "No models are installed yet"}</p>}
              {mine.length > 0 && tiers.length > 0 && <GroupLabel>All models</GroupLabel>}
              {tiers.map((t) => (
                <Menu.Item key={t} onClick={() => pickTier(t)} className={itemClass}>
                  <Check size={14} className={cn("mt-0.5 shrink-0 text-accent-brand", (active || tier !== t) && "invisible")} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-foreground-primary">{pickerName(picks, pickerTierKey(t), tierInfo[t].label)}</span>
                    <span className="text-xs text-foreground-tertiary">{pickerBlurb(picks, pickerTierKey(t), tierInfo[t].blurb)}</span>
                  </span>
                </Menu.Item>
              ))}
              {mine.length > 0 && (
                <>
                  <GroupLabel>My models</GroupLabel>
                  {mine.map((m) => (
                    <Menu.Item key={m.file} onClick={() => pickCustom(m)} className={itemClass}>
                      <Check size={14} className={cn("mt-0.5 shrink-0 text-accent-brand", active?.file !== m.file && "invisible")} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-foreground-primary">{pickerName(picks, pickerCustomKey(m.file), m.name)}</span>
                        <span className="line-clamp-2 text-xs text-foreground-tertiary">{pickerBlurb(picks, pickerCustomKey(m.file), customModelBlurb(m))}</span>
                      </span>
                      {staff && (
                      <button
                        type="button"
                        aria-label={`Delete ${m.name}`}
                        className="-my-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-foreground-tertiary opacity-60 hover:bg-background-glass-thick hover:text-accent-error group-data-highlighted:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen(false);
                          setConfirm(m);
                        }}
                      >
                        <Trash2 size={14} strokeWidth={1.75} />
                      </button>
                      )}
                    </Menu.Item>
                  ))}
                </>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Delete ${confirm?.name ?? "model"}?`}
        description={confirm ? `This removes ${confirm.file} (${formatBytes(confirm.bytes)}) from your models folder. The LoRA it was made from stays, so you can bake it again later.` : undefined}
        footer={
          <>
            <Button variant="tertiary" size="sm" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={remove.isPending}
              onClick={() => confirm && remove.mutate(confirm, { onSettled: () => setConfirm(null) })}
            >
              {remove.isPending ? "Deleting..." : "Delete"}
            </Button>
          </>
        }
      >
        {null}
      </Dialog>
    </>
  );
}
