import { useState } from "react";
import { locationKeys, type LocationKey, type StorageDrive, type StorageLocation } from "@runo/shared";
import { ChevronDown, HardDrive, Lock, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { SettingsNote, SettingsSection } from "@/features/settings/settings-section";
import { useDrives, useLocations } from "@/features/settings/use-storage";

const size = (gb: number) => (gb >= 1000 ? `${Number((gb / 1000).toFixed(1))} TB` : `${gb.toFixed(gb < 10 ? 1 : 0)} GB`);

const sepOf = (path: string) => (path.includes("\\") ? "\\" : "/");

const sameDrive = (path: string, root: string) => {
  const win = root.includes("\\");
  const a = win ? path.toLowerCase() : path;
  const b = win ? root.toLowerCase() : root;
  return a === b || a.startsWith(b.endsWith(sepOf(root)) ? b : b + sepOf(root));
};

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

function folderOn(drive: StorageDrive, drives: StorageDrive[], current: string, fallback: string, name: string) {
  if (driveOf(current, drives)?.root === drive.root) return current;
  if (driveOf(fallback, drives)?.root === drive.root) return fallback;
  const sep = sepOf(drive.base);
  return `${drive.base.endsWith(sep) ? drive.base : drive.base + sep}Runo${sep}${name}`;
}

function DriveCard({ drive, selected, current, short, compact, onClick }: { drive: StorageDrive; selected: boolean; current: boolean; short: boolean; compact: boolean; onClick: () => void }) {
  const used = drive.totalGb > 0 ? Math.min(100, ((drive.totalGb - drive.freeGb) / drive.totalGb) * 100) : 0;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex flex-col rounded-2xl border text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        compact ? "gap-1.5 px-3.5 py-2.5" : "gap-2.5 p-4",
        selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:border-border-secondary hover:bg-background-glass-thick",
      )}
    >
      <span className="flex items-center gap-2">
        <HardDrive size={compact ? 14 : 16} className="shrink-0 text-foreground-tertiary" />
        <span className="truncate font-mono text-sm font-semibold text-foreground-primary">{drive.root}</span>
        {current && <span className="ml-auto rounded-md bg-background-glass-thick px-1.5 py-0.5 text-[11px] font-medium text-foreground-secondary">Now</span>}
      </span>
      {drive.base !== drive.root && <span className="-mt-1 truncate font-mono text-[11px] text-foreground-tertiary">{drive.base}</span>}
      {!compact && (
        <span className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
          <span className={cn("block h-full rounded-full", short ? "bg-accent-warning" : "bg-foreground-secondary")} style={{ width: `${used}%` }} />
        </span>
      )}
      <span className={cn("text-xs tabular-nums", short ? "text-accent-warning" : "text-foreground-tertiary")}>
        {size(drive.freeGb)} free{compact ? "" : ` of ${size(drive.totalGb)}`}
        {short ? ", not enough room" : ""}
      </span>
    </button>
  );
}

function FolderPicker({ store, where, name, needGb = 0, compact = false }: { store: StorageDraft; where: StorageLocation; name: string; needGb?: number; compact?: boolean }) {
  const drives = store.drives?.drives ?? [];
  const value = store.path(where.key);
  const picked = driveOf(value, drives);
  const now = driveOf(where.path, drives);
  const short = (d: StorageDrive) => needGb > 0 && d.freeGb < needGb + 1 && d.root !== now?.root;
  return (
    <>
      {drives.length > 0 && !where.locked && (
        <div className={cn("grid gap-3", compact ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-5" : "grid-cols-2 md:grid-cols-4")}>
          {drives.map((d) => (
            <DriveCard key={d.root} drive={d} compact={compact} selected={picked?.root === d.root} current={now?.root === d.root} short={short(d)} onClick={() => store.set(where.key, folderOn(d, drives, where.path, where.defaultPath, name))} />
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Input value={value} disabled={where.locked} spellCheck={false} onChange={(e) => store.set(where.key, e.target.value)} placeholder={where.defaultPath} aria-label={`${where.label} folder`} className="font-mono text-xs" />
        {where.locked ? (
          <span title="Set by an environment variable" className="flex size-9 shrink-0 items-center justify-center text-foreground-tertiary">
            <Lock size={15} strokeWidth={1.75} />
          </span>
        ) : (
          <Button variant="tertiary" size="icon-sm" aria-label={`Use the default ${where.label.toLowerCase()} folder`} title={`Back to ${where.defaultPath}`} disabled={value === where.defaultPath} onClick={() => store.set(where.key, where.defaultPath)}>
            <RotateCcw size={15} strokeWidth={1.75} />
          </Button>
        )}
      </div>
      {picked && short(picked) && <SettingsNote tone="warning">That drive has {picked.freeGb} GB free and this needs about {needGb.toFixed(1)} GB. Pick another drive or fewer models.</SettingsNote>}
    </>
  );
}

const lockedBody = "Set by an environment variable, so it can only be changed there.";

export function StorageStep({ store, needGb, hadModels }: { store: StorageDraft; needGb: number; hadModels: boolean }) {
  const [more, setMore] = useState(false);
  const find = (key: LocationKey) => store.locations?.find((l) => l.key === key);
  const models = find("models");
  const songs = find("songs");
  const others = (store.locations ?? []).filter((l) => l.key !== "models" && l.key !== "songs");

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Where to keep things</h1>
        <p className="max-w-2xl text-sm text-foreground-tertiary">Pick a drive for each, or type the exact folder. A fast internal drive loads models quicker than a USB one.</p>
      </div>

      {models && (
        <SettingsSection plain title="Models" body={models.locked ? lockedBody : `The big part${needGb >= 0.1 ? `, about ${needGb.toFixed(1)} GB for what you picked` : ""}. Put them somewhere with room to spare.`}>
          <FolderPicker store={store} where={models} name="models" needGb={needGb} />
          {store.patch.models && hadModels && <SettingsNote tone="warning">Models you already have stay in {models.path}. Runo does not move them, so copy them into the new folder first or they download again.</SettingsNote>}
        </SettingsSection>
      )}

      {songs && (
        <SettingsSection plain title="Songs" body={songs.locked ? lockedBody : "Every song you make, roughly 15 to 20 MB each with the files that keep it editable."}>
          <FolderPicker store={store} where={songs} name="songs" compact />
          {store.patch.songs && <SettingsNote>Songs already in {songs.path} get moved to the new folder when you continue. That can take a minute with a big library.</SettingsNote>}
        </SettingsSection>
      )}

      {others.length > 0 && (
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
            </div>
          )}
        </div>
      )}
    </>
  );
}
