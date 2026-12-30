import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { ArrowUp, ChevronRight, Eraser, Loader2, Redo2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useSettings } from "@/features/setup/use-setup";
import { lyricsEditIdeas, lyricsPresets, type LyricsPreset, type LyricsRequestInput } from "@runo/shared";
import { useForm, useFormStore } from "./form-scope";
import { lyricsIdeas, sayTitle, writtenPatch } from "./lyrics-writer";
import { LyricsField } from "./lyrics-field";
import { useWriteLyrics } from "./use-assist";

const maxChars = 5000;

function useHistory(value: string, apply: (v: string) => void) {
  const past = useRef<string[]>([]);
  const future = useRef<string[]>([]);
  const last = useRef(0);
  const [, bump] = useState(0);

  const change = (next: string, grouped = true) => {
    if (next === value) return;
    if (!grouped || Date.now() - last.current > 800) {
      past.current.push(value);
      if (past.current.length > 200) past.current.shift();
    }
    last.current = grouped ? Date.now() : 0;
    future.current = [];
    apply(next);
    bump((n) => n + 1);
  };

  const step = (from: string[], to: string[]) => {
    const target = from.pop();
    if (target === undefined) return;
    to.push(value);
    last.current = 0;
    apply(target);
    bump((n) => n + 1);
  };

  const reset = () => {
    past.current = [];
    future.current = [];
    last.current = 0;
  };

  return { change, undo: () => step(past.current, future.current), redo: () => step(future.current, past.current), canUndo: past.current.length > 0, canRedo: future.current.length > 0, reset };
}

