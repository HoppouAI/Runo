import { fastStudioSteps, flashLmModelInfo, flashLmModels, flashLmPrecisions, flashLoopDepths, flashReferenceHides, flashReferenceLengths, flashReferencePartInfo, flashReferenceParts,flashSamplerInfo, flashSamplers, type FlashLoopDepth, type FlashReferenceHide, type FlashReferenceSeconds, ModelMemory, Settings, decodeTiles, idleUnloads, type DecodeTile, type EngineMode, type IdleUnload } from "@runo/shared";
import { Loader2, Play, RotateCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useEngineStatus, useFlashStatus } from "@/features/engine/use-engine";
import { backendOptions } from "@/features/setup/choices";
import { useEngineAction } from "@/features/setup/use-setup";
import { EngineLog } from "./engine-log";
import { ResetButton } from "./reset-button";
import { TextSetting } from "./setting-input";
import { Chip, SettingsCard, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { stateDot, StatusCard } from "./status-card";
import { Yue2EngineCard } from "./yue2-engine-card";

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

const toTile = (v: string): DecodeTile => decodeTiles.find((t) => t === Number(v)) ?? 0;
const toIdle = (v: string): IdleUnload => idleUnloads.find((t) => t === Number(v)) ?? 0;

export function EngineTab({ settings, update, pending }: TabProps) {
  const engine = useEngineStatus();
  const flashStatus = useFlashStatus();
  const remote = settings.engineMode === "remote";
  const vramBudget = engine.data?.features?.vramBudget ?? true;
  const idleUnload = engine.data?.features?.idleUnload ?? true;
  const start = useEngineAction("start");
  const stop = useEngineAction("stop");
  const restart = useEngineAction("restart");

  const state = engine.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const loaded = (engine.data?.models.dit.length ?? 0) + (engine.data?.models.lm.length ?? 0);
  const loras = engine.data?.adapters.length ?? 0;

  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, decodeTile: d.decodeTile, modelMemory: d.modelMemory, idleUnload: d.idleUnload, autoStartEngine: d.autoStartEngine, engineMode: d.engineMode, fastStudio: d.fastStudio, ditBatch: d.ditBatch, yue2: { ...settings.yue2, kvQ8: d.yue2.kvQ8, batch: d.yue2.batch } });
    toast.success("Reset engine settings");
  };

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
    <div className="flex flex-col gap-8">
      <StatusCard dot={stateDot[state] ?? "bg-foreground-inactive"} title={(remote && remoteState[state]) || humanState[state] || state} message={engine.data?.message} actions={actions} chips={chips} />

      <SettingsSection title="Where songs render" body="Songs can render on this computer or on an ace-server somewhere else, like a second PC or a rented GPU. YuE2 always runs here.">
        <SettingsRow title="Engine" tag="Reconnects" body={remote ? "Runo sends the work to the server below and leaves the local engine off." : "The engine in the bin folder, started and stopped by Runo."}>
          <Select ariaLabel="Where the engine runs" value={settings.engineMode} onChange={(engineMode) => update({ engineMode })} options={modeOptions} />
        </SettingsRow>
        {remote && (
          <SettingsRow title="Server address" tag="Reconnects" body="Like http://192.168.1.20:8085. The server uses its own models and LoRAs, and anyone who knows the address can use it, so keep it private.">
            <TextSetting ariaLabel="Engine server address" maxLength={300} placeholder="http://192.168.1.20:8085" className="w-72 text-left font-mono text-xs" value={settings.engineUrl} onCommit={(engineUrl) => update({ engineUrl })} />
          </SettingsRow>
        )}
      </SettingsSection>

      <SettingsSection title="Performance" body={remote ? "The remote server has its own memory and decode settings, set them where you start it." : "How the engines use your graphics card."}>
        <SettingsRow title="Hardware" tag="Restarts engines" body="YuE2 uses Vulkan, or the CPU when CPU is picked.">
          <Select ariaLabel="Hardware backend" value={settings.backend} onChange={(v) => update({ backend: v })} options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))} />
        </SettingsRow>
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
          body={`Runs Studio and XL Studio at ${fastStudioSteps} steps instead of 50 for everyone on this server. Much faster, may sound rougher. A Diffusion steps override on the Generation tab still wins.`}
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

      <SettingsSection plain title="YuE2" body="The second song engine. It starts by itself on the first YuE2 song.">
        <Yue2EngineCard />
        <SettingsCard>
          <ToggleRow
            title="Run alongside ACE-Step"
            body={remote ? "Always on while songs render on another server, the two never share a card then." : "YuE2 songs get their own queue and both engines stay loaded, so a long YuE2 song never holds up ACE-Step songs. Needs room for both on the card, about 8 GB on top of ACE-Step. Off, they take turns and each one unloads the other."}
            label="Run YuE2 alongside ACE-Step"
            checked={settings.yue2.parallel || remote}
            disabled={remote}
            onChange={(parallel) => update({ yue2: { ...settings.yue2, parallel } })}
          />
          <ToggleRow
            title="Compose clips together"
            body="A YuE2 Create with more than one clip writes all of them at once, then renders them one after another. Two clips finish about 1.4 times faster. Those clips do not stream while they are made. Turn it off if YuE2 runs out of memory on multi clip creates."
            label="Compose YuE2 clips together"
            checked={settings.yue2.batch}
            onChange={(batch) => update({ yue2: { ...settings.yue2, batch } })}
          />
          <ToggleRow title="Compact memory" tag="Restarts YuE2" body="Halves the video memory the composing stage needs for long songs." label="Compact YuE2 memory" checked={settings.yue2.kvQ8} onChange={(kvQ8) => update({ yue2: { ...settings.yue2, kvQ8 } })} />
        </SettingsCard>
      </SettingsSection>

      {flashStatus.data && flashStatus.data.state !== "missing" && (
        <SettingsSection title="ACE Music Flash" body={`Its own engine, started by the first Flash song. ${flashStatus.data.state === "ready" ? `Running ${flashStatus.data.model === "stock" ? "" : `the ${flashLmModelInfo[flashStatus.data.model].label} `}on ${flashStatus.data.device || "the GPU"} with ${flashStatus.data.loops} loops${flashStatus.data.drafter ? " and the drafter" : ""}.` : "Stopped right now."}`}>
          <SettingsCard>
            <SettingsRow title="Language model" tag="Restarts Flash" body="Precision of the model that writes the plan, score and music. 16 bit is the release weights and needs about 12 GB with the rest of Flash, 8 bit about 10 GB, 4 bit about 9 GB and drifts a little.">
              <Select ariaLabel="Flash language model" value={settings.flash.bits} onChange={(bits) => update({ flash: { ...settings.flash, bits } })} options={flashLmPrecisions.map((p) => ({ value: p, label: `${p} bit`, description: (flashStatus.data?.installed.models[settings.flash.model] ?? flashStatus.data?.installed.lm ?? []).includes(p) ? undefined : "Not installed" }))} />
            </SettingsRow>
            <SettingsRow title="Fine-tune" tag="Restarts Flash" body="Which version of the language model writes the songs. Stock is the release. A fine-tune only changes what gets written, the renderer stays the same. Flash songs made with one say so in their details.">
              <Select ariaLabel="Flash fine-tune" value={settings.flash.model} onChange={(model) => update({ flash: { ...settings.flash, model } })} options={flashLmModels.map((m) => ({ value: m, label: flashLmModelInfo[m].label, description: (flashStatus.data?.installed.models[m] ?? []).length ? flashLmModelInfo[m].hint : "Not installed" }))} />
            </SettingsRow>
            <ToggleRow title="Language model tokenizer" body="Covers, Sound From Original, Audio Influence and Extend hear the source song through a copy of Flash's language model trained to read audio, with the song's style and lyrics in front of it. Off uses the separate audio tokenizer like before. Needs its two model files in the Flash models folder." label="Flash hears songs through its language model" checked={settings.flash.audiotok} disabled={!flashStatus.data.installed.audiotok} onChange={(audiotok) => update({ flash: { ...settings.flash, audiotok } })} />
            {flashLmModelInfo[settings.flash.model].trigger && <ToggleRow title="Trigger word" body={`This fine-tune was trained with "${flashLmModelInfo[settings.flash.model].trigger.trim()}" at the start of every style prompt. On adds it for every Flash song without showing it in the prompt. Off sends prompts as written, which still works and sounds different.`} label="Add the fine-tune's trigger word" checked={settings.flash.trigger} onChange={(trigger) => update({ flash: { ...settings.flash, trigger } })} />}
            <SettingsRow title="Loops" tag="Restarts Flash" body="How many times the model runs its middle layers for every token. 2 is the default it ships with. 3 scored best on SongBench and is about a quarter slower to compose, 1 is fastest and scored best on production quality.">
              <Select ariaLabel="Flash loops" value={String(settings.flash.loops)} onChange={(v) => update({ flash: { ...settings.flash, loops: Number(v) as FlashLoopDepth } })} options={flashLoopDepths.map((d) => ({ value: String(d), label: d === 2 ? "2, default" : String(d) }))} />
            </SettingsRow>
            <ToggleRow title="Drafter" tag="Restarts Flash" body="A small helper model that guesses the next few plan and score tokens, so those stages write about twice as fast. The music itself is the same with it off. Songs with Style Influence off the middle skip it." label="Use the Flash drafter" checked={settings.flash.drafter} disabled={!flashStatus.data.installed.drafter} onChange={(drafter) => update({ flash: { ...settings.flash, drafter } })} />
            <SettingsRow title="Sampler" body="The default render sampler for Flash songs, More Options can change it per song.">
              <Select ariaLabel="Flash sampler" value={settings.flash.sampler} onChange={(sampler) => update({ flash: { ...settings.flash, sampler } })} options={flashSamplers.map((v) => ({ value: v, label: flashSamplerInfo[v].label, description: flashSamplerInfo[v].hint }))} />
            </SettingsRow>
            <ToggleRow title="Write a score first" body="Flash writes a lead sheet before the music by default, the recipe it scored best with. Off goes straight to the music. More Options can change it per song." label="Flash writes a score first" checked={settings.flash.score} onChange={(score) => update({ flash: { ...settings.flash, score } })} />
            <ToggleRow title="Voice and sound from a song" body="Adds a Voice and sound from a song button to the Create page on Flash. Flash listens to about half a minute of the picked song and writes the new song on from it, so the singer and the sound carry over, then that part is cut off. Off hides the button for everyone. Needs the latent translator." label="Flash can borrow a voice and sound from a song" checked={settings.flash.voicePick} disabled={!flashStatus.data.installed.translator} onChange={(voicePick) => update({ flash: { ...settings.flash, voicePick } })} />
            <ToggleRow title="Audio Influence on covers" body="Flash covers hear the source recording next to its score, and the Audio Influence slider under More Options, Advanced sets how hard they lean on it. Off hides the slider for everyone and covers only follow the score, which also starts them a few seconds sooner." label="Flash covers hear the source" checked={settings.flash.audioInfluence} onChange={(audioInfluence) => update({ flash: { ...settings.flash, audioInfluence } })} />
            {settings.flash.audioInfluence && (
              <SettingsRow title="Reference length" body="How much of the source Audio Influence plays to Flash. Short clips give the sound without a whole performance to copy, the full song follows the original closest and takes the longest to prepare and compose.">
                <Select ariaLabel="Flash reference length" value={String(settings.flash.referenceSeconds)} onChange={(v) => update({ flash: { ...settings.flash, referenceSeconds: Number(v) as FlashReferenceSeconds } })} options={flashReferenceLengths.map((d) => ({ value: String(d), label: d === 0 ? "Full song" : d === 40 ? "40 seconds, default" : `${d} seconds` }))} />
              </SettingsRow>
            )}
            {settings.flash.audioInfluence && settings.flash.referenceSeconds === 0 && (
              <SettingsRow title="Hide the matching moment" body="With the full song as the reference, Flash can hear the exact moment it is writing. This keeps that stretch of the source out of earshot while the music is written, so the cover picks up the sound of the song without tracing it bar for bar. The number is how far each side of the moment is hidden.">
                <Select ariaLabel="Flash reference hide" value={String(settings.flash.referenceHide)} onChange={(v) => update({ flash: { ...settings.flash, referenceHide: Number(v) as FlashReferenceHide } })} options={flashReferenceHides.map((d) => ({ value: String(d), label: d === 0 ? "Off, default" : `${d} seconds` }))} />
              </SettingsRow>
            )}
            {settings.flash.audioInfluence && settings.flash.referenceSeconds !== 0 && (
              <SettingsRow title="Reference part" body="Which part of the source the clip is cut from. The first chorus and first verse come from the song's transcribed sections, and fall back to a quarter of the way in when it has none.">
                <Select ariaLabel="Flash reference part" value={settings.flash.referencePart} onChange={(referencePart) => update({ flash: { ...settings.flash, referencePart } })} options={flashReferenceParts.map((v) => ({ value: v, label: flashReferencePartInfo[v].label, description: flashReferencePartInfo[v].hint }))} />
              </SettingsRow>
            )}
            {settings.flash.audioInfluence && <ToggleRow title="Keep the vocals in the reference" body="Audio Influence plays Flash a clip of the source. Off takes the vocals out of the clip first, so Flash only picks up the instruments, groove and mix. On plays it the clip as it is, singer included, which carries more of the original performance into the cover and skips the vocal removal step." label="Flash reference keeps its vocals" checked={settings.flash.referenceVocals} onChange={(referenceVocals) => update({ flash: { ...settings.flash, referenceVocals } })} />}
          </SettingsCard>
        </SettingsSection>
      )}

      <EngineLog />

      <ResetButton title="Reset engine settings?" description={`This resets where songs render, the hardware, decode tile, model memory, idle unloading, auto start, ${fastStudioSteps} step Studio, rendering clips together, composing YuE2 clips together and YuE2 compact memory back to defaults.`} onReset={reset} disabled={pending} />
    </div>
  );
}
