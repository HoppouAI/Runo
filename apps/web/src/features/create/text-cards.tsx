import { useState } from "react";
import { Dices, Eraser, Maximize2, Music2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useCreateStore } from "./create-store";
import { CardCounter, ResizableCard, cardTextarea } from "./resizable-card";

const styleSuggestions = ["synthwave", "lo-fi hip hop", "indie folk", "drum and bass", "acoustic ballad", "k-pop", "cinematic orchestral", "80s pop", "trap", "bossa nova", "shoegaze", "gospel choir", "hyper techno", "piano solo", "japanese pop"];

const descriptionIdeas = [
  "A dreamy synthpop song about driving through the city at night",
  "Upbeat indie folk about leaving a small town for the first time",
  "Dark cinematic trailer music with a slow building choir",
  "Warm lo-fi hip hop for studying, rainy window mood",
  "A playful k-pop anthem about a summer crush",
  "Heavy stadium rock about never giving up",
];

function Chip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="standard" size="md" className="h-10 shrink-0 px-3 text-xs whitespace-nowrap" onClick={onClick}>
      {label}
    </Button>
  );
}

function ChipRow({ items, onPick, className }: { items: string[]; onPick: (v: string) => void; className?: string }) {
  return (
    <div className={cn("relative min-w-0 flex-1 overflow-hidden after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-8 after:bg-linear-to-r after:from-transparent after:to-background-secondary", className)}>
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
        {items.map((s) => (
          <Chip key={s} label={s} onClick={() => onPick(s)} />
        ))}
      </div>
    </div>
  );
}

function appendStyle(current: string, chip: string) {
  const parts = current
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.includes(chip)) return current;
  return [...parts, chip].join(", ");
}

function InstrumentalToggle({ compact }: { compact?: boolean }) {
  const instrumental = useCreateStore((s) => s.instrumental);
  const set = useCreateStore((s) => s.set);
  return (
    <Button
      variant={instrumental ? "primary" : "secondary"}
      size="md"
      aria-pressed={instrumental}
      onClick={() => set({ instrumental: !instrumental })}
      className={cn("h-10 gap-1.5 pr-4 pl-2 text-xs", compact && "h-9")}
    >
      <Music2 size={16} strokeWidth={2} />
      Instrumental
    </Button>
  );
}

export function LyricsCard() {
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.lyrics);
  const collapsed = useCreateStore((s) => s.collapsed.lyrics);
  const setHeight = useCreateStore((s) => s.setHeight);
  const toggleCard = useCreateStore((s) => s.toggleCard);
  const [focused, setFocused] = useState(false);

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
          <Button variant="tertiary" size="icon-sm" aria-label="Clear lyrics" disabled={!lyrics} onClick={() => set({ lyrics: "" })}>
            <Eraser size={18} strokeWidth={1.75} />
          </Button>
          <Button variant="tertiary" size="icon-sm" aria-label="Open full screen lyrics editor" disabled>
            <Maximize2 size={18} strokeWidth={1.75} />
          </Button>
        </>
      }
      footer={
        <div className="flex items-center justify-between gap-2 px-4 pb-4">
          <Button variant="standard" size="md" className="h-10 gap-1.5 pr-3 pl-2 text-xs" disabled>
            <Sparkles size={16} strokeWidth={2} />
            Help me write lyrics
          </Button>
          <InstrumentalToggle />
        </div>
      }
    >
      <textarea
        value={lyrics}
        onChange={(e) => set({ lyrics: e.target.value.slice(0, 5000) })}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={instrumental ? "Instrumental, no lyrics will be sung" : "Write some lyrics or leave blank and the composer writes them"}
        disabled={instrumental}
        spellCheck={false}
        className={cn(cardTextarea, "pt-1 disabled:opacity-60")}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent to-background-secondary/90" />
      <CardCounter count={lyrics.length} max={5000} visible={focused} />
    </ResizableCard>
  );
}

