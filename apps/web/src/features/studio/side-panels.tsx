import { useEffect, useRef, useState } from "react";
import { ChevronRight, LoaderCircle, Pause, Play, Plus, Search, X } from "lucide-react";
import type { SongSummary } from "@runo/shared";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useDebounced } from "@/lib/use-debounced";
import { useSongs, type SongDetail } from "@/features/songs/use-songs";
import { importSongs, pickAudio, say } from "./actions";
import { IconButton, Knob, VolumeSlider } from "./controls";
import { masterLooks } from "./engine/graph";
import { formatDb } from "./model";
import { useStudio } from "./studio-store";
import { songDrag } from "./timeline/timeline";
import { LabeledSwitch } from "./pop";
import { TypeIn } from "./type-in";

function Shell({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <aside data-spot={`side ${title}`} aria-label={title} className={cn("flex w-88 shrink-0 flex-col border-l border-border-primary bg-background-secondary max-md:absolute max-md:inset-0 max-md:z-30 max-md:w-full max-md:border-l-0", className)}>
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border-primary pr-2 pl-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        <IconButton label="Close" onClick={() => useStudio.getState().set({ side: null })}>
          <X size={16} />
        </IconButton>
      </div>
      {children}
    </aside>
  );
}

const length = (seconds: number | null | undefined) => (seconds ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}` : "");

function SongLine({ song, playing, onPreview, inset }: { song: SongSummary; playing: boolean; onPreview: () => void; inset?: boolean }) {
  const [stems, setStems] = useState<SongSummary[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewed, setPreviewed] = useState<string | null>(null);
  const toggle = async () => {
    setOpen(!open);
    if (open || stems) return;
    setLoading(true);
    try {
      setStems((await api.get<SongDetail>(`/songs/${song.id}`)).children.filter((c) => c.kind === "stem" && c.status === "done"));
    } catch (err) {
      say(err);
    }
    setLoading(false);
  };
  return (
    <>
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(songDrag, JSON.stringify([{ id: song.id, title: song.title }]));
          e.dataTransfer.effectAllowed = "copy";
        }}
        className={cn("group flex cursor-grab items-center gap-1.5 rounded-lg py-1.5 pr-1.5 hover:bg-background-glass-thin", inset ? "pl-9" : "pl-1.5")}
      >
        {!inset && (
          <button type="button" aria-label={`Stems of ${song.title}`} aria-expanded={open} onClick={() => void toggle()} className="flex size-5 items-center justify-center text-foreground-tertiary hover:text-foreground-primary">
            <ChevronRight size={14} className={cn("transition-transform", open && "rotate-90")} />
          </button>
        )}
        <IconButton label={playing ? "Stop preview" : "Preview"} onClick={onPreview} className="size-7 min-w-7">
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
        </IconButton>
        <span className="min-w-0 flex-1 truncate text-[13px]" title={song.title}>
          {inset ? (song.label ?? song.title) : song.title}
        </span>
        <span className="font-mono text-[11px] text-foreground-tertiary">{length(song.duration)}</span>
        <IconButton label="Add at the playhead" onClick={() => void importSongs([{ id: song.id, title: song.title }])} className="size-7 min-w-7">
          <Plus size={15} />
        </IconButton>
      </div>
      {open && (
        <>
          {loading && <span className="py-2 pl-9 text-xs text-foreground-tertiary">Looking for stems</span>}
          {stems?.length === 0 && <span className="py-2 pl-9 text-xs text-foreground-tertiary">No stems yet. Add the song, then right click its clip and pick Split Into Stems.</span>}
          {stems && stems.length > 0 && (
            <button type="button" onClick={() => void importSongs(stems.map((s) => ({ id: s.id, title: s.label ?? s.title })), { beat: 0 })} className="py-1.5 pl-9 text-left text-xs font-medium text-accent-brand hover:underline">
              Add all {stems.length} stems from the start
            </button>
          )}
          {stems?.map((s) => (
            <SongLine key={s.id} inset song={s} playing={previewed === s.id && playing} onPreview={() => (setPreviewed(s.id), onPreview())} />
          ))}
        </>
      )}
    </>
  );
}

function LibraryPanel() {
  const [text, setText] = useState("");
  const search = useDebounced(text, 250);
  const { data, isLoading } = useSongs({ search, pageSize: 60, hideStems: true });
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      audio.current?.pause();
    },
    [],
  );
  const preview = (id: string) => {
    audio.current?.pause();
    if (playing === id) return setPlaying(null);
    const el = new Audio(`/media/songs/${encodeURIComponent(id)}.mp3`);
    el.volume = 0.7;
    el.onended = () => setPlaying(null);
    audio.current = el;
    setPlaying(id);
    el.play().catch(() => setPlaying(null));
  };
  const songs = (data?.items ?? []).filter((s) => s.status === "done");
  return (
    <Shell title="Library">
      <div className="flex flex-col gap-2 p-3">
        <label className="flex h-9 items-center gap-2 rounded-full bg-background-glass-thin px-3">
          <Search size={15} className="text-foreground-tertiary" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search your songs" className="w-full bg-transparent text-sm outline-none" />
        </label>
        <button type="button" onClick={() => pickAudio()} className="h-9 rounded-full text-sm font-medium glass-border hover:bg-background-glass-thin">
          Add a file from this computer
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        {isLoading && <LoaderCircle size={18} className="mx-auto mt-6 animate-spin text-foreground-tertiary" />}
        {!isLoading && songs.length === 0 && <p className="px-3 py-6 text-center text-sm text-foreground-tertiary">{search ? "No songs match that" : "Songs you make in Runo show up here"}</p>}
        {songs.map((s) => (
          <SongLine key={s.id} song={s} playing={playing === s.id} onPreview={() => preview(s.id)} />
        ))}
      </div>
    </Shell>
  );
}

function NotesPanel() {
  const notes = useStudio((s) => s.doc.notes);
  return (
    <Shell title="Lyrics and Notes">
      <textarea
        aria-label="Lyrics and notes"
        value={notes}
        maxLength={50_000}
        onChange={(e) => useStudio.getState().edit((doc) => ({ ...doc, notes: e.target.value }), "notes")}
        placeholder="Write lyrics or anything you want to remember"
        className="min-h-0 flex-1 resize-none bg-transparent p-4 text-[15px] leading-7 outline-none placeholder:text-foreground-inactive"
      />
    </Shell>
  );
}

function MasterPanel() {
  const master = useStudio((s) => s.doc.master);
  const edit = (patch: Partial<typeof master>, key?: string) => useStudio.getState().edit((doc) => ({ ...doc, master: { ...doc.master, ...patch } }), key);
  return (
    <Shell title="Mastering">
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-1.5">
          {[{ id: "", name: "Off", blurb: "Just the mix." }, ...masterLooks].map((look) => (
            <button key={look.id} type="button" aria-pressed={master.preset === look.id} onClick={() => edit({ preset: look.id })} className={cn("flex flex-col rounded-xl px-3 py-2.5 text-left", master.preset === look.id ? "bg-accent-brand text-ink-50" : "bg-background-tertiary hover:bg-background-quaternary")}>
              <span className="text-sm font-semibold">{look.name}</span>
              <span className={cn("text-xs", master.preset === look.id ? "opacity-80" : "text-foreground-tertiary")}>{look.blurb}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 md:hidden">
          <span className="flex justify-between text-sm">
            Master volume <TypeIn label="Master volume" min={-60} max={6} value={master.volume} onChange={(volume) => edit({ volume }, "master")} format={formatDb} className="text-foreground-secondary" />
          </span>
          <VolumeSlider label="Master volume" bubble={false} value={master.volume} onChange={(volume) => edit({ volume }, "master")} />
        </div>
        <div className={cn("flex justify-center", !master.preset && "pointer-events-none opacity-40")}>
          <Knob label="Intensity" size={104} min={0} max={1} reset={0.5} value={master.intensity} onChange={(intensity) => edit({ intensity }, "intensity")} format={(v) => (v < 0.34 ? "Light" : v < 0.67 ? "Normal" : "Heavy")} />
        </div>
        <div className="flex flex-col gap-3 border-t border-border-primary pt-4">
          <LabeledSwitch label="EQ" checked={master.eqOn} onChange={(eqOn) => edit({ eqOn })} />
          <div className={cn("flex justify-around", !master.eqOn && "opacity-40")}>
            {(["low", "mid", "high"] as const).map((band) => (
              <Knob key={band} label={band[0]?.toUpperCase() + band.slice(1)} size={52} min={-12} max={12} center={0} reset={0} value={master[band]} onChange={(v) => edit({ [band]: Math.round(v * 10) / 10, eqOn: true }, band)} format={formatDb} />
            ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-foreground-tertiary">What you hear while playing is what the export gets. Stems leave mastering out.</p>
      </div>
    </Shell>
  );
}

export function SidePanel() {
  const side = useStudio((s) => s.side);
  if (side === "library") return <LibraryPanel />;
  if (side === "notes") return <NotesPanel />;
  if (side === "master") return <MasterPanel />;
  return null;
}
