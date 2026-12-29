import { ArrowLeft, ChevronDown, Dumbbell, RotateCcw, Trash2, X } from "lucide-react";
import { Link } from "react-router";
import { defaultVoiceTrainSettings, voicePresetInfo, VoicePreset, voiceTrainLimits, type CreateMode, type VoiceModel, type VoiceTrainSettings } from "@runo/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { ChoiceRow, Row, SeedRow, SliderRow } from "@/features/create/option-rows";
import { useIsStaff } from "@/features/auth/use-auth";
import { useStemModels } from "@/features/stems/split-picker";
import { Select } from "@/components/ui/select";
import { useVoiceModels } from "@/features/voice-models/use-voice-models";
import { VoiceFace, voiceFacts } from "@/features/voice-models/voice-card";
import { SwitchKnob } from "@/features/voice-models/voice-knobs";
import { KindPicker, PretrainedPicker, useTrainKind } from "./train-kind";
import { TrainSources } from "./train-sources";
import { useTrainStore } from "./train-store";
import { dropClip, useTrainingMutations, useVoiceTrainings } from "./use-voice-training";

const modeTabs: { value: CreateMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

const count = (n: number) => n.toLocaleString("en-US");

function speedLabel(v: number) {
  if (v < 70) return "Careful";
  if (v <= 130) return "Normal";
  if (v <= 200) return "Fast";
  return "Risky";
}

function Presets() {
  const preset = useTrainStore((s) => s.preset);
  const steps = useTrainStore((s) => (s.mode === "advanced" ? s.settings.steps : 0));
  const set = useTrainStore((s) => s.set);
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <span>How long to train</span>
      <div role="radiogroup" aria-label="How long to train" className="grid grid-cols-3 gap-2">
        {VoicePreset.options.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={preset === p}
            onClick={() => set({ preset: p })}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
              preset === p ? "border-accent-brand bg-accent-brand/10 text-foreground-primary" : "border-border-primary text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
            )}
          >
            {voicePresetInfo[p].label}
            <span className="font-normal tabular-nums text-foreground-tertiary">{count(voicePresetInfo[p].steps)} steps</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-foreground-tertiary">
        {voicePresetInfo[preset].body}. {steps ? `Set to ${count(steps)} steps under More Options.` : "It stops earlier when the voice is not getting better anymore."}
      </p>
    </section>
  );
}

