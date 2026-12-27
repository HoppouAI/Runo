import { useState } from "react";
import { loraDisplayName, type Song } from "@runo/shared";
import { cn } from "@/lib/cn";
import { formatDuration, styleChips } from "@/lib/format";
import { ditLoraFromSong, loraFromSong } from "@/features/create/create-store";

export const tierLabel: Record<string, string> = { fast: "Fast", quality: "Quality", "xl-fast": "XL Fast", "hoppouai-fast": "HoppouAI Fast V1", hoppouai: "HoppouAI V1", "hoppouai-v2": "HoppouAI V2", "xl-blend": "XL Blend", "xl-quality": "XL Quality", studio: "Studio", "xl-studio": "XL Studio", "turbo-studio": "Turbo Studio", yue2: "YuE2" };

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function SongMeta({ song, detailed = false }: { song: Song; detailed?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  if (!detailed) {
    const long = song.caption.length > 160;
    return (
      <div className="flex flex-col gap-2">
        <p className={cn("text-xs leading-4 text-foreground-secondary", !expanded && "line-clamp-2")}>{styleChips(song.caption, 40).join(", ") || "No style yet"}</p>
        {long && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="self-start text-xs text-foreground-tertiary underline-offset-2 hover:underline">
            {expanded ? "Show less" : "+ Show full styles"}
          </button>
        )}
        <p className="text-sm text-foreground-secondary">
          {formatDate(song.createdAt)}
          {song.modelTier && <span className="ml-2 rounded-[0.5em] bg-background-fog-thin px-1 font-mono text-[10px] uppercase ring-1 ring-current/40 ring-inset">{tierLabel[song.modelTier] ?? song.modelTier}</span>}
        </p>
      </div>
    );
  }
  const lora = loraFromSong(song);
  const ditLora = ditLoraFromSong(song);
  const rows: [string, string][] = [
    ["Style", song.caption || ""],
    ["Duration", formatDuration(song.duration)],
    ["Model", song.modelName || (song.modelTier ? (tierLabel[song.modelTier] ?? song.modelTier) : "")],
    ["LoRA", lora ? `${loraDisplayName(lora.id)} at ${lora.scale}%` : ""],
    ["DiT LoRA", ditLora ? `${loraDisplayName(ditLora.id)} at ${ditLora.scale}%` : ""],
    ["Tempo", song.bpm ? `${song.bpm} bpm` : ""],
    ["Key", song.keyscale],
    ["Time signature", song.timesignature],
    ["Language", song.vocalLanguage],
    ["Seed", song.seed >= 0 ? String(song.seed) : ""],
    ["Plays", String(song.playCount)],
    ["Created", formatDate(song.createdAt)],
  ];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-lg bg-background-primary p-4 text-sm">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-foreground-tertiary">{label}</dt>
            <dd className="wrap-break-word">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
