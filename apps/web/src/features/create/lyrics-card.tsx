import { useState } from "react";
import { Eraser, Maximize2, Undo2, WandSparkles } from "lucide-react";
import type { LyricsResult } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "./create-store";
import { CardCounter, ResizableCard, cardTextarea } from "./resizable-card";
import { InstrumentalToggle } from "./text-cards";
import { LyricsWriter } from "./lyrics-writer";

export function LyricsCard() {
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const styles = useCreateStore((s) => s.styles);
  const title = useCreateStore((s) => s.title);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.lyrics);
  const collapsed = useCreateStore((s) => s.collapsed.lyrics);
  const setHeight = useCreateStore((s) => s.setHeight);
  const toggleCard = useCreateStore((s) => s.toggleCard);
  const [focused, setFocused] = useState(false);
  const [writerOpen, setWriterOpen] = useState(false);
  const [before, setBefore] = useState<string | null>(null);

  const edit = (value: string) => {
    setBefore(null);
    set({ lyrics: value });
  };

  const onWritten = (r: LyricsResult) => {
    setBefore(lyrics);
    if (r.lyrics.trim() === "[Instrumental]") {
      set({ instrumental: true, lyrics: "" });
      toast.success("That one is an instrumental, no lyrics needed");
      return;
    }
    const patch: Parameters<typeof set>[0] = { lyrics: r.lyrics.slice(0, 5000), instrumental: false };
    if (!styles.trim() && r.styles) patch.styles = r.styles.slice(0, 1000);
    if (!title.trim() && r.title) patch.title = r.title.slice(0, 120);
    set(patch);
  };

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
          {before !== null && (
            <Button variant="tertiary" size="icon-sm" aria-label="Undo written lyrics" onClick={() => edit(before)}>
              <Undo2 size={18} strokeWidth={1.75} />
            </Button>
          )}
          <Button variant="tertiary" size="icon-sm" aria-label="Clear lyrics" disabled={!lyrics} onClick={() => edit("")}>
            <Eraser size={18} strokeWidth={1.75} />
          </Button>
          <Button variant="tertiary" size="icon-sm" aria-label="Open full screen lyrics editor" disabled>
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
      <textarea
        value={lyrics}
        onChange={(e) => edit(e.target.value.slice(0, 5000))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={instrumental ? "Instrumental, no lyrics will be sung" : "Write some lyrics or leave blank and the composer writes them"}
        disabled={instrumental}
        spellCheck={false}
        className={cn(cardTextarea, "pt-1 pb-12 disabled:opacity-60")}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent to-background-secondary/90" />
      <div className="absolute right-3 bottom-2 z-10">
        <LyricsWriter
          open={writerOpen}
          onOpenChange={setWriterOpen}
          onWritten={onWritten}
          trigger={
            <Button variant="aura" size="icon-sm" aria-label="Write lyrics with a prompt" className="rounded-full shadow-lg">
              <WandSparkles size={16} strokeWidth={2} />
            </Button>
          }
        />
      </div>
      <CardCounter count={lyrics.length} max={5000} visible={focused} className="right-14 bottom-3" />
    </ResizableCard>
  );
}
