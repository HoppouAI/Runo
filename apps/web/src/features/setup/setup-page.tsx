import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { aceTiers, ditQualities, lmQualities, modelQualities, resolveQuality, tierInfo, type GpuBackend, type LmSize, type ModelQuality, type ModelTier } from "@runo/shared";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, Cpu, HardDrive, Loader2, MemoryStick, MonitorSmartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { RunoLogoAnimated } from "@/app/logo";
import { useEngineStatus } from "@/features/engine/use-engine";
import { CardGrid, ModelCard } from "@/features/settings/model-card";
import { Chip, Segmented, SettingsNote, SettingsSection } from "@/features/settings/settings-section";
import { backendOptions, lmOptions } from "./choices";
import { DownloadList } from "./download-list";
import { bestVram, presets, recommendedPreset, recommendedQuality, skipSetupKey, type PresetId } from "./plans";
import { useCancelDownloads, useFinishSetup, useHardware, useRetryDownloads, useSettings, useSetupState, useStartPlan } from "./use-setup";

type Step = "welcome" | "hardware" | "models" | "download" | "ready";

const steps: { id: Step; label: string }[] = [
  { id: "welcome", label: "Welcome" },
  { id: "hardware", label: "Hardware" },
  { id: "models", label: "Models" },
  { id: "download", label: "Download" },
  { id: "ready", label: "Ready" },
];

const baseGb = 1.1;

function Stepper({ step }: { step: Step }) {
  const at = steps.findIndex((s) => s.id === step);
  return (
    <ol className="flex items-center gap-2">
      {steps.map((s, i) => (
        <li key={s.id} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors",
              i < at ? "bg-foreground-primary text-background-primary" : i === at ? "bg-background-button-primary text-foreground-button-primary ring-4 ring-foreground-primary/10" : "bg-background-glass-thick text-foreground-tertiary",
            )}
          >
            {i < at ? <Check size={12} strokeWidth={3} /> : i + 1}
          </span>
          <span className={cn("hidden text-xs font-medium whitespace-nowrap sm:inline", i <= at ? "text-foreground-primary" : "text-foreground-tertiary")}>{s.label}</span>
          {i < steps.length - 1 && <span className={cn("h-px flex-1 rounded-full", i < at ? "bg-foreground-primary/60" : "bg-border-primary")} />}
        </li>
      ))}
    </ol>
  );
}

