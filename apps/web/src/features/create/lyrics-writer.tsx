import { useState, type ReactElement } from "react";
import { Popover } from "@base-ui/react/popover";
import { Loader2, Sparkles, X } from "lucide-react";
import { lyricsPresets, tierInfo, type AssistProvider, type LyricsPreset, type LyricsRequestInput, type LyricsResult } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useSettings } from "@/features/setup/use-setup";
import { typedTitle, useCreateStore } from "./create-store";

export const lyricsIdeas = ["Write a blues song about love", "Write an emo song about leaving home", "Write a spoken word poem", "Write a jazz standard", "Write a punk anthem", "Write a lullaby for a robot"];

type Written = { lyrics: string; instrumental: boolean; styles?: string; title?: string; writtenTitle?: string };

export function writtenPatch(r: LyricsResult, asked: LyricsRequestInput): { patch: Written; instrumental: boolean } {
  const s = useCreateStore.getState();
  if (r.lyrics.trim() === "[Instrumental]") return { patch: { instrumental: true, lyrics: "" }, instrumental: true };
  const patch: Written = { lyrics: r.lyrics.slice(0, 5000), instrumental: false };
  if (!s.styles.trim() && r.styles) patch.styles = r.styles.slice(0, 1000);
  const newSong = !s.audio && !asked.preset && (r.provider === "engine" || !asked.current?.trim());
  const title = r.title.trim().slice(0, 120);
  if (newSong && title && !typedTitle(s).trim()) Object.assign(patch, { title, writtenTitle: title });
  return { patch, instrumental: false };
}

export function sayTitle({ title }: Written) {
  if (title) toast.success(`Named it "${title}", change it under Song Title`);
}

const writers: Record<AssistProvider, string> = { engine: "Written by the built in composer", gemini: "Written by Gemini", openai: "Written by OpenAI", anthropic: "Written by Claude", local: "Written by your Local LLM" };

export type WriteKind = LyricsPreset | "prompt";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; trigger: ReactElement; running: WriteKind | null; onRun: (body: LyricsRequestInput, kind: WriteKind) => Promise<boolean> };

export function LyricsWriter({ open, onOpenChange, trigger, running, onRun }: Props) {
  const styles = useCreateStore((s) => s.styles);
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const settings = useSettings();
  const [prompt, setPrompt] = useState("");
  const [fresh, setFresh] = useState(false);
  const busy = running !== null;
  const provider = settings.data?.lyricsProvider ?? "engine";
  const flashTier = tierInfo[settings.data?.modelTier ?? "fast"].engine === "flash";
  const has = !!lyrics.trim() && !instrumental;
  const editing = has && !fresh;
  const canEdit = provider !== "engine";
  const presets = [...lyricsPresets].sort((a, b) => Number(b.id === "flash" && flashTier) - Number(a.id === "flash" && flashTier));

  const send = async (body: LyricsRequestInput, kind: WriteKind) => {
    if (busy) return;
    if (await onRun(body, kind)) setPrompt("");
  };

  const run = (text = prompt) => {
    const trimmed = text.trim();
    if (trimmed) send({ prompt: trimmed, styles, current: editing && canEdit ? lyrics : "" }, "prompt");
  };

  const preset = (id: LyricsPreset) => {
    const target = lyricsPresets.find((p) => p.id === id)?.target;
    send({ preset: id, styles, current: lyrics, ...(target ? { target } : {}) }, id);
  };

  const note = !canEdit && has ? "The built in composer writes fresh lyrics. Pick another writer under Settings, AI to edit these." : `${writers[provider]}${styles.trim() ? ", matching your styles" : ""}`;

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner side="top" align="start" sideOffset={8} collisionPadding={16} className="z-50 outline-none">
          <Popover.Popup aria-label="Write lyrics" className="popup flex w-104 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-2xl bg-background-secondary/90 p-4 backdrop-blur-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full aura">
                  <Sparkles size={14} strokeWidth={2} />
                </span>
                <span className="text-sm font-medium text-foreground-primary">{has ? "Lyrics helper" : "Write lyrics"}</span>
              </div>
              <div className="flex items-center gap-1">
                {has && canEdit && (
                  <div role="radiogroup" aria-label="What a request does" className="flex rounded-full bg-background-tertiary p-0.5 text-xs">
                    {[
                      { value: false, label: "Edit these" },
                      { value: true, label: "Write new" },
                    ].map((o) => (
                      <button
                        key={o.label}
                        type="button"
                        role="radio"
                        aria-checked={fresh === o.value}
                        onClick={() => setFresh(o.value)}
                        className={cn("rounded-full px-2.5 py-1 transition-colors", fresh === o.value ? "bg-background-quaternary text-foreground-primary" : "text-foreground-tertiary hover:text-foreground-secondary")}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
                <Popover.Close
                  render={
                    <Button variant="tertiary" size="icon-xs" aria-label="Close">
                      <X size={16} strokeWidth={1.75} />
                    </Button>
                  }
                />
              </div>
            </div>

            {editing && canEdit && (
              <div className="flex flex-col gap-1.5">
                {presets.map((p) => {
                  const blocked = p.needsStyles && !styles.trim();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => preset(p.id)}
                      disabled={busy || blocked}
                      className="group flex items-center gap-3 rounded-xl bg-background-tertiary px-3 py-2.5 text-left transition-colors hover:bg-ink-200 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-background-tertiary"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-xs font-medium text-foreground-primary">{p.label}</span>
                        <span className="text-xs leading-4 text-foreground-tertiary">{blocked ? "Fill in the Styles box first, the sounds come from there" : p.body}</span>
                      </span>
                      {running === p.id ? <Loader2 size={14} strokeWidth={2} className="shrink-0 animate-spin text-accent-brand" /> : <Sparkles size={14} strokeWidth={2} className="shrink-0 text-foreground-inactive transition-colors group-hover:text-accent-brand" />}
                    </button>
                  );
                })}
              </div>
            )}

            {!(editing && canEdit) && (
            <div className="flex flex-wrap gap-1.5">
              {lyricsIdeas.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  disabled={busy}
                  className="rounded-full bg-background-tertiary px-3 py-1.5 text-xs text-foreground-primary transition-colors hover:bg-ink-200 disabled:opacity-40"
                >
                  {idea}
                </button>
              ))}
            </div>
            )}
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
              placeholder={editing && canEdit ? "Ask for a change, like make the second verse angrier" : "Ask anything, like a country song about my truck breaking down in the rain"}
              aria-label="Lyrics prompt"
              disabled={busy}
              rows={3}
              className="w-full resize-none rounded-xl bg-background-tertiary px-3 py-2.5 text-sm leading-5 text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40 disabled:opacity-60"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs leading-4 text-foreground-tertiary">{note}</span>
              <Button variant="aura" size="sm" disabled={!prompt.trim() || busy} onClick={() => run()} className="h-9 shrink-0 gap-1.5 pr-4 pl-3">
                {running === "prompt" ? <Loader2 size={14} strokeWidth={2} className="animate-spin" /> : <Sparkles size={14} strokeWidth={2} />}
                {running === "prompt" ? "Writing" : editing && canEdit ? "Apply" : "Generate"}
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
