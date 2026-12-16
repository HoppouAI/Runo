import { aceTiers, ditQualities, fastStudioSteps, lmQualities, resolveQuality, Settings, tierInfo, timestepsPattern, decodeTiles, idleUnloads, type DcwMode, type DecodeTile, type EngineMode, type IdleUnload, type LmSize, type ModelMemory, type ModelTier, type Solver } from "@runo/shared";
import { Loader2, Play, RotateCw, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useCustomLms } from "@/features/create/use-custom-models";
import { lmOptions, QualityChips } from "@/features/setup/choices";
import { useCancelDownloads, useDownloadModels, useEngineAction, useSetupState } from "@/features/setup/use-setup";
import { ModelCard } from "./model-card";
import { OverrideRow } from "./override-row";
import { ResetButton } from "./reset-button";
import { NumberSetting, TextSetting } from "./setting-input";
import { Chip, SettingsBlock, SettingsCard, SettingsNote, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { stateDot, StatusCard } from "./status-card";
import { VaeSection } from "./vae-section";

const humanState: Record<string, string> = {
  ready: "Running and ready",
  busy: "Generating",
  starting: "Starting",
  stopped: "Stopped",
  missing: "Not installed",
  error: "Something went wrong",
};

const remoteState: Record<string, string> = {
  ready: "Connected and ready",
  starting: "Connecting",
  stopped: "Disconnected",
};

const modeOptions: { value: EngineMode; label: string; description: string }[] = [
  { value: "local", label: "This computer", description: "Runo starts and manages its own engine here." },
  { value: "remote", label: "Another server", description: "An ace-server you started somewhere else does the rendering." },
];

const tileOptions: { value: string; label: string; description: string }[] = [
  { value: "0", label: "Auto", description: "Large on CUDA and CPU, Medium on Vulkan" },
  { value: "1024", label: "Large", description: "Fastest, needs about 9 GB free while decoding" },
  { value: "512", label: "Medium", description: "About 4.5 GB, the safe pick for 8 GB cards" },
  { value: "256", label: "Small", description: "About 2.5 GB, for 6 GB cards or shared memory" },
];

const memoryOptions: { value: ModelMemory; label: string; description: string }[] = [
  { value: "fit", label: "Keep what fits", description: "Models stay loaded while they fit, back to back covers skip reloading" },
  { value: "unload", label: "Unload after each step", description: "Least video memory, reloads every model on every song" },
  { value: "all", label: "Keep everything", description: "Fastest, needs a big card, can run out of memory when switching models" },
];

const idleOptions: { value: string; label: string; description: string }[] = [
  { value: "0", label: "Never", description: "Models stay loaded until another one needs the room" },
  { value: "2", label: "After 2 minutes", description: "Frees the card quickly, the next song after a break loads everything again" },
  { value: "5", label: "After 5 minutes", description: "Back to back songs stay fast, the card frees up after a short break" },
  { value: "15", label: "After 15 minutes", description: "Only frees the card when nobody has made anything for a while" },
  { value: "30", label: "After 30 minutes", description: "Keeps models around through slow stretches" },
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
const toIdle = (v: string): IdleUnload => idleUnloads.find((t) => t === Number(v)) ?? 0;

function AceStatus({ settings, update }: Omit<TabProps, "pending">) {
  const engine = useEngineStatus();
  const remote = settings.engineMode === "remote";
  const start = useEngineAction("start");
  const stop = useEngineAction("stop");
  const restart = useEngineAction("restart");
  const state = engine.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const loaded = (engine.data?.models.dit.length ?? 0) + (engine.data?.models.lm.length ?? 0);
  const loras = engine.data?.adapters.length ?? 0;

  const actions = (
    <>
      {state === "stopped" || state === "error" ? (
        <Button size="sm" disabled={busy} onClick={() => start.mutate()} className="gap-1.5">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          {remote ? "Connect" : "Start"}
        </Button>
      ) : (
        <Button size="sm" disabled={busy || state === "missing"} onClick={() => stop.mutate()} className="gap-1.5">
          <Square size={14} />
          {remote ? "Disconnect" : "Stop"}
        </Button>
      )}
      <Button size="sm" variant="tertiary" disabled={busy || state === "missing"} onClick={() => restart.mutate()} className="gap-1.5">
        <RotateCw size={14} className={cn(busy && "animate-spin")} />
        {remote ? "Reconnect" : "Restart"}
      </Button>
    </>
  );

  const chips = (
    <>
      {remote ? <Chip mono>remote server</Chip> : <Chip mono>{engine.data?.backend ?? settings.backend}</Chip>}
      {!remote && <Chip mono>port {engine.data?.port ?? 8085}</Chip>}
      <Chip mono>
        {loaded} {loaded === 1 ? "model" : "models"} {remote ? "on the server" : "loaded"}
      </Chip>
      {remote && <Chip mono>{loras} {loras === 1 ? "LoRA" : "LoRAs"}</Chip>}
    </>
  );

  return (
    <>
      <StatusCard dot={stateDot[state] ?? "bg-foreground-inactive"} title={(remote && remoteState[state]) || humanState[state] || state} message={engine.data?.message} actions={actions} chips={chips} />
      <SettingsSection title="Where songs render" body="ACE-Step songs can render on this computer or on an ace-server somewhere else, like a second PC or a rented GPU. YuE2 and Flash always run here.">
        <SettingsRow title="Engine" tag="Reconnects" body={remote ? "Runo sends the work to the server below and leaves the local engine off." : "The engine in the bin folder, started and stopped by Runo."}>
          <Select ariaLabel="Where the engine runs" value={settings.engineMode} onChange={(engineMode) => update({ engineMode })} options={modeOptions} />
        </SettingsRow>
        {remote && (
          <SettingsRow title="Server address" tag="Reconnects" body="Like http://192.168.1.20:8085. The server uses its own models and LoRAs, and anyone who knows the address can use it, so keep it private.">
            <TextSetting ariaLabel="Engine server address" maxLength={300} placeholder="http://192.168.1.20:8085" className="w-72 text-left font-mono text-xs" value={settings.engineUrl} onCommit={(engineUrl) => update({ engineUrl })} />
          </SettingsRow>
        )}
      </SettingsSection>
    </>
  );
}

function AceModels({ settings, update }: Omit<TabProps, "pending">) {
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
      {hasDownloads && (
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

      <SettingsSection plain title="Sound models" body="Download the ones you want people to use. Fast models run in 8 steps, Quality models in 50. Clicking one makes it the default for new songs, the Model picker page has the default for every engine.">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {aceTiers.filter((t) => !tierInfo[t].merge || (installedQualities[t] ?? []).length > 0).map((t) => {
            const info = tierInfo[t];
            const quality = resolveQuality(ditQualities[t], settings.modelQuality);
            const have = installedQualities[t] ?? [];
            const download = downloads.find((d) => d.dest.includes(`${info.dit}-`) && (d.state === "downloading" || d.state === "pending"));
            return (
              <ModelCard
                key={t}
                title={info.label}
                blurb={info.blurb}
                meta={`${ditGb(t)} GB at ${quality}, ${info.steps} steps${info.stems ? ", stems" : ""}`}
                selected={settings.modelTier === t}
                installed={have.includes(quality)}
                otherInstalled={have.filter((q) => q !== quality)}
                onClick={() => update({ modelTier: t })}
                onDownload={info.merge ? undefined : () => handleDownloadTier(t)}
                download={download}
              />
            );
          })}
        </div>
        <SettingsCard>
          <SettingsRow title="Quality" body="Smaller files use less video memory, BF16 is the original weights. Q8_0 is the default and sounds almost the same.">
            <QualityChips value={ditQuality} onChange={(v) => update({ modelQuality: v })} options={ditQualities[aceTier]} />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection plain title="Composer" body="The language model that writes lyrics, structures songs and plans audio codes.">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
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
          <SettingsCard>
            <SettingsBlock title="Custom composers" body="Fine tuned composers found in the models folder. Picking one replaces the composer above for every song, lyric idea and upload.">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {customLms.map((m) => (
                  <ModelCard key={m.file} title={m.name} blurb={`Built on the ${m.size} composer`} meta={m.bytes ? `${formatBytes(m.bytes)} at ${m.quality}` : m.quality} selected={activeLm?.file === m.file} installed onClick={() => update({ customLm: m.file, lmSize: m.size })} />
                ))}
              </div>
            </SettingsBlock>
          </SettingsCard>
        )}
        {!activeLm && (
          <SettingsCard>
            <SettingsRow title="Quality" body="Same idea as the sound models. The small composers only come in Q8_0 and BF16.">
              <QualityChips value={lmQuality} onChange={(v) => update({ lmQuality: v })} options={lmQualities[settings.lmSize]} />
            </SettingsRow>
          </SettingsCard>
        )}
      </SettingsSection>

      <VaeSection settings={settings} update={update} />
    </>
  );
}

function AceDefaults({ settings, update }: Omit<TabProps, "pending">) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  return (
    <>
      <SettingsSection title="Steps and guidance" body="Fixed values every ACE-Step song uses instead of the model's own defaults. They override the Create page for everyone, so leave a row on Auto unless you know what you want.">
        <OverrideRow title="Diffusion steps" body="8 for Fast models, 50 for Quality. More is slower." value={adv.steps} autoVal={0} defaultVal={8} min={1} max={200} onChange={(steps) => setAdv({ steps })} />
        <OverrideRow title="Guidance" body="Prompt adherence for Quality models. Ignored by Fast models." value={adv.guidance} autoVal={0} defaultVal={2} min={0.5} max={15} step={0.5} onChange={(guidance) => setAdv({ guidance })} />
        <OverrideRow title="Shift" body="Timestep schedule shift. 3 for Fast, 1 for Quality." value={adv.shift} autoVal={0} defaultVal={3} min={0.5} max={10} step={0.5} onChange={(shift) => setAdv({ shift })} />
        <SettingsRow title="Solver" body="Algorithm used to step through the diffusion process.">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(solver) => setAdv({ solver })} options={solverOptions} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Composer writing" body="How the composer writes lyrics, structure and the style prompt.">
        <OverrideRow title="Temperature" body="Higher values make the composer more adventurous with lyrics and structure." value={adv.lmTemperature} autoVal={0} defaultVal={0.85} min={0.1} max={2} step={0.05} onChange={(lmTemperature) => setAdv({ lmTemperature })} />
        <OverrideRow title="Tag guidance" body="How strictly the composer follows your style tags." value={adv.lmCfg} autoVal={0} defaultVal={2.5} min={0.5} max={10} step={0.5} onChange={(lmCfg) => setAdv({ lmCfg })} />
      </SettingsSection>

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
    </>
  );
}

