import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, MoreHorizontal, Pause, Pencil, Play, Trash2 } from "lucide-react";
import type { Voice } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { songKeys, type SongDetail } from "@/features/songs/use-songs";
import { VoiceDialog } from "./voice-dialog";
import { useVoiceMutations } from "./use-voices";

type Props = { voice: Voice; selected?: boolean; onSelect?: (voice: Voice) => void };

export function VoiceCard({ voice, selected, onSelect }: Props) {
  const client = useQueryClient();
  const { patch, remove } = useVoiceMutations();
  const [edit, setEdit] = useState(false);
  const current = usePlayer((s) => !!voice.sourceSongId && s.queue[s.index]?.id === voice.sourceSongId);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const active = current && playing;

  const preview = async () => {
    if (!voice.sourceSongId) return;
    if (current) return toggle();
    const detail = await client.fetchQuery({ queryKey: songKeys.detail(voice.sourceSongId), queryFn: () => api.get<SongDetail>(`/songs/${voice.sourceSongId}`) }).catch(() => null);
    if (!detail || detail.song.status !== "done") return toast.error("The song this voice came from is gone");
    play(detail.song);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Use voice ${voice.name}`}
      onClick={() => onSelect?.(voice)}
      onKeyDown={(e) => e.key === "Enter" && onSelect?.(voice)}
      className={cn("group relative flex cursor-pointer flex-col gap-2 rounded-2xl p-2 transition-colors duration-200 outline-none hover:bg-background-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/60", selected && "bg-background-tertiary")}
    >
      <div className="relative aspect-square w-full">
        <div className="voice-mask absolute top-1/2 left-1/2 size-[95%] -translate-x-1/2 -translate-y-1/2 overflow-hidden">
          <img src={songArtUrl(voice.artSeed)} alt="" className="size-full object-cover" />
          <div className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity duration-200", active ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
            {voice.sourceSongId && (
              <Button
                variant="tertiary"
                size="icon"
                aria-label={active ? "Pause preview" : "Preview voice"}
                onClick={(e) => {
                  e.stopPropagation();
                  void preview();
                }}
                className="text-white hover:bg-white/15"
              >
                {active ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
              </Button>
            )}
          </div>
        </div>
        <div className="absolute top-1 right-1 z-10" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <Menu
            items={[
              { label: voice.favorite ? "Remove from favorites" : "Add to favorites", icon: <Heart />, onClick: () => patch.mutate({ id: voice.id, favorite: !voice.favorite }) },
              { label: "Edit voice", icon: <Pencil />, onClick: () => setEdit(true) },
              { type: "separator" },
              {
                label: "Delete voice",
                icon: <Trash2 />,
                danger: true,
                onClick: () =>
                  remove.mutate(voice.id, {
                    onSuccess: () => toast.success("Voice deleted, songs made with it stay"),
                    onError: (err) => toast.error(err.message),
                  }),
              },
            ]}
            trigger={
              <Button variant="standard" size="icon-xs" aria-label="Voice options" className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100">
                <MoreHorizontal size={14} strokeWidth={1.75} />
              </Button>
            }
          />
        </div>
      </div>
      <div className="flex flex-col gap-0.5 px-1">
        <div className="flex w-full items-center gap-1.5">
          <span className={cn("truncate text-sm font-medium", selected ? "text-accent-brand" : "text-foreground-primary")}>{voice.name}</span>
          {voice.favorite && <Heart size={12} strokeWidth={0} fill="currentColor" className="shrink-0 text-accent-brand" />}
        </div>
        <div className="w-full truncate text-xs text-foreground-secondary">{voice.description || (voice.sourceTitle ? `From ${voice.sourceTitle}` : "Source song deleted")}</div>
      </div>
      <VoiceDialog open={edit} onOpenChange={setEdit} voice={voice} />
    </div>
  );
}
