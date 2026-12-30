import { useState, type ReactNode } from "react";
import { LoaderCircle, NotebookPen, Sparkles, Undo2, WandSparkles } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { lyricsPresets, type LyricsRequestInput, type Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { appendStyle, styleSuggestions } from "@/features/create/text-cards";
import { useEnhanceStyles, useWriteLyrics } from "@/features/create/use-assist";
import { useSettings } from "@/features/setup/use-setup";
import { say } from "../actions";
import { IconButton } from "../controls";
import { useStudio } from "../studio-store";
import { useMake, type Draft, type MakeKind } from "./make-store";

type BoxProps = { label: string; value: string; max: number; rows: number; placeholder: string; onChange: (value: string) => void; busy?: boolean; disabled?: boolean; tools?: ReactNode; children?: ReactNode };

export function TextBox({ label, value, max, rows, placeholder, onChange, busy, disabled, tools, children }: BoxProps) {
  return (
    <section className="flex flex-col rounded-xl bg-background-tertiary focus-within:ring-1 focus-within:ring-border-focus/60">
      <div className="flex h-10 items-center justify-between pr-1.5 pl-3">
        <span className="text-[13px] font-semibold">{label}</span>
        <span className="flex items-center">{tools}</span>
      </div>
      <textarea
        aria-label={label}
        value={value}
        rows={rows}
        maxLength={max}
        disabled={disabled || busy}
        spellCheck={false}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
        className={cn("resize-y bg-transparent px-3 pb-2.5 text-sm leading-6 outline-none select-text placeholder:text-foreground-inactive disabled:opacity-60 max-md:text-base", busy && "animate-pulse")}
      />
      {children}
    </section>
  );
}

function Chips({ items, onPick }: { items: string[]; onPick: (item: string) => void }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto px-3 pb-3 scrollbar-hide">
      {items.map((item) => (
        <button key={item} type="button" onClick={() => onPick(item)} className="h-7 shrink-0 rounded-full bg-background-glass-thin px-2.5 text-xs text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary">
          {item}
        </button>
      ))}
    </div>
  );
}

export function IdeaBox() {
  const idea = useMake((s) => s.song.idea);
  const change = useMake((s) => s.change);
  const set = (text: string) => change("song", { idea: text });
  return (
    <TextBox label="Describe it" value={idea} max={2000} rows={5} placeholder="A warm lo-fi song about walking home in the rain, soft female vocals" onChange={set}>
      <Chips items={styleSuggestions} onPick={(chip) => set(appendStyle(idea, chip))} />
    </TextBox>
  );
}

