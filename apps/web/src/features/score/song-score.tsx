import { useState } from "react";
import { useNavigate } from "react-router";
import { Expand, Sparkles, WandSparkles } from "lucide-react";
import type { Song, Yue2ScoreOrigin } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { useSees } from "@/features/auth/use-parts";
import { useCreateStore } from "@/features/create/create-store";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { AbcSheet } from "./abc-sheet";
import { ScoreEditor, ScoreSummary } from "./score-editor";
import { useSongScore } from "./use-score";

const originLabel = (flash: boolean): Record<Yue2ScoreOrigin, string> => ({ planned: flash ? "Written by Flash" : "Written by YuE2", written: "Written by the score writer", supplied: "Your score", transcribed: "Transcribed from the source", source: "The source song's own score", none: "" });

export function SongScoreCard({ song }: { song: Song }) {
  const navigate = useNavigate();
  const flash = song.modelTier === "flash";
  const scored = (song.modelTier === "yue2" || flash) && song.status === "done";
  const score = useSongScore(scored ? song.id : null);
  const settings = useSettings();
  const update = useUpdateSettings();
  const canCreate = useSees()("create");
  const [open, setOpen] = useState(false);
  if (!scored || !score.data) return null;
  const { abc, origin } = score.data;
  const tier = flash ? "flash" : "yue2";

  const useInCreate = () => {
    useCreateStore.getState().set({ mode: "advanced", styles: song.caption, lyrics: song.instrumental ? "" : song.lyrics, instrumental: song.instrumental, audio: null, yue2Abc: abc, title: "", workspaceId: song.workspaceId });
    if (settings.data?.modelTier !== tier) update.mutate({ modelTier: tier, customModel: "" });
    void navigate("/create");
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4">
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs leading-4 text-foreground-tertiary">Score</span>
          {abc ? <ScoreSummary abc={abc} /> : <span className="text-xs text-foreground-tertiary">{flash ? "Flash made this one without a score" : "YuE2 sang this one without a score"}</span>}
        </div>
        {abc && (
          <Button variant="tertiary" size="icon-xs" aria-label="Open the score" onClick={() => setOpen(true)}>
            <Expand size={14} strokeWidth={1.75} />
          </Button>
        )}
      </div>
      {abc && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Open the score" className="relative max-h-36 overflow-hidden rounded-lg text-left after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-12 after:bg-linear-to-b after:from-transparent after:to-[#fbfaf7]">
          <AbcSheet abc={abc} compact />
        </button>
      )}
      <div className={cn("grid gap-2", flash ? "grid-cols-1" : "grid-cols-2", !canCreate && "hidden")}>
        {!flash && (
          <Button variant="standard" size="sm" onClick={() => void navigate(`/revise/${song.id}`)}>
            <WandSparkles size={14} strokeWidth={1.75} />
            Revise
          </Button>
        )}
        <Button variant="standard" size="sm" onClick={useInCreate} disabled={!abc}>
          <Sparkles size={14} strokeWidth={1.75} />
          Use in Create
        </Button>
      </div>
      {abc && (
        <DialogShell open={open} onOpenChange={setOpen} label="Score" className="h-[92vh] max-w-6xl rounded-2xl">
          <div className="flex items-start justify-between gap-4 p-5 pb-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-lg font-medium wrap-anywhere">{song.title}</h2>
              <p className="text-sm text-foreground-tertiary">{originLabel(flash)[origin] || "Score"}</p>
            </div>
            <DialogClose />
          </div>
          <ScoreEditor abc={abc} title={`${song.title} score`} sheetTitle={song.title} className="min-h-0 flex-1 px-5 pb-5" bodyClassName="min-h-0 flex-1" singer={flash ? "Flash" : "YuE2"} />
        </DialogShell>
      )}
    </div>
  );
}
