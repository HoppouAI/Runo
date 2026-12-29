import { Download } from "lucide-react";
import { rvcPretrained, rvcPretrainedFile, voiceKindLabel, type VoiceKind, type VoicePretrained } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useIsStaff } from "@/features/auth/use-auth";
import { useDownloadFiles, useSetupState } from "@/features/setup/use-setup";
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

function Missing({ model }: { model: VoicePretrained }) {
  const staff = useIsStaff();
  const setup = useSetupState();
  const download = useDownloadFiles();
  const paths = model.rates.map((rate) => rvcPretrainedFile(model.key, rate));
  const items = setup.data?.downloads.filter((d) => paths.includes(d.id.replace("model:", "")) && (d.state === "downloading" || d.state === "pending")) ?? [];
  const total = items.reduce((n, d) => n + d.bytes, 0);
  const percent = total ? Math.round((items.reduce((n, d) => n + d.received, 0) / total) * 100) : 0;
  const get = () =>
    download.mutate(
      model.rates.map((rate) => ({ path: rvcPretrainedFile(model.key, rate), label: `${model.name} ${rate / 1000}k` })),
      { onSuccess: () => toast.success(`Started downloading ${model.name}`), onError: (e) => toast.error(e.message) },
    );
  return (
    <div className="flex min-w-0 flex-col items-center justify-between gap-1 rounded-xl border border-dashed border-border-primary px-2 py-3 text-center text-xs font-medium text-foreground-inactive">
      {model.name}
      {items.length ? (
        <span className="font-normal tabular-nums">{percent}%</span>
      ) : staff ? (
        <Button variant="tertiary" size="xs" disabled={download.isPending} onClick={get} aria-label={`Get ${model.name}`} title={`Get ${model.name}, about ${Math.round(model.rates.length * 217)} MB`}>
          <Download size={12} strokeWidth={2} />
          Get
        </Button>
      ) : (
        <span className="font-normal">Not installed</span>
      )}
    </div>
  );
}

export function PretrainedPicker() {
  const { kind, pretrained, model } = useTrainKind();
  const tweak = useTrainStore((s) => s.tweak);
  if (kind !== "rvc") return null;
  const missing = rvcPretrained.filter((p) => !pretrained.some((x) => x.key === p.key));
  const about = rvcPretrained.find((p) => p.key === model?.key)?.body;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <span>Pretrained model</span>
      <div role="radiogroup" aria-label="Pretrained model" className="grid grid-cols-3 gap-2">
        {pretrained.map((p) => (
          <button key={p.key} type="button" role="radio" aria-checked={model?.key === p.key} onClick={() => tweak({ pretrained: p.key })} className={card(model?.key === p.key)}>
            <span className="max-w-full truncate">{p.name}</span>
            <span className="font-normal tabular-nums text-foreground-tertiary">{rateText(p.rates)}</span>
          </button>
        ))}
        {missing.map((p) => (
          <Missing key={p.key} model={p} />
        ))}
      </div>
      <p className="text-xs text-foreground-tertiary">{about ? `${about}. ` : ""}Your voice starts from this one instead of from nothing.</p>
    </section>
  );
}
