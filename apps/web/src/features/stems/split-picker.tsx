import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { autoParts, partsFor, sepLabels, splitHints, targetsFor, type EngineStatus, type RemoveKind, type SeparateMode, type SeparateRequest, type Separator, type SepPart, type SplitTarget } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";

export type SplitChoice = Partial<SeparateRequest> & Pick<SeparateRequest, "mode">;

const tabs: { value: SeparateMode; label: string }[] = [
  { value: "auto", label: "Auto split" },
  { value: "split", label: "Split from mix" },
  { value: "advanced", label: "Advanced split" },
];

const vocalParts = new Set<SepPart>(["vocals", "lead_vocal", "backing_vocals"]);

export const separators: { value: Separator; label: string; description: string }[] = [
  { value: "uvr", label: "UVR models", description: "The most parts to pick from" },
  { value: "fission", label: "Stem Fission", description: "Meta's four stem model" },
];

export function removesWith(engine?: EngineStatus): Record<RemoveKind, boolean> {
  const { dereverbReady: reverb = false, echoReady: echo = false, effectsReady: effects = false } = engine ?? {};
  return { reverb, echo, both: reverb && echo, effects };
}

export function useStemModels() {
  const status = useEngineStatus();
  return { ready: status.data?.stemsReady ?? false, fission: status.data?.fissionReady, dereverb: status.data?.dereverbReady ?? false, removes: removesWith(status.data), uvrReverb: status.data?.uvrReverbReady ?? false, supported: status.data?.features.stemFission ?? false, cleans: status.data?.features.deecho ?? false, loading: status.isLoading };
}

export function useSeparator(): Separator {
  const settings = useSettings();
  const { ready, fission } = useStemModels();
  const have = { uvr: ready, fission: !!(fission?.small || fission?.large) };
  const wanted = settings.data?.stems.separator ?? "fission";
  const other = wanted === "uvr" ? "fission" : "uvr";
  return !have[wanted] && have[other] ? other : wanted;
}

export function MissingModels({ separator }: { separator: Separator }) {
  const { ready, fission, supported, loading } = useStemModels();
  if (loading || (separator === "uvr" ? ready : fission?.small || fission?.large)) return null;
  const text =
    separator === "uvr" ? "The UVR models are not installed. Download them in Settings, under Stem splitting."
    : supported ? "Stem Fission is not installed. Download it in Settings, under Stem splitting."
    : "Your engine is too old for Stem Fission. Run Setup again to update it.";
  return <p className="mt-3 text-xs text-foreground-tertiary">{text}</p>;
}

