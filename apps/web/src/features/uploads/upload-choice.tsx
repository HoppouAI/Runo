import { useEffect, useState } from "react";
import { create } from "zustand";
import { FastForward, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Settings } from "@opensuno/shared";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { settingsKeys } from "@/features/setup/use-setup";
import { api } from "@/lib/api";

export type ImportChoice = { skipAnalysis: boolean; normalize: boolean };

type Pending = { name: string; normalize: boolean | null; resolve: (choice: ImportChoice | null) => void };

const useChoice = create<{ pending: Pending | null; open: (p: Pending) => void; close: () => void }>((set) => ({
  pending: null,
  open: (pending) => set({ pending }),
  close: () => set({ pending: null }),
}));

export function useAskAnalysis() {
  const client = useQueryClient();
  return async (name: string, normalize?: boolean): Promise<ImportChoice | null> => {
    const settings = client.getQueryData<Settings>(settingsKeys.all) ?? (await client.fetchQuery({ queryKey: settingsKeys.all, queryFn: () => api.get<Settings>("/settings") }).catch(() => null));
    const mode = settings?.uploadAnalysis ?? "ask";
    const level = normalize ?? settings?.normalizeUploads ?? false;
    if (mode === "full") return { skipAnalysis: false, normalize: level };
    if (mode === "skip") return { skipAnalysis: true, normalize: level };
    return new Promise((resolve) => useChoice.getState().open({ name, normalize: normalize ?? null, resolve }));
  };
}

function Option({ icon, title, body, onClick }: { icon: React.ReactNode; title: string; body: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-start gap-3 rounded-xl border border-border-primary bg-background-glass-thin px-4 py-3 text-left transition-colors hover:border-accent-brand/60 hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60 focus-visible:outline-none">
      <span className="mt-0.5 text-accent-brand">{icon}</span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground-primary">{title}</span>
        <span className="text-xs text-foreground-tertiary">{body}</span>
      </span>
    </button>
  );
}

export function UploadChoiceDialog() {
  const pending = useChoice((s) => s.pending);
  const close = useChoice((s) => s.close);
  const client = useQueryClient();
  const [remember, setRemember] = useState(false);
  const saved = client.getQueryData<Settings>(settingsKeys.all)?.normalizeUploads ?? false;
  const [normalize, setNormalize] = useState(saved);
  useEffect(() => {
    if (pending) setNormalize(pending.normalize ?? saved);
  }, [pending, saved]);

  const changeNormalize = (on: boolean) => {
    setNormalize(on);
    api
      .put<Settings>("/settings", { normalizeUploads: on })
      .then((data) => client.setQueryData(settingsKeys.all, data))
      .catch((err: Error) => toast.error(err.message));
  };

  const finish = (skip: boolean | null) => {
    pending?.resolve(skip === null ? null : { skipAnalysis: skip, normalize });
    close();
    if (skip === null || !remember) return;
    setRemember(false);
    api
      .put<Settings>("/settings", { uploadAnalysis: skip ? "skip" : "full" })
      .then((data) => {
        client.setQueryData(settingsKeys.all, data);
        toast.success("Saved, you can change this in Settings under General");
      })
      .catch((err: Error) => toast.error(err.message));
  };

  return (
    <Dialog open={!!pending} onOpenChange={(open) => !open && finish(null)} title="How should this be imported?" description={pending?.name}>
      <Option icon={<Sparkles size={18} strokeWidth={1.75} />} title="Upload normally" body="Listens to the song to fill in the lyrics, tempo, key and a description. Covers come out better, takes a bit longer." onClick={() => finish(false)} />
      <Option icon={<FastForward size={18} strokeWidth={1.75} />} title="Upload and skip processing" body="Just converts the audio so it is ready right away. No lyrics or description, you can type them in yourself." onClick={() => finish(true)} />
      {pending?.normalize === null && (
        <label className="flex cursor-pointer items-center justify-between gap-4 pt-1">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm text-foreground-secondary">Normalize audio</span>
            <span className="text-xs text-foreground-tertiary">Turns songs that are mastered too loud down to a normal level so they do not clip. Quiet ones come up a little.</span>
          </span>
          <Switch checked={normalize} onChange={changeNormalize} label="Normalize audio" />
        </label>
      )}
      <label className="flex cursor-pointer items-center justify-between gap-4 pt-1">
        <span className="text-sm text-foreground-secondary">Remember my choice</span>
        <Switch checked={remember} onChange={setRemember} label="Remember my choice" />
      </label>
    </Dialog>
  );
}