export function StyleBox({ kind, draft, original }: { kind: MakeKind; draft: Draft; original: Song | null }) {
  const change = useMake((s) => s.change);
  const enhance = useEnhanceStyles();
  const [before, setBefore] = useState<string | null>(null);
  const set = (styles: string) => {
    setBefore(null);
    change(kind, { styles: styles.slice(0, 1000) });
  };
  const improve = () =>
    enhance.mutate(
      {
        target: "flash",
        styles: draft.styles.trim(),
        lyrics: draft.instrumental ? "" : draft.lyrics,
        instrumental: draft.instrumental,
        source: original && { mode: "cover", goal: "restyle", caption: original.caption.slice(0, 2000), lyrics: original.lyrics.slice(0, 8000), instrumental: original.instrumental },
      },
      {
        onSuccess: (r) => {
          change(kind, { styles: r.styles.slice(0, 1000) });
          setBefore(draft.styles);
        },
        onError: say,
      },
    );
  const old = original?.caption.trim() ?? "";
  const tools = (
    <>
      {before !== null && (
        <IconButton label="Undo" onClick={() => set(before)}>
          <Undo2 size={15} />
        </IconButton>
      )}
      <IconButton label="Improve the style" disabled={!draft.styles.trim() || enhance.isPending} onClick={improve}>
        {enhance.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
      </IconButton>
    </>
  );
  return (
    <TextBox label="Style" value={draft.styles} max={1000} rows={3} busy={enhance.isPending} placeholder={kind === "cover" ? "What should it sound like now?" : "Genre, instruments, mood and kind of voice"} onChange={set} tools={tools}>
      {old && !draft.styles.trim() && (
        <button type="button" onClick={() => set(old)} className="self-start px-3 pb-2 text-xs font-medium text-accent-brand hover:underline">
          Start from the original's style
        </button>
      )}
      <Chips items={styleSuggestions} onPick={(chip) => set(appendStyle(draft.styles, chip))} />
    </TextBox>
  );
}

function LyricsHelp({ kind, draft, onBefore }: { kind: MakeKind; draft: Draft; onBefore: (lyrics: string) => void }) {
  const change = useMake((s) => s.change);
  const write = useWriteLyrics();
  const provider = useSettings().data?.lyricsProvider ?? "engine";
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState("");
  const has = !!draft.lyrics.trim();
  const edits = has && provider !== "engine";
  const run = (body: LyricsRequestInput) =>
    write.mutate(
      { styles: draft.styles, ...body, target: "flash" },
      {
        onSuccess: (r) => {
          onBefore(draft.lyrics);
          const none = r.lyrics.trim() === "[Instrumental]";
          change(kind, { ...(none ? { instrumental: true } : { lyrics: r.lyrics.slice(0, 5000), instrumental: false }), ...(!draft.styles.trim() && r.styles ? { styles: r.styles.slice(0, 1000) } : {}) });
          setOpen(false);
          setAsk("");
        },
        onError: say,
      },
    );
  const send = () => ask.trim() && !write.isPending && run({ prompt: ask.trim(), current: edits ? draft.lyrics : "" });
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <IconButton label="Help with the lyrics" disabled={draft.instrumental}>
            {write.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <WandSparkles size={15} />}
          </IconButton>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="left" align="start" sideOffset={10} collisionPadding={12} className="z-50">
          <Popover.Popup aria-label="Help with the lyrics" className="popup flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2.5 p-3 text-foreground-primary">
            {edits &&
              lyricsPresets.map((p) => (
                <button key={p.id} type="button" disabled={write.isPending || (p.needsStyles && !draft.styles.trim())} onClick={() => run({ preset: p.id, current: draft.lyrics })} className="flex flex-col rounded-lg bg-background-glass-thin px-3 py-2 text-left hover:bg-background-glass-thick disabled:opacity-40">
                  <span className="text-[13px] font-medium">{p.label}</span>
                  <span className="text-xs text-foreground-tertiary">{p.body}</span>
                </button>
              ))}
            <textarea
              autoFocus
              aria-label="What to write"
              value={ask}
              rows={3}
              maxLength={1000}
              disabled={write.isPending}
              placeholder={edits ? "Ask for a change, like a sadder second verse" : "What should the song be about?"}
              onChange={(e) => setAsk(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key !== "Enter" || e.shiftKey) return;
                e.preventDefault();
                send();
              }}
              className="w-full resize-none rounded-lg bg-background-tertiary px-3 py-2 text-sm leading-5 outline-none placeholder:text-foreground-inactive max-md:text-base"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-foreground-tertiary">{has && !edits ? "This writes new lyrics over yours" : "Matches the style above"}</span>
              <Button variant="primary" size="xs" disabled={!ask.trim() || write.isPending} onClick={send}>
                {write.isPending ? "Writing" : edits ? "Change them" : "Write"}
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function LyricsBox({ kind, draft, heard }: { kind: MakeKind; draft: Draft; heard: boolean }) {
  const change = useMake((s) => s.change);
  const filled = useMake((s) => s.filledWords);
  const notes = useStudio((s) => s.doc.notes).trim();
  const [before, setBefore] = useState<string | null>(null);
  const set = (lyrics: string) => {
    setBefore(null);
    change(kind, { lyrics: lyrics.slice(0, 5000) });
  };
  if (draft.instrumental) return null;
  const tools = (
    <>
      {before !== null && (
        <IconButton label="Undo" onClick={() => set(before)}>
          <Undo2 size={15} />
        </IconButton>
      )}
      {notes && notes !== draft.lyrics.trim() && (
        <IconButton
          label="Use the project's lyrics"
          onClick={() => {
            const old = draft.lyrics;
            set(notes);
            if (old.trim()) setBefore(old);
          }}
        >
          <NotebookPen size={15} />
        </IconButton>
      )}
      <LyricsHelp kind={kind} draft={draft} onBefore={setBefore} />
    </>
  );
  return (
    <TextBox label="Lyrics" value={draft.lyrics} max={5000} rows={kind === "cover" ? 5 : 7} placeholder={kind === "cover" ? "Leave this empty to keep the original's words" : "Write them here, or leave this empty and Runo writes them"} onChange={set} tools={tools}>
      {heard && draft.lyrics && draft.lyrics === filled && <p className="px-3 pb-2.5 text-xs text-foreground-tertiary">Runo wrote these down by ear, so check them before you generate.</p>}
    </TextBox>
  );
}
