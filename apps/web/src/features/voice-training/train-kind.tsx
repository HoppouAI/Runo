import { rvcPretrained, voiceKindLabel, type VoiceKind, type VoicePretrained } from "@runo/shared";
import { cn } from "@/lib/cn";
import { useTrainStore } from "./train-store";
import { useVoiceTrainings } from "./use-voice-training";

const kinds: { value: VoiceKind; body: string }[] = [
  { value: "rvc", body: "The kind most voices online are. The finished voice opens in other RVC apps too" },
  { value: "hsvc", body: "Runo can train these further later on, with more recordings" },
];

const none: VoicePretrained[] = [];

export function useTrainKind() {
  const list = useVoiceTrainings().data;
  const kind = useTrainStore((s) => s.kind);
  const further = useTrainStore((s) => !!s.base);
  const wanted = useTrainStore((s) => s.settings.pretrained);
  const pretrained = list?.pretrained ?? none;
  const model = pretrained.find((p) => p.key === wanted) ?? pretrained[0];
  return { kind: list?.rvc && !further ? kind : ("hsvc" as const), choice: !!list?.rvc && !further, pretrained, model };
}

const card = (on: boolean) =>
  cn(
    "flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-3 text-center text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
    on ? "border-accent-brand bg-accent-brand/10 text-foreground-primary" : "border-border-primary text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
  );

export function KindPicker() {
  const { kind, choice } = useTrainKind();
  const set = useTrainStore((s) => s.set);
  if (!choice) return null;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <span>Kind of voice</span>
      <div role="radiogroup" aria-label="Kind of voice" className="grid grid-cols-2 gap-2">
        {kinds.map((k) => (
          <button key={k.value} type="button" role="radio" aria-checked={kind === k.value} onClick={() => set({ kind: k.value })} className={card(kind === k.value)}>
            {voiceKindLabel[k.value]}
          </button>
        ))}
      </div>
      <p className="text-xs text-foreground-tertiary">{kinds.find((k) => k.value === kind)?.body}.</p>
    </section>
  );
}

const rateText = (rates: readonly number[]) => rates.map((r) => `${r / 1000}k`).join(", ");

export function PretrainedPicker() {
  const { kind, pretrained, model } = useTrainKind();
  const tweak = useTrainStore((s) => s.tweak);
  if (kind !== "rvc" || pretrained.length < 2) return null;
  const about = rvcPretrained.find((p) => p.key === model?.key)?.body;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <span>Pretrained model</span>
      <div role="radiogroup" aria-label="Pretrained model" className={cn("grid gap-2", pretrained.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
        {pretrained.map((p) => (
          <button key={p.key} type="button" role="radio" aria-checked={model?.key === p.key} onClick={() => tweak({ pretrained: p.key })} className={card(model?.key === p.key)}>
            <span className="max-w-full truncate">{p.name}</span>
            <span className="font-normal tabular-nums text-foreground-tertiary">{rateText(p.rates)}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-foreground-tertiary">{about ? `${about}. ` : ""}Your voice starts from this one instead of from nothing.</p>
    </section>
  );
}
