import { useState } from "react";
import { Check, Eye, Pencil, RotateCcw, Star } from "lucide-react";
import { customModelBlurb, pickerBlurb, pickerCustomKey, pickerName, pickerShown, pickerTierKey, tierInfo, type ModelTier, type PickerModel, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useCustomModels } from "@/features/create/use-custom-models";
import { TextSetting } from "./setting-input";
import { Chip, SettingsNote, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

type Entry = { key: string; group: string; name: string; meta: string; fallback: string; selected: boolean; pick: Partial<Settings> };

const groupOrder = ["ACE Music Flash", "My models", "ACE-Step", "YuE2"];

function tidy(models: Record<string, PickerModel>) {
  return Object.fromEntries(Object.entries(models).filter(([, v]) => v.off || v.name?.trim() || v.blurb.trim()));
}

function Row({ entry, model, lastOn, onChange, onDefault }: { entry: Entry; model: PickerModel | undefined; lastOn: boolean; onChange: (next: PickerModel) => void; onDefault: () => void }) {
  const [editing, setEditing] = useState(false);
  const off = model?.off ?? false;
  const name = model?.name ?? "";
  const blurb = model?.blurb ?? "";
  const custom = !!name.trim() || !!blurb.trim();
  return (
    <div className="flex flex-col gap-3 py-3.5">
      <div className="flex items-start gap-4">
        <div className={cn("flex min-w-0 flex-1 flex-col gap-1 transition-opacity", off && "opacity-50")}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium text-foreground-primary">{name.trim() || entry.name}</span>
            {name.trim() && <span className="text-[11px] text-foreground-tertiary">{entry.name}</span>}
            <Chip>{entry.meta}</Chip>
            {entry.selected && (
              <span className="inline-flex items-center gap-1 rounded-md bg-foreground-primary px-1.5 py-0.5 text-[11px] font-medium text-background-primary">
                <Star size={10} strokeWidth={2.5} fill="currentColor" />
                Default
              </span>
            )}
            {off && <Chip>Hidden</Chip>}
          </div>
          <p className="line-clamp-2 text-xs leading-5 text-foreground-tertiary">{blurb.trim() || entry.fallback}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!entry.selected && !off && (
            <Button variant="ghost" size="sm" onClick={onDefault} className="h-8 px-2.5 text-xs text-foreground-secondary">
              Make default
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`Rename ${entry.name}`} aria-pressed={editing} onClick={() => setEditing((v) => !v)} className={cn(editing && "bg-background-glass-thick text-foreground-primary")}>
            <Pencil size={14} strokeWidth={1.9} />
          </Button>
          <Switch className="ml-2" checked={!off} disabled={!off && lastOn} label={`Show ${entry.name} in the picker`} onChange={(on) => onChange({ off: !on, name, blurb })} />
        </div>
      </div>
      {editing && (
        <div className="flex animate-fade-in items-center gap-2 max-sm:flex-wrap">
          <TextSetting value={name} ariaLabel={`Display name for ${entry.name}`} maxLength={60} placeholder={entry.name} className="h-9 w-48 min-w-0 shrink-0 text-left text-xs max-sm:w-full" onCommit={(v) => onChange({ off, name: v, blurb })} />
          <TextSetting value={blurb} ariaLabel={`Description for ${entry.name}`} maxLength={200} placeholder={entry.fallback} className="h-9 w-auto min-w-0 flex-1 text-left text-xs" onCommit={(v) => onChange({ off, name, blurb: v })} />
          <Button variant="ghost" size="icon-sm" aria-label={`Use the default name and description for ${entry.name}`} title="Use the default name and description" disabled={!custom} onClick={() => onChange({ off, name: "", blurb: "" })}>
            <RotateCcw size={14} strokeWidth={1.75} />
          </Button>
        </div>
      )}
    </div>
  );
}

export function PickerSection({ settings, update }: Props) {
  const engine = useEngineStatus().data;
  const customs = useCustomModels().data ?? [];
  const installed = engine?.installedTiers ?? [];
  const picks = settings.pickerModels;

  const builtIn: Entry[] = (Object.keys(tierInfo) as ModelTier[])
    .filter((t) => installed.includes(t))
    .map((t) => {
      const info = tierInfo[t];
      return {
        key: pickerTierKey(t),
        group: info.engine === "yue2" ? "YuE2" : info.engine === "flash" ? "ACE Music Flash" : "ACE-Step",
        name: info.label,
        meta: `${info.engine === "ace" ? (info.family === "xl" ? "XL, " : "2B, ") : ""}${info.steps} steps`,
        fallback: info.blurb,
        selected: !settings.customModel && settings.modelTier === t,
        pick: { modelTier: t, customModel: "" },
      };
    });
  const baked: Entry[] = customs.map((m) => ({
    key: pickerCustomKey(m.file),
    group: "My models",
    name: m.name,
    meta: `On ${tierInfo[m.tier].label}`,
    fallback: customModelBlurb(m),
    selected: settings.customModel === m.file && settings.modelTier === m.tier,
    pick: { modelTier: m.tier, customModel: m.file },
  }));
  const all = [...baked, ...builtIn];
  const shown = all.filter((e) => pickerShown(picks, e.key));
  const current = all.find((e) => e.selected);

  const change = (key: string, next: PickerModel) => update({ pickerModels: tidy({ ...picks, [key]: next }) });
  const showAll = () => update({ pickerModels: tidy(Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, { ...v, off: false }]))) });

  if (all.length === 0) {
    return <SettingsNote>{engine ? "No models are installed yet. Download one on the ACE-Step page, or add YuE2 or Flash." : "Checking which models are installed."}</SettingsNote>;
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-8">
        {!current && <SettingsNote tone="warning">The default model is not installed, so Create falls back to the first model it finds. Pick one with Make default.</SettingsNote>}
        {groupOrder
          .filter((g) => all.some((e) => e.group === g))
          .map((g) => (
            <SettingsSection key={g} title={g} body={g === "My models" ? "Custom sound models found in the models folder." : undefined}>
              {all
                .filter((e) => e.group === g)
                .map((e) => (
                  <Row key={e.key} entry={e} model={picks[e.key]} lastOn={shown.length <= 1} onChange={(next) => change(e.key, next)} onDefault={() => update(e.pick)} />
                ))}
            </SettingsSection>
          ))}
      </div>

      <aside className="flex flex-col gap-3 xl:sticky xl:top-36">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[15px] font-semibold text-foreground-primary">What people see</span>
          <span className="text-xs tabular-nums text-foreground-tertiary">
            {shown.length} of {all.length}
          </span>
        </div>
        <div className="popup flex flex-col p-1.5">
          {shown.map((e) => (
            <div key={e.key} className="flex items-start gap-2.5 rounded-lg px-2.5 py-2">
              <Check size={14} strokeWidth={2.5} className={cn("mt-0.5 shrink-0 text-foreground-primary", !e.selected && "invisible")} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm text-foreground-primary">{pickerName(picks, e.key, e.name)}</span>
                <span className="line-clamp-2 text-xs text-foreground-tertiary">{pickerBlurb(picks, e.key, e.fallback)}</span>
              </span>
            </div>
          ))}
        </div>
        <Button variant="tertiary" size="sm" disabled={shown.length === all.length} onClick={showAll} className="gap-1.5 self-start text-xs">
          <Eye size={14} strokeWidth={1.75} />
          Show every model
        </Button>
        <p className="px-0.5 text-xs leading-5 text-foreground-tertiary">Hidden models stay installed and Studio tools still use them. Picking a model on Create changes the default too.</p>
      </aside>
    </div>
  );
}
