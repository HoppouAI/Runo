import { aceTiers, ditQualities, lmQualities, resolveQuality, Settings, tierInfo, yue2Bytes, yue2LmFile, type LmSize, type ModelTier } from "@opensuno/shared";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { formatBytes } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useCustomLms } from "@/features/create/use-custom-models";
import { lmOptions, QualityChips } from "@/features/setup/choices";
import { useCancelDownloads, useDownloadModels, useSetupState } from "@/features/setup/use-setup";
import { ModelCard } from "./model-card";
import { PickerSection } from "./picker-section";
import { ResetButton } from "./reset-button";
import { VaeSection } from "./vae-section";
import { Yue2Models } from "./yue2-models";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

export function ModelsTab({ settings, update, pending }: Props) {
  const setup = useSetupState();
  const engine = useEngineStatus().data;
  const remote = engine?.remote ?? false;
  const megaReady = engine?.megaReady ?? false;
  const downloadModels = useDownloadModels();
  const cancelDownloads = useCancelDownloads();
  const customLms = useCustomLms().data ?? [];
  const activeLm = customLms.find((m) => m.file === settings.customLm) ?? null;

  const installedQualities = setup.data?.installedQualities ?? {};
  const qualityOptions = setup.data?.qualityOptions;
  const downloads = setup.data?.downloads ?? [];
  const activeDownloads = downloads.filter((d) => d.state === "downloading" || d.state === "pending");
  const hasDownloads = setup.data?.downloading || activeDownloads.length > 0;
  const aceTier: ModelTier = tierInfo[settings.modelTier].engine === "ace" ? settings.modelTier : "fast";
  const ditQuality = resolveQuality(ditQualities[aceTier], settings.modelQuality);
  const lmQuality = resolveQuality(lmQualities[settings.lmSize], settings.lmQuality);
  const ditGb = (tier: ModelTier) => qualityOptions?.dit[tier]?.find((o) => o.quality === resolveQuality(ditQualities[tier], settings.modelQuality))?.sizeGb ?? tierInfo[tier].sizeGb;
  const lmGb = (size: LmSize) => qualityOptions?.lm[size]?.find((o) => o.quality === resolveQuality(lmQualities[size], settings.lmQuality))?.sizeGb;
  const yue2Quality = resolveQuality(ditQualities.yue2, settings.modelQuality);
  const yue2Have = installedQualities.yue2 ?? [];
  const yue2Ready = setup.data?.installedTiers.includes("yue2") ?? false;
  const yue2Gb = Math.round(((yue2Bytes[yue2LmFile(yue2Quality)] ?? 0) / 1e9) * 10) / 10;

  const handleDownloadTier = (tier: ModelTier) => {
    downloadModels.mutate(
      { tiers: [tier], modelQuality: settings.modelQuality },
      {
        onSuccess: () => toast.success(`Started downloading ${tierInfo[tier].label} at ${resolveQuality(ditQualities[tier], settings.modelQuality)}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const handleDownloadLm = (lm: LmSize) => {
    downloadModels.mutate(
      { lm, lmQuality: settings.lmQuality },
      {
        onSuccess: () => toast.success(`Started downloading ${lm} composer at ${resolveQuality(lmQualities[lm], settings.lmQuality)}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const reset = () => {
    const d = Settings.parse({});
    update({ modelTier: d.modelTier, lmSize: d.lmSize, modelQuality: d.modelQuality, lmQuality: d.lmQuality, customLm: d.customLm, vaeModel: d.vaeModel });
    toast.success("Reset models to default");
  };

  return (
    <div className="flex flex-col gap-6">
      {remote && (
        <p className="rounded-xl bg-accent-warning/10 px-4 py-3 text-xs text-accent-warning">
          Songs render on another server right now, so they use the models that server has. Everything on this page is for the engine on this computer.
        </p>
      )}
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Sound model</h2>
          <p className="text-xs text-foreground-tertiary">
            The model the Create picker uses. Fast models run in 8 steps, Quality models run in 50. YuE2 is a separate engine, its parts are listed further down.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {aceTiers.filter((t) => !tierInfo[t].merge || (installedQualities[t] ?? []).length > 0).map((t) => {
            const info = tierInfo[t];
            const quality = resolveQuality(ditQualities[t], settings.modelQuality);
            const have = installedQualities[t] ?? [];
            const download = downloads.find((d) => d.dest.includes(`${info.dit}-`) && (d.state === "downloading" || d.state === "pending"));
            const meta = `${ditGb(t)} GB at ${quality}, ${info.steps} steps${info.stems ? ", stems" : ""}`;

            return (
              <ModelCard
                key={t}
                title={info.label}
                blurb={info.blurb}
                meta={meta}
                selected={settings.modelTier === t}
                installed={have.includes(quality)}
                otherInstalled={have.filter((q) => q !== quality)}
                onClick={() => update({ modelTier: t })}
                onDownload={info.merge ? undefined : () => handleDownloadTier(t)}
                download={download}
              />
            );
          })}
          <ModelCard
            title={tierInfo.yue2.label}
            blurb={tierInfo.yue2.blurb}
            meta={`${yue2Gb} GB at ${yue2Quality}, ${tierInfo.yue2.steps} steps, second engine`}
            selected={settings.modelTier === "yue2"}
            installed={yue2Ready && yue2Have.includes(yue2Quality)}
            otherInstalled={yue2Ready ? yue2Have.filter((q) => q !== yue2Quality) : []}
            onClick={() => update({ modelTier: "yue2" })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-medium text-foreground-primary">Quality</h3>
            <p className="text-xs text-foreground-tertiary">Smaller files use less video memory, BF16 is the original weights. Q8_0 is the default and sounds almost the same.</p>
          </div>
          <QualityChips value={ditQuality} onChange={(v) => update({ modelQuality: v })} options={ditQualities[aceTier]} />
        </div>
      </section>

      <PickerSection settings={settings} update={update} />

      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Composer</h2>
          <p className="text-xs text-foreground-tertiary">
            The language model that writes lyrics, structures songs and plans audio codes.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {lmOptions.map((lm) => {
            const quality = resolveQuality(lmQualities[lm.value], settings.lmQuality);
            const have = installedQualities[lm.value] ?? [];
            const download = downloads.find((d) => d.label.includes(lm.value) && (d.state === "downloading" || d.state === "pending"));

            return (
              <ModelCard
                key={lm.value}
                title={lm.label}
                blurb={lm.body}
                meta={`${lmGb(lm.value) ?? lm.sizeGb} GB at ${quality}`}
                selected={!activeLm && settings.lmSize === lm.value}
                installed={have.includes(quality)}
                otherInstalled={have.filter((q) => q !== quality)}
                onClick={() => update({ lmSize: lm.value, customLm: "" })}
                onDownload={() => handleDownloadLm(lm.value)}
                download={download}
              />
            );
          })}
        </div>

        {customLms.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h3 className="text-sm font-medium text-foreground-primary">Custom composers</h3>
              <p className="text-xs text-foreground-tertiary">Fine tuned composers found in the models folder. Picking one replaces the composer above for every song, lyric idea and upload.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {customLms.map((m) => (
                <ModelCard
                  key={m.file}
                  title={m.name}
                  blurb={`Built on the ${m.size} composer`}
                  meta={m.bytes ? `${formatBytes(m.bytes)} at ${m.quality}` : m.quality}
                  selected={activeLm?.file === m.file}
                  installed
                  onClick={() => update({ customLm: m.file, lmSize: m.size })}
                />
              ))}
            </div>
          </div>
        )}

        {!activeLm && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h3 className="text-sm font-medium text-foreground-primary">Quality</h3>
              <p className="text-xs text-foreground-tertiary">Same idea as the sound model. The small composers only come in Q8_0 and BF16.</p>
            </div>
            <QualityChips value={lmQuality} onChange={(v) => update({ lmQuality: v })} options={lmQualities[settings.lmSize]} />
          </div>
        )}
      </section>

      <VaeSection settings={settings} update={update} />

      <Yue2Models settings={settings} update={update} />
      <section className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-foreground-primary">Stem separation</h2>
        <SwitchRow
          title="Mega split"
          body={megaReady ? "Adds a Mega split tab to Extract Stems that pulls up to 53 instruments out of a song with the MVSep Mega model. It is slow and wants a big graphics card, about as long as the song on a 12 GB card." : "Needs bs-roformer-mega53-mvsep-F16.gguf in the models folder. Without it the tab says the model is missing."}
          label="Mega split"
          checked={settings.megaStems}
          onChange={(megaStems) => update({ megaStems })}
        />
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
                  {item.error && <span className="text-xs wrap-anywhere text-accent-error">{item.error}</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <ResetButton
        title="Reset model selections?"
        description="This resets the sound model, composer size, both qualities and the decoder back to default values."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
