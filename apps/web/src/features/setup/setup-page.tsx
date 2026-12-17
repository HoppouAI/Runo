import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { aceTiers, ditQualities, lmQualities, modelQualities, resolveQuality, tierInfo, type FlashLmPrecision, type GpuBackend, type LmSize, type ModelEngine, type ModelQuality, type ModelTier, type SetupState, type Yue2SetupModel } from "@runo/shared";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, Cpu, HardDrive, Loader2, MemoryStick, MonitorSmartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { usePageTitle } from "@/lib/use-page-title";
import { RunoLogoAnimated } from "@/app/logo";
import { PreloadPicker } from "@/features/settings/memory-section";
import { CardGrid, ModelCard } from "@/features/settings/model-card";
import { Chip, Segmented, SettingsNote, SettingsSection } from "@/features/settings/settings-section";
import { backendOptions, lmOptions } from "./choices";
import { useSaveLocations } from "@/features/settings/use-storage";
import { DownloadList } from "./download-list";
import { driveOf, StorageStep, useStorageDraft } from "./storage-step";
import { Choice, EngineChoice, Fact, gb, Recommended, Stepper, type Step } from "./setup-parts";
import {
  bestVram,
  engineCards,
  flashOptions,
  presets,
  recommendedEngine,
  recommendedFlashBits,
  recommendedPreset,
  recommendedQuality,
  recommendedYue2,
  skipSetupKey,
  yue2Options,
  type PresetId,
} from "./plans";
import { useCancelDownloads, useFinishSetup, useHardware, useRetryDownloads, useSettings, useSetupState, useStartPlan } from "./use-setup";

const aceBaseGb = 1.1;
const engineLabel: Record<ModelEngine, string> = { ace: "ACE-Step", yue2: "YuE2", flash: "ACE Music Flash" };