export function LyricsFullscreen({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const form = useFormStore();
  const lyrics = useForm((s) => s.lyrics);
  const styles = useForm((s) => s.styles);
  const set = useForm((s) => s.set);
  const provider = useSettings().data?.lyricsProvider ?? "engine";
  const write = useWriteLyrics();
  const history = useHistory(lyrics, (v) => set({ lyrics: v }));
  const [prompt, setPrompt] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const editing = !!lyrics.trim() && provider !== "engine";
  const ideas = lyrics.trim() ? lyricsEditIdeas : lyricsIdeas;
  const presets = editing ? lyricsPresets.filter((p) => !p.needsStyles || styles.trim()) : [];

  useEffect(() => {
    if (!open) return;
    history.reset();
    setPrompt("");
    requestAnimationFrame(() => {
      const el = editor.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [open]);

  const onEditorKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      history.undo();
    } else if (key === "y" || (key === "z" && e.shiftKey)) {
      e.preventDefault();
      history.redo();
    }
  };

  const run = (text = prompt) => {
    const trimmed = text.trim();
    if (trimmed) send({ prompt: trimmed, styles, current: lyrics });
  };

  const preset = (id: LyricsPreset) => {
    const target = lyricsPresets.find((p) => p.id === id)?.target;
    send({ preset: id, styles, current: lyrics, ...(target ? { target } : {}) });
  };

  const send = (body: LyricsRequestInput) => {
    if (write.isPending) return;
    write.mutate(
      body,
      {
        onSuccess: (r) => {
          const { patch, instrumental } = writtenPatch(form.getState(), r, body);
          const { lyrics: next, ...rest } = patch;
          history.change(next, false);
          set(rest);
          sayTitle(patch);
          setPrompt("");
          if (instrumental) {
            toast.success("That one is an instrumental, no lyrics needed");
            onOpenChange(false);
          }
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Popup aria-label="Lyrics editor" className="fixed inset-0 z-50 flex flex-col bg-background-primary text-foreground-primary outline-none transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <div className="flex h-18 shrink-0 justify-center px-6 py-4">
            <div className="flex w-full max-w-180 items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-[15px] font-medium">Lyrics</span>
                <div className="flex items-center gap-1">
                  <Button variant="tertiary" size="icon-sm" aria-label="Undo" disabled={!history.canUndo} onClick={history.undo}>
                    <Undo2 size={16} strokeWidth={1.75} />
                  </Button>
                  <Button variant="tertiary" size="icon-sm" aria-label="Redo" disabled={!history.canRedo} onClick={history.redo}>
                    <Redo2 size={16} strokeWidth={1.75} />
                  </Button>
                  <Button variant="tertiary" size="icon-sm" aria-label="Clear lyrics" disabled={!lyrics} onClick={() => history.change("", false)}>
                    <Eraser size={16} strokeWidth={1.75} />
                  </Button>
                </div>
              </div>
              <BaseDialog.Close render={<Button variant="primary" size="md" className="px-4">Done</Button>} />
            </div>
          </div>

          <div className="flex min-h-0 flex-1 justify-center overflow-y-auto px-6">
            <LyricsField
              ref={editor}
              value={lyrics}
              onChange={(e) => history.change(e.target.value.slice(0, maxChars))}
              onKeyDown={onEditorKey}
              placeholder="Start writing lyrics, or leave this empty for instrumental"
              spellCheck={false}
              aria-label="Lyrics"
              wrapperClassName="h-full w-full max-w-180"
              className="w-full resize-none bg-transparent px-5 pt-4 pb-8 text-sm leading-[1.45] text-foreground-primary outline-none placeholder:text-foreground-tertiary"
            />
          </div>

          <div className="flex shrink-0 justify-center px-6 pt-3 pb-4">
            <div className="relative flex w-full max-w-168 flex-col gap-2">
              <span className="absolute -top-7 right-0 rounded-full bg-background-tertiary px-2 py-1 text-xs leading-4 text-foreground-secondary tabular-nums">
                {lyrics.length}/{maxChars}
              </span>
              <div className="flex flex-col gap-2 rounded-[1.25rem] bg-background-secondary p-3">
                <div className="flex items-center gap-2">
                  <div ref={chips} className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
                    {presets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        title={p.body}
                        disabled={write.isPending}
                        onClick={() => preset(p.id)}
                        className="shrink-0 rounded-full border border-accent-brand/40 px-3 py-1.5 text-xs whitespace-nowrap text-accent-brand transition-colors hover:bg-accent-brand/10 disabled:opacity-40"
                      >
                        {p.label}
                      </button>
                    ))}
                    {ideas.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        disabled={write.isPending}
                        onClick={() => run(idea)}
                        className="shrink-0 rounded-full border border-border-primary px-3 py-1.5 text-xs whitespace-nowrap text-foreground-primary transition-colors hover:bg-background-glass-thick disabled:opacity-40"
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                  <Button variant="tertiary" size="icon-xs" aria-label="More ideas" className="shrink-0" onClick={() => chips.current?.scrollBy({ left: 240, behavior: "smooth" })}>
                    <ChevronRight size={14} strokeWidth={2} />
                  </Button>
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value.slice(0, 1000))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        run();
                      }
                    }}
                    rows={1}
                    disabled={write.isPending}
                    placeholder={write.isPending ? "Writing" : lyrics.trim() ? "Ask for a change, like add a chorus" : "Ask to write lyrics"}
                    aria-label="Lyrics prompt"
                    className="max-h-32 min-h-7 flex-1 resize-none bg-transparent py-1 text-sm leading-5 text-foreground-primary outline-none [field-sizing:content] placeholder:text-foreground-tertiary disabled:opacity-60"
                  />
                  <Button variant={prompt.trim() ? "primary" : "standard"} size="icon-xs" aria-label="Send" disabled={!prompt.trim() || write.isPending} onClick={() => run()} className="shrink-0">
                    {write.isPending ? <Loader2 size={14} strokeWidth={2} className="animate-spin" /> : <ArrowUp size={14} strokeWidth={2} />}
                  </Button>
                </div>
              </div>
              {provider === "engine" && lyrics.trim() && <p className="px-3 text-xs text-foreground-tertiary">The built in composer writes fresh lyrics each time. Pick Gemini, OpenAI or a Local LLM in Settings to edit what is already here.</p>}
            </div>
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
