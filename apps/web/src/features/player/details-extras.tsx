import { Link, useNavigate } from "react-router";
import { Pause, Play } from "lucide-react";
import { autoMelody, coverLabel, coverRanges, coverV2AutoRetention, coverV2BlendPercent, coverV2Retention, coverV3Influence, flashLmModelInfo, flashReferenceInfluence, flashSamplerFor, flashSamplerInfo, loraDisplayName, mashupSongIds, melodyToPercent, tierInfo, yue2CotInfo, type FlashLmModel, type Song, type Yue2Cot } from "@runo/shared";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useSong } from "@/features/songs/use-songs";
import { SongMenu } from "@/features/songs/song-menu";
import { usePlayer } from "./player-store";

type Knob = { label: string; value: string; songId?: string; dial?: boolean };

const sourceLabel: Partial<Record<Song["kind"], string>> = {
  cover: "Cover of",
  remaster: "Remaster of",
  extend: "Extended from",
  replace: "Edited from",
  edit: "Edited from",
  stem: "Stem of",
  layer: "Layered on",
};

function pct(v: number) {
  return `${Math.round(Math.min(100, Math.max(0, v * 100)))}%`;
}

export function songKnobs(song: Song): Knob[] {
  const knobs: Knob[] = [];
  let request: Record<string, unknown> = {};
  try {
    request = JSON.parse(song.requestJson) as Record<string, unknown>;
  } catch {
    request = {};
  }
  const num = (key: string) => (typeof request[key] === "number" ? (request[key] as number) : null);
  if (song.modelTier === "yue2") return yue2Knobs(song, request, num);
  if (song.modelTier === "flash") return flashKnobs(song, request);
  const temp = num("lm_temperature");
  const cfg = num("lm_cfg_scale");
  const cover = num("audio_cover_strength");
  if (temp !== null && Math.abs(temp - 0.85) > 0.001) knobs.push({ label: "Weirdness", value: pct((temp - 0.5) / 0.7), dial: true });
  if (cfg !== null && Math.abs(cfg - 2.5) > 0.001) knobs.push({ label: "Style Influence", value: pct((cfg - 1) / 3), dial: true });
  const coverV2 = request.flow_edit === true;
  if (coverV2) knobs.push({ label: "Mode", value: "Cover V2" });
  if (request.task_type === "remake") knobs.push({ label: "Mode", value: "Cover V3" }, { label: "New Song Goes", value: request.remake_before === true ? "Before" : "After" });
  if (request.task_type === "remake" && cover !== null && cover < 1) knobs.push({ label: "Audio Influence", value: `${coverV3Influence(cover)}%`, dial: true });
  const keep = num("flow_edit_n_min");
  if (coverV2 && keep !== null) {
    const retention = coverV2Retention(keep);
    if (retention !== coverV2AutoRetention) knobs.push({ label: "Source Retention", value: `${retention}%`, dial: true });
  }
  const guidance = num("guidance_scale");
  const turboSong = song.kind === "song" && !!song.modelTier && tierInfo[song.modelTier]?.turbo;
  if ((coverV2 || turboSong) && guidance !== null && guidance > 1) knobs.push({ label: "Guidance", value: String(guidance) });
  const boost = num("style_boost");
  if (coverV2 && boost !== null && boost > 1) knobs.push({ label: "Style Boost", value: String(boost) });
  const blend = num("flow_edit_restart");
  if (coverV2 && blend !== null && blend > 0) knobs.push({ label: "Cover Blend", value: `${coverV2BlendPercent(blend, num("flow_edit_restart_repeats") ?? 1)}%` });
  const classic = song.kind === "cover" && !coverV2 && request.task_type !== "remake";
  if (classic && cover !== null) knobs.push({ label: "Audio Influence", value: pct((cover - coverRanges.context.min) / coverRanges.context.span), dial: true });
  if (classic) knobs.push(...coverKnobs(request, num, cover));
  if (request.solver === "midpoint") knobs.push({ label: "Solver", value: "Midpoint" });
  if (request.max_mode === true) knobs.push({ label: "Max Mode", value: "On" });
  const adapter = typeof request.adapter === "string" ? request.adapter : "";
  const flashLora = typeof request.lora === "string" ? request.lora : "";
  if (adapter) knobs.push({ label: "LoRA", value: `${loraDisplayName(adapter)} at ${Math.round((num("adapter_scale") ?? 1) * 100)}%` });
  else if (flashLora) knobs.push({ label: "LoRA", value: `${loraDisplayName(flashLora)} at ${Math.round((num("lora_scale") ?? 1) * 100)}%` });
  const reference = typeof request.reference_song_id === "string" ? request.reference_song_id : "";
  if (reference) knobs.push({ label: "Sounds like", value: reference === song.parentId ? "the source song" : "", songId: reference });
  if (song.seed >= 0) knobs.push({ label: "Seed", value: String(song.seed) });
  return knobs;
}