export function SplitPicker({ busy, action, separator, onSplit }: { busy: boolean; action: string; separator: Separator; onSplit: (choice: SplitChoice) => void }) {
  const [mode, setMode] = useState<SeparateMode>("auto");
  const [picked, setTarget] = useState<SplitTarget>("lead_vocal");
  const [parts, setParts] = useState<SepPart[]>(["vocals", "instrumental"]);
  const [wantDry, setDry] = useState(false);
  const { ready: uvr, fission, dereverb, supported, loading } = useStemModels();
  const byFission = separator === "fission";
  const ready = byFission ? !!(fission?.small || fission?.large) : uvr;
  const canDry = uvr || (byFission && dereverb);
  const offered = (p: string) => (p === "lead_vocal" || p === "backing_vocals" ? uvr : p === "reverb" || p === "dry_vocals" ? canDry : true);
  const targets = targetsFor(separator).filter((t) => !byFission || offered(t));
  const target = targets.includes(picked) ? picked : "vocals";
  const choices = partsFor(separator).filter((p) => !byFission || offered(p));
  const ordered = choices.filter((p) => parts.includes(p));
  const hasVocal = canDry && ordered.some((p) => vocalParts.has(p));
  const dry = wantDry && hasVocal;
  const count = ordered.length + (dry ? 1 : 0);
  const canSubmit = ready && !busy && (mode !== "advanced" || ordered.length > 0);
  const toggle = (p: SepPart) => setParts((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <>
      <div className="flex gap-1.5" role="tablist" aria-label="Split mode">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={mode === t.value}
            onClick={() => setMode(t.value)}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-full text-xs leading-4 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
              mode === t.value ? "bg-foreground-primary text-background-primary" : "bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {mode === "advanced" && <AdvancedPicker choices={choices} parts={parts} onToggle={toggle} dry={dry} onDry={setDry} hasVocal={hasVocal} />}

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {!ready ? (
            <span className="text-xs text-accent-warning">{loading ? "Checking the stem models" : byFission ? (supported ? "Stem Fission is not installed" : "The engine needs an update first") : "The stem models are not installed"}</span>
          ) : mode === "auto" ? (
            <span className="text-xs text-foreground-primary/40">{byFission ? "Vocals, drums, bass and other." : `Auto extract from a list of ${autoParts.uvr.length} instruments.`} Silent ones are skipped.</span>
          ) : mode === "split" ? (
            <>
              <TargetPicker value={target} targets={targets} onChange={setTarget} />
              <Plus size={12} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
              <span className="truncate rounded-full border border-border-secondary bg-background-glass-thick px-3 py-1 text-xs font-medium text-foreground-secondary">Everything but {sepLabels[target]}</span>
            </>
          ) : (
            <span className="text-xs text-foreground-primary/40">{ordered.length === 0 ? "Pick at least one stem" : `${count} ${count === 1 ? "stem" : "stems"}`}</span>
          )}
        </div>
        <Button variant="aura" size="sm" onClick={() => onSplit({ separator, mode, ...(mode === "split" ? { target } : mode === "advanced" ? { parts: ordered, dry } : {}) })} disabled={!canSubmit} className="h-8 w-[6.75rem] shrink-0 text-xs">
          {busy ? "Starting" : action}
        </Button>
      </div>
    </>
  );
}

function TargetPicker({ value, targets, onChange }: { value: SplitTarget; targets: SplitTarget[]; onChange: (t: SplitTarget) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = targets.filter((t) => !q || sepLabels[t].toLowerCase().includes(q));

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <Popover.Trigger
        render={
          <button type="button" className="flex shrink-0 items-center gap-1 rounded-full border border-border-secondary bg-background-glass-thick px-3 py-1 text-xs font-medium text-foreground-primary outline-none hover:bg-background-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/60">
            {sepLabels[value]}
            <ChevronDown size={12} strokeWidth={2} className="text-foreground-tertiary" />
          </button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
          <Popover.Popup aria-label="Stem to split out" className="popup flex w-48 flex-col overflow-hidden rounded-xl bg-background-secondary/90 p-1 backdrop-blur-lg">
            <div className="flex items-center gap-1.5 px-2 py-1.5">
              <Search size={12} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && list[0]) {
                    onChange(list[0]);
                    setOpen(false);
                    setQuery("");
                  }
                }}
                placeholder="Search..."
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground-primary outline-none placeholder:text-foreground-tertiary"
              />
            </div>
            <div className="flex max-h-48 flex-col overflow-y-auto" role="listbox">
              {list.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={t === value}
                  title={splitHints[t]}
                  onClick={() => {
                    onChange(t);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground-primary hover:bg-background-glass-thick"
                >
                  {sepLabels[t]}
                  {t === value && <Check size={12} strokeWidth={2.5} className="shrink-0 text-accent-brand" />}
                </button>
              ))}
              {list.length === 0 && <span className="px-2 py-1.5 text-xs text-foreground-tertiary">No match</span>}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function AdvancedPicker({ choices, parts, onToggle, dry, onDry, hasVocal }: { choices: SepPart[]; parts: SepPart[]; onToggle: (p: SepPart) => void; dry: boolean; onDry: (v: boolean) => void; hasVocal: boolean }) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stems to extract">
        {choices.map((p) => {
          const on = parts.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(p)}
              className={cn(
                "flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                on ? "border-accent-brand/70 bg-accent-brand/15 text-foreground-primary" : "border-border-secondary bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary",
              )}
            >
              {on && <Check size={11} strokeWidth={2.5} />}
              {sepLabels[p]}
            </button>
          );
        })}
      </div>
      <label className={cn("flex items-center justify-between gap-4", !hasVocal && "opacity-40")}>
        <span className="flex flex-col">
          <span className="text-xs font-medium text-foreground-primary">Remove reverb</span>
          <span className="text-xs text-foreground-primary/40">Dry vocals, plus the reverb on its own track</span>
        </span>
        <Switch checked={dry && hasVocal} onChange={onDry} disabled={!hasVocal} label="Remove reverb from vocals" />
      </label>
    </div>
  );
}
