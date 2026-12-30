import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AudioLines, Disc3, FolderOpen, Library, LoaderCircle, RefreshCw, SquarePlay, X } from "lucide-react";
import type { Song } from "@runo/shared";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useDebounced } from "@/lib/use-debounced";
import { LibraryPicker } from "@/features/create/library-picker";
import { useCreateStore } from "@/features/create/create-store";
import { YoutubePopover } from "@/features/uploads/youtube-popover";
import { useSong } from "@/features/songs/use-songs";
import { pickFiles } from "../actions";
import { IconButton } from "../controls";
import { LabeledSwitch } from "../pop";
import { useStudio } from "../studio-store";
import { useMake } from "./make-store";
import { coverable, coverFile, coverPart, coverSong, dropSource, fillWords, sourceChanged, sourceGone, useSource, type Source } from "./source";

const stages: Partial<Record<Song["status"], string>> = { queued: "Waiting to be read", planning: "Converting the audio", generating: "Reading the audio", finishing: "Listening for the words" };

function partItems(): MenuItemSpec[] {
  const { doc, rights } = useStudio.getState();
  if (!rights.export) return [{ label: "The owner turned off exporting", disabled: true, onClick: () => undefined }];
  const tracks = doc.tracks.filter(coverable);
  if (tracks.length === 0) return [{ label: "No tracks with clips yet", disabled: true, onClick: () => undefined }];
  return [
    { label: "The whole mix", icon: <Disc3 />, onClick: () => void coverPart("mix") },
    { type: "separator" },
    ...tracks.map((t) => ({ label: t.name, icon: <span className="block size-3.5 rounded-full" style={{ background: t.color }} />, onClick: () => void coverPart("track", t.id) })),
  ];
}

const row = "flex h-12 w-full items-center gap-3 px-3.5 text-left text-sm font-medium outline-none hover:bg-background-glass-thick focus-visible:bg-background-glass-thick [&>svg]:size-4.5 [&>svg]:text-foreground-tertiary";

function PickSource() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const [browse, setBrowse] = useState(false);
  const [youtube, setYoutube] = useState(false);
  const [over, setOver] = useState(false);
  const link = useRef<HTMLButtonElement>(null);
  const drag = (e: DragEvent, on: boolean) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setOver(on);
  };
  const drop = (e: DragEvent) => {
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    void coverFile(file);
  };
  return (
    <section aria-label="What to cover" onDragOver={(e) => drag(e, true)} onDragLeave={() => setOver(false)} onDrop={drop} className={cn("flex flex-col divide-y divide-border-primary overflow-hidden rounded-xl bg-background-tertiary", over && "ring-2 ring-accent-brand")}>
      <Menu
        align="start"
        items={partItems}
        trigger={
          <button type="button" className={row}>
            <AudioLines /> A track in this project
          </button>
        }
      />
      <button type="button" onClick={() => setBrowse(true)} className={row}>
        <Library /> A song from your library
      </button>
      <button type="button" onClick={() => pickFiles("audio/*,.flac,.wav,.mp3,.ogg,.m4a", false, ([file]) => file && void coverFile(file))} className={row}>
        <FolderOpen /> A file from this device
      </button>
      <button ref={link} type="button" onClick={() => setYoutube(true)} className={row}>
        <SquarePlay /> A YouTube link
      </button>
      <LibraryPicker audioOnly open={browse} onOpenChange={setBrowse} onPick={coverSong} title="Pick a song to cover" />
      <YoutubePopover open={youtube} onOpenChange={setYoutube} anchor={link} workspaceId={workspaceId} onAccepted={coverSong} />
    </section>
  );
}

function Changed({ source }: { source: Source }) {
  const doc = useDebounced(useStudio((s) => s.doc), 600);
  if (sourceGone(doc, source)) return <Note>That part isn't in the project anymore. You can still cover it.</Note>;
  if (!sourceChanged(doc, source)) return null;
  return (
    <Note>
      It changed since you picked it.{" "}
      <button type="button" onClick={() => source.kind !== "song" && void coverPart(source.kind, source.id)} className="inline-flex items-center gap-1 font-medium text-accent-brand hover:underline">
        <RefreshCw size={11} /> Use the new version
      </button>
    </Note>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="px-3 pb-2.5 text-xs text-foreground-tertiary">{children}</p>;

export function useSourceSong() {
  const { source, working } = useSource();
  const projectId = useStudio((s) => s.projectId);
  const mine = source?.projectId === projectId ? source : null;
  const detail = useSong(mine?.songId ?? null);
  const song = mine?.songId ? (detail.data?.song ?? null) : null;
  const problem = song?.status === "failed" ? "That audio could not be read" : song?.status === "cancelled" ? "Reading it was stopped" : detail.isError ? "That song is gone" : "";
  return { source: mine, song, problem, ready: song?.status === "done", stage: working || (song ? (stages[song.status] ?? "") : mine?.songId && !problem ? "Loading" : "") };
}

export function SourceCard() {
  const { source, song, problem, stage } = useSourceSong();
  const muteOld = useMake((s) => s.cover.muteOld);
  const change = useMake((s) => s.change);
  useEffect(() => {
    if (song) fillWords(song);
  }, [song, source?.key]);
  if (!source) return <PickSource />;
  return (
    <section aria-label="What to cover" className="flex flex-col rounded-xl bg-background-tertiary">
      <div className="flex items-center gap-3 p-2.5">
        <img src={songArtUrl(song?.artSeed ?? source.songId ?? source.key)} alt="" className={cn("size-11 rounded-lg object-cover", stage && "opacity-50")} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{source.title}</span>
          <span className={cn("flex items-center gap-1.5 truncate text-xs", problem ? "text-accent-error" : "text-foreground-tertiary")}>
            {stage && !problem && <LoaderCircle size={12} className="shrink-0 animate-spin" />}
            {problem || stage || [formatDuration(song?.duration ?? 0), song?.bpm ? `${song.bpm} bpm` : "", song?.keyscale].filter(Boolean).join(", ")}
          </span>
        </span>
        <IconButton label="Cover something else" onClick={dropSource}>
          <X size={16} />
        </IconButton>
      </div>
      {source.kind !== "song" && <Changed source={source} />}
      {source.muteTrack && (
        <div className="px-3 pb-3">
          <LabeledSwitch label="Mute the original when I add a version" checked={muteOld} onChange={(on) => change("cover", { muteOld: on })} />
        </div>
      )}
    </section>
  );
}
