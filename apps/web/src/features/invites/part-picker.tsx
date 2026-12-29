import { AudioLines, BookOpen, Cable, Check, Library, MicVocal, NotebookPen, Sparkles, type LucideIcon } from "lucide-react";
import { sitePartLabels, siteParts, type SitePart } from "@runo/shared";
import { cn } from "@/lib/cn";

const about: Record<SitePart, { icon: LucideIcon; body: string }> = {
  create: { icon: Sparkles, body: "Make songs, covers and remixes" },
  library: { icon: Library, body: "Their songs, playlists and uploads" },
  studio: { icon: AudioLines, body: "Mix and edit on tracks" },
  voice: { icon: MicVocal, body: "Sing a song with another voice" },
  notes: { icon: NotebookPen, body: "Keep lyrics and ideas" },
  guide: { icon: BookOpen, body: "The manual" },
  connector: { icon: Cable, body: "Use it from Claude or ChatGPT" },
};

export function PartPicker({ value, onChange, disabled }: { value: SitePart[]; onChange: (parts: SitePart[]) => void; disabled?: boolean }) {
  const toggle = (part: SitePart) => onChange(siteParts.filter((p) => (p === part ? !value.includes(p) : value.includes(p))));
  return (
    <div role="group" aria-label="What they can see" className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {siteParts.map((part) => {
        const { icon: Icon, body } = about[part];
        const on = value.includes(part);
        return (
          <button
            key={part}
            type="button"
            aria-pressed={on}
            disabled={disabled || (on && value.length === 1)}
            onClick={() => toggle(part)}
            className={cn(
              "flex min-w-0 flex-col gap-1 rounded-xl px-3 py-2.5 text-left ring-1 ring-inset outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
              on ? "bg-background-fog-thick text-foreground-primary ring-transparent" : "text-foreground-tertiary ring-border-primary hover:bg-background-glass-thin",
            )}
          >
            <span className="flex w-full items-center gap-2 text-sm font-medium">
              <Icon size={16} strokeWidth={1.75} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{sitePartLabels[part]}</span>
              <Check size={14} strokeWidth={2.5} className={cn("shrink-0", !on && "invisible")} />
            </span>
            <span className="text-xs leading-4 text-foreground-tertiary">{body}</span>
          </button>
        );
      })}
    </div>
  );
}
