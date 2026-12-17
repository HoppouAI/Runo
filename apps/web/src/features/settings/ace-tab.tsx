import { aceTiers, ditQualities, fastStudioSteps, lmQualities, resolveQuality, Settings, tierInfo, timestepsPattern, decodeTiles, type DcwMode, type DecodeTile, type LmSize, type ModelTier, type Solver } from "@runo/shared";
import { AudioWaveform, Cpu, Feather, Gauge, PenLine, SlidersHorizontal, Waves, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatBytes } from "@/lib/format";
import { useCustomLms } from "@/features/create/use-custom-models";
import { lmOptions } from "@/features/setup/choices";
import { useCancelDownloads, useDownloadModels, useSetupState } from "@/features/setup/use-setup";
import { CardGrid, ModelCard } from "./model-card";
import { OverrideRow } from "./override-row";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import { NumberSetting, TextSetting } from "./setting-input";
import { Chip, Segmented, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { VaeSection } from "./vae-section";

const tileOptions: { value: string; label: string; description: string }[] = [
  { value: "0", label: "Auto", description: "Large on CUDA and CPU, Medium on Vulkan" },
  { value: "1024", label: "Large", description: "Fastest, needs about 9 GB free while decoding" },
  { value: "512", label: "Medium", description: "About 4.5 GB, the safe pick for 8 GB cards" },
  { value: "256", label: "Small", description: "About 2.5 GB, for 6 GB cards or shared memory" },
];

const solverOptions: { value: Solver; label: string; description: string }[] = [
  { value: "euler", label: "Euler", description: "Default, deterministic" },
  { value: "sde", label: "SDE", description: "Adds a little randomness per step" },
  { value: "dpm3m", label: "DPM++ 3M", description: "Higher order, can be cleaner at low steps" },
  { value: "stork4", label: "STORK 4", description: "Experimental fourth order solver" },
  { value: "er_sde", label: "ER-SDE", description: "A small, scheduled bit of fresh noise each step, can sharpen turbo covers" },
  { value: "midpoint", label: "Midpoint", description: "Second order and deterministic, two passes per step so it takes about twice as long" },
];

const dcwOptions: { value: DcwMode; label: string; description: string }[] = [
  { value: "off", label: "Off", description: "Plain sampling" },
  { value: "low", label: "Low band", description: "Corrects the broad shape of the sound, the usual pick" },
  { value: "high", label: "High band", description: "Corrects fine detail and sizzle" },
  { value: "double", label: "Both bands", description: "Separate strengths for broad shape and fine detail" },
  { value: "pix", label: "Whole signal", description: "One correction over everything, no band split" },
];

const toTile = (v: string): DecodeTile => decodeTiles.find((t) => t === Number(v)) ?? 0;

function AceModels({ settings, update, part }: Omit<TabProps, "pending"> & { part: "downloads" | "sound" | "composer" }) {
  const setup = useSetupState();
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

  const handleDownloadTier = (tier: ModelTier) =>
    downloadModels.mutate(
      { tiers: [tier], modelQuality: settings.modelQuality },
      {
        onSuccess: () => toast.success(`Started downloading ${tierInfo[tier].label} at ${resolveQuality(ditQualities[tier], settings.modelQuality)}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );

  const handleDownloadLm = (lm: LmSize) =>
    downloadModels.mutate(
      { lm, lmQuality: settings.lmQuality },
      {
        onSuccess: () => toast.success(`Started downloading ${lm} composer at ${resolveQuality(lmQualities[lm], settings.lmQuality)}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );

  return (
    <>
      {part === "downloads" && hasDownloads && (
        <SettingsSection
          title="Downloading"
          body="Model downloads keep going in the background, you can leave this page."
          action={
            <Button variant="tertiary" size="sm" onClick={() => cancelDownloads.mutate()} disabled={cancelDownloads.isPending} className="gap-1.5 text-xs">
              <X size={14} strokeWidth={1.75} />
              Cancel all
            </Button>
          }
        >
          {activeDownloads.map((item) => {
            const pct = item.bytes ? Math.min(100, Math.round((item.received / item.bytes) * 100)) : 0;
            return (
              <div key={item.id} className="flex flex-col gap-2 py-4">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-medium text-foreground-primary">{item.label}</span>
                  <span className="shrink-0 tabular-nums text-foreground-tertiary">{item.bytes ? `${formatBytes(item.received)} of ${formatBytes(item.bytes)} (${pct}%)` : "Starting"}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-glass-thick">
                  <div style={{ width: `${Math.max(2, pct)}%` }} className="h-full rounded-full bg-accent-brand transition-[width] duration-300" />
                </div>
                {item.error && <span className="text-xs wrap-anywhere text-accent-error">{item.error}</span>}
              </div>
            );
          })}
        </SettingsSection>
      )}

      {part === "sound" && (
        <SettingsSection
          plain
          title="Sound models"
          body="Fast models run in 8 steps, Quality models in 50. Clicking one makes it the default for new songs. Quality is the file size: smaller uses less video memory, Q8_0 is the default and sounds almost the same as BF16."
          action={<Segmented label="Sound model quality" value={ditQuality} onChange={(v) => update({ modelQuality: v })} options={ditQualities[aceTier]} />}
        >
          <CardGrid>
            {aceTiers.map((t) => {
              const info = tierInfo[t];
              const quality = resolveQuality(ditQualities[t], settings.modelQuality);
              const have = installedQualities[t] ?? [];
              const gb = ditGb(t);
              const download = downloads.find((d) => d.dest.includes(`${info.dit}-`) && (d.state === "downloading" || d.state === "pending"));
              return (
                <ModelCard
                  key={t}
                  title={info.label}
                  blurb={info.blurb}
                  meta={[gb ? `${gb} GB` : "", quality, `${info.steps} steps`].filter(Boolean).join(" · ")}
                  selected={settings.modelTier === t}
                  installed={have.includes(quality)}
                  otherInstalled={have.filter((q) => q !== quality)}
                  tag={info.merge ? <Chip>merge</Chip> : undefined}
                  onClick={() => update({ modelTier: t })}
                  onDownload={() => handleDownloadTier(t)}
                  download={download}
                />
              );
            })}
          </CardGrid>
        </SettingsSection>
      )}

      {part === "composer" && (
        <SettingsSection
          plain
          title="Composer"
          body="The language model that writes lyrics, structures songs and plans audio codes. Custom composers are fine tunes found in the models folder, picking one replaces the stock composer for every song, lyric idea and upload."
          action={!activeLm && <Segmented label="Composer quality" value={lmQuality} onChange={(v) => update({ lmQuality: v })} options={lmQualities[settings.lmSize]} />}
        >
          <CardGrid>
            {lmOptions.map((lm) => {
              const quality = resolveQuality(lmQualities[lm.value], settings.lmQuality);
              const have = installedQualities[lm.value] ?? [];
              const download = downloads.find((d) => d.label.includes(lm.value) && (d.state === "downloading" || d.state === "pending"));
              return (
                <ModelCard
                  key={lm.value}
                  title={lm.label}
                  blurb={lm.body}
                  meta={`${lmGb(lm.value) ?? lm.sizeGb} GB · ${quality}`}
                  selected={!activeLm && settings.lmSize === lm.value}
                  installed={have.includes(quality)}
                  otherInstalled={have.filter((q) => q !== quality)}
                  onClick={() => update({ lmSize: lm.value, customLm: "" })}
                  onDownload={() => handleDownloadLm(lm.value)}
                  download={download}
                />
              );
            })}
            {customLms.map((m) => (
              <ModelCard key={m.file} title={m.name} tag={<Chip>custom</Chip>} blurb={`Fine tune built on the ${m.size} composer.`} meta={m.bytes ? `${formatBytes(m.bytes)} · ${m.quality}` : m.quality} selected={activeLm?.file === m.file} installed onClick={() => update({ customLm: m.file, lmSize: m.size })} />
            ))}
          </CardGrid>
        </SettingsSection>
      )}
    </>
  );
}

function AceDefaults({ settings, update, part }: Omit<TabProps, "pending"> & { part: "steps" | "writing" | "sampler" }) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  if (part === "steps")
    return (
      <SettingsSection title="Steps and guidance" body="Fixed values every ACE-Step song uses instead of the model's own defaults. They override the Create page for everyone, so leave a row on Auto unless you know what you want.">
        <OverrideRow title="Diffusion steps" body="8 for Fast models, 50 for Quality. More is slower." value={adv.steps} autoVal={0} defaultVal={8} min={1} max={200} onChange={(steps) => setAdv({ steps })} />
        <OverrideRow title="Guidance" body="Prompt adherence for Quality models. Ignored by Fast models." value={adv.guidance} autoVal={0} defaultVal={2} min={0.5} max={15} step={0.5} onChange={(guidance) => setAdv({ guidance })} />
        <OverrideRow title="Shift" body="Timestep schedule shift. 3 for Fast, 1 for Quality." value={adv.shift} autoVal={0} defaultVal={3} min={0.5} max={10} step={0.5} onChange={(shift) => setAdv({ shift })} />
        <SettingsRow title="Solver" body="Algorithm used to step through the diffusion process.">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(solver) => setAdv({ solver })} options={solverOptions} />
        </SettingsRow>
      </SettingsSection>
    );

  if (part === "writing")
    return (
      <SettingsSection title="Composer writing" body="How the composer writes lyrics, structure and the style prompt.">
        <OverrideRow title="Temperature" body="Higher values make the composer more adventurous with lyrics and structure." value={adv.lmTemperature} autoVal={0} defaultVal={0.85} min={0.1} max={2} step={0.05} onChange={(lmTemperature) => setAdv({ lmTemperature })} />
        <OverrideRow title="Tag guidance" body="How strictly the composer follows your style tags." value={adv.lmCfg} autoVal={0} defaultVal={2.5} min={0.5} max={10} step={0.5} onChange={(lmCfg) => setAdv({ lmCfg })} />
      </SettingsSection>
    );

  return (
    <SettingsSection title="Sampler tuning" body="Finer control over how the sound model steps from noise to audio.">
      <SettingsRow title="Drift correction" body="Corrects the slow drift the sampler builds up over the steps, which can clean up muddy or washed out renders.">
        <Select ariaLabel="Drift correction" value={adv.dcwMode} onChange={(dcwMode) => setAdv({ dcwMode })} options={dcwOptions} />
      </SettingsRow>
      {adv.dcwMode !== "off" && (
        <SettingsRow title={adv.dcwMode === "double" ? "Broad shape strength" : "Correction strength"} body="0.1 is a good start. Too high starts to sound hollow.">
          <NumberSetting ariaLabel="Correction strength" min={0} max={1} step={0.01} value={adv.dcwScaler} onCommit={(dcwScaler) => setAdv({ dcwScaler })} />
        </SettingsRow>
      )}
      {adv.dcwMode === "double" && (
        <SettingsRow title="Fine detail strength" body="Strength for the fine detail band.">
          <NumberSetting ariaLabel="Fine detail strength" min={0} max={1} step={0.01} value={adv.dcwHighScaler} onCommit={(dcwHighScaler) => setAdv({ dcwHighScaler })} />
        </SettingsRow>
      )}
      <SettingsRow title="Custom schedule" body="Noise levels to step through, from high to low, separated by commas. Replaces the step count and shift. Leave empty for the normal schedule.">
        <TextSetting
          ariaLabel="Custom schedule"
          maxLength={400}
          placeholder="0.97, 0.76, 0.5, 0.28, 0"
          value={adv.customTimesteps}
          className="w-56"
          onCommit={(customTimesteps) => {
            if (customTimesteps && !timestepsPattern.test(customTimesteps)) return toast.error("Write the schedule as numbers separated by commas");
            setAdv({ customTimesteps });
          }}
        />
      </SettingsRow>
      <OverrideRow title="Output level shift" body="Adds a small offset to the sound before it is turned into audio. Tiny values only." value={adv.latentShift} autoVal={0} defaultVal={-0.05} min={-2} max={2} step={0.01} onChange={(latentShift) => setAdv({ latentShift })} />
      <OverrideRow title="Output level scale" body="Scales the sound before it is turned into audio. Below 1 tames clipping on loud renders." value={adv.latentRescale} autoVal={1} defaultVal={0.9} min={0.25} max={2} step={0.01} onChange={(latentRescale) => setAdv({ latentRescale })} />
    </SettingsSection>
  );
}

function AceMemory({ settings, update }: Omit<TabProps, "pending">) {
  return (
    <SettingsSection title="Memory and speed" body="How ACE-Step uses your graphics card. Model memory for every model is on the Engine page.">
      <SettingsRow title="Decode tile" tag="Restarts ACE-Step" body="How much audio the codec turns into sound at once. Smaller tiles need less video memory and take a little longer. Pick a smaller one if songs fail while Decoding audio.">
        <Select ariaLabel="Decode tile" value={String(settings.decodeTile)} onChange={(v) => update({ decodeTile: toTile(v) })} options={tileOptions} />
      </SettingsRow>
      <ToggleRow title="Start ACE-Step with Runo" body="Otherwise it starts the first time someone makes an ACE-Step song." label="Auto start ACE-Step" checked={settings.autoStartEngine} onChange={(v) => update({ autoStartEngine: v })} />
      <ToggleRow
        title={`${fastStudioSteps} step Studio`}
        body={`Runs Studio and XL Studio at ${fastStudioSteps} steps instead of 50 for everyone on this server. Much faster, may sound rougher. A Diffusion steps value above still wins.`}
        label={`${fastStudioSteps} step Studio`}
        checked={settings.fastStudio}
        onChange={(fastStudio) => update({ fastStudio })}
      />
      <ToggleRow
        title="Render clips together"
        body="A Create with more than one clip renders them all in one pass on the sound model. Turn it off if the engine runs out of memory on multi clip creates. Covers and anything made from an uploaded song still render one clip at a time."
        label="Render clips together"
        checked={settings.ditBatch}
        onChange={(ditBatch) => update({ ditBatch })}
      />
    </SettingsSection>
  );
}

export function AceTab({ settings, update, pending }: TabProps) {
  const reset = () => {
    const d = Settings.parse({});
    const adv = settings.advanced;
    update({
      modelTier: tierInfo[settings.modelTier].engine === "ace" ? d.modelTier : settings.modelTier,
      lmSize: d.lmSize,
      modelQuality: d.modelQuality,
      lmQuality: d.lmQuality,
      customLm: d.customLm,
      vaeModel: d.vaeModel,
      advanced: { ...d.advanced, seed: adv.seed, useCotCaption: adv.useCotCaption, coverKey: adv.coverKey, coverTempo: adv.coverTempo },
      decodeTile: d.decodeTile,
      autoStartEngine: d.autoStartEngine,
      fastStudio: d.fastStudio,
      ditBatch: d.ditBatch,
    });
    toast.success("Reset ACE-Step settings");
  };

  const items: SplitItem[] = [
    { id: "sound", label: "Sound models", blurb: "Fast, Quality and XL", icon: AudioWaveform, panel: <AceModels settings={settings} update={update} part="sound" /> },
    { id: "composer", label: "Composer", blurb: "Writes lyrics and plans", icon: PenLine, panel: <AceModels settings={settings} update={update} part="composer" /> },
    { id: "decoder", label: "Decoder", blurb: "Turns latents into audio", icon: Waves, panel: <VaeSection settings={settings} update={update} /> },
    { id: "steps", label: "Steps and guidance", blurb: "Fixed values for every song", icon: SlidersHorizontal, panel: <AceDefaults settings={settings} update={update} part="steps" /> },
    { id: "writing", label: "Composer writing", blurb: "Temperature and tags", icon: Feather, panel: <AceDefaults settings={settings} update={update} part="writing" /> },
    { id: "sampler", label: "Sampler tuning", blurb: "Drift and schedules", icon: Gauge, panel: <AceDefaults settings={settings} update={update} part="sampler" /> },
    { id: "memory", label: "Memory and speed", blurb: "Graphics card use", icon: Cpu, panel: <AceMemory settings={settings} update={update} /> },
  ];

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1">
      <AceModels settings={settings} update={update} part="downloads" />
      <SectionSplit
        label="ACE-Step"
        items={items}
        footer={
          <ResetButton
            inline
            title="Reset ACE-Step settings?"
            description={`This puts the ACE-Step models, qualities, decoder, every value under Steps and guidance, Composer writing and Sampler tuning, decode tile, model memory, idle unloading, auto start, ${fastStudioSteps} step Studio and rendering clips together back to their defaults.`}
            onReset={reset}
            disabled={pending}
          />
        }
      />
    </div>
  );
}
