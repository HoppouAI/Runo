import { Check, Eye, RotateCcw } from "lucide-react";
import { customModelBlurb, pickerBlurb, pickerCustomKey, pickerShown, pickerTierKey, tierFor, tierInfo, type ModelTier, type PickerModel, type Settings } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useCustomModels } from "@/features/create/use-custom-models";
import { TextSetting } from "./setting-input";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

type Entry = { key: string; name: string; meta: string[]; fallback: string; selected: boolean };

function tidy(models: Record<string, PickerModel>) {
  return Object.fromEntries(Object.entries(models).filter(([, v]) => v.off || v.blurb.trim()));
}

function GroupLabel({ children }: { children: string }) {
  return <div className="px-4 pt-3 pb-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{children}</div>;
}

function Row({ entry, model, lastOn, onChange }: { entry: Entry; model: PickerModel | undefined; lastOn: boolean; onChange: (next: PickerModel) => void }) {
  const off = model?.off ?? false;
  const blurb = model?.blurb ?? "";
  return (
    <div className="flex items-start gap-4 px-4 py-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("text-sm font-medium", off ? "text-foreground-tertiary" : "text-foreground-primary")}>{entry.name}</span>
          {entry.meta.map((m) => (
            <span key={m} className="rounded-full bg-background-glass-thick px-2 py-0.5 text-[11px] text-foreground-secondary">
              {m}
            </span>
          ))}
          {entry.selected && <span className="rounded-full bg-accent-brand/15 px-2 py-0.5 text-[11px] font-medium text-accent-brand">Your pick</span>}
          {off && <span className="rounded-full bg-background-glass-thick px-2 py-0.5 text-[11px] text-foreground-tertiary">Hidden</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <TextSetting
            value={blurb}
            ariaLabel={`Description for ${entry.name}`}
            maxLength={200}
            placeholder={entry.fallback}
            className="h-8 w-auto min-w-0 flex-1 text-left text-xs"
            onCommit={(v) => onChange({ off, blurb: v })}
          />
          <Button variant="ghost" size="icon-sm" aria-label={`Use the default description for ${entry.name}`} title="Use the default description" disabled={!blurb} onClick={() => onChange({ off, blurb: "" })} className={cn(!blurb && "invisible")}>
            <RotateCcw size={14} strokeWidth={1.75} />
          </Button>
        </div>
      </div>
      <Switch className="mt-0.5" checked={!off} disabled={!off && lastOn} label={`Show ${entry.name} in the picker`} onChange={(on) => onChange({ off: !on, blurb })} />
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
        meta: [`${info.engine === "yue2" ? "YuE2" : info.family === "xl" ? "XL" : "2B"}, ${info.steps} steps`],
        fallback: info.blurb,
        selected: !settings.customModel && settings.modelTier === t,
      };
    });
  const baked: Entry[] = customs
    .filter((m) => tierFor(m.tier, m.file).turboMerge || installed.includes(m.tier))
    .map((m) => ({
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

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex max-w-xl flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Create picker</h2>
          <p className="text-xs text-foreground-tertiary">
            Pick which models show up in the model picker on Create and what it says under each one. Hidden models stay installed, Studio tools still use them. Leave a description empty to keep the default.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-foreground-tertiary">
            Showing {shown.length} of {all.length}
          </span>
          <Button variant="tertiary" size="sm" disabled={shown.length === all.length} onClick={showAll} className="gap-1.5 text-xs">
            <Eye size={14} strokeWidth={1.75} />
            Show all
          </Button>
        </div>
      </header>

      {all.length === 0 ? (
        <p className="rounded-2xl border border-border-primary bg-background-glass-thin px-4 py-6 text-center text-sm text-foreground-tertiary">{engine ? "No models are installed yet" : "Checking which models are installed"}</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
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

          <div className="flex flex-col gap-2 lg:sticky lg:top-4">
            <span className="px-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">Preview</span>
            <div className="popup flex flex-col p-1">
              {shown.map((e) => (
                <div key={e.key} className="flex items-start gap-2 rounded-lg px-2.5 py-2 text-sm">
                  <Check size={14} className={cn("mt-0.5 shrink-0 text-accent-brand", !e.selected && "invisible")} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-foreground-primary">{e.name}</span>
                    <span className="line-clamp-2 text-xs text-foreground-tertiary">{pickerBlurb(picks, e.key, e.fallback)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