function coverKnobs(request: Record<string, unknown>, num: (key: string) => number | null, cover: number | null): Knob[] {
  const knobs: Knob[] = [];
  const noise = num("cover_noise_strength");
  if (noise !== null && cover !== null) {
    const influence = Math.min(100, Math.max(0, ((cover - coverRanges.context.min) / coverRanges.context.span) * 100));
    if (Math.abs(noise - autoMelody(influence)) > 0.005) knobs.push({ label: "Source Retention", value: `${melodyToPercent(noise)}%`, dial: true });
  }
  if (request.task_type === "cover-nofsq") knobs.push({ label: "Fine Detail", value: "on" });
  const pitch = num("pitch_shift");
  if (pitch) knobs.push({ label: "Key", value: `${pitch > 0 ? "+" : ""}${pitch} semitones` });
  const tempo = num("tempo_scale");
  if (tempo) knobs.push({ label: "Tempo", value: `${Math.round(tempo * 100)}%`, dial: true });
  return knobs;
}

function yue2Knobs(song: Song, request: Record<string, unknown>, num: (key: string) => number | null): Knob[] {
  const knobs: Knob[] = [];
  const sampling = request.semantic_sampling as { temperature?: unknown } | undefined;
  const temp = typeof sampling?.temperature === "number" ? sampling.temperature : null;
  const cfg = num("cfg_scale");
  const cot = typeof request.cot === "string" && request.cot in yue2CotInfo ? yue2CotInfo[request.cot as Yue2Cot].label : "";
  if (temp !== null) knobs.push({ label: "Weirdness", value: pct((temp - 0.85) / 0.3), dial: true });
  const lyricsCfg = num("cfg_lyrics");
  if (lyricsCfg !== null && cfg !== null) {
    knobs.push({ label: "Music guidance", value: cfg.toFixed(2) });
    knobs.push({ label: "Lyrics guidance", value: lyricsCfg.toFixed(2) });
  } else if (cfg !== null && cfg > 1) knobs.push({ label: "Style Influence", value: pct(0.5 + (cfg - 1) / 0.6), dial: true });
  const influence = num("blend") ?? num("steer_target");
  if (song.kind === "cover" && influence !== null && influence > 0) knobs.push({ label: "Audio Influence", value: pct(influence), dial: true });
  if (cot) knobs.push({ label: "Planning", value: cot });
  const steps = num("ode_steps");
  if (steps) knobs.push({ label: "Render steps", value: String(steps) });
  if (request.solver === "er_sde") knobs.push({ label: "Solver", value: "ER-SDE" });
  if (song.seed >= 0) knobs.push({ label: "Seed", value: String(song.seed) });
  return knobs;
}

function flashKnobs(song: Song, request: Record<string, unknown>): Knob[] {
  const knobs: Knob[] = [];
  const sampling = request.sampling as { music?: { temperature?: unknown } } | undefined;
  const temp = typeof sampling?.music?.temperature === "number" ? sampling.music.temperature : null;
  if (temp !== null) knobs.push({ label: "Weirdness", value: pct((temp - 0.85) / 0.3), dial: true });
  const guidance = typeof request.guidance === "number" ? request.guidance : null;
  if (guidance !== null) knobs.push({ label: "Style Influence", value: pct(guidance > 1 ? 0.5 + (guidance - 1) / 3 : guidance - 0.5), dial: true });
  const heard = typeof request.reference_guidance === "number" ? request.reference_guidance : null;
  if (heard !== null) knobs.push({ label: "Audio Influence", value: pct(flashReferenceInfluence(heard)), dial: true });
  const origin = request.score_origin;
  const cover = song.kind === "cover";
  const score = origin === "transcribed" ? "Transcribed from the source" : origin === "source" ? "The source's own score" : origin === "supplied" ? "Your score" : origin === "none" ? (cover ? "None, heard the whole original" : "None, straight to music") : "Written by Flash";
  knobs.push({ label: "Score", value: score });
  if (cover) {
    const useScore = typeof request.use_score === "boolean" ? request.use_score : origin !== "none";
    knobs.push({ label: "Use Score", value: useScore ? "on" : "off" });
    const memory = typeof request.sound_memory === "number" ? request.sound_memory : null;
    const lead = typeof request.sound_seconds === "number" ? request.sound_seconds : null;
    if (memory !== null) knobs.push({ label: "Sound From Original", value: pct(memory / 2), dial: true });
    else if (lead !== null) knobs.push({ label: "Sound From Original", value: lead >= 25 ? "Strong" : lead > 0 ? "Light" : "off" });
    if (request.melody_only === true) knobs.push({ label: "Melody Only", value: "on" });
    if (request.score_rewrite === true) knobs.push({ label: "Rewrite Style", value: "on" });
    if (typeof request.init_noise === "number") knobs.push({ label: "Start From Recording", value: pct((1 - request.init_noise) / 0.45), dial: true });
  }
  if (request.free_meta === true) {
    const moved = Array.isArray(request.fit_changed) ? request.fit_changed.filter((c): c is string => typeof c === "string") : [];
    const names: Record<string, string> = { tempo: "tempo", key: "key", meter: "time signature" };
    knobs.push({ label: "Tempo and Key", value: moved.length ? `Flash picked a new ${moved.map((c) => names[c] ?? c).join(", ")}` : "Flash picked, kept the original" });
  }
  const sampler = flashSamplerFor(request.sampler, request.steps);
  if (sampler) knobs.push({ label: "Sampler", value: flashSamplerInfo[sampler].label });
  if (typeof request.lm_model === "string" && request.lm_model !== "stock" && request.lm_model in flashLmModelInfo) knobs.push({ label: "Language model", value: flashLmModelInfo[request.lm_model as FlashLmModel].label });
  if (request.stream === false) knobs.push({ label: "Streaming", value: "off" });
  if (song.seed >= 0) knobs.push({ label: "Seed", value: String(song.seed) });
  return knobs;
}

