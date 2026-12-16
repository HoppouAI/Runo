import { Check, Eye, RotateCcw } from "lucide-react";
import { customModelBlurb, pickerBlurb, pickerCustomKey, pickerName, pickerShown, pickerTierKey, tierInfo, type ModelTier, type PickerModel, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useCustomModels } from "@/features/create/use-custom-models";
import { Select } from "@/components/ui/select";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

type Entry = { key: string; name: string; meta: string[]; fallback: string; selected: boolean };

function tidy(models: Record<string, PickerModel>) {
  return Object.fromEntries(Object.entries(models).filter(([, v]) => v.off || v.name?.trim() || v.blurb.trim()));
}

function GroupLabel({ children }: { children: string }) {
  return <div className="px-4 pt-3 pb-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{children}</div>;
}

function Row({ entry, model, lastOn, onChange }: { entry: Entry; model: PickerModel | undefined; lastOn: boolean; onChange: (next: PickerModel) => void }) {
  const off = model?.off ?? false;
  const name = model?.name ?? "";
  const blurb = model?.blurb ?? "";
  const custom = !!name || !!blurb;
  return (
    <div className="flex items-start gap-4 px-4 py-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("text-sm font-medium", off ? "text-foreground-tertiary" : "text-foreground-primary")}>{name.trim() || entry.name}</span>
          {name.trim() && <span className="text-[11px] text-foreground-tertiary">{entry.name}</span>}
          {entry.meta.map((m) => (
            <span key={m} className="rounded-full bg-background-glass-thick px-2 py-0.5 text-[11px] text-foreground-secondary">
              {m}
            </span>
          ))}
          {entry.selected && <span className="rounded-full bg-accent-brand/15 px-2 py-0.5 text-[11px] font-medium text-accent-brand">Your pick</span>}
          {off && <span className="rounded-full bg-background-glass-thick px-2 py-0.5 text-[11px] text-foreground-tertiary">Hidden</span>}
        </div>
        <div className="flex items-center gap-1.5 max-sm:flex-wrap">
          <TextSetting
            value={name}
            ariaLabel={`Display name for ${entry.name}`}
            maxLength={60}
            placeholder={entry.name}
            className="h-8 w-40 min-w-0 shrink-0 text-left text-xs max-sm:w-full"
            onCommit={(v) => onChange({ off, name: v, blurb })}
          />
          <TextSetting
            value={blurb}
            ariaLabel={`Description for ${entry.name}`}
            maxLength={200}
            placeholder={entry.fallback}
            className="h-8 w-auto min-w-0 flex-1 text-left text-xs"
            onCommit={(v) => onChange({ off, name, blurb: v })}
          />
          <Button variant="ghost" size="icon-sm" aria-label={`Use the default name and description for ${entry.name}`} title="Use the default name and description" disabled={!custom} onClick={() => onChange({ off, name: "", blurb: "" })} className={cn(!custom && "invisible")}>
            <RotateCcw size={14} strokeWidth={1.75} />
          </Button>
        </div>
      </div>
      <Switch className="mt-0.5" checked={!off} disabled={!off && lastOn} label={`Show ${entry.name} in the picker`} onChange={(on) => onChange({ off: !on, name, blurb })} />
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
        name: info.label,
        meta: [`${info.engine === "yue2" ? "YuE2" : info.engine === "flash" ? "Flash" : info.family === "xl" ? "XL" : "2B"}, ${info.steps} steps`],
        fallback: info.blurb,
        selected: !settings.customModel && settings.modelTier === t,
      };
    });
  const baked: Entry[] = customs.map((m) => ({
      key: pickerCustomKey(m.file),
      name: m.name,
      meta: [`On ${tierInfo[m.tier].label}`],
      fallback: customModelBlurb(m),
      selected: settings.customModel === m.file && settings.modelTier === m.tier,
    }));
  const all = [...baked, ...builtIn];
  const shown = all.filter((e) => pickerShown(picks, e.key));

  const change = (key: string, next: PickerModel) => update({ pickerModels: tidy({ ...picks, [key]: next }) });
  const showAll = () => update({ pickerModels: tidy(Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, { ...v, off: false }]))) });
  const row = (e: Entry) => <Row key={e.key} entry={e} model={picks[e.key]} lastOn={shown.length <= 1} onChange={(next) => change(e.key, next)} />;

  const current = all.find((e) => e.selected);
  const pickDefault = (key: string) => {
    const custom = customs.find((m) => pickerCustomKey(m.file) === key);
    if (custom) return update({ modelTier: custom.tier, customModel: custom.file });
    const tier = installed.find((t) => pickerTierKey(t) === key);
    if (tier) update({ modelTier: tier, customModel: "" });
  };

  return (
    <>
    {all.length > 0 && (
      <SettingsSection title="Default model" body="What Create starts on for new songs. Picking a model on Create changes this too.">
        <SettingsRow title="Model" body={current ? (current.meta[0] ?? "") : "The current default is not installed, so Create falls back to the first model it finds."}>
          <Select ariaLabel="Default model" value={current?.key ?? ""} onChange={pickDefault} options={all.map((e) => ({ value: e.key, label: pickerName(picks, e.key, e.name), description: e.meta.join(", ") }))} />
        </SettingsRow>
      </SettingsSection>
    )}
    <SettingsSection
      plain
      title="Installed models"
      body="Switch a model off to hide it from the picker on Create. Hidden models stay installed and Studio tools still use them. Rename a model or change its description, leave either empty to keep the default."
      action={
        <>
          <span className="text-xs tabular-nums text-foreground-tertiary">
            Showing {shown.length} of {all.length}
          </span>
          <Button variant="tertiary" size="sm" disabled={shown.length === all.length} onClick={showAll} className="gap-1.5 text-xs">
            <Eye size={14} strokeWidth={1.75} />
            Show all
          </Button>
        </>
      }
    >

      {all.length === 0 ? (
        <p className="rounded-2xl border border-border-primary bg-background-glass-thin px-4 py-8 text-center text-sm text-foreground-tertiary">{engine ? "No models are installed yet" : "Checking which models are installed"}</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="flex flex-col overflow-hidden rounded-2xl border border-border-primary bg-background-glass-thin">
            {baked.length > 0 && (
              <>
                <GroupLabel>My models</GroupLabel>
                <div className="flex flex-col divide-y divide-border-primary">{baked.map(row)}</div>
              </>
            )}
            {builtIn.length > 0 && (
              <>
                <GroupLabel>{baked.length > 0 ? "All models" : "Models"}</GroupLabel>
                <div className="flex flex-col divide-y divide-border-primary">{builtIn.map(row)}</div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 xl:sticky xl:top-0">
            <span className="px-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">What people see</span>
            <div className="popup flex flex-col p-1">
              {shown.map((e) => (
                <div key={e.key} className="flex items-start gap-2 rounded-lg px-2.5 py-2 text-sm">
                  <Check size={14} className={cn("mt-0.5 shrink-0 text-accent-brand", !e.selected && "invisible")} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-foreground-primary">{pickerName(picks, e.key, e.name)}</span>
                    <span className="line-clamp-2 text-xs text-foreground-tertiary">{pickerBlurb(picks, e.key, e.fallback)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </SettingsSection>
    </>
  );
}
