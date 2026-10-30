import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, PenLine, RotateCcw, ScrollText, X } from "lucide-react";
import { yue2ArrangementInfo, yue2ScoreModeInfo, type Yue2Arrangement, type Yue2ScoreMode } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { ScoreEditor, ScoreSummary } from "./score-editor";
import { midiUrl, scoreKeys, useSourceScore, useTaskRunner, useTranscribe } from "./use-score";

const modeTabs = (Object.keys(yue2ScoreModeInfo) as Yue2ScoreMode[]).map((value) => ({ value, label: yue2ScoreModeInfo[value].label }));
const arrangeTabs = (Object.keys(yue2ArrangementInfo) as Yue2Arrangement[]).map((value) => ({ value, label: yue2ArrangementInfo[value].label }));

function saveUrl(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  a.click();
}

export function CoverScore({ songId, title }: { songId: string; title: string }) {
  const mode = useCreateStore((s) => s.yue2Cover);
  const arrange = useCreateStore((s) => s.yue2Arrange);
  const edited = useCreateStore((s) => s.yue2Abc);
  const set = useCreateStore((s) => s.set);
  const client = useQueryClient();
  const source = useSourceScore(songId, mode);
  const transcribe = useTranscribe(songId, mode);
  const [open, setOpen] = useState(false);
  const runner = useTaskRunner((task) => {
    void client.invalidateQueries({ queryKey: scoreKeys.source(songId, mode) });
    if (task.state === "failed") toast.error(task.error || "The melody could not be transcribed");
    if (task.state === "done") setOpen(true);
  });
  const pending = source.data?.task;
  const follow = runner.follow;
  useEffect(() => {
    if (pending && (pending.state === "queued" || pending.state === "running")) follow(pending);
  }, [pending?.id]);
  const abc = source.data?.abc ?? "";
  const busy = runner.running || transcribe.isPending;
  const score = edited || abc;
  const changed = !!edited && edited !== abc;

  const switchMode = (next: Yue2ScoreMode) => {
    if (next === mode) return;
    if (edited) toast.info("Your edited score was for the other mode, so it was dropped");
    set({ yue2Cover: next, yue2Abc: "" });
  };
  const start = (force: boolean) => transcribe.mutate(force, { onSuccess: runner.follow, onError: (err) => toast.error(err.message) });

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-background-glass-thin p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm">
          <ScrollText size={15} strokeWidth={1.75} className="text-foreground-tertiary" />
          Score
        </span>
        <SegmentedTabs ariaLabel="What YuE2 keeps from the source" value={mode} onChange={switchMode} tabs={modeTabs} className="ml-auto w-full sm:w-80" />
      </div>
      <p className="text-xs text-foreground-tertiary">{yue2ScoreModeInfo[mode].body}.</p>
      {!changed && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Arrangement</span>
            <SegmentedTabs ariaLabel="How YuE2 arranges the cover" value={arrange} onChange={(next) => set({ yue2Arrange: next })} tabs={arrangeTabs} className="ml-auto w-full sm:w-80" />
          </div>
          <p className="text-xs text-foreground-tertiary">{yue2ArrangementInfo[arrange].body}.</p>
        </>
      )}
      {busy ? (
        <div className="flex items-center gap-2 rounded-lg bg-background-glass-thin px-3 py-2 text-xs text-foreground-secondary">
          <Loader2 size={14} className="animate-spin" />
          <span className="min-w-0 flex-1 truncate">{runner.task?.detail || "Waiting for the engine"}</span>
          {runner.running && (
            <Button variant="tertiary" size="icon-xs" aria-label="Stop transcribing" onClick={runner.cancel}>
              <X size={14} strokeWidth={1.75} />
            </Button>
          )}
        </div>
      ) : !abc && !edited ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-foreground-tertiary">YuE2 writes the melody down when you hit Create. Transcribe it now to read or edit it first.</p>
          <Button variant="standard" size="xs" onClick={() => start(false)}>
            <PenLine size={14} strokeWidth={1.75} />
            Transcribe now
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
            <ChevronDown size={14} strokeWidth={2} className={cn("shrink-0 transition-transform", !open && "-rotate-90")} />
            <span className="shrink-0 text-xs text-foreground-secondary">{changed ? "Your edit" : "Transcribed"}</span>
            <ScoreSummary abc={score} />
          </button>
          {changed && (
            <Button variant="tertiary" size="xs" onClick={() => set({ yue2Abc: "" })}>
              <RotateCcw size={13} strokeWidth={1.75} />
              Revert
            </Button>
          )}
          <Button variant="tertiary" size="xs" onClick={() => start(true)} disabled={!abc && !!edited}>
            Redo transcription
          </Button>
        </div>
      )}
      {open && score && !busy && (
        <ScoreEditor
          abc={score}
          onChange={(next) => set({ yue2Abc: next })}
          title={`${title} score`}
          bodyClassName="max-h-96"
          extraDownloads={source.data?.hasMidi ? [{ label: "MIDI timed to the source", onClick: () => saveUrl(midiUrl(songId, mode)) }] : []}
        />
      )}
      {changed && <p className="text-xs text-foreground-tertiary">YuE2 sings your edited score as written, with its own sections, tempo and key.</p>}
    </div>
  );
}