export function SetupPage() {
  const navigate = useNavigate();
  const setup = useSetupState();
  const settings = useSettings();
  const hardware = useHardware();
  const startPlan = useStartPlan();
  const cancel = useCancelDownloads();
  const retry = useRetryDownloads();
  const finish = useFinishSetup();
  usePageTitle("Setup");

  const hw = hardware.data;
  const vram = bestVram(hw);
  const [step, setStep] = useState<Step>("welcome");
  const [backendPick, setBackend] = useState<GpuBackend | null>(null);
  const [enginesPick, setEngines] = useState<ModelEngine[] | null>(null);
  const [primaryPick, setPrimary] = useState<ModelEngine | null>(null);
  const [presetPick, setPreset] = useState<PresetId | null>(null);
  const [tiersPick, setTiers] = useState<ModelTier[] | null>(null);
  const [lmPick, setLm] = useState<LmSize | null>(null);
  const [qualityPick, setQuality] = useState<ModelQuality | null>(null);
  const [yue2Pick, setYue2] = useState<Yue2SetupModel | null>(null);
  const [flashPick, setFlash] = useState<FlashLmPrecision | null>(null);
  const [preloadPick, setPreload] = useState<ModelEngine[] | null>(null);
  const [nothingNew, setNothingNew] = useState(false);
  const storage = useStorageDraft();
  const saveLocations = useSaveLocations();
  const modelsMoved = storage.patch.models !== undefined;
  const busy = startPlan.isPending || saveLocations.isPending;

  const s = setup.data;
  const backend = backendPick ?? hw?.backend ?? "auto";
  const engines = enginesPick ?? [recommendedEngine(hw)];
  const primary = primaryPick && engines.includes(primaryPick) ? primaryPick : engines.includes("flash") ? "flash" : engines[0]!;
  const preset = presetPick ?? recommendedPreset(hw);
  const presetList = presets(vram);
  const chosen = presetList.find((p) => p.id === preset);
  const tiers = preset === "custom" ? (tiersPick ?? chosen?.tiers ?? ["fast"]) : (chosen?.tiers ?? ["fast"]);
  const lm = preset === "custom" ? (lmPick ?? "1.7B") : (chosen?.lm ?? "1.7B");
  const quality = qualityPick ?? recommendedQuality(hw);
  const lmQuality = resolveQuality(lmQualities[lm], quality);
  const yue2Model = yue2Pick ?? recommendedYue2(hw);
  const flashBits = flashPick ?? recommendedFlashBits(hw);
  const loadable = (Object.keys(engineLabel) as ModelEngine[]).filter((e) => engines.includes(e) || s?.ready[e]);
  const preload = (preloadPick ?? (s?.engineInstalled && Object.values(s.ready).some(Boolean) && settings.data ? settings.data.preload : [primary])).filter((e) => loadable.includes(e));

  const installedQualities = s?.installedQualities ?? {};
  const qualityOptions = s?.qualityOptions;
  const already = !!s?.engineInstalled && Object.values(s.ready).some(Boolean);
  const downloads = s?.downloads ?? [];
  const pending = downloads.filter((d) => d.state === "pending" || d.state === "downloading");
  const failed = downloads.filter((d) => d.state === "error");
  const skipped = downloads.filter((d) => d.state === "skipped");
  const allDone = downloads.length > 0 && pending.length === 0 && failed.length === 0 && skipped.length === 0;

  useEffect(() => {
    if (s?.downloading && step !== "download") setStep("download");
  }, [s?.downloading, step]);

  useEffect(() => {
    if (step === "download" && allDone) setStep("ready");
  }, [allDone, step]);

  const started = useRef(false);
  useEffect(() => {
    if (step !== "ready" || started.current) return;
    started.current = true;
    finish.mutate(undefined, { onError: (e) => toast.error(e.message) });
  }, [step, finish]);

  const ditGb = (tier: ModelTier) => {
    const q = resolveQuality(ditQualities[tier], quality);
    if ((installedQualities[tier] ?? []).includes(q)) return 0;
    return qualityOptions?.dit[tier]?.find((o) => o.quality === q)?.sizeGb ?? tierInfo[tier].sizeGb;
  };
  const lmGb = (size: LmSize) => {
    const q = resolveQuality(lmQualities[size], lmQuality);
    if ((installedQualities[size] ?? []).includes(q)) return 0;
    return qualityOptions?.lm[size]?.find((o) => o.quality === q)?.sizeGb ?? lmOptions.find((o) => o.value === size)?.sizeGb ?? 0;
  };
  const aceGb = (list: ModelTier[], size: LmSize) => list.reduce((n, t) => n + ditGb(t), 0) + lmGb(size) + (s?.coreModelsInstalled ? 0 : aceBaseGb);
  const packGb: Record<ModelEngine, number> = {
    ace: aceGb(tiers, lm),
    yue2: s?.packGb.yue2[yue2Model] ?? 0,
    flash: s?.packGb.flash[flashBits] ?? 0,
  };
  const engineGb = s?.packGb.engine ?? 0;
  const totalGb = engineGb + engines.reduce((n, e) => n + packGb[e], 0);
  const freeGb = driveOf(storage.path("models"), storage.drives?.drives ?? [])?.freeGb ?? hw?.freeDiskGb ?? 0;
  const tooBig = freeGb > 0 && totalGb + 1 > freeGb;
  const noEngine = !!hw && !hw.canDownloadEngine && !s?.engineInstalled;
  const needs = (e: ModelEngine) => (e === "yue2" ? (yue2Options.find((o) => o.value === yue2Model)?.needs ?? 8) : e === "flash" ? (flashOptions.find((o) => o.value === flashBits)?.needs ?? 10) : 6);
  const tight = (e: ModelEngine) => backend !== "cpu" && vram > 0 && vram < needs(e);

  const qualities = useMemo(() => {
    const available = new Set<ModelQuality>();
    for (const t of tiers) for (const o of qualityOptions?.dit[t] ?? []) available.add(o.quality);
    const list = modelQualities.filter((q) => available.has(q));
    return list.length ? list : [...modelQualities];
  }, [tiers, qualityOptions]);

  const toggleEngine = (e: ModelEngine) => {
    if (!engines.includes(e)) return setEngines([...engines, e]);
    if (engines.length > 1) setEngines(engines.filter((x) => x !== e));
  };

  const begin = async () => {
    if (Object.keys(storage.patch).length > 0) {
      try {
        await saveLocations.mutateAsync(storage.patch);
        storage.reset();
      } catch (e) {
        return toast.error(e instanceof Error ? e.message : String(e));
      }
    }
    startPlan.mutate(
      { backend, engines, primary, tiers, lm, modelQuality: quality, lmQuality, yue2Model, flashBits, preload },
      {
        onSuccess: (res) => {
          setNothingNew(res.items.length === 0);
          setStep(res.items.length === 0 ? "ready" : "download");
        },
        onError: (e) => toast.error(e.message),
      },
    );
  };

  const skip = () => {
    sessionStorage.setItem(skipSetupKey, "1");
    void navigate("/create");
  };

  const toggleTier = (t: ModelTier) => setTiers(tiers.includes(t) ? tiers.filter((x) => x !== t) : [...tiers, t]);
  const ready: SetupState["ready"] | undefined = finish.data?.ready ?? s?.ready;
  const picked = (Object.keys(engineLabel) as ModelEngine[]).filter((e) => engines.includes(e) || ready?.[e]);

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="sticky top-0 z-20 border-b border-border-primary bg-background-secondary/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-5 pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium tracking-wider text-foreground-tertiary uppercase">{already ? "Runo setup" : "Set up Runo"}</span>
            {step !== "ready" && step !== "download" && (
              <button type="button" onClick={skip} className="text-xs text-foreground-tertiary transition-colors hover:text-foreground-primary">
                {already ? "Back to Runo" : "Skip for now"}
              </button>
            )}
          </div>
          <Stepper step={step} />
        </div>
      </div>

      <div key={step} className="mx-auto flex w-full max-w-4xl flex-1 animate-fade-in flex-col gap-8 px-4 pt-8 pb-12 sm:px-6">
        {step === "welcome" && (
          <>
            <div className="flex flex-col items-center gap-4 text-center">
              <RunoLogoAnimated className="block h-20 w-auto" />
              <h1 className="font-display text-4xl leading-tight font-bold tracking-tight text-foreground-primary sm:text-5xl">{already ? "Add models or change hardware" : "Make music on your own machine"}</h1>
              <p className="max-w-2xl text-sm leading-6 text-foreground-secondary">
                {already
                  ? "Pick what to add. Anything already installed is skipped, and your songs and settings stay as they are."
                  : "Runo writes lyrics, plans a song and renders it, all on your own computer. Setup checks your graphics card, downloads the Runo engine and the models you pick, then starts everything for you."}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { icon: <MonitorSmartphone />, title: "Check your hardware", body: "Runo looks at your graphics card and picks the fastest way to run." },
                { icon: <Sparkles />, title: "Pick your models", body: "ACE-Step, YuE2 or ACE Music Flash. Take one or all three." },
                { icon: <HardDrive />, title: "Download once", body: "The engine and models download once and resume if they get interrupted." },
              ].map((c, i) => (
                <div key={c.title} className="flex flex-col items-center gap-2 rounded-2xl border border-border-primary bg-background-glass-thin p-4 text-center">
                  <span className="flex items-center justify-center gap-2 text-foreground-tertiary [&>svg]:size-4">
                    {c.icon}
                    <span className="text-[11px] font-medium tabular-nums">Step {i + 1}</span>
                  </span>
                  <span className="text-sm font-semibold text-foreground-primary">{c.title}</span>
                  <span className="text-xs leading-5 text-foreground-tertiary">{c.body}</span>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-foreground-tertiary">
              Songs render on another computer running Runo?{" "}
              <Link to="/settings/servers" onClick={() => sessionStorage.setItem(skipSetupKey, "1")} className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
                Add it in Settings
              </Link>{" "}
              instead.
            </p>
          </>
        )}

        {step === "hardware" && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Your hardware</h1>
              <p className="max-w-2xl text-sm text-foreground-tertiary">This is what Runo found. Every model runs fastest on a graphics card, so the matching option is picked for you.</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {hardware.isLoading ? (
                <div className="col-span-full flex items-center gap-2 text-sm text-foreground-tertiary">
                  <Loader2 size={14} className="animate-spin" />
                  Checking your computer
                </div>
              ) : (
                <>
                  <Fact icon={<MonitorSmartphone />} label="Graphics card" value={hw?.gpus.length ? hw.gpus.map((g) => g.name.replace(/^NVIDIA |^AMD /, "")).join(", ") : "None found"} warn={!hw?.gpus.length} />
                  <Fact icon={<MemoryStick />} label="Video memory" value={vram ? `${vram} GB` : "Unknown"} warn={!!vram && vram < 6} />
                  <Fact icon={<Cpu />} label="Memory" value={hw ? `${hw.ramGb} GB, ${hw.cores} threads` : "Unknown"} />
                  <Fact icon={<HardDrive />} label="Free space for models" value={hw?.freeDiskGb ? `${hw.freeDiskGb} GB` : "Unknown"} warn={!!hw && hw.freeDiskGb > 0 && hw.freeDiskGb < 10} />
                </>
              )}
            </div>
            <SettingsSection plain title="Run the engine on" body="Changing this later restarts the engine.">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {backendOptions.map((o) => (
                  <Choice key={o.value} selected={backend === o.value} onClick={() => setBackend(o.value)} title={o.label} body={o.body} tag={hw?.backend === o.value ? <Recommended /> : undefined} />
                ))}
              </div>
            </SettingsSection>
            {backend === "cpu" && <SettingsNote tone="warning">Without a graphics card a song takes several minutes. It works, it is just slow.</SettingsNote>}
            {noEngine && (
              <SettingsNote tone="warning">
                The engine download covers Windows, and Linux with an NVIDIA card. On this system build runo-server from the runo.cpp project and put it in the runo folder inside Runo's bin folder, then come back here for the models.
              </SettingsNote>
            )}
          </>
        )}

        {step === "models" && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Pick your models</h1>
              <p className="max-w-2xl text-sm text-foreground-tertiary">
                {vram ? `Picked for a ${vram} GB card. ` : ""}Take one or more. They all run in the same engine and you switch between them on the Create page. You can add more later from here.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {engineCards.map((c) => (
                <EngineChoice
                  key={c.id}
                  id={c.id}
                  selected={engines.includes(c.id)}
                  primary={primary === c.id}
                  many={engines.length > 1}
                  size={packGb[c.id]}
                  needs={needs(c.id)}
                  version={c.id === "yue2" ? (yue2Model === "ftw" ? "FTW 4.6B" : "3B") : undefined}
                  recommended={recommendedEngine(hw) === c.id}
                  tight={tight(c.id)}
                  onToggle={() => toggleEngine(c.id)}
                  onPrimary={() => setPrimary(c.id)}
                />
              ))}
            </div>

            {engines.includes("ace") && (
              <SettingsSection plain title="ACE-Step models" body="Fast models render in 8 steps, Quality models in 50. Studio models can split stems and add parts.">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {presetList.map((p) => (
                    <Choice key={p.id} selected={preset === p.id} onClick={() => setPreset(p.id)} title={p.label} body={p.body} tag={recommendedPreset(hw) === p.id ? <Recommended /> : undefined}>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        {p.tiers.map((t) => (
                          <Chip key={t}>{tierInfo[t].label}</Chip>
                        ))}
                        <Chip>{lmOptions.find((o) => o.value === p.lm)?.label}</Chip>
                        <span className="ml-auto text-[11px] tabular-nums text-foreground-tertiary">{gb(aceGb(p.tiers, p.lm))}</span>
                      </span>
                    </Choice>
                  ))}
                  <Choice
                    selected={preset === "custom"}
                    onClick={() => {
                      if (preset !== "custom") {
                        setTiers(tiers);
                        setLm(lm);
                      }
                      setPreset("custom");
                    }}
                    title="Custom"
                    body="Pick exactly which sound models and which composer to download."
                  />
                </div>
                {preset === "custom" && (
                  <>
                    <CardGrid>
                      {aceTiers.map((t) => {
                        const q = resolveQuality(ditQualities[t], quality);
                        const have = installedQualities[t] ?? [];
                        return <ModelCard key={t} title={tierInfo[t].label} blurb={tierInfo[t].blurb} meta={`${(qualityOptions?.dit[t]?.find((o) => o.quality === q)?.sizeGb ?? tierInfo[t].sizeGb).toFixed(1)} GB · ${tierInfo[t].steps} steps`} selected={tiers.includes(t)} installed={have.includes(q)} otherInstalled={have.filter((x) => x !== q)} onClick={() => toggleTier(t)} />;
                      })}
                    </CardGrid>
                    <CardGrid>
                      {lmOptions.map((o) => {
                        const q = resolveQuality(lmQualities[o.value], lmQuality);
                        const have = installedQualities[o.value] ?? [];
                        return <ModelCard key={o.value} title={o.label} blurb={o.body} meta={`${(qualityOptions?.lm[o.value]?.find((x) => x.quality === q)?.sizeGb ?? o.sizeGb).toFixed(1)} GB`} selected={lm === o.value} installed={have.includes(q)} otherInstalled={have.filter((x) => x !== q)} onClick={() => setLm(o.value)} />;
                      })}
                    </CardGrid>
                  </>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-primary bg-background-glass-thin px-4 py-3">
                  <span className="max-w-md text-xs leading-5 text-foreground-secondary">{quality === recommendedQuality(hw) ? `${quality} fits your card. Smaller files use less video memory, Q8_0 sounds almost the same as the original.` : `Recommended for your card: ${recommendedQuality(hw)}`}</span>
                  <Segmented label="Model quality" value={quality} options={qualities} onChange={setQuality} />
                </div>
              </SettingsSection>
            )}

            {engines.includes("yue2") && (
              <SettingsSection plain title="YuE2 model" body="Both come with the YuE2 audio codec, plus the melody transcriber and audio tokenizer that covers use.">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {yue2Options.map((o) => (
                    <Choice key={o.value} selected={yue2Model === o.value} onClick={() => setYue2(o.value)} title={o.label} body={o.body} tag={recommendedYue2(hw) === o.value ? <Recommended /> : undefined}>
                      <span className="mt-1 text-[11px] tabular-nums text-foreground-tertiary">{gb(s?.packGb.yue2[o.value] ?? 0)}</span>
                    </Choice>
                  ))}
                </div>
              </SettingsSection>
            )}

            {engines.includes("flash") && (
              <SettingsSection plain title="ACE Music Flash composer" body="The language model that writes the plan, score and music. The rest of Flash is the same whichever you pick, and covers get the audio encoder and tokenizer too.">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {flashOptions.map((o) => (
                    <Choice key={o.value} selected={flashBits === o.value} onClick={() => setFlash(o.value)} title={o.label} body={`Needs about ${o.needs} GB of video memory${o.value === "4" ? ", drifts a little" : o.value === "16" ? ", the release weights" : ""}`} tag={recommendedFlashBits(hw) === o.value ? <Recommended /> : undefined}>
                      <span className="mt-1 text-[11px] tabular-nums text-foreground-tertiary">{gb(s?.packGb.flash[o.value] ?? 0)}</span>
                    </Choice>
                  ))}
                </div>
              </SettingsSection>
            )}

            <SettingsSection plain title="Load at startup" body="Picked ones load as soon as Runo starts, so the first song does not wait. The rest load the first time you use them. Pick none to keep the graphics card free until you make something. You can change this later on the System page in Settings.">
              <PreloadPicker value={preload} onChange={setPreload} only={loadable} />
            </SettingsSection>

            {engines.some(tight) && (
              <SettingsNote tone="warning">
                {engines
                  .filter(tight)
                  .map((e) => engineLabel[e])
                  .join(" and ")}{" "}
                {engines.filter(tight).length === 1 ? "wants" : "want"} more video memory than your card has. It can still work with smaller settings, but expect out of memory errors.
              </SettingsNote>
            )}
            {tooBig && <SettingsNote tone="warning">This needs about {totalGb.toFixed(1)} GB and the models folder only has {freeGb} GB free. Pick fewer models, a smaller quality, or a drive with more room on the next step.</SettingsNote>}
          </>
        )}

        {step === "storage" && <StorageStep store={storage} needGb={totalGb} hadModels={already} />}

        {step === "download" && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">{skipped.length > 0 && pending.length === 0 ? "Download paused" : failed.length > 0 && pending.length === 0 ? "Some files failed" : "Downloading"}</h1>
              <p className="max-w-2xl text-sm text-foreground-tertiary">
                {pending.length > 0 ? "You can leave this page or close the tab, downloads keep going and pick up where they stopped." : failed.length > 0 ? "Check your connection and retry, finished files are kept." : skipped.length > 0 ? "Finished files are kept, resume to get the rest." : "Wrapping up."}
              </p>
            </div>
            <DownloadList items={downloads} />
          </>
        )}

        {step === "ready" && (
          <>
            <div className="flex flex-col items-start gap-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-accent-success/15 text-accent-success">
                <Check size={28} strokeWidth={2.5} />
              </span>
              <h1 className="font-display text-4xl font-bold tracking-tight text-foreground-primary">You are all set</h1>
              <p className="max-w-2xl text-sm leading-6 text-foreground-secondary">{nothingNew ? "Nothing new to download, everything you picked was already here. Your settings are saved." : "Everything is downloaded. The engine loads a model the first time you use it, so your first song takes a little longer."}</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Fact icon={!finish.data ? <Loader2 className="animate-spin" /> : finish.data.engineInstalled ? <Check /> : <AlertTriangle />} label="Engine" value={!finish.data ? "Checking" : finish.data.engineInstalled ? "Installed" : "Missing"} warn={!!finish.data && !finish.data.engineInstalled} />
              {picked.map((e) => (
                <Fact key={e} icon={ready?.[e] ? <Check /> : <AlertTriangle />} label={e === primary ? `${engineLabel[e]}, default` : engineLabel[e]} value={ready?.[e] ? "Ready" : "Not complete"} warn={!ready?.[e]} />
              ))}
              <Fact icon={<Cpu />} label="Runs on" value={backendOptions.find((o) => o.value === (settings.data?.backend ?? backend))?.label ?? backend} />
            </div>
            {finish.data && !finish.data.engineInstalled && <SettingsNote tone="warning">The Runo engine is missing. The Engine page in Settings has the log and a start button.</SettingsNote>}
            <div className="flex flex-wrap gap-2">
              <Button variant="aura" size="lg" onClick={() => void navigate("/create")} className="gap-2">
                <Sparkles size={16} />
                Make your first song
              </Button>
              <Button variant="standard" size="lg" onClick={() => void navigate("/guide")} className="gap-2">
                <BookOpen size={16} />
                Read the guide
              </Button>
            </div>
          </>
        )}
      </div>

      {step !== "ready" && (
        <div className="sticky bottom-0 z-20 border-t border-border-primary bg-background-secondary/90 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 text-xs text-foreground-tertiary">
              {(step === "models" || step === "storage") && (
                <>
                  {tooBig && <AlertTriangle size={14} className="shrink-0 text-accent-warning" />}
                  <span className="truncate tabular-nums">{totalGb < 0.1 ? "Everything here is already installed" : `About ${totalGb.toFixed(1)} GB to download${freeGb ? `, ${freeGb} GB free` : ""}`}</span>
                </>
              )}
              {step === "download" && failed.length > 0 && <span>{failed.length === 1 ? "1 file failed" : `${failed.length} files failed`}</span>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {(step === "hardware" || step === "models" || step === "storage") && (
                <Button variant="tertiary" onClick={() => setStep(step === "storage" ? "models" : step === "models" ? "hardware" : "welcome")} className="gap-1.5">
                  <ArrowLeft size={16} />
                  Back
                </Button>
              )}
              {step === "welcome" && (
                <Button variant="primary" onClick={() => setStep("hardware")} className="gap-1.5">
                  Get started
                  <ArrowRight size={16} />
                </Button>
              )}
              {step === "hardware" && (
                <Button variant="primary" onClick={() => setStep("models")} className="gap-1.5">
                  Continue
                  <ArrowRight size={16} />
                </Button>
              )}
              {step === "models" && (
                <Button variant="primary" disabled={engines.includes("ace") && tiers.length === 0} onClick={() => setStep("storage")} className="gap-1.5">
                  Continue
                  <ArrowRight size={16} />
                </Button>
              )}
              {step === "storage" && (
                <Button variant="aura" disabled={busy || !storage.locations} onClick={() => void begin()} className="gap-1.5">
                  {busy && <Loader2 size={16} className="animate-spin" />}
                  {totalGb < 0.1 && !modelsMoved ? "Finish setup" : "Download and install"}
                </Button>
              )}
              {step === "download" && pending.length > 0 && (
                <>
                  <Button variant="tertiary" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
                    Pause
                  </Button>
                  <Button variant="standard" onClick={() => void navigate("/create")}>
                    Keep going in the background
                  </Button>
                </>
              )}
              {step === "download" && pending.length === 0 && (failed.length > 0 || skipped.length > 0) && (
                <>
                  <Button variant="tertiary" onClick={() => setStep("models")}>
                    Change models
                  </Button>
                  <Button variant="primary" onClick={() => retry.mutate(undefined, { onError: (e) => toast.error(e.message) })} disabled={retry.isPending}>
                    {failed.length > 0 ? "Retry" : "Resume"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