function MoreOptions() {
  const { settings: s, preset, open, tweak, set } = useTrainStore();
  const { ready, dereverb } = useStemModels();
  const { kind, model } = useTrainKind();
  const rvc = kind === "rvc";
  const rates = model?.rates ?? [];
  const changed = (Object.keys(defaultVoiceTrainSettings) as (keyof VoiceTrainSettings)[]).some((k) => k !== "pretrained" && (rvc || k !== "rate") && s[k] !== defaultVoiceTrainSettings[k]);
  return (
    <section className="flex flex-col rounded-2xl bg-background-fog-thin text-sm">
      <header className="flex h-13 items-center gap-2 pr-2 pl-4">
        <button type="button" aria-expanded={open} onClick={() => set({ open: !open })} className="flex h-full flex-1 items-center gap-2 text-left outline-none focus-visible:underline">
          <ChevronDown size={16} strokeWidth={2} className={cn("transition-transform duration-200", !open && "-rotate-90")} />
          More Options
          {changed && !open && <span className="size-1.5 rounded-full bg-accent-brand" aria-label="Changed" />}
        </button>
        {changed && (
          <Button variant="tertiary" size="icon-xs" aria-label="Reset these options" title="Reset these options" onClick={() => set({ settings: { ...defaultVoiceTrainSettings, pretrained: s.pretrained } })}>
            <RotateCcw size={14} strokeWidth={2} />
          </Button>
        )}
      </header>
      {open && (
        <div className="flex flex-col gap-1 px-2 pb-2">
          <SwitchKnob label="Stop by Itself" hint="Keeps a little of your audio back and checks the voice on it. When that stops getting better, training ends and the best version is kept" checked={s.autoStop} onChange={(autoStop) => tweak({ autoStop })} />
          <Row label="Most Steps" hint="How far it may go. Leave it empty to use what you picked above">
            <input
              aria-label="Most steps"
              inputMode="numeric"
              value={s.steps ? String(s.steps) : ""}
              placeholder={count(voicePresetInfo[preset].steps)}
              onChange={(e) => tweak({ steps: Math.min(voiceTrainLimits.steps, Number(e.target.value.replace(/\D/g, "")) || 0) })}
              className="ml-auto w-28 rounded-lg bg-background-fog-thick px-2 py-1 text-right font-mono text-xs text-foreground-primary outline-none placeholder:text-foreground-tertiary focus:ring-1 focus:ring-border-focus/60"
            />
          </Row>
          <SwitchKnob label="Lead Vocal Only" hint="Drops the backing vocals, so the voice does not learn two people at once" checked={s.leadOnly} onChange={(leadOnly) => tweak({ leadOnly })} missing={ready ? "" : "Needs the UVR models"} />
          <SwitchKnob label="Remove Reverb" hint="Takes echo and room sound off your recordings before training. Echo in there ends up in the voice" checked={s.dry} onChange={(dry) => tweak({ dry })} missing={dereverb ? "" : "Needs the reverb remover"} />
          {rvc && <ChoiceRow label="Sample Rate" hint="How high the voice can sound. Auto listens to how high your recordings really go and picks the one that fits" value={rates.includes(s.rate) ? s.rate : 0} options={[{ value: 0, label: "Auto" }, ...rates.map((value) => ({ value, label: `${value / 1000}k` }))]} onChange={(rate) => tweak({ rate: rate as VoiceTrainSettings["rate"] })} />}
          <ChoiceRow label="Clips per Step" hint="How many pieces of audio it learns from at once. More takes longer per step and more video memory" value={s.batch} options={[0, 2, 4, 6, 8, 12].map((value) => ({ value, label: value ? String(value) : "Auto" }))} onChange={(batch) => tweak({ batch })} />
          <SliderRow label="Learning Speed" hint="How much each step changes the voice. Too high can ruin it, 100% is the usual" value={Math.round(s.speed * 100)} defaultValue={100} max={300} onChange={(v) => tweak({ speed: Math.max(25, v) / 100 })} thresholdLabel={speedLabel} />
          <SeedRow value={s.seed} onChange={(seed) => tweak({ seed })} hint="Changes the order it goes through your audio. Leave it empty for the usual one" />
        </div>
      )}
    </section>
  );
}

function TrainerNotice() {
  const trainer = useVoiceTrainings().data?.trainer;
  if (!trainer || trainer === "ready") return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <p>{trainer === "installing" ? "The trainer is being installed. You can add your recordings already." : trainer === "missing" ? "Training is an extra you can add to this server. Nothing else in Runo needs it." : "This server cannot train voices."}</p>
      {trainer !== "unavailable" && (
        <Link to="/settings/voice" className={buttonClass("primary", "sm", "pill", "self-start")}>
          {trainer === "installing" ? "See Progress" : "Set It Up"}
        </Link>
      )}
    </div>
  );
}

function OldTrainer() {
  const staff = useIsStaff();
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <p>{staff ? "The trainer on this server is too old to train a voice further. Update it first." : "The trainer on this server is too old to train a voice further. Staff can update it."}</p>
      {staff && (
        <Link to="/settings/voice" className={buttonClass("primary", "sm", "pill", "self-start")}>
          Update It
        </Link>
      )}
    </div>
  );
}

function BaseVoice({ voice }: { voice: VoiceModel }) {
  const { base, set, fresh } = useTrainStore();
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <div className="flex items-center gap-3">
        <VoiceFace id={voice.id} className="size-11" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-foreground-primary">Training {voice.name} further</span>
          <span className="truncate text-xs text-foreground-tertiary tabular-nums">{voiceFacts(voice)}</span>
        </div>
        <Button variant="tertiary" size="icon-xs" aria-label="Train a new voice instead" title="Train a new voice instead" onClick={fresh}>
          <X size={15} strokeWidth={2} />
        </Button>
      </div>
      {voice.speakers.length > 1 && (
        <Row label="Singer" hint="This voice was trained with more than one singer in it, pick the one you want to train">
          <div className="flex flex-1 justify-end">
            <Select ariaLabel="Singer" size="sm" variant="standard" value={String(Math.min(base?.speaker ?? 0, voice.speakers.length - 1))} onChange={(v) => set({ base: base && { ...base, speaker: Number(v) } })} options={voice.speakers.map((label, i) => ({ value: String(i), label }))} />
          </div>
        </Row>
      )}
      <p className="text-xs text-foreground-tertiary">You get a new voice next to the old one, but only when it comes out better. New recordings of the same person help the most.</p>
    </section>
  );
}