function Fact({ icon, label, value, warn }: { icon: React.ReactNode; label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-background-glass-thin px-3.5 py-3">
      <span className={cn("mt-0.5 shrink-0 text-foreground-tertiary [&>svg]:size-4", warn && "text-accent-warning")}>{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[11px] text-foreground-tertiary">{label}</span>
        <span className="truncate text-sm font-medium text-foreground-primary">{value}</span>
      </span>
    </div>
  );
}

function Choice({ selected, onClick, title, body, tag, children }: { selected: boolean; onClick: () => void; title: string; body: string; tag?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:border-border-secondary hover:bg-background-glass-thick",
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-sm font-semibold text-foreground-primary">{title}</span>
          {tag}
        </span>
        <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors", selected ? "border-foreground-primary bg-foreground-primary text-background-primary" : "border-border-secondary")}>
          {selected && <Check size={12} strokeWidth={3} />}
        </span>
      </span>
      <span className="text-xs leading-5 text-foreground-tertiary">{body}</span>
      {children}
    </button>
  );
}

function Recommended() {
  return <span className="rounded-md bg-accent-success/15 px-1.5 py-0.5 text-[11px] font-medium text-accent-success">Recommended</span>;
}

export function SetupPage() {
  const navigate = useNavigate();
  const setup = useSetupState();
  const settings = useSettings();
  const hardware = useHardware();
  const engine = useEngineStatus();
  const startPlan = useStartPlan();
  const cancel = useCancelDownloads();
  const retry = useRetryDownloads();
  const finish = useFinishSetup();
  usePageTitle("Setup");

  const hw = hardware.data;
  const vram = bestVram(hw);
  const [step, setStep] = useState<Step>("welcome");
  const [backendPick, setBackend] = useState<GpuBackend | null>(null);
  const [presetPick, setPreset] = useState<PresetId | null>(null);
  const [tiersPick, setTiers] = useState<ModelTier[] | null>(null);
  const [lmPick, setLm] = useState<LmSize | null>(null);
  const [qualityPick, setQuality] = useState<ModelQuality | null>(null);

  const backend = backendPick ?? hw?.backend ?? "auto";
  const preset = presetPick ?? recommendedPreset(hw);
  const presetList = presets(vram);
  const chosen = presetList.find((p) => p.id === preset);
  const tiers = preset === "custom" ? (tiersPick ?? chosen?.tiers ?? ["fast"]) : (chosen?.tiers ?? ["fast"]);
  const lm = preset === "custom" ? (lmPick ?? "1.7B") : (chosen?.lm ?? "1.7B");
  const quality = qualityPick ?? recommendedQuality(hw);
  const lmQuality = resolveQuality(lmQualities[lm], quality);

  const installedQualities = setup.data?.installedQualities ?? {};
  const qualityOptions = setup.data?.qualityOptions;
  const already = (setup.data?.installedTiers ?? []).filter((t) => tierInfo[t].engine === "ace").length > 0;
  const downloads = setup.data?.downloads ?? [];
  const pending = downloads.filter((d) => d.state === "pending" || d.state === "downloading");
  const failed = downloads.filter((d) => d.state === "error");
  const skipped = downloads.filter((d) => d.state === "skipped");
  const allDone = downloads.length > 0 && pending.length === 0 && failed.length === 0 && skipped.length === 0;

  useEffect(() => {
    if (setup.data?.downloading && step !== "download") setStep("download");
  }, [setup.data?.downloading, step]);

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
  const sizeOf = (list: ModelTier[], size: LmSize) => list.reduce((n, t) => n + ditGb(t), 0) + lmGb(size) + (setup.data?.coreModelsInstalled ? 0 : baseGb);
  const totalGb = sizeOf(tiers, lm);
  const tooBig = !!hw && hw.freeDiskGb > 0 && totalGb + 1 > hw.freeDiskGb;
  const noEngine = !!hw && !hw.canDownloadEngine && !setup.data?.engineInstalled;

  const qualities = useMemo(() => {
    const available = new Set<ModelQuality>();
    for (const t of tiers) for (const o of qualityOptions?.dit[t] ?? []) available.add(o.quality);
    const list = modelQualities.filter((q) => available.has(q));
    return list.length ? list : [...modelQualities];
  }, [tiers, qualityOptions]);

  const begin = () =>
    startPlan.mutate({ backend, tiers, lm, modelQuality: quality, lmQuality }, { onSuccess: () => setStep("download"), onError: (e) => toast.error(e.message) });

  const skip = () => {
    sessionStorage.setItem(skipSetupKey, "1");
    void navigate("/create");
  };

  const toggleTier = (t: ModelTier) => {
    setTiers(tiers.includes(t) ? tiers.filter((x) => x !== t) : [...tiers, t]);
  };

  const engineState = engine.data?.state ?? "stopped";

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
                  : "Runo writes lyrics, plans a song and renders it, all on your own computer. Setup picks the right engine for your graphics card, downloads the models once and starts everything for you."}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { icon: <MonitorSmartphone />, title: "Check your hardware", body: "Runo looks at your graphics card and picks the fastest way to run." },
                { icon: <HardDrive />, title: "Download models", body: "A few GB, once. Downloads resume if they get interrupted." },
                { icon: <Sparkles />, title: "Make a song", body: "The engine starts on its own, your first song is a click away." },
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
              Songs render on another computer?{" "}
              <Link to="/settings/ace" onClick={() => sessionStorage.setItem(skipSetupKey, "1")} className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
                Connect to it in Settings
              </Link>{" "}
              instead.
            </p>
          </>
        )}

        {step === "hardware" && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Your hardware</h1>
              <p className="max-w-2xl text-sm text-foreground-tertiary">This is what Runo found. The engine runs fastest on a graphics card, so the matching option is picked for you.</p>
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
                The engine download is Windows only. On this system build ace-server from the acestep.cpp project and copy it with its ggml libraries into the acestep folder inside Runo's bin folder, then come back here for the models.
              </SettingsNote>
            )}
          </>
        )}

        {step === "models" && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground-primary">Choose your models</h1>
              <p className="max-w-2xl text-sm text-foreground-tertiary">
                {vram ? `Picked for a ${vram} GB card. ` : ""}You can add more any time on the ACE-Step page in Settings. YuE2 and ACE Music Flash are set up there too.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {presetList.map((p) => (
                <Choice key={p.id} selected={preset === p.id} onClick={() => setPreset(p.id)} title={p.label} body={p.body} tag={recommendedPreset(hw) === p.id ? <Recommended /> : undefined}>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    {p.tiers.map((t) => (
                      <Chip key={t}>{tierInfo[t].label}</Chip>
                    ))}
                    <Chip>{lmOptions.find((o) => o.value === p.lm)?.label}</Chip>
                    <span className="ml-auto text-[11px] tabular-nums text-foreground-tertiary">{sizeOf(p.tiers, p.lm) < 0.1 ? "Installed" : `${sizeOf(p.tiers, p.lm).toFixed(1)} GB`}</span>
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
                title="Custom" body="Pick exactly which sound models and which composer to download." />
            </div>

            {preset === "custom" && (
              <>
                <SettingsSection plain title="Sound models" body="Fast models render in 8 steps, Quality models in 50. Studio models can split stems and add parts.">
                  <CardGrid>
                    {aceTiers
                      .filter((t) => !tierInfo[t].merge)
                      .map((t) => {
                        const q = resolveQuality(ditQualities[t], quality);
                        const have = installedQualities[t] ?? [];
                        return <ModelCard key={t} title={tierInfo[t].label} blurb={tierInfo[t].blurb} meta={`${(qualityOptions?.dit[t]?.find((o) => o.quality === q)?.sizeGb ?? tierInfo[t].sizeGb).toFixed(1)} GB · ${tierInfo[t].steps} steps`} selected={tiers.includes(t)} installed={have.includes(q)} otherInstalled={have.filter((x) => x !== q)} onClick={() => toggleTier(t)} />;
                      })}
                  </CardGrid>
                </SettingsSection>
                <SettingsSection plain title="Composer" body="Writes lyrics, structures songs and plans the music. Bigger writes better and needs more video memory.">
                  <CardGrid>
                    {lmOptions.map((o) => {
                      const q = resolveQuality(lmQualities[o.value], lmQuality);
                      const have = installedQualities[o.value] ?? [];
                      return <ModelCard key={o.value} title={o.label} blurb={o.body} meta={`${(qualityOptions?.lm[o.value]?.find((x) => x.quality === q)?.sizeGb ?? o.sizeGb).toFixed(1)} GB`} selected={lm === o.value} installed={have.includes(q)} otherInstalled={have.filter((x) => x !== q)} onClick={() => setLm(o.value)} />;
                    })}
                  </CardGrid>
                </SettingsSection>
              </>
            )}

            <SettingsSection title="Quality" body="Smaller files use less video memory. Q8_0 sounds almost the same as the original BF16 weights.">
              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span className="text-sm text-foreground-secondary">{quality === recommendedQuality(hw) ? `${quality} fits your card` : `Recommended for your card: ${recommendedQuality(hw)}`}</span>
                <Segmented label="Model quality" value={quality} options={qualities} onChange={setQuality} />
              </div>
            </SettingsSection>

            {tooBig && <SettingsNote tone="warning">This needs about {totalGb.toFixed(1)} GB and the models folder only has {hw?.freeDiskGb} GB free. Pick fewer models, a smaller quality, or move the models folder on the Storage page in Settings.</SettingsNote>}
          </>
        )}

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
              <p className="max-w-2xl text-sm leading-6 text-foreground-secondary">Everything is downloaded. The engine starts now and loads the models on your first song, so that one takes a little longer.</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Fact icon={engineState === "ready" ? <Check /> : <Loader2 className="animate-spin" />} label="Engine" value={engineState === "ready" ? "Running" : engineState === "error" ? "Could not start" : engineState === "missing" ? "Not installed" : "Starting"} warn={engineState === "error" || engineState === "missing"} />
              <Fact icon={<Sparkles />} label="Sound models" value={(setup.data?.installedTiers ?? []).filter((t) => tierInfo[t].engine === "ace").map((t) => tierInfo[t].label).join(", ") || "None"} />
              <Fact icon={<Cpu />} label="Runs on" value={backendOptions.find((o) => o.value === (settings.data?.backend ?? backend))?.label ?? backend} />
            </div>
            {(engineState === "error" || engineState === "missing") && (
              <SettingsNote tone="warning">
                {engine.data?.message || "The engine did not start."} The ACE-Step page in Settings has the log and a restart button.
              </SettingsNote>
            )}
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
              {step === "models" && (
                <>
                  {tooBig && <AlertTriangle size={14} className="shrink-0 text-accent-warning" />}
                  <span className="truncate tabular-nums">{totalGb < 0.1 ? "Everything here is already installed" : `About ${totalGb.toFixed(1)} GB to download${hw?.freeDiskGb ? `, ${hw.freeDiskGb} GB free` : ""}`}</span>
                </>
              )}
              {step === "download" && failed.length > 0 && <span>{failed.length === 1 ? "1 file failed" : `${failed.length} files failed`}</span>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {(step === "hardware" || step === "models") && (
                <Button variant="tertiary" onClick={() => setStep(step === "models" ? "hardware" : "welcome")} className="gap-1.5">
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
                <Button variant="aura" disabled={tiers.length === 0 || startPlan.isPending} onClick={begin} className="gap-1.5">
                  {startPlan.isPending && <Loader2 size={16} className="animate-spin" />}
                  {totalGb < 0.1 ? "Finish setup" : "Download and install"}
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
