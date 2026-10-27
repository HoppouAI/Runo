import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { aceTiers, modelQualities, tierInfo, type GpuBackend, type LmSize, type ModelQuality, type ModelTier } from "@runo/shared";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { useEngineStatus } from "@/features/engine/use-engine";
import { backendOptions, ChoiceCard, lmOptions, QualityChips, TierCards } from "./choices";
import { DownloadList } from "./download-list";
import { useCancelDownloads, useFinishSetup, useSetupState, useSettings, useStartPlan } from "./use-setup";
import { RunoLogoAnimated } from "@/app/logo";
import { usePageTitle } from "@/lib/use-page-title";

type Step = "backend" | "models" | "download" | "done";

const copy: Record<Step, { title: string; body: string }> = {
  backend: { title: "Pick your hardware", body: "Runo runs the music engine on your own machine. Tell it what to use." },
  models: { title: "Choose your models", body: "Models are downloaded once and stay on disk. You can add more later in Settings." },
  download: { title: "Downloading", body: "This can take a while on slower connections. You can leave this page, downloads keep going." },
  done: { title: "You are ready", body: "Everything is installed. The engine starts on its own and models load on the first song." },
};

export function SetupPage() {
  const navigate = useNavigate();
  const setup = useSetupState();
  const settings = useSettings();
  const engine = useEngineStatus();
  const startPlan = useStartPlan();
  const cancel = useCancelDownloads();
  const finish = useFinishSetup();
  usePageTitle("Setup");
  const [step, setStep] = useState<Step>("backend");
  const [backend, setBackend] = useState<GpuBackend>("auto");
  const [tiers, setTiers] = useState<ModelTier[]>(["fast"]);
  const [lm, setLm] = useState<LmSize>("1.7B");
  const [ditQualityPick, setDitQualityPick] = useState<ModelQuality | null>(null);
  const [lmQualityPick, setLmQualityPick] = useState<ModelQuality | null>(null);
  const ditQuality = ditQualityPick ?? settings.data?.modelQuality ?? "Q8_0";
  const lmQuality = lmQualityPick ?? settings.data?.lmQuality ?? "Q8_0";
  const qualityOptions = setup.data?.qualityOptions;
  const installedQualities = setup.data?.installedQualities ?? {};

  const downloads = setup.data?.downloads ?? [];
  const pending = downloads.filter((d) => d.state === "pending" || d.state === "downloading");
  const failed = downloads.filter((d) => d.state === "error");
  const allDone = downloads.length > 0 && pending.length === 0 && failed.length === 0;

  useEffect(() => {
    if (setup.data?.downloading && step !== "download") setStep("download");
  }, [setup.data?.downloading, step]);

  useEffect(() => {
    if (step === "download" && allDone) setStep("done");
  }, [allDone, step]);

  const ditGb = (tier: ModelTier) => qualityOptions?.dit[tier]?.find((o) => o.quality === ditQuality)?.sizeGb ?? tierInfo[tier].sizeGb;
  const composerGb = qualityOptions?.lm[lm]?.find((o) => o.quality === lmQuality)?.sizeGb ?? lmOptions.find((o) => o.value === lm)?.sizeGb ?? 0;
  const totalGb = (tiers.reduce((n, t) => n + ditGb(t), 0) + composerGb + 1.1).toFixed(1);
  const ditChipOptions = () => {
    const wanted = tiers.length > 0 ? tiers : aceTiers;
    const available = new Set<ModelQuality>();
    for (const tier of wanted) for (const o of qualityOptions?.dit[tier] ?? []) available.add(o.quality);
    return modelQualities.filter((quality) => available.has(quality));
  };

  const begin = () =>
    startPlan.mutate({ backend, tiers, lm, modelQuality: ditQuality, lmQuality }, { onSuccess: () => setStep("download"), onError: (e) => toast.error(e.message) });

  const complete = () => finish.mutate(undefined, { onSuccess: () => navigate("/create"), onError: (e) => toast.error(e.message) });

  return (
    <Panel className="h-full items-center overflow-y-auto">
      <div className="flex w-full max-w-xl flex-col gap-8 px-6 py-12">
        <header className="flex flex-col gap-2">
          {step === "backend" && <RunoLogoAnimated className="-ml-4 mb-4 block h-20 w-auto self-start" />}
          <p className="text-xs font-medium tracking-wide text-accent-brand uppercase">Setup</p>
          <h1 className="font-display font-bold text-4xl leading-none tracking-tight text-foreground-primary">{copy[step].title}</h1>
          <p className="text-sm text-foreground-tertiary">{copy[step].body}</p>
        </header>

        {step === "backend" && (
          <div className="grid gap-2">
            {backendOptions.map((o) => (
              <ChoiceCard key={o.value} selected={backend === o.value} onClick={() => setBackend(o.value)} title={o.label} body={o.body} />
            ))}
          </div>
        )}

        {step === "models" && (
          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-foreground-secondary">Sound models</h2>
              <TierCards value={tiers} onChange={setTiers} quality={ditQuality} options={qualityOptions?.dit ?? {}} installedQualities={installedQualities} />
              <div className="flex flex-col gap-1.5">
                <h2 className="text-sm font-medium text-foreground-secondary">Sound model quality</h2>
                <QualityChips value={ditQuality} onChange={setDitQualityPick} options={ditChipOptions()} />
              </div>
            </section>
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-foreground-secondary">Composer (writes lyrics and plans the song)</h2>
              <div className="grid gap-2">
                {lmOptions.map((o) => {
                  const installed = installedQualities[o.value] ?? [];
                  const sizeGb = qualityOptions?.lm[o.value]?.find((q) => q.quality === lmQuality)?.sizeGb ?? o.sizeGb;
                  return (
                    <ChoiceCard
                      key={o.value}
                      selected={lm === o.value}
                      onClick={() => setLm(o.value)}
                      title={o.label}
                      body={o.body}
                      meta={installed.length > 0 ? `Installed · ${installed.join(", ")}` : `${sizeGb} GB`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-col gap-1.5">
                <h2 className="text-sm font-medium text-foreground-secondary">Composer quality</h2>
                <QualityChips value={lmQuality} onChange={setLmQualityPick} options={(qualityOptions?.lm[lm] ?? []).map((o) => o.quality)} />
              </div>
            </section>
          </div>
        )}

        {step === "download" && <DownloadList items={downloads} />}

        {step === "done" && (
          <div className="rounded-xl border border-border-primary bg-background-glass-thin px-4 py-3 text-sm text-foreground-secondary">
            Engine: {engine.data?.state ?? "checking"}. Installed models: {setup.data?.installedTiers.map((t) => tierInfo[t].label).join(", ") || "none"}.
          </div>
        )}

        <footer className="flex items-center justify-between gap-3 pt-2">
          <div className="text-xs text-foreground-tertiary">
            {step === "models" && `About ${totalGb} GB to download`}
            {step === "download" && failed.length > 0 && `${failed.length} file(s) failed. Retry to continue.`}
          </div>
          <div className="flex items-center gap-2">
            {step === "models" && (
              <Button variant="tertiary" onClick={() => setStep("backend")}>
                Back
              </Button>
            )}
            {step === "backend" && (
              <Button variant="primary" onClick={() => setStep("models")}>
                Continue <ArrowRight size={16} />
              </Button>
            )}
            {step === "models" && (
              <Button variant="aura" disabled={tiers.length === 0 || startPlan.isPending} onClick={begin}>
                {startPlan.isPending && <Loader2 size={16} className="animate-spin" />}
                Download and install
              </Button>
            )}
            {step === "download" && pending.length > 0 && (
              <Button variant="tertiary" onClick={() => cancel.mutate()}>
                Cancel
              </Button>
            )}
            {step === "download" && pending.length === 0 && failed.length > 0 && (
              <Button variant="primary" onClick={begin}>
                Retry failed
              </Button>
            )}
            {step === "done" && (
              <Button variant="aura" disabled={finish.isPending} onClick={complete}>
                {finish.isPending && <Loader2 size={16} className="animate-spin" />}
                Start creating
              </Button>
            )}
          </div>
        </footer>
      </div>
    </Panel>
  );
}