function AceMemory({ settings, update }: Omit<TabProps, "pending">) {
  const engine = useEngineStatus();
  const remote = settings.engineMode === "remote";
  const vramBudget = engine.data?.features?.vramBudget ?? true;
  const idleUnload = engine.data?.features?.idleUnload ?? true;
  return (
    <SettingsSection title="Memory and speed" body={remote ? "The remote server has its own memory and decode settings, set them where you start it." : "How ACE-Step uses your graphics card. The hardware backend is on the Hardware page."}>
      {!remote && (
        <>
          <SettingsRow title="Decode tile" tag="Restarts engine" body="How much audio the codec turns into sound at once. Smaller tiles need less video memory and take a little longer. Pick a smaller one if the engine dies while Decoding audio.">
            <Select ariaLabel="Decode tile" value={String(settings.decodeTile)} onChange={(v) => update({ decodeTile: toTile(v) })} options={tileOptions} />
          </SettingsRow>
          <SettingsRow title="Model memory" tag="Restarts engine" body="What stays in video memory between songs. Keep what fits skips most reloading on a 12 GB card. Pick Unload after each step if you get out of memory errors.">
            <Select ariaLabel="Model memory" value={settings.modelMemory} onChange={(v) => update({ modelMemory: v })} options={vramBudget ? memoryOptions : memoryOptions.map((o) => (o.value === "fit" ? { ...o, description: "Needs a newer engine build, works like Unload after each step until then" } : o))} />
          </SettingsRow>
          {settings.modelMemory !== "unload" && (
            <SettingsRow title="Free memory when idle" tag="Restarts engine" body={idleUnload ? "Unloads every model once nobody has made a song for this long, so games and other apps get the card back. The next song loads them again, which adds a few seconds." : "Needs a newer engine build. Until then models stay loaded."}>
              <Select ariaLabel="Free memory when idle" value={String(settings.idleUnload)} onChange={(v) => update({ idleUnload: toIdle(v) })} options={idleOptions} />
            </SettingsRow>
          )}
          <ToggleRow title="Start the engine with Runo" body="Otherwise it starts the first time someone hits Create." label="Auto start engine" checked={settings.autoStartEngine} onChange={(v) => update({ autoStartEngine: v })} />
        </>
      )}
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
  const remote = useEngineStatus().data?.remote ?? false;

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
      modelMemory: d.modelMemory,
      idleUnload: d.idleUnload,
      autoStartEngine: d.autoStartEngine,
      engineMode: d.engineMode,
      fastStudio: d.fastStudio,
      ditBatch: d.ditBatch,
    });
    toast.success("Reset ACE-Step settings");
  };

  return (
    <div className="flex flex-col gap-8">
      <AceStatus settings={settings} update={update} />
      {remote && <SettingsNote tone="warning">Songs render on another server right now, so they use the models that server has. The models below are for the engine on this computer.</SettingsNote>}
      <AceModels settings={settings} update={update} />
      <AceDefaults settings={settings} update={update} />
      <AceMemory settings={settings} update={update} />
      <ResetButton
        title="Reset ACE-Step settings?"
        description={`This puts the ACE-Step models, qualities, decoder, every value under Steps and guidance, Composer writing and Sampler tuning, where songs render, decode tile, model memory, idle unloading, auto start, ${fastStudioSteps} step Studio and rendering clips together back to their defaults.`}
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
