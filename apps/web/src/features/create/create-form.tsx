import { useNavigate } from "react-router";
import { Folder, Sparkles, Tag, Trash2 } from "lucide-react";
import { bakedLoraClash, flashAttribution, joinLimits, mashupCuts, tierInfo, type CreateMode, type CreateRequestInput } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useUi } from "@/app/ui-store";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreate, useSong, useWorkspaces } from "@/features/songs/use-songs";
import { isDirty, useCreateStore } from "./create-store";
import { useActiveCustomModel } from "./use-custom-models";
import { AddAudioRow } from "./add-audio";
import { AudioCard, sourceReady, yue2AudioMode } from "./audio-card";
import { MoreOptionsCard } from "./more-options";
import { DescriptionCard } from "./text-cards";
import { LyricsCard } from "./lyrics-card";
import { StylesCard } from "./styles-card";
import { ModelPicker } from "./model-picker";
import { VoiceSlot } from "@/features/voices/voice-slot";
import { useIsStaff } from "@/features/auth/use-auth";
import { ScoreCard } from "@/features/score/score-card";
import { hasChords } from "@/features/score/use-score";

const modeTabs: { value: CreateMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

export function CreateForm() {
  const s = useCreateStore();
  const navigate = useNavigate();
  const staff = useIsStaff();
  const settings = useSettings();
  const engine = useEngineStatus();
  const workspaces = useWorkspaces();
  const create = useCreate();
  const custom = useActiveCustomModel();
  const source = useSong(s.audio?.songId ?? null);

  const installed = engine.data?.installedTiers ?? [];
  const tier = settings.data?.modelTier ?? "fast";
  const flash = tierInfo[tier].engine === "flash";
  const yue2 = tierInfo[tier].engine === "yue2" || flash;
  const wsList = (workspaces.data ?? []).filter((w) => !w.archived);
  const workspaceOptions = wsList.map((w) => ({ value: w.id, label: w.name }));
  const workspaceName = wsList.find((w) => w.id === s.workspaceId)?.name ?? "My Workspace";

  const hasText = s.mode === "simple" ? s.description.trim().length > 0 : s.styles.trim().length > 0;
  const audioMode = yue2 ? yue2AudioMode(s.audio?.mode, flash) : s.audio?.mode;
  const mashupShort = audioMode === "mashup" && (s.audio?.mashup?.length ?? 0) < 2;
  const audioBlocked = !!s.audio && (!sourceReady(source.data?.song, yue2) || (audioMode === "join" && !s.audio.joinSongId) || mashupShort);
  const canCreate = hasText && !audioBlocked;
  const engineMissing = yue2 ? !installed.includes(tier) : engine.data?.state === "missing";
  const dirty = isDirty(s);

  const submit = () => {
    if (!yue2 && custom && bakedLoraClash(s.lora?.id, custom)) {
      toast.error(`${custom.name} already has that LoRA baked in. Remove the LoRA under More Options or pick the plain ${tierInfo[custom.tier].label} model`);
      return;
    }
    if (engineMissing) {
      if (staff) void navigate(yue2 ? "/settings/models" : "/setup");
      else toast.error("That model is not installed on this server yet, ask staff to set it up");
      return;
    }
    const yue2Score = yue2 ? s.yue2Abc.trim() : "";
    const body: CreateRequestInput = {
      mode: s.mode,
      description: s.description,
      styles: s.styles,
      lyrics: s.lyrics,
      instrumental: s.instrumental,
      title: s.title,
      workspaceId: s.workspaceId,
      voiceId: yue2 ? null : s.voiceId,
      referenceSongId: (flash ? !s.audio && !!settings.data?.flash.voicePick : !yue2) ? (s.reference?.songId ?? null) : null,
      vocalGender: s.vocalGender,
      weirdness: s.weirdness,
      styleInfluence: s.styleInfluence,
      audioInfluence: flash && (audioMode === "extend" || audioMode === "sample" || !s.audio) ? s.keepInfluence : s.audioInfluence,
      duration: s.duration,
      bpm: s.bpm,
      keyscale: s.keyscale,
      timesignature: s.timesignature,
      excludeStyles: s.excludeStyles,
      lora: yue2 ? null : s.lora,
      clips: s.clips ?? undefined,
      seed: s.seed,
      maxMode: s.maxMode,
      guidance: s.audio || yue2 ? null : s.guidance,
      yue2: { cot: yue2Score ? (hasChords(yue2Score) ? "full" : "melody") : s.audio ? s.yue2Cover : s.yue2Cot, steps: s.yue2Steps, abc: yue2Score, stream: s.yue2Stream, writer: s.yue2Writer, scoreInfluence: s.yue2ScoreInfluence, arrange: s.yue2Arrange, lyricFit: s.yue2Fit, evenBars: s.yue2EvenBars, keepSections: s.yue2Keep, musicGuidance: s.yue2MusicGuidance, lyricsGuidance: s.yue2LyricsGuidance },
      flash: { sampler: null, score: s.flashScore, melodyOnly: s.flashMelodyOnly, keepStyle: s.flashKeepStyle, skipScore: s.flashSkipScore, remix: s.flashRemix, remixInfluence: s.flashRemixInfluence, remixLyrics: s.flashRemixLyrics, remixNoScore: s.flashRemixNoScore },
      cover: !yue2 && (audioMode === "cover" || audioMode === "cover-v2") ? s.cover : undefined,
      audio:
        s.audio && audioMode
          ? { source: { songId: s.audio.songId, uploadId: null }, mode: audioMode, rangeStart: s.audio.rangeStart, rangeEnd: s.audio.rangeEnd, extendBy: s.audio.extendBy, placement: s.audio.placement ?? "loop", order: s.audio.order ?? "after", influence: s.audio.influence ?? 100, joinSongId: yue2 ? null : (s.audio.joinSongId ?? null), bridge: s.audio.bridge ?? joinLimits.bridgeDefault, parts: audioMode === "mashup" ? mashupCuts(s.audio.mashup ?? [], s.duration).map((c) => ({ songId: c.song.songId, start: c.start, end: c.end })) : [] }
          : null,
    };
    create.mutate(body, {
      onSuccess: () => {
        s.set({ title: "" });
        if (useUi.getState().createTabbed) useUi.getState().setCreateView("songs");
      },
      onError: (err) => toast.error(err.message),
    });
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center justify-between gap-2 border-b border-border-primary px-4">
        <SegmentedTabs className="shrink-0" ariaLabel="Create form mode" value={s.mode} onChange={(v) => s.set({ mode: v })} tabs={modeTabs} />
        <ModelPicker />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">
          {s.audio ? <AudioCard /> : <AddAudioRow />}
          <VoiceSlot />          {s.mode === "simple" ? (
            <DescriptionCard />
          ) : (
            <>
              <LyricsCard />
              <StylesCard />
              {yue2 && !s.audio && <ScoreCard />}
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
            {engineMissing ? "Finish setup" : create.isPending ? "Sending..." : mashupShort ? "Add another song" : audioBlocked ? "Preparing audio..." : "Create"}
          </Button>
        </div>
        {flash && (
          <p className="text-center text-xs text-foreground-tertiary">
            Made with{" "}
            <a href={flashAttribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground-secondary">
              {flashAttribution.label}
            </a>{" "}
            v1 Flash
          </p>
        )}
      </div>
    </div>
  );
}
