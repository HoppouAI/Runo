import { useEffect, useState } from "react";
import { FolderOpen, Lock, RotateCcw } from "lucide-react";
import type { LocationKey, LocationsPatch, StorageLocation } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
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
        toast.success(engine ? "Folders switched, the engine reloads from the new place once it is free" : "Folders switched");
      },
      onError: (err) => toast.error(err.message),
    });

  const saveAll = () => submit(Object.fromEntries(dirty.map((l) => [l.key, (draft[l.key] ?? "").trim()])));
  const reset = (l: StorageLocation) => submit({ [l.key]: "" });

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-5">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Folders</h2>
          <p className="text-xs text-foreground-tertiary">Where OpenSuno looks for models and LoRAs. A fast internal drive loads noticeably quicker than a USB one. Switching does not move any files, copy them over first.</p>
        </div>
        <FolderOpen size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-foreground-tertiary" />
      </header>
      <div className="flex flex-col gap-3">
        {(data ?? []).map((l) => (
          <div key={l.key} className="flex flex-col gap-1.5">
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
      </div>
      {dirty.length > 0 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="tertiary" size="sm" onClick={() => data && setDraft(Object.fromEntries(data.map((l) => [l.key, l.path])))}>
            Undo
          </Button>
          <Button variant="primary" size="sm" onClick={saveAll} disabled={save.isPending}>
            {save.isPending ? "Switching..." : `Switch ${dirty.length === 1 ? "folder" : `${dirty.length} folders`}`}
          </Button>
        </div>
      )}
    </section>
  );
}
