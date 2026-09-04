import { useState } from "react";
import { useNavigate } from "react-router";
import type { Song } from "@opensuno/shared";
import { Download, FileAudio, FileText, ListEnd, ListPlus, ListMusic, Mic2, MoreHorizontal, Pencil, RotateCcw, Scissors, Sparkles, StepForward, Trash2, Wand2, WandSparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { songAudioUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useCreateStore } from "@/features/create/create-store";
import { AddToPlaylistDialog } from "@/features/library/add-to-playlist-dialog";
import { VoiceDialog } from "@/features/voices/voice-dialog";
import { EditDetailsDialog } from "./edit-details-dialog";
import { useSongAction } from "./use-songs";

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

export function SongMenu({ song, onRename }: { song: Song; onRename: () => void }) {
  const navigate = useNavigate();
  const action = useSongAction();
  const { playNext, enqueue } = usePlayer.getState();
  const prefill = useCreateStore((s) => s.prefill);
  const attachAudio = useCreateStore((s) => s.attachAudio);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const ready = song.status === "done";
  const trashed = !!song.deletedAt;
  const canRemix = ready && song.hasLatent;
  const remix = (mode: "cover" | "remaster" | "extend" | "replace") => () => {
    attachAudio(song, mode);
    void navigate("/create");
  };

  const items: MenuItemSpec[] = trashed
    ? [
        { label: "Restore", icon: <RotateCcw />, onClick: () => action.mutate({ id: song.id, action: "restore" }) },
        { label: "Delete forever", icon: <XCircle />, danger: true, onClick: () => action.mutate({ id: song.id, action: "delete" }) },
      ]
    : [
        { label: "Play next", icon: <ListEnd />, disabled: !ready, onClick: () => playNext(song) },
        { label: "Add to queue", icon: <ListPlus />, disabled: !ready, onClick: () => enqueue(song) },
        { label: "Add to playlist", icon: <ListMusic />, disabled: !ready, onClick: () => setPlaylistOpen(true) },
        { type: "separator" },
        {
          label: "Reuse prompt",
          icon: <Sparkles />,
          onClick: () => {
            prefill(song);
            void navigate("/create");
          },
        },
        { label: "Cover this song", icon: <Wand2 />, disabled: !canRemix, onClick: remix("cover") },
        { label: "Remaster", icon: <WandSparkles />, disabled: !canRemix, onClick: remix("remaster") },
        { label: "Extend", icon: <StepForward />, disabled: !canRemix, onClick: remix("extend") },
        { label: "Replace a section", icon: <Scissors />, disabled: !canRemix, onClick: remix("replace") },
        { label: "Make a voice", icon: <Mic2 />, disabled: !canRemix || song.instrumental, onClick: () => setVoiceOpen(true) },
        { type: "separator" },
        { label: "Rename", icon: <Pencil />, onClick: onRename },
        { label: "Edit details", icon: <FileText />, disabled: !ready, onClick: () => setDetailsOpen(true) },
        { label: "Download MP3", icon: <Download />, disabled: !ready, onClick: () => download(`${songAudioUrl(song.id)}?download`, `${song.title}.mp3`) },
        {
          label: "Download WAV",
          icon: <FileAudio />,
          disabled: !ready || !song.hasLatent,
          onClick: () => {
            toast.info("Decoding the WAV, the download starts when it is ready");
            download(`/media/songs/${song.id}.wav`, `${song.title}.wav`);
          },
        },
        { type: "separator" },
        {
          label: "Move to trash",
          icon: <Trash2 />,
          danger: true,
          onClick: () => {
            action.mutate({ id: song.id, action: "trash" });
            toast.info("Moved to trash");
          },
        },
      ];

  return (
    <>
      <Menu
        items={items}
        trigger={
          <Button variant="standard" size="icon" aria-label="More options">
            <MoreHorizontal size={16} strokeWidth={1.75} />
          </Button>
        }
      />
      <AddToPlaylistDialog open={playlistOpen} onOpenChange={setPlaylistOpen} songIds={[song.id]} />
      <EditDetailsDialog song={song} open={detailsOpen} onOpenChange={setDetailsOpen} />
      <VoiceDialog song={song} open={voiceOpen} onOpenChange={setVoiceOpen} />
    </>
  );
}