function SongTitle({ id, fallback }: { id: string; fallback: string }) {
  const detail = useSong(id);
  const title = detail.data?.song.title;
  if (fallback) return <span className="min-w-0 break-words text-foreground-tertiary">{fallback}</span>;
  if (!title) return <span className="text-foreground-tertiary">{detail.isError ? "a deleted song" : ""}</span>;
  return (
    <Link to={`/song/${id}`} className="min-w-0 truncate text-foreground-tertiary hover:underline">
      {title}
    </Link>
  );
}

function KnobRow({ knob }: { knob: Knob }) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5 text-xs leading-4">
      <span className="font-medium text-foreground-primary">{knob.label}</span>
      {knob.songId ? <SongTitle id={knob.songId} fallback={knob.value} /> : <span className="text-foreground-tertiary tabular-nums">{knob.value}</span>}
    </div>
  );
}

export function KnobRows({ knobs }: { knobs: Knob[] }) {
  if (knobs.length === 0) return null;
  const groups = [knobs.filter((k) => k.dial), knobs.filter((k) => !k.dial)].filter((g) => g.length > 0);
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-border-primary pt-3">
      {groups.map((group, i) => (
        <div key={i} className="flex flex-col gap-1">
          {group.map((k) => (
            <KnobRow key={k.label} knob={k} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SourceCard({ song }: { song: Song }) {
  const mashup = mashupSongIds(song);
  const ids = mashup.length ? mashup : song.parentId ? [song.parentId] : [];
  const first = useSong(ids[0] ?? null).data?.song;
  if (!first) return null;
  const cover = coverLabel(song);
  const label = cover ? `${cover} of` : (sourceLabel[song.kind] ?? "Based on");

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-background-fog-thin p-4">
      <div className="-mb-1 text-xs leading-4 text-foreground-tertiary">{label}</div>
      {ids.map((id) => (
        <SourceRow key={id} id={id} />
      ))}
    </div>
  );
}

function SourceRow({ id }: { id: string }) {
  const navigate = useNavigate();
  const parent = useSong(id).data?.song ?? null;
  const current = usePlayer((s) => (parent ? s.queue[s.index]?.id === parent.id : false));
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  if (!parent) return null;
  const active = current && playing;
  const onPlay = () => {
    if (current) toggle();
    else play(parent);
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onPlay}
        aria-label={active ? `Pause ${parent.title}` : `Play ${parent.title}`}
        disabled={parent.status !== "done"}
        className="group/art relative size-10 shrink-0 overflow-hidden rounded-lg disabled:opacity-50"
      >
        <img src={songArtUrl(parent.artSeed)} alt="" className="size-full object-cover" />
        <span className={cn("absolute inset-0 flex items-center justify-center bg-background-primary/50 text-foreground-primary transition-opacity", active ? "opacity-100" : "opacity-0 group-hover/art:opacity-100")}>
          {active ? <Pause size={16} strokeWidth={2} fill="currentColor" /> : <Play size={16} strokeWidth={2} fill="currentColor" />}
        </span>
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs leading-4">
        <Link to={`/song/${parent.id}`} className="truncate font-medium text-foreground-primary hover:underline">
          {parent.title}
        </Link>
        <span className="truncate text-foreground-tertiary">
          {formatDuration(parent.duration)}
          {parent.kind === "upload" ? ", Upload" : ""}
        </span>
      </div>
      <div className="-mr-2 shrink-0">
        <SongMenu song={parent} onRename={() => void navigate(`/song/${parent.id}`)} />
      </div>
    </div>
  );
}
