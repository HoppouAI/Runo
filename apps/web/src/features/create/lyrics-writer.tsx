import { useState, type ReactElement } from "react";
import { Popover } from "@base-ui/react/popover";
import { Loader2, Sparkles, X } from "lucide-react";
import type { AssistProvider, LyricsResult } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useSettings } from "@/features/setup/use-setup";
import { useCreateStore } from "./create-store";
import { useWriteLyrics } from "./use-assist";

export const lyricsIdeas = ["Write a blues song about love", "Write an emo song about leaving home", "Write a spoken word poem", "Write a jazz standard", "Write a punk anthem", "Write a lullaby for a robot"];

export function writtenPatch(r: LyricsResult) {
  const s = useCreateStore.getState();
  if (r.lyrics.trim() === "[Instrumental]") return { patch: { instrumental: true, lyrics: "" }, instrumental: true };
  const patch: { lyrics: string; instrumental: boolean; styles?: string; title?: string } = { lyrics: r.lyrics.slice(0, 5000), instrumental: false };
  if (!s.styles.trim() && r.styles) patch.styles = r.styles.slice(0, 1000);
  if (!s.title.trim() && r.title) patch.title = r.title.slice(0, 120);
  return { patch, instrumental: false };
}

const writers: Record<AssistProvider, string> = { engine: "Written by the built in composer", gemini: "Written by Gemini", openai: "Written by OpenAI", anthropic: "Written by Claude", local: "Written by your Local LLM" };

type Props = { open: boolean; onOpenChange: (open: boolean) => void; trigger: ReactElement; onWritten: (result: LyricsResult) => void };

export function LyricsWriter({ open, onOpenChange, trigger, onWritten }: Props) {
  const styles = useCreateStore((s) => s.styles);
  const settings = useSettings();
  const [prompt, setPrompt] = useState("");
  const write = useWriteLyrics();
  const provider = settings.data?.lyricsProvider ?? "engine";

  const run = (text = prompt) => {
    const trimmed = text.trim();
    if (!trimmed || write.isPending) return;
    write.mutate(
      { prompt: trimmed, styles },
      {
        onSuccess: (r) => {
          onWritten(r);
          setPrompt("");
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={8} className="z-50 outline-none">
          <Popover.Popup aria-label="Write lyrics" className="popup flex w-95 flex-col gap-3 rounded-2xl bg-background-secondary/90 p-4 backdrop-blur-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full aura">
                  <Sparkles size={14} strokeWidth={2} />
                </span>
                <span className="text-sm font-medium text-foreground-primary">Write lyrics</span>
              </div>
              <Popover.Close
                render={
                  <Button variant="tertiary" size="icon-xs" aria-label="Close">
                    <X size={16} strokeWidth={1.75} />
                  </Button>
                }
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lyricsIdeas.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  disabled={write.isPending}
                  className="rounded-full bg-background-tertiary px-3 py-1.5 text-xs text-foreground-primary transition-colors hover:bg-ink-200 disabled:opacity-40"
                >
                  {idea}
                </button>
              ))}
            </div>
            <textarea
              autoFocus
              value={prompt}
              onChange={(e) => setPrompt(e.target.value.slice(0, 1000))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  run();
                }
              }}
              placeholder="Ask anything, like a country song about my truck breaking down in the rain"
              aria-label="Lyrics prompt"
              disabled={write.isPending}
              rows={3}
              className="w-full resize-none rounded-xl bg-background-tertiary px-3 py-2.5 text-sm leading-5 text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40 disabled:opacity-60"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-foreground-tertiary">{writers[provider]}{styles.trim() ? ", matching your styles" : ""}</span>
              <Button variant="aura" size="sm" disabled={!prompt.trim() || write.isPending} onClick={() => run()} className="h-9 gap-1.5 pr-4 pl-3">
                {write.isPending ? <Loader2 size={14} strokeWidth={2} className="animate-spin" /> : <Sparkles size={14} strokeWidth={2} />}
                {write.isPending ? "Writing" : "Generate"}
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
