import { lmFile, modelTiers, Settings, tierInfo, type LmSize, type ModelTier } from "@opensuno/shared";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { formatBytes } from "@/lib/format";
import { lmOptions } from "@/features/setup/choices";
import { useCancelDownloads, useDownloadModels, useSetupState } from "@/features/setup/use-setup";
import { ModelCard } from "./model-card";
import { ResetButton } from "./reset-button";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

export function ModelsTab({ settings, update, pending }: Props) {
  const setup = useSetupState();
  const downloadModels = useDownloadModels();
  const cancelDownloads = useCancelDownloads();

  const installedTiers = setup.data?.installedTiers ?? [];
  const installedLm = setup.data?.installedLm ?? [];
  const downloads = setup.data?.downloads ?? [];
  const activeDownloads = downloads.filter((d) => d.state === "downloading" || d.state === "pending");
  const hasDownloads = setup.data?.downloading || activeDownloads.length > 0;

  const handleDownloadTier = (tier: ModelTier) => {
    downloadModels.mutate(
      { tiers: [tier] },
      {
        onSuccess: () => toast.success(`Started downloading ${tierInfo[tier].label}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const handleDownloadLm = (lm: LmSize) => {
    downloadModels.mutate(
      { lm },
      {
        onSuccess: () => toast.success(`Started downloading ${lm} composer`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const reset = () => {
    const d = Settings.parse({});
    update({ modelTier: d.modelTier, lmSize: d.lmSize });
    toast.success("Reset models to default");
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Sound model</h2>
          <p className="text-xs text-foreground-tertiary">
            The diffusion model that generates audio. Fast models run in 8 steps, Quality models run in 50.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {modelTiers.map((t) => {
            const info = tierInfo[t];
            const installed = installedTiers.includes(t);
            const download = downloads.find(
              (d) =>
                (d.dest.includes(info.dit) || d.label.toLowerCase().includes(t)) &&
                (d.state === "downloading" || d.state === "pending"),
            );
            const meta = `${info.sizeGb} GB, ${info.steps} steps${info.stems ? ", stems" : ""}`;

            return (
              <ModelCard
                key={t}
                title={info.label}
                blurb={info.blurb}
                meta={meta}
                selected={settings.modelTier === t}
                installed={installed}
                onClick={() => update({ modelTier: t })}
                onDownload={() => handleDownloadTier(t)}
                download={download}
              />
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Composer</h2>
          <p className="text-xs text-foreground-tertiary">
            The language model that writes lyrics, structures songs and plans audio codes.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {lmOptions.map((lm) => {
            const installed = installedLm.includes(lm.value);
            const download = downloads.find(
              (d) =>
                (d.dest.includes(lmFile[lm.value]) || d.label.includes(lm.value)) &&
                (d.state === "downloading" || d.state === "pending"),
            );

            return (
              <ModelCard
                key={lm.value}
                title={lm.label}
                blurb={lm.body}
                meta={`${lm.sizeGb} GB`}
                selected={settings.lmSize === lm.value}
                installed={installed}
                onClick={() => update({ lmSize: lm.value })}
                onDownload={() => handleDownloadLm(lm.value)}
                download={download}
              />
            );
          })}
        </div>
      </section>

      {hasDownloads && (
        <section className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-5">
          <header className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium text-foreground-primary">Downloads</h2>
              <p className="text-xs text-foreground-tertiary">Active model downloads.</p>
            </div>
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => cancelDownloads.mutate()}
              disabled={cancelDownloads.isPending}
              className="gap-1.5 text-xs text-foreground-tertiary hover:text-foreground-primary"
            >
              <X size={14} strokeWidth={1.75} />
              Cancel all
            </Button>
          </header>

          <div className="flex flex-col divide-y divide-border-primary">
            {activeDownloads.map((item) => {
              const pct = item.bytes ? Math.min(100, Math.round((item.received / item.bytes) * 100)) : 0;
              return (
                <div key={item.id} className="flex flex-col gap-2 py-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground-primary">{item.label}</span>
                    <span className="tabular-nums text-foreground-tertiary">
                      {item.bytes ? `${formatBytes(item.received)} of ${formatBytes(item.bytes)} (${pct}%)` : "Starting"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-background-glass-thick">
                    <div style={{ width: `${Math.max(2, pct)}%` }} className="h-full bg-accent-brand transition-[width] duration-300" />
                  </div>
                  {item.error && <span className="text-xs text-accent-error">{item.error}</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <ResetButton
        title="Reset model selections?"
        description="This resets the sound model and composer size back to default values."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
