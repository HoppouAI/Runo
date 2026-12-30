import { navigate } from "@/lib/navigate";
import { Sparkles, Trash2 } from "lucide-react";
import { bakedLoraClash, tierInfo } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useUi } from "@/app/ui-store";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreate, useSong } from "@/features/songs/use-songs";
import { createBody } from "./create-body";
import { isDirty, modeTabs, useCreateStore } from "./create-store";
import { TitleRows } from "./title-rows";
import { useActiveCustomModel } from "./use-custom-models";
import { AddAudioRow } from "./add-audio";
import { AudioCard, sourceReady } from "./audio-card";
import { useAudioMode } from "./audio-mode";
import { MoreOptionsCard } from "./more-options";
import { DescriptionCard } from "./text-cards";
import { LyricsCard } from "./lyrics-card";
import { StylesCard } from "./styles-card";
import { ModelPicker } from "./model-picker";
import { VoiceSlot } from "@/features/voices/voice-slot";
import { useIsStaff } from "@/features/auth/use-auth";
import { ScoreCard } from "@/features/score/score-card";

export function CreateForm() {
  const s = useCreateStore();
  const audioMode = useAudioMode();
  const staff = useIsStaff();
  const settings = useSettings();
  const engine = useEngineStatus();
  const create = useCreate();
  const custom = useActiveCustomModel();
  const source = useSong(s.audio?.songId ?? null);

  const installed = engine.data?.installedTiers ?? [];
  const tier = settings.data?.modelTier ?? "fast";
  const flash = tierInfo[tier].engine === "flash";
  const yue2 = tierInfo[tier].engine === "yue2" || flash;

  const hasText = s.mode === "simple" ? s.description.trim().length > 0 : s.styles.trim().length > 0;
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
      if (staff) void navigate("/setup");
      else toast.error("That model is not installed on this server yet, ask staff to set it up");
      return;
    }
    create.mutate(createBody(s, { engine: tierInfo[tier].engine, audioMode, voicePick: !!settings.data?.flash.voicePick }), {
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
          <TitleRows />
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
      </div>
    </div>
  );
}
