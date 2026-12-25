import { useState } from "react";
import { Loader2, RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useAudioMode } from "./audio-mode";
import { useCreateStore } from "./create-store";
import { CardCounter, ResizableCard, cardTextarea } from "./resizable-card";
import { ChipRow, appendStyle, styleSuggestions } from "./text-cards";
import { SavedStylesButton } from "./saved-styles";
import { useEnhanceStyles } from "./use-assist";
import { coverGoalFor, coverGoalOf } from "./cover-goals";
import { useSong } from "@/features/songs/use-songs";

export function StylesCard() {
  const styles = useCreateStore((s) => s.styles);
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const height = useCreateStore((s) => s.heights.styles);
  const collapsed = useCreateStore((s) => s.collapsed.styles);
  const setHeight = useCreateStore((s) => s.setHeight);
  const toggleCard = useCreateStore((s) => s.toggleCard);
  const [focused, setFocused] = useState(false);
  const [seed, setSeed] = useState(0);
  const [before, setBefore] = useState<string | null>(null);
  const enhance = useEnhanceStyles();
  const attached = useSong(audio?.songId ?? null).data?.song;
  const goal = coverGoalOf(audio);
  const audioMode = useAudioMode();
  const isCover = audioMode === "cover" || audioMode === "cover-v2" || audioMode === "cover-v3";
  const placeholder = isCover ? coverGoalFor(goal).placeholder : "dreamy synthpop, warm analog bass, breathy female vocals";
  const chips = [...styleSuggestions.slice(seed % styleSuggestions.length), ...styleSuggestions.slice(0, seed % styleSuggestions.length)];

  const runEnhance = () => {
    const source = styles.trim();
    if (!source) return;
    const remake = audioMode && attached && audioMode !== "sample" ? { mode: audioMode, goal: isCover ? goal : null, caption: attached.caption, lyrics: attached.lyrics, instrumental: attached.instrumental } : null;
    enhance.mutate(
      { styles: source, lyrics, instrumental, source: remake },
      {
        onSuccess: (r) => {
          setBefore(styles);
          set({ styles: r.styles.slice(0, 1000) });
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const edit = (value: string) => {
    setBefore(null);
    set({ styles: value });
  };

  return (
    <ResizableCard
      title="Styles"
      collapsed={collapsed}
      onToggle={() => toggleCard("styles")}
      height={height}
      minHeight={60}
      onHeightChange={(h) => setHeight("styles", h)}
      actions={<SavedStylesButton current={styles} onPick={edit} />}
      footer={
        <div className="flex items-center pr-4 pb-4">
          <div className="flex shrink-0 items-center gap-2 pl-4">
            <Button variant="aura" size="icon-sm" aria-label="Enhance style prompt" disabled={!styles.trim() || enhance.isPending} onClick={runEnhance} className="rounded-full">
              {enhance.isPending ? <Loader2 size={16} strokeWidth={2} className="animate-spin" /> : <Sparkles size={16} strokeWidth={2} />}
            </Button>
            {before !== null && (
              <Button variant="standard" size="icon" aria-label="Undo enhance" onClick={() => edit(before)}>
                <Undo2 size={16} strokeWidth={1.75} />
              </Button>
            )}
            <Button variant="standard" size="icon" aria-label="Refresh recommended styles" onClick={() => setSeed((n) => n + 5)}>
              <RefreshCw size={16} strokeWidth={1.75} />
            </Button>
          </div>
          <ChipRow items={chips} onPick={(chip) => edit(appendStyle(styles, chip))} className="ml-2" />
        </div>
      }
    >
      <textarea
        value={styles}
        onChange={(e) => edit(e.target.value.slice(0, 1000))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        spellCheck={false}
        disabled={enhance.isPending}
        className={cardTextarea}
      />
      <CardCounter count={styles.length} max={1000} visible={focused} />
    </ResizableCard>
  );
}
