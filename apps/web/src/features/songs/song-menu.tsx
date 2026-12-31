import { useState, type ReactNode } from "react";
import { navigate } from "@/lib/navigate";
import { canRemove, latentReady, removeInfo, removeKinds, songHasCodes, type Song, type SongSummary, type StudioProjectSummary } from "@runo/shared";
import { AudioLines, AudioWaveform, Blend, Captions, Clock, Combine, Crop, Download, Eraser, FileArchive, FileAudio, FileAudio2, FileText, FolderInput, FolderOpen, Forward, Gauge, Layers, Link, ListEnd, ListPlus, Mic2, MicVocal, MoreHorizontal, NotebookPen, Pencil, Piano, Plus, RefreshCw, Rewind, RotateCcw, Scissors, Settings2, SlidersHorizontal, Sparkles, StepBack, StepForward, TextCursorInput, Trash2, TrendingDown, TrendingUp, Volume2, Wand2, WandSparkles, Waves, XCircle } from "lucide-react";
import type { EditKind } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { ContextMenuPopup, Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { songAudioUrl } from "@/lib/format";
import { useIsMobile } from "@/lib/use-mobile";
import { usePlayer } from "@/features/player/player-store";
import { useSees } from "@/features/auth/use-parts";
import { AddToPlaylistDialog } from "@/features/library/add-to-playlist-dialog";
import { useBulkSongs } from "@/features/library/use-playlists";
import { CreateVoiceDialog } from "@/features/voices/create-voice-dialog";
import { GetStemsDialog } from "@/features/stems/get-stems-dialog";
import { AddStemDialog } from "@/features/stems/add-stem-dialog";
import { AddInstrumentalDialog } from "@/features/stems/add-instrumental-dialog";
import { removesWith } from "@/features/stems/split-picker";
import { AudioEditDialog, useSongEdit } from "@/features/edits/audio-edit-dialog";
import { CropDialog } from "@/features/edits/crop-dialog";
import { MasterDialog } from "@/features/edits/master-dialog";
import { EditDetailsDialog } from "./edit-details-dialog";
import { loadSong, useSeparate, useSongAction, useWorkspaces } from "./use-songs";
import { guardedAttach, guardedPrefill } from "@/features/create/overwrite-guard";
import { useEngineStatus, useFlashStatus } from "@/features/engine/use-engine";
import { ShareDialog, copyText } from "@/features/share/share-dialog";
import { downloadSongs } from "@/features/downloads/archive-tray";
import { useSelection } from "./selection-store";
import { useVoiceStore } from "@/features/voice-models/voice-store";
import { canSyncLyrics, useLyricsDownload } from "@/features/song/synced-lyrics";
import { useSaveShare, useShareUrl } from "@/features/share/use-share";
import { noteFrom } from "@/features/notes/note-text";
import { createNote } from "@/features/notes/use-notes";
import { useProjects } from "@/features/studio/project-list";
import { songToStudio, studioItems } from "./to-studio";

const only = (when: boolean, ...items: MenuItemSpec[]) => (when ? items : []);

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

export function useSongMenu(song: SongSummary | Song, onRename: () => void): { items: MenuItemSpec[]; dialogs: ReactNode } {
  const action = useSongAction();
  const bulk = useBulkSongs();
  const workspaces = useWorkspaces();
  const { playNext, enqueue } = usePlayer.getState();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [stemsOpen, setStemsOpen] = useState(false);
  const [addStemOpen, setAddStemOpen] = useState(false);
  const [instrumentalOpen, setInstrumentalOpen] = useState(false);
  const [editKind, setEditKind] = useState<Exclude<EditKind, "reverse" | "crop" | "normalize"> | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [masterOpen, setMasterOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const ensureShare = useSaveShare(song.id);
  const shareUrl = useShareUrl();
  const songEdit = useSongEdit();
  const lyricsDownload = useLyricsDownload();
  const mobile = useIsMobile();
  const sees = useSees();
  const ready = song.status === "done";
  const trashed = !!song.deletedAt;
  const canRemix = ready && latentReady(song);
  const engine = useEngineStatus().data;
  const separate = useSeparate();
  const features = engine?.features;
  const removes = removesWith(engine);
  const hissy = !!useFlashStatus().data?.installed.hissy;
  const flowEdit = features?.flowEdit ?? false;
  const remake = features?.remake ?? false;
  const lmRemix = features?.lmRemix ?? false;
  const withFull = (run: (full: Song) => void) => () =>
    void loadSong(song).then(run, (err: Error) => toast.error(err.message));
  const remix = (mode: "cover" | "cover-v2" | "cover-v3" | "remix" | "sample" | "rerender" | "mashup" | "remaster" | "extend" | "prepend" | "join" | "replace") =>
    withFull((full) => {
      guardedAttach(full, mode);
      void navigate("/create");
    });

  const copyShare = (atCurrent: boolean) => () => {
    const p = usePlayer.getState();
    const at = atCurrent && p.queue[p.index]?.id === song.id ? p.position : undefined;
    ensureShare.mutate(
      {},
      {
        onSuccess: (share) => void copyText(shareUrl(share.token, at)).then(() => toast.success("Link copied"), (err: Error) => toast.error(err.message)),
        onError: (err) => toast.error(err.message),
      },
    );
  };
  const playingThis = usePlayer((p) => p.queue[p.index]?.id === song.id && p.position >= 1);

  const otherWorkspaces = (workspaces.data ?? []).filter((w) => !w.archived && w.id !== song.workspaceId);
  const moveItems: MenuItemSpec[] = otherWorkspaces.length
    ? otherWorkspaces.map((w) => ({
        label: w.name,
        onClick: () => {
          bulk.mutate({ ids: [song.id], action: "move", workspaceId: w.id }, { onSuccess: () => toast.success(`Moved to ${w.name}`), onError: (err) => toast.error(err.message) });
        },
      }))
    : [{ label: "No other workspaces", disabled: true, onClick: () => undefined }];

  const making = sees("create") || sees("library");
  const items: MenuItemSpec[] = trashed
    ? [
        { label: "Restore", icon: <RotateCcw />, onClick: () => action.mutate({ id: song.id, action: "restore" }) },
        { label: "Delete forever", icon: <XCircle />, danger: true, onClick: () => action.mutate({ id: song.id, action: "delete" }) },
      ]
    : [
        ...only(sees("create"), {
          type: "submenu",
          label: "Remix",
          icon: <WandSparkles />,
          items: [
            { label: "Cover", icon: <Wand2 />, disabled: !canRemix, onClick: remix("cover") },
            { label: "Cover V2", icon: <Wand2 />, disabled: !canRemix || !flowEdit, onClick: remix("cover-v2") },
            { label: "Cover V3", icon: <Wand2 />, disabled: !canRemix || !remake, onClick: remix("cover-v3") },
            { label: "Composer Remix", icon: <Wand2 />, disabled: !ready || (!canRemix && !songHasCodes(song)) || !lmRemix, onClick: remix("remix") },
            { label: "Sample this song", icon: <AudioWaveform />, disabled: !canRemix, onClick: remix("sample") },
            { label: "New Render", icon: <RefreshCw />, disabled: !ready || (!canRemix && !songHasCodes(song)), onClick: remix("rerender") },
            { label: "Mashup", icon: <Blend />, disabled: !canRemix, onClick: remix("mashup") },
            {
              label: "Reuse Prompt",
              icon: <Sparkles />,
              onClick: withFull((full) => {
                guardedPrefill(full);
                void navigate("/create");
              }),
            },
            ...(song.kind === "voice" && sees("voice")
              ? [
                  {
                    label: "Reuse Voice Settings",
                    icon: <RefreshCw />,
                    onClick: withFull((full) => {
                      useVoiceStore.getState().redo(full);
                      void navigate("/voice");
                    }),
                  },
                ]
              : []),
            { label: "Voice", icon: <Mic2 />, disabled: !canRemix || song.instrumental, onClick: () => setVoiceOpen(true) },
          ],
        }),
        ...only(making, {
          type: "submenu",
          label: "Edit",
          icon: <Pencil />,
          disabled: !canRemix,
          items: [
            ...only(
              sees("create"),
              { label: "Extend", icon: <StepForward />, onClick: remix("extend") },
              { label: "Add Intro", icon: <StepBack />, onClick: remix("prepend") },
              { label: "Join With a Song", icon: <Combine />, onClick: remix("join") },
              { label: "Replace Section", icon: <Scissors />, onClick: remix("replace") },
              { label: "Remaster", icon: <AudioLines />, onClick: remix("remaster") },
              { type: "separator" },
            ),
            { label: "Crop", icon: <Crop />, onClick: () => setCropOpen(true) },
            {
              label: "Reverse",
              icon: <Rewind />,
              onClick: () => songEdit.mutate({ songId: song.id, kind: "reverse" }, { onSuccess: (r) => toast.success(`Making ${r.song.title}`), onError: (err) => toast.error(err.message) }),
            },
            { label: "Adjust Speed", icon: <Gauge />, onClick: () => setEditKind("speed") },
            { label: "Fade In", icon: <TrendingUp />, onClick: () => setEditKind("fade-in") },
            { label: "Fade Out", icon: <TrendingDown />, onClick: () => setEditKind("fade-out") },
            {
              label: "Normalize Volume",
              icon: <Volume2 />,
              onClick: () => songEdit.mutate({ songId: song.id, kind: "normalize" }, { onSuccess: (r) => toast.success(`Making ${r.song.title}`), onError: (err) => toast.error(err.message) }),
            },
            ...only(sees("voice"), {
              label: "Convert Voice",
              icon: <MicVocal />,
              disabled: song.instrumental && song.kind !== "upload",
              onClick: withFull((full) => {
                useVoiceStore.getState().attach(full);
                void navigate("/voice");
              }),
            }),
            { label: "Master", icon: <SlidersHorizontal />, onClick: () => setMasterOpen(true) },
            ...(hissy ? [{ label: "Remove Hiss", icon: <Eraser />, onClick: () => setEditKind("dehiss") }] : []),
            { type: "separator" },
            ...(song.kind === "stem"
              ? [
                  {
                    type: "submenu" as const,
                    label: "Remove Reverb and Echo",
                    icon: <Waves />,
                    disabled: !removeKinds.some((kind) => canRemove(song, kind) && removes[kind]),
                    items: removeKinds.map((kind) => ({
                      label: removeInfo[kind].label,
                      disabled: !canRemove(song, kind) || !removes[kind],
                      onClick: () => separate.mutate({ id: song.id, body: { mode: "dereverb", remove: kind } }, { onSuccess: () => toast.success(`${removeInfo[kind].busy}: ${song.title}`), onError: (err) => toast.error(err.message) }),
                    })),
                  },
                ]
              : [{ label: "Extract Stems", icon: <Layers />, onClick: () => setStemsOpen(true) }]),
            ...only(
              sees("create"),
              { label: "Add Stem", icon: <ListPlus />, onClick: () => setAddStemOpen(true) },
              { label: "Add Instrumental", icon: <Piano />, disabled: song.instrumental, onClick: () => setInstrumentalOpen(true) },
            ),
          ],
        }),
        ...only(!mobile && sees("studio"), { label: "Open in Studio", icon: <AudioLines />, disabled: !ready, onClick: () => songToStudio(song) }),
        { type: "separator" },
        {
          type: "submenu",
          label: "Download",
          icon: <Download />,
          disabled: !ready,
          items: [
            { label: "MP3", icon: <FileAudio />, onClick: () => download(`${songAudioUrl(song.id)}?download`, `${song.title}.mp3`) },
            {
              label: "WAV",
              icon: <FileAudio2 />,
              onClick: () => {
                toast.info("Decoding the WAV, the download starts when it is ready");
                download(`/media/songs/${song.id}.wav`, `${song.title}.wav`);
              },
            },
            { type: "separator" },
            { label: "Synced Lyrics (SRT)", icon: <Captions />, disabled: !canSyncLyrics(song), onClick: () => lyricsDownload(song, "srt") },
            { label: "Synced Lyrics (LRC)", icon: <FileText />, disabled: !canSyncLyrics(song), onClick: () => lyricsDownload(song, "lrc") },
          ],
        },
        {
          type: "submenu",
          label: "Share",
          icon: <Forward />,
          disabled: !ready,
          items: [
            { label: "Copy Link", icon: <Link />, onClick: copyShare(false) },
            { label: "Copy Link at Current Time", icon: <Clock />, disabled: !playingThis, onClick: copyShare(true) },
            { label: "Share Settings", icon: <Settings2 />, onClick: () => setShareOpen(true) },
          ],
        },
        {
          type: "submenu",
          label: "Manage",
          icon: <FolderOpen />,
          items: [
            { label: "Song Details", icon: <FileText />, disabled: !ready, onClick: () => setDetailsOpen(true) },
            { label: "Rename", icon: <TextCursorInput />, onClick: onRename },
            ...only(sees("notes"), {
              label: "Save to Notes",
              icon: <NotebookPen />,
              disabled: !ready,
              onClick: withFull((full) => {
                const note = noteFrom({ title: full.title, lyrics: full.instrumental ? "" : full.lyrics, style: full.caption });
                if (!note.blocks.length) return void toast.info("This song has no lyrics or styles to save");
                createNote(note).then(
                  () => toast.success(`Saved "${full.title}" to Notes`),
                  (err: Error) => toast.error(err.message),
                );
              }),
            }),
            { type: "submenu", label: "Move to Workspace", icon: <FolderInput />, items: moveItems },
          ],
        },
        { type: "separator" },
        { label: "Play Next", icon: <ListEnd />, disabled: !ready, onClick: () => playNext(song) },
        { label: "Add to Queue", icon: <ListPlus />, disabled: !ready, onClick: () => enqueue(song) },
        ...only(sees("library"), { label: "Add to Playlist", icon: <Plus />, disabled: !ready, onClick: () => setPlaylistOpen(true) }),
        { type: "separator" },
        {
          label: "Move to Trash",
          icon: <Trash2 />,
          danger: true,
          onClick: () => {
            action.mutate({ id: song.id, action: "trash" });
            toast.info("Moved to trash");
          },
        },
      ];

  const dialogs = (
    <>
      <AddToPlaylistDialog open={playlistOpen} onOpenChange={setPlaylistOpen} songIds={[song.id]} />
      <EditDetailsDialog song={song} open={detailsOpen} onOpenChange={setDetailsOpen} />
      {shareOpen && <ShareDialog song={song} open onOpenChange={setShareOpen} />}
      <CreateVoiceDialog song={song} open={voiceOpen} onOpenChange={setVoiceOpen} />
      <GetStemsDialog song={song} open={stemsOpen} onOpenChange={setStemsOpen} />
      <AddStemDialog song={song} open={addStemOpen} onOpenChange={setAddStemOpen} />
      <AddInstrumentalDialog song={song} open={instrumentalOpen} onOpenChange={setInstrumentalOpen} />
      {cropOpen && <CropDialog song={song} open onOpenChange={setCropOpen} />}
      {masterOpen && <MasterDialog song={song} open onOpenChange={setMasterOpen} />}
      {editKind && <AudioEditDialog song={song} kind={editKind} open onOpenChange={(o) => !o && setEditKind(null)} />}
    </>
  );

  return { items, dialogs };
}

export function SongMenu({ song, onRename, contextMenu, defaultOpen }: { song: SongSummary | Song; onRename: () => void; contextMenu?: boolean; defaultOpen?: boolean }) {
  const { items, dialogs } = useSongMenu(song, onRename);
  const selectedIds = useSelection((s) => (contextMenu && s.ids.length > 1 && s.ids.includes(song.id) ? s.ids : null));
  const studio = useSees()("studio") && !useIsMobile() && !song.deletedAt;
  const projects = useProjects(studio && !!selectedIds).data ?? [];
  return (
    <>
      <Menu
        items={items}
        defaultOpen={defaultOpen}
        trigger={
          <Button variant="standard" size="icon" aria-label="More options">
            <MoreHorizontal size={16} strokeWidth={1.75} />
          </Button>
        }
      />
      {contextMenu && <ContextMenuPopup items={selectedIds ? selectionItems(selectedIds, studio ? projects : null) : items} />}
      {dialogs}
    </>
  );
}

function selectionItems(ids: string[], projects: StudioProjectSummary[] | null): MenuItemSpec[] {
  return [
    ...(projects ? [{ type: "submenu", label: `Bring Into Studio (${ids.length})`, icon: <AudioLines />, items: studioItems(ids, projects) } as const] : []),
    { label: `Download Selected (${ids.length})`, icon: <FileArchive />, onClick: () => void downloadSongs(ids, "mp3") },
    { label: "Download Selected as WAV", icon: <FileAudio2 />, onClick: () => void downloadSongs(ids, "wav") },
    { type: "separator" },
    { label: "Clear Selection", icon: <XCircle />, onClick: () => useSelection.getState().clear() },
  ];
}