export function TrainForm({ onSent }: { onSent: () => void }) {
  const s = useTrainStore();
  const list = useVoiceTrainings();
  const { start } = useTrainingMutations();
  const { ready: uvr, dereverb } = useStemModels();
  const voices = useVoiceModels();
  const from = voices.data?.voices.find((v) => v.id === s.base?.voiceId);
  const lost = !!s.base && !!voices.data && !from;
  const total = s.sources.reduce((n, x) => n + x.seconds, s.base?.recordings?.seconds ?? 0);
  const ready = list.data?.trainer === "ready";
  const old = !!s.base && ready && !list.data?.further;
  const advanced = s.mode === "advanced";
  const { kind, model } = useTrainKind();
  const long = total > voiceTrainLimits.totalMinutes * 60;
  const able = ready && !old && !lost && !!s.name.trim() && total >= voiceTrainLimits.minSeconds && !long && !start.isPending;
  const label = start.isPending ? "Sending..." : lost ? "That voice is gone" : old ? "The trainer needs an update" : !s.name.trim() ? "Name the voice" : total === 0 ? "Add recordings" : total < voiceTrainLimits.minSeconds ? "Add more audio" : long ? `Over ${voiceTrainLimits.totalMinutes / 60} hours of audio` : s.base ? "Train Further" : "Start Training";
  const dirty = !!s.name || !!s.base || s.sources.length > 0;

  const clear = () => {
    for (const x of s.sources) if (x.from === "clip") dropClip(x.id);
    s.clear();
  };
  const submit = () => {
    if (!able) return;
    const own = advanced ? { ...s.settings, leadOnly: s.settings.leadOnly && uvr, dry: s.settings.dry && dereverb } : defaultVoiceTrainSettings;
    const settings = { ...own, pretrained: model?.key ?? defaultVoiceTrainSettings.pretrained, rate: kind === "rvc" && model?.rates.includes(own.rate) ? own.rate : (0 as const) };
    start.mutate(
      { name: s.name.trim(), kind, preset: s.preset, base: s.base && { voiceId: s.base.voiceId, speaker: Math.min(s.base.speaker, Math.max(0, (from?.speakers.length ?? 1) - 1)), recordingsOf: s.base.recordings?.id ?? null }, sources: s.sources.map(({ from, id, music }) => ({ from, id, music })), settings },
      {
        onSuccess: () => {
          s.clear();
          onSent();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center justify-between gap-2 border-b border-border-primary px-4">
        <SegmentedTabs className="shrink-0" ariaLabel="Training mode" value={s.mode} onChange={(mode) => s.set({ mode })} tabs={modeTabs} />
        <Link to="/voice" className={buttonClass("tertiary", "sm")}>
          <ArrowLeft size={15} strokeWidth={2} />
          Convert
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">
          <TrainerNotice />
          {old && <OldTrainer />}
          {from && <BaseVoice voice={from} />}
          <label className="flex flex-col gap-1 rounded-2xl bg-background-fog-thin px-4 py-3 text-sm">
            <span className="text-xs text-foreground-tertiary">{s.base ? "Name of the new one" : "Voice"}</span>
            <input value={s.name} maxLength={80} onChange={(e) => s.set({ name: e.target.value })} placeholder="Name the new voice" className="bg-transparent text-base font-medium text-foreground-primary outline-none placeholder:text-background-fog-dense" />
          </label>
          <TrainSources />
          <KindPicker />
          <PretrainedPicker />
          <Presets />
          {advanced && <MoreOptions />}
          <p className="px-1 text-xs text-foreground-tertiary">Only train a voice when the person it belongs to is okay with it.{(kind === "hsvc" || model?.key === "titan") && " Voices made this way are for non commercial use."}</p>
        </div>
      </div>
      <div className="relative z-2 flex items-center gap-4 overflow-hidden bg-background-primary p-4">
        <Button variant="standard" size="icon-lg" aria-label="Clear everything" title="Clear everything" onClick={clear} disabled={!dirty} className={cn("text-foreground-inactive transition-[opacity,margin] duration-300", dirty ? "opacity-100" : "-ml-16 opacity-0")}>
          <Trash2 size={18} strokeWidth={1.75} />
        </Button>
        <Button variant={able ? "aura" : "standard"} size="lg" className={cn("flex-1 p-3", !able && "text-foreground-inactive")} disabled={!able} onClick={submit}>
          <Dumbbell size={18} strokeWidth={2} />
          {label}
        </Button>
      </div>
    </div>
  );
}
