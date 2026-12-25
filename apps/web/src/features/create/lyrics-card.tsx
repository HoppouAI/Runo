import { useEffect, useRef, useState } from "react";
import { Eraser, Maximize2, Undo2, WandSparkles } from "lucide-react";
import type { LyricsRequestInput, LyricsResult } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { typedTitle, useCreateStore } from "./create-store";
import { CardCounter, ResizableCard, cardTextarea } from "./resizable-card";
import { InstrumentalToggle } from "./text-cards";
import { LyricsWriter, sayTitle, writtenPatch, type WriteKind } from "./lyrics-writer";
import { LyricsFullscreen } from "./lyrics-fullscreen";
import { LyricsField, type LyricsReveal } from "./lyrics-field";
import { NotesButton } from "@/features/notes/notes-button";
import { useWriteLyrics } from "./use-assist";
import { WandStatus, type WandPhase } from "./wand-status";

export function LyricsCard() {
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.lyrics);
  const collapsed = useCreateStore((s) => s.collapsed.lyrics);
  const setHeight = useCreateStore((s) => s.setHeight);
  const toggleCard = useCreateStore((s) => s.toggleCard);
  const [focused, setFocused] = useState(false);
  const [writerOpen, setWriterOpen] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [before, setBefore] = useState<{ lyrics: string; title: string; writtenTitle: string } | null>(null);
  const [running, setRunning] = useState<WriteKind | null>(null);
  const [phase, setPhase] = useState<WandPhase>("idle");
  const [reveal, setReveal] = useState<LyricsReveal | null>(null);
  const timers = useRef<number[]>([]);
  const write = useWriteLyrics();

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const edit = (value: string) => {
    setBefore(null);
    set({ lyrics: value });
  };

  const clear = () => {
    set({ title: typedTitle(useCreateStore.getState()) });
    edit("");
  };

  const undo = () => {
    if (!before) return;
    if (!typedTitle(useCreateStore.getState())) set({ title: before.title, writtenTitle: before.writtenTitle });
    edit(before.lyrics);
  };

  const onWritten = (r: LyricsResult, asked: LyricsRequestInput) => {
    const { lyrics: old, title, writtenTitle } = useCreateStore.getState();
    setBefore({ lyrics: old, title, writtenTitle });
    const { patch, instrumental } = writtenPatch(r, asked);
    set(patch);
    sayTitle(patch);
    if (instrumental) toast.success("That one is an instrumental, no lyrics needed");
    else {
      const key = Date.now();
      setReveal({ key, before: old });
      later(() => setReveal((cur) => (cur?.key === key ? null : cur)), 1800);
    }
  };

  const run = (body: LyricsRequestInput, kind: WriteKind) =>
    new Promise<boolean>((resolve) => {
      if (running) return resolve(false);
      setRunning(kind);
      setPhase("busy");
      write.mutate(body, {
        onSuccess: (r) => {
          onWritten(r, body);
          setWriterOpen(false);
          setPhase("done");
          later(() => setPhase((p) => (p === "done" ? "idle" : p)), 1400);
          resolve(true);
        },
        onError: (err) => {
          toast.error(err.message);
          setPhase("idle");
          resolve(false);
        },
        onSettled: () => setRunning(null),
      });
    });

  const working = running !== null && !instrumental;

  return (
    <ResizableCard
      title="Lyrics"
      collapsed={collapsed}
      onToggle={() => toggleCard("lyrics")}
      height={height}
      minHeight={100}
      onHeightChange={(h) => setHeight("lyrics", h)}
      actions={
        <>
          {before !== null && !working && (
            <Button variant="tertiary" size="icon-sm" aria-label="Undo written lyrics" onClick={undo}>
              <Undo2 size={18} strokeWidth={1.75} />
            </Button>
          )}
          <NotesButton />
          <Button variant="tertiary" size="icon-sm" aria-label="Clear lyrics" disabled={!lyrics || working} onClick={clear}>
            <Eraser size={18} strokeWidth={1.75} />
          </Button>
          <Button variant="tertiary" size="icon-sm" aria-label="Open full screen lyrics editor" disabled={instrumental || working} onClick={() => setFullOpen(true)}>
            <Maximize2 size={18} strokeWidth={1.75} />
          </Button>
        </>
      }
      footer={
        <div className="flex items-center justify-between gap-2 px-4 pb-4">
          <Button variant="standard" size="md" className="h-10 gap-1.5 pr-3 pl-2 text-xs" onClick={() => setWriterOpen(true)}>
            <WandSparkles size={16} strokeWidth={2} />
            Help me write lyrics
          </Button>
          <InstrumentalToggle />
        </div>
      }
    >
      <LyricsField
        value={lyrics}
        onChange={(e) => edit(e.target.value.slice(0, 5000))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={instrumental ? "Instrumental, no lyrics will be sung" : "Write some lyrics or leave blank and the composer writes them"}
        disabled={instrumental}
        working={working}
        reveal={reveal}
        spellCheck={false}
        aria-label="Lyrics"
        className={cn(cardTextarea, "pt-1 pb-12")}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent to-background-secondary/90" />
      <div className="absolute right-3 bottom-2 z-10">
        <LyricsWriter
          open={writerOpen}
          onOpenChange={setWriterOpen}
          running={running}
          onRun={run}
          trigger={
            <Button
              variant="aura"
              size="icon-sm"
              aria-label={phase === "busy" ? "Writing lyrics, open to see" : phase === "done" ? "Lyrics written" : "Write lyrics with a prompt"}
              className={cn("rounded-full shadow-lg transition-shadow", phase === "busy" && "shadow-[0_0_18px_#e9a93b80]")}
            >
              <WandStatus phase={phase} />
            </Button>
          }
        />
      </div>
      <CardCounter count={lyrics.length} max={5000} visible={focused} className="right-14 bottom-3" />
      <LyricsFullscreen open={fullOpen} onOpenChange={setFullOpen} />
    </ResizableCard>
  );
}
