import { useNavigate } from "react-router";
import { Folder, Mic2, Plus, Sparkles, Tag, Trash2 } from "lucide-react";
import { tierInfo, type CreateMode, type CreateRequestInput, type ModelTier } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { useCreate, useWorkspaces } from "@/features/songs/use-songs";
import { isDirty, useCreateStore } from "./create-store";
import { AudioCard } from "./audio-card";
import { MoreOptionsCard } from "./more-options";
import { DescriptionCard, LyricsCard, StylesCard } from "./text-cards";

const modeTabs: { value: CreateMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

function AddRow({ onAudio }: { onAudio: () => void }) {
  const segment = "flex h-full w-full items-center justify-center gap-1 bg-background-fog-thin p-3 text-sm font-medium text-foreground-primary transition-colors hover:bg-background-fog-thick disabled:text-foreground-inactive disabled:hover:bg-background-fog-thin";
  return (
    <div className="grid h-14 w-full grid-cols-2 gap-px overflow-hidden rounded-full">
      <button type="button" onClick={onAudio} className={segment} aria-label="Add audio from your library">
        <Plus size={16} strokeWidth={2} />
        Audio
      </button>
      <button type="button" disabled className={segment} title="Voices arrive in a later update">
        <Mic2 size={16} strokeWidth={2} />
        Voice
      </button>
    </div>
  );
}

export function CreateForm() {
  const s = useCreateStore();
  const navigate = useNavigate();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const engine = useEngineStatus();
  const workspaces = useWorkspaces();
  const create = useCreate();

  const installed = engine.data?.installedTiers ?? [];
  const tier = settings.data?.modelTier ?? "fast";
  const tierOptions = (Object.keys(tierInfo) as ModelTier[]).map((t) => ({
    value: t,
    label: tierInfo[t].label,
    description: installed.includes(t) ? tierInfo[t].blurb : "Not installed, add it in Settings",
    disabled: !installed.includes(t),
  }));
  const wsList = (workspaces.data ?? []).filter((w) => !w.archived);
  const workspaceOptions = wsList.map((w) => ({ value: w.id, label: w.name }));
  const workspaceName = wsList.find((w) => w.id === s.workspaceId)?.name ?? "My Workspace";

  const canCreate = s.mode === "simple" ? s.description.trim().length > 0 : s.styles.trim().length > 0;
  const engineMissing = engine.data?.state === "missing";
  const dirty = isDirty(s);

  const submit = () => {
    if (engineMissing) {
      void navigate("/setup");
      return;
    }
    const body: CreateRequestInput = {
      mode: s.mode,
      description: s.description,
      styles: s.styles,
      lyrics: s.lyrics,
      instrumental: s.instrumental,
      title: s.title,
      workspaceId: s.workspaceId,
      vocalGender: s.vocalGender,
      weirdness: s.weirdness,
      styleInfluence: s.styleInfluence,
      audioInfluence: s.audioInfluence,
      audio: s.audio
        ? { source: { songId: s.audio.songId, uploadId: null }, mode: s.audio.mode, rangeStart: s.audio.rangeStart, rangeEnd: s.audio.rangeEnd }
        : null,
    };
    create.mutate(body, {
      onSuccess: () => s.set({ title: "" }),
      onError: (err) => toast.error(err.message),
    });
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center justify-between gap-2 border-b border-border-primary px-4">
        <SegmentedTabs ariaLabel="Create form mode" value={s.mode} onChange={(v) => s.set({ mode: v })} tabs={modeTabs} />
        <Select ariaLabel="Model" size="sm" variant="outline" value={tier} onChange={(v) => updateSettings.mutate({ modelTier: v })} options={tierOptions} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">
          {s.audio ? <AudioCard /> : <AddRow onAudio={() => void navigate("/library")} />}
          {s.mode === "simple" ? (
            <DescriptionCard />
          ) : (
            <>
              <LyricsCard />
              <StylesCard />
            </>
          )}
          <MoreOptionsCard />
          <div className="flex flex-col gap-px overflow-hidden rounded-2xl">
            <label className="flex h-14 items-center gap-2 bg-background-fog-thin px-4 text-sm">
              <Tag size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
              <input
                value={s.title}
                maxLength={120}
                onChange={(e) => s.set({ title: e.target.value })}
                placeholder="Song Title (Optional)"
                className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-background-fog-dense"
              />
            </label>
            <div className="flex h-14 items-center justify-between gap-2 bg-background-fog-thin px-4 text-sm">
              <span className="flex items-center gap-2 text-foreground-tertiary">
                <Folder size={16} strokeWidth={1.75} />
                Save to...
              </span>
              {workspaceOptions.length > 1 ? (
                <Select ariaLabel="Workspace" size="sm" variant="standard" value={s.workspaceId} onChange={(v) => s.set({ workspaceId: v })} options={workspaceOptions} className="h-9" />
              ) : (
                <span className="rounded-full bg-background-tertiary px-4 py-2 text-xs font-medium">{workspaceName}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-2 flex flex-col gap-2 bg-background-primary p-4">
        <div className="flex items-center gap-4">
          <Button
            variant="standard"
            size="icon-lg"
            aria-label="Clear all form inputs"
            onClick={() => s.reset()}
            disabled={!dirty}
            className={cn("text-foreground-inactive transition-[opacity,margin] duration-300", dirty ? "opacity-100" : "-ml-16 opacity-0")}
          >
            <Trash2 size={18} strokeWidth={1.75} />
          </Button>
          <Button variant={canCreate ? "aura" : "standard"} size="lg" className={cn("flex-1 p-3", !canCreate && "text-foreground-inactive")} disabled={!canCreate || create.isPending} onClick={submit}>
            <Sparkles size={18} strokeWidth={2} />
            {engineMissing ? "Finish setup" : create.isPending ? "Sending..." : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
}
