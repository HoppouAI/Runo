import { useState } from "react";
import { locationKeys, type LocationKey, type StorageDrive } from "@runo/shared";
import { ChevronDown, HardDrive, Lock, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { SettingsNote, SettingsSection } from "@/features/settings/settings-section";
import { useDrives, useLocations } from "@/features/settings/use-storage";

const size = (gb: number) => (gb >= 1000 ? `${Number((gb / 1000).toFixed(1))} TB` : `${gb.toFixed(gb < 10 ? 1 : 0)} GB`);

const sameDrive =(path: string, root: string) => (root.includes("\\") ? path.toLowerCase().startsWith(root.toLowerCase()) : path.startsWith(root));

export function driveOf(path: string, drives: StorageDrive[]) {
  return drives.filter((d) => sameDrive(path, d.root)).sort((a, b) => b.root.length - a.root.length)[0] ?? null;
}

export function useStorageDraft() {
  const locations = useLocations().data;
  const drives = useDrives().data;
  const [draft, setDraft] = useState<Partial<Record<LocationKey, string>>>({});
  const saved = (key: LocationKey) => locations?.find((l) => l.key === key)?.path ?? "";
  const path = (key: LocationKey) => draft[key] ?? saved(key);
  const patch: Partial<Record<LocationKey, string>> = Object.fromEntries(locationKeys.filter((k) => draft[k] !== undefined && draft[k].trim() && draft[k].trim() !== saved(k)).map((k) => [k, draft[k]!.trim()]));
  return { locations, drives, path, saved, patch, set: (key: LocationKey, value: string) => setDraft((d) => ({ ...d, [key]: value })), reset: () => setDraft({}) };
}

export type StorageDraft = ReturnType<typeof useStorageDraft>;

function folderOn(root: string, current: string, fallback: string) {
  if (sameDrive(current, root)) return current;
  if (sameDrive(fallback, root)) return fallback;
  const sep = root.includes("\\") ? "\\" : "/";
  return `${root.endsWith(sep) ? root : root + sep}Runo${sep}models`;
}

function DriveCard({ drive, selected, current, short, onClick }: { drive: StorageDrive; selected: boolean; current: boolean; short: boolean; onClick: () => void }) {
  const used = drive.totalGb > 0 ? Math.min(100, ((drive.totalGb - drive.freeGb) / drive.totalGb) * 100) : 0;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-2.5 rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:border-border-secondary hover:bg-background-glass-thick",
      )}
    >
      <span className="flex items-center gap-2">
        <HardDrive size={16} className="shrink-0 text-foreground-tertiary" />
        <span className="truncate font-mono text-sm font-semibold text-foreground-primary">{drive.root}</span>
        {current && <span className="ml-auto rounded-md bg-background-glass-thick px-1.5 py-0.5 text-[11px] font-medium text-foreground-secondary">Now</span>}
      </span>
      <span className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
        <span className={cn("block h-full rounded-full", short ? "bg-accent-warning" : "bg-foreground-secondary")} style={{ width: `${used}%` }} />
      </span>
      <span className={cn("text-xs tabular-nums", short ? "text-accent-warning" : "text-foreground-tertiary")}>
        {size(drive.freeGb)} free of {size(drive.totalGb)}
        {short ? ", not enough room" : ""}
      </span>
    </button>
  );
}

export function StorageStep({ store, needGb, hadModels }: { store: StorageDraft; needGb: number; hadModels: boolean }) {
  const [more, setMore] = useState(false);
  const drives = store.drives?.drives ?? [];
  const models = store.locations?.find((l) => l.key === "models");
  const modelsPath = store.path("models");
  const pickedDrive = driveOf(modelsPath, drives);
  const nowDrive = driveOf(store.saved("models"), drives);
  const moved = !!models && modelsPath.trim() !== models.path;
  const short = (d: StorageDrive) => needGb > 0 && d.freeGb < needGb + 1;
  const others = (store.locations ?? []).filter((l) => l.key !== "models");

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Where to keep things</h1>
        <p className="max-w-2xl text-sm text-foreground-tertiary">
          Models are the big part{needGb >= 0.1 ? `, about ${needGb.toFixed(1)} GB for what you picked` : ""}. Put them on a drive with room to spare. A fast internal drive loads them quicker than a USB one.
        </p>
      </div>

      <SettingsSection plain title="Models" body={models?.locked ? "This folder is set by an environment variable, so it can only be changed there." : "Pick a drive, or type the exact folder below."}>
        {drives.length > 0 && !models?.locked && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {drives.map((d) => (
              <DriveCard key={d.root} drive={d} selected={pickedDrive?.root === d.root} current={nowDrive?.root === d.root} short={short(d) && nowDrive?.root !== d.root} onClick={() => store.set("models", folderOn(d.root, store.saved("models"), models?.defaultPath ?? ""))} />
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <Input value={modelsPath} disabled={!models || models.locked} spellCheck={false} onChange={(e) => store.set("models", e.target.value)} placeholder={models?.defaultPath} aria-label="Models folder" className="font-mono text-xs" />
          {models?.locked ? (
            <span title="Set by an environment variable" className="flex size-9 shrink-0 items-center justify-center text-foreground-tertiary">
              <Lock size={15} strokeWidth={1.75} />
            </span>
          ) : (
            <Button variant="tertiary" size="icon-sm" aria-label="Use the default models folder" title={`Back to ${models?.defaultPath ?? ""}`} disabled={!models || modelsPath === models.defaultPath} onClick={() => models && store.set("models", models.defaultPath)}>
              <RotateCcw size={15} strokeWidth={1.75} />
            </Button>
          )}
        </div>
        {moved && hadModels && <SettingsNote tone="warning">Models you already have stay in {models?.path}. Runo does not move them, so copy them into the new folder first or they download again.</SettingsNote>}
        {pickedDrive && short(pickedDrive) && pickedDrive.root !== nowDrive?.root && <SettingsNote tone="warning">That drive has {pickedDrive.freeGb} GB free and this needs about {needGb.toFixed(1)} GB. Pick another drive or fewer models.</SettingsNote>}
      </SettingsSection>

      <div className="flex flex-col gap-3">
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex items-center gap-1.5 self-start text-sm font-medium text-foreground-secondary transition-colors hover:text-foreground-primary">
          <ChevronDown size={16} className={cn("transition-transform", !more && "-rotate-90")} />
          Other folders
        </button>
        {more && (
          <div className="flex flex-col divide-y divide-border-primary rounded-2xl border border-border-primary bg-background-glass-thin px-4">
            {others.map((l) => (
              <label key={l.key} className="flex flex-col gap-2 py-3.5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-foreground-primary">{l.label}</span>
                  <span className="truncate text-xs text-foreground-tertiary">{l.body}</span>
                </span>
                <Input value={store.path(l.key)} disabled={l.locked} spellCheck={false} onChange={(e) => store.set(l.key, e.target.value)} placeholder={l.defaultPath} className="font-mono text-xs" />
              </label>
            ))}
            {store.drives?.songs && (
              <div className="flex flex-col gap-1 py-3.5">
                <span className="text-sm font-medium text-foreground-primary">Songs</span>
                <span className="text-xs leading-5 text-foreground-tertiary">
                  Saved in <span className="font-mono">{store.drives.songs}</span>, next to Runo's library. The Storage page in Settings shows what takes up space there.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
