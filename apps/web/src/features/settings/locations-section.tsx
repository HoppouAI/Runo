import { useEffect, useState } from "react";
import { Lock, RotateCcw } from "lucide-react";
import type { LocationKey, LocationsPatch, StorageLocation } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { SettingsSection } from "./settings-section";
import { useLocations, useSaveLocations } from "./use-storage";

export function LocationsSection() {
  const { data } = useLocations();
  const save = useSaveLocations();
  const [draft, setDraft] = useState<Partial<Record<LocationKey, string>>>({});

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.map((l) => [l.key, l.path])));
  }, [data]);

  const dirty = (data ?? []).filter((l) => !l.locked && (draft[l.key] ?? l.path).trim() !== l.path);

  const submit = (patch: LocationsPatch) =>
    save.mutate(patch, {
      onSuccess: (res) => {
        if (res.changed.length === 0) return toast.success("Folders saved");
        const engine = res.changed.some((k) => k === "models" || k === "adapters");
        const moved = res.moved > 0 ? `, moved ${res.moved} song ${res.moved === 1 ? "file" : "files"}` : "";
        toast.success(engine ? `Folders switched${moved}, the engine reloads from the new place once it is free` : `Folders switched${moved}`);
      },
      onError: (err) => toast.error(err.message),
    });

  const saveAll = () => submit(Object.fromEntries(dirty.map((l) => [l.key, (draft[l.key] ?? "").trim()])));
  const reset = (l: StorageLocation) => submit({ [l.key]: "" });

  return (
    <SettingsSection title="Folders" body="Where Runo keeps models, songs and LoRAs. A fast internal drive loads noticeably quicker than a USB one. Switching the songs folder moves your songs over, every other folder stays put, so copy those files first.">
        {(data ?? []).map((l) => (
          <div key={l.key} className="flex flex-col gap-2 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-foreground-primary">{l.label}</span>
              <span className="truncate text-xs text-foreground-tertiary">{l.body}</span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={draft[l.key] ?? ""}
                disabled={l.locked || save.isPending}
                spellCheck={false}
                onChange={(e) => setDraft((d) => ({ ...d, [l.key]: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && dirty.length > 0 && saveAll()}
                placeholder={l.defaultPath}
                aria-label={`${l.label} folder`}
                className="font-mono text-xs"
              />
              {l.locked ? (
                <span title="Set by an environment variable" className="flex size-9 shrink-0 items-center justify-center text-foreground-tertiary">
                  <Lock size={15} strokeWidth={1.75} />
                </span>
              ) : (
                <Button variant="tertiary" size="icon-sm" aria-label={`Reset ${l.label} folder`} title={`Back to ${l.defaultPath}`} disabled={!l.custom || save.isPending} onClick={() => reset(l)}>
                  <RotateCcw size={15} strokeWidth={1.75} />
                </Button>
              )}
            </div>
          </div>
        ))}
      {dirty.length > 0 && (
        <div className="flex items-center justify-end gap-2 py-3.5">
          <Button variant="tertiary" size="sm" onClick={() => data && setDraft(Object.fromEntries(data.map((l) => [l.key, l.path])))}>
            Undo
          </Button>
          <Button variant="primary" size="sm" onClick={saveAll} disabled={save.isPending}>
            {save.isPending ? "Switching..." : `Switch ${dirty.length === 1 ? "folder" : `${dirty.length} folders`}`}
          </Button>
        </div>
      )}
    </SettingsSection>
  );
}