export function StylesCard() {
  const styles = useCreateStore((s) => s.styles);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.styles);
  const collapsed = useCreateStore((s) => s.collapsed.styles);
  const setHeight = useCreateStore((s) => s.setHeight);
  const toggleCard = useCreateStore((s) => s.toggleCard);
  const [focused, setFocused] = useState(false);
  const [seed, setSeed] = useState(0);
  const chips = [...styleSuggestions.slice(seed % styleSuggestions.length), ...styleSuggestions.slice(0, seed % styleSuggestions.length)];

  return (
    <ResizableCard
      title="Styles"
      collapsed={collapsed}
      onToggle={() => toggleCard("styles")}
      height={height}
      minHeight={60}
      onHeightChange={(h) => setHeight("styles", h)}
      footer={
        <div className="flex items-center pr-4 pb-4">
          <div className="flex shrink-0 items-center gap-2 pl-4">
            <Button variant="aura" size="icon-sm" aria-label="Enhance style prompt" disabled className="rounded-full">
              <Sparkles size={16} strokeWidth={2} />
            </Button>
            <Button variant="standard" size="icon" aria-label="Refresh recommended styles" onClick={() => setSeed((n) => n + 5)}>
              <RefreshCw size={16} strokeWidth={1.75} />
            </Button>
          </div>
          <ChipRow items={chips} onPick={(chip) => set({ styles: appendStyle(styles, chip) })} className="ml-2" />
        </div>
      }
    >
      <textarea
        value={styles}
        onChange={(e) => set({ styles: e.target.value.slice(0, 1000) })}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="dreamy synthpop, warm analog bass, breathy female vocals"
        spellCheck={false}
        className={cardTextarea}
      />
      <CardCounter count={styles.length} max={1000} visible={focused} />
    </ResizableCard>
  );
}

export function DescriptionCard() {
  const description = useCreateStore((s) => s.description);
  const lyrics = useCreateStore((s) => s.lyrics);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.description);
  const setHeight = useCreateStore((s) => s.setHeight);
  const [focused, setFocused] = useState(false);
  const [showLyrics, setShowLyrics] = useState(lyrics.length > 0);

  const roll = () => {
    const pick = descriptionIdeas[Math.floor(Math.random() * descriptionIdeas.length)] ?? "";
    set({ description: pick === description ? (descriptionIdeas[0] ?? "") : pick });
  };

  return (
    <ResizableCard
      title="Song Description"
      height={height}
      minHeight={60}
      onHeightChange={(h) => setHeight("description", h)}
      actions={
        <Button variant="tertiary" size="icon-lg" aria-label="Roll for a random prompt" onClick={roll} className="-m-1">
          <Dices size={20} strokeWidth={1.75} />
        </Button>
      }
      footer={
        <>
          <div className="flex items-center justify-between gap-2 px-4">
            <Button variant="standard" size="md" className="h-10 gap-1.5 pr-3 pl-2 text-xs" aria-pressed={showLyrics} onClick={() => setShowLyrics((v) => !v)}>
              <Plus size={16} strokeWidth={2} />
              Lyrics
            </Button>
            <InstrumentalToggle />
          </div>
          {showLyrics && (
            <div className="mx-4 mt-3 rounded-xl bg-background-primary">
              <textarea
                value={lyrics}
                onChange={(e) => set({ lyrics: e.target.value.slice(0, 5000) })}
                placeholder="Your own lyrics, the composer will sing these instead of writing its own"
                spellCheck={false}
                className="min-h-28 w-full resize-none bg-transparent px-4 py-3 text-sm leading-5 outline-none placeholder:text-background-fog-dense"
              />
            </div>
          )}
          <p className="mx-4 mt-2 mb-2 pt-2 text-sm font-medium text-foreground-inactive">Suggestions</p>
          <div className="flex items-center pr-4 pb-4 pl-4">
            <ChipRow items={styleSuggestions} onPick={(chip) => set({ description: description ? `${description}, ${chip}` : chip })} />
          </div>
        </>
      }
    >
      <textarea
        value={description}
        onChange={(e) => set({ description: e.target.value.slice(0, 2000) })}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Dark cinematic song about seeking closure"
        spellCheck={false}
        className={cardTextarea}
      />
      <CardCounter count={description.length} max={2000} visible={focused} />
    </ResizableCard>
  );
}
