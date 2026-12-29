import { ChevronDown, Dumbbell, Folder, RotateCcw, Tag, Trash2, WandSparkles } from "lucide-react";
import { Link } from "react-router";
import { defaultVoiceSettings, voiceClipMinutes, type CreateMode } from "@runo/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { useSong, useWorkspaces } from "@/features/songs/use-songs";
import { useStemModels } from "@/features/stems/split-picker";
import { useCanTrain } from "@/features/voice-training/use-voice-training";
import { useConvertVoice, useVoiceModel, useVoiceModels } from "./use-voice-models";
import { VoiceField, VoiceSetupNotice } from "./voice-field";
import { PitchCard, SwitchKnob, VoiceKnobs } from "./voice-knobs";
import { SourceCard } from "./voice-source";
import { useVoiceStore, voiceDirty } from "./voice-store";

const modeTabs: { value: CreateMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

function MoreOptions() {
  const s = useVoiceStore();
  const voice = useVoiceModel(s.voiceId);
  const { ready, dereverb } = useStemModels();
  const changed = s.leadOnly || s.dry || !s.music || s.settings.index !== defaultVoiceSettings.index || s.settings.breath !== defaultVoiceSettings.breath || s.settings.seed >= 0 || s.settings.speaker > 0;
  const reset = () => s.set({ leadOnly: false, dry: false, music: true, settings: { ...defaultVoiceSettings, pitch: s.settings.pitch } });
  return (
    <section className="flex flex-col rounded-2xl bg-background-fog-thin text-sm">
      <header className="flex h-13 items-center gap-2 pr-2 pl-4">
        <button type="button" aria-expanded={s.open} onClick={() => s.set({ open: !s.open })} className="flex h-full flex-1 items-center gap-2 text-left outline-none focus-visible:underline">
          <ChevronDown size={16} strokeWidth={2} className={cn("transition-transform duration-200", !s.open && "-rotate-90")} />
          More Options
          {changed && !s.open && <span className="size-1.5 rounded-full bg-accent-brand" aria-label="Changed" />}
        </button>
        {changed && (
          <Button variant="tertiary" size="icon-xs" aria-label="Reset these options" title="Reset these options" onClick={reset}>
            <RotateCcw size={14} strokeWidth={2} />
          </Button>
        )}
      </header>
      {s.open && (
        <div className="flex flex-col gap-1 px-2 pb-2">
          <VoiceKnobs settings={s.settings} onChange={s.tweak} voice={voice} />
          {s.source === "song" && <SwitchKnob label="Keep the Music" hint="Puts everything that was not converted back under the new voice. Off gives you only the vocals" checked={s.music} onChange={(music) => s.set({ music })} />}
          <SwitchKnob label="Lead Vocal Only" hint="Leaves the backing vocals as they were, so harmonies do not all turn into the same person" checked={s.leadOnly} onChange={(leadOnly) => s.set({ leadOnly })} missing={ready ? "" : "Needs the UVR models"} />
          <SwitchKnob label="Remove Reverb First" hint="Echo and room sound confuse the conversion. Turn this on when the result sounds blurry or doubled" checked={s.dry} onChange={(dry) => s.set({ dry })} missing={dereverb ? "" : "Needs the reverb remover"} />
        </div>
      )}
    </section>
  );
}

export function VoiceForm({ onSent }: { onSent: () => void }) {
  const s = useVoiceStore();
  const workspaceId = useCreateStore((c) => c.workspaceId);
  const setCreate = useCreateStore((c) => c.set);
  const workspaces = useWorkspaces();
  const list = useVoiceModels();
  const voice = useVoiceModel(s.voiceId);
  const source = useSong(s.audio?.songId ?? null);
  const convert = useConvertVoice();
  const canTrain = useCanTrain();
  const { ready: uvr, dereverb } = useStemModels();
  const song = source.data?.song;
  const setup = list.data?.setup ?? "ready";
  const options = (workspaces.data ?? []).filter((w) => !w.archived).map((w) => ({ value: w.id, label: w.name }));
  const advanced = s.mode === "advanced";
  const dirty = voiceDirty(s);
  const pending = !!s.audio && !!song && song.status !== "done" && song.status !== "failed";
  const long = (song?.duration ?? 0) > voiceClipMinutes * 60;
  const able = setup === "ready" && !!voice && song?.status === "done" && !long;
  const label = convert.isPending ? "Sending..." : !voice ? "Pick a voice" : !s.audio ? "Add some audio" : pending ? "Preparing audio..." : "Convert";

  const submit = () => {
    if (!able || !voice || !song || convert.isPending) return;
    const { index, breath, seed, speaker } = advanced ? s.settings : defaultVoiceSettings;
    convert.mutate(
      {
        voiceId: voice.id,
        songId: song.id,
        source: s.source,
        music: advanced ? s.music : true,
        leadOnly: advanced && s.leadOnly && uvr,
        dry: advanced && s.dry && dereverb,
        title: s.title,
        workspaceId,
        settings: { pitch: s.settings.pitch, index: voice.indexed ? index : 0, breath, seed, speaker: Math.min(speaker, Math.max(0, voice.speakers.length - 1)) },
      },
      {
        onSuccess: () => {
          s.set({ title: "", panel: "songs" });
          onSent();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center justify-between gap-2 border-b border-border-primary px-4">
        <SegmentedTabs className="shrink-0" ariaLabel="Voice conversion mode" value={s.mode} onChange={(mode) => s.set({ mode })} tabs={modeTabs} />
        {canTrain ? (
          <Link to="/voice/train" className={buttonClass("tertiary", "sm")}>
            <Dumbbell size={15} strokeWidth={2} />
            Train a Voice
          </Link>
        ) : (
          <span className="truncate text-sm text-foreground-tertiary">Voice Conversion</span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">
          <VoiceSetupNotice />
          <VoiceField voiceId={voice?.id ?? null} onChange={(voiceId) => s.set({ voiceId })} />
          <SourceCard />
          <PitchCard pitch={s.settings.pitch} onChange={(pitch) => s.tweak({ pitch })} fine={advanced} />
          {advanced && <MoreOptions />}
          <div className="flex flex-col gap-px overflow-hidden rounded-2xl">
            <label className="flex h-14 items-center gap-2 bg-background-fog-thin px-4 text-sm">
              <Tag size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
              <input value={s.title} maxLength={120} onChange={(e) => s.set({ title: e.target.value })} placeholder={song && voice ? `${song.title} (${voice.name})` : "Title (Optional)"} aria-label="Title" className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-background-fog-dense" />
            </label>
            {options.length > 1 && (
              <div className="flex h-14 items-center justify-between gap-2 bg-background-fog-thin px-4 text-sm">
                <span className="flex items-center gap-2 text-foreground-tertiary">
                  <Folder size={16} strokeWidth={1.75} />
                  Save to...
                </span>
                <Select ariaLabel="Workspace" size="sm" variant="standard" value={workspaceId} onChange={(v) => setCreate({ workspaceId: v })} options={options} className="h-9" />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="relative z-2 flex items-center gap-4 overflow-hidden bg-background-primary p-4">
        <Button variant="standard" size="icon-lg" aria-label="Clear everything but the voice" title="Clear everything but the voice" onClick={() => s.reset()} disabled={!dirty} className={cn("text-foreground-inactive transition-[opacity,margin] duration-300", dirty ? "opacity-100" : "-ml-16 opacity-0")}>
          <Trash2 size={18} strokeWidth={1.75} />
        </Button>
        <Button variant={able ? "aura" : "standard"} size="lg" className={cn("flex-1 p-3", !able && "text-foreground-inactive")} disabled={!able || convert.isPending} onClick={submit}>
          <WandSparkles size={18} strokeWidth={2} />
          {label}
        </Button>
      </div>
    </div>
  );
}
