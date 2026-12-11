import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Minus, PenLine, Plus, RotateCcw, ScrollText, X } from "lucide-react";
import { evenBars, yue2ArrangementInfo, yue2KeepMax, yue2LyricFitInfo, yue2ScoreModeInfo, type Yue2ScoreMode } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { ScoreEditor, ScoreSummary } from "./score-editor";
import { midiUrl, scoreKeys, useSourceScore, useTaskRunner, useTranscribe } from "./use-score";

type Info = { label: string; body: string };

function saveUrl(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  a.click();
}

function OptionRow<T extends string>({ ariaLabel, value, onChange, info }: { ariaLabel: string; value: T; onChange: (v: T) => void; info: Record<T, Info> }) {
  const options = (Object.keys(info) as T[]).map((v) => ({ value: v, label: info[v].label }));
  return (
    <div className="flex items-center gap-1">
      <SlideTabs ariaLabel={ariaLabel} value={value} onChange={onChange} options={options} className="flex-1" />
      <InfoTip label={`About ${info[value].label}`}>
        <p className="font-medium text-foreground-primary">{info[value].label}</p>
        <p>{info[value].body}.</p>
      </InfoTip>
    </div>
  );
}

const titleCase = (s: string) => s.replace(/(^|[^a-z])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

function sectionNames(abc: string) {
  return [...abc.matchAll(/^% (.+)$/gm)].map((m) => (m[1] ?? "").trim()).filter((label) => label && !/^(silence|end)\b/i.test(label));
}

function KeepRow({ abc }: { abc: string }) {
  const keep = useCreateStore((s) => s.yue2Keep);
  const set = useCreateStore((s) => s.set);
  const names = sectionNames(abc);
  const max = names.length > 1 ? names.length - 1 : yue2KeepMax;
  const value = Math.min(keep, max);
  useEffect(() => {
    if (keep > max) set({ yue2Keep: max });
  }, [keep, max]);
  return (
    <div className="flex items-center gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-background-glass-thin py-1 pr-2 pl-3">
        <span className="shrink-0 text-xs text-foreground-secondary">Keep the first</span>
        <Button variant="tertiary" size="icon-xs" aria-label="Keep one section less" disabled={value <= 1} onClick={() => set({ yue2Keep: value - 1 })}>
          <Minus size={13} strokeWidth={2} />
        </Button>
        <span className="w-4 shrink-0 text-center text-sm tabular-nums">{value}</span>
        <Button variant="tertiary" size="icon-xs" aria-label="Keep one section more" disabled={value >= max} onClick={() => set({ yue2Keep: value + 1 })}>
          <Plus size={13} strokeWidth={2} />
        </Button>
        <span className="min-w-0 flex-1 truncate text-xs text-foreground-tertiary">{names.length > 0 ? names.slice(0, value).map(titleCase).join(", ") : value === 1 ? "section" : "sections"}</span>
      </div>
      <InfoTip label="About Continue Melody">
        <p className="font-medium text-foreground-primary">Continue Melody</p>
        <p>YuE2 keeps these opening sections note for note, then composes the rest of the song itself in your style. Transcribe now to see which sections the song has.</p>
      </InfoTip>
    </div>
  );
}

export function MashupScore({ flash = false }: { flash?: boolean }) {
  const mode = useCreateStore((s) => s.yue2Cover);
  const fit = useCreateStore((s) => s.yue2Fit);
  const set = useCreateStore((s) => s.set);
  if (flash) {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-background-glass-thin p-3">
        <div className="-my-1 flex items-center gap-1.5">
          <ScrollText size={15} strokeWidth={1.75} className="text-foreground-tertiary" />
          <span className="text-sm">Score</span>
          <InfoTip label="How Flash mashups work">
            Both songs get written down as lead sheets when you hit Create. The first song keeps its form, intro, verses and all, and its choruses are swapped for the second song's, moved into the first song's key and tempo. Flash plans the song, then plays that combined score in your styles.
          </InfoTip>
        </div>
        <p className="px-1 text-xs text-foreground-tertiary">Leave the lyrics empty to keep each section's own words, or write your own.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-background-glass-thin p-3">
      <div className="-my-1 flex items-center gap-1.5">
        <ScrollText size={15} strokeWidth={1.75} className="text-foreground-tertiary" />
        <span className="text-sm">Score</span>
        <InfoTip label="How YuE2 mashups work">
          YuE2 writes down both melodies when you hit Create. The first song keeps its form, intro, verses and all, and its choruses are swapped for the second song's, moved into the first song's key and tempo. Then YuE2 sings it all as one song in your style.
        </InfoTip>
      </div>
      <OptionRow ariaLabel="What YuE2 keeps from the songs" value={mode} onChange={(next) => set({ yue2Cover: next })} info={yue2ScoreModeInfo} />
      <OptionRow ariaLabel="How your lyrics meet the score" value={fit} onChange={(next) => set({ yue2Fit: next })} info={yue2LyricFitInfo} />
      <p className="px-1 text-xs text-foreground-tertiary">Leave the lyrics empty to keep each section's own words, or write your own.</p>
    </div>
  );
}

export function CoverScore({ songId, title, continuation = false, flash = false, own = "" }: { songId: string; title: string; continuation?: boolean; flash?: boolean; own?: string }) {
  const picked = useCreateStore((s) => s.yue2Cover);
  const mode = flash ? "full" : picked;
  const arrange = useCreateStore((s) => s.yue2Arrange);
  const fit = useCreateStore((s) => s.yue2Fit);
  const edited = useCreateStore((s) => s.yue2Abc);
  const even = useCreateStore((s) => s.yue2EvenBars);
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
  const raw = own || source.data?.abc || "";
  const evened = useMemo(() => evenBars(raw), [raw]);
  const odd = evened.dropped.length;
  const abc = even && !own && !flash ? evened.abc : raw;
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
      <div className="-my-1 flex items-center gap-1.5">
        <ScrollText size={15} strokeWidth={1.75} className="text-foreground-tertiary" />
        <span className="text-sm">Score</span>
        {flash ? (
          <InfoTip label="How Flash covers work">The source is written down as a lead sheet, melody and chords with its sections, tempo and key. Flash plans the song first, then plays this score in your styles and lyrics instead of writing its own, so the tune stays and everything else changes. Edit the score to change notes or chords before you create.</InfoTip>
        ) : continuation ? (
          <InfoTip label="How Continue Melody works">YuE2 writes down the melody, keeps the opening sections you pick exactly as they are, then writes the rest of the score itself and sings the whole song in your style.</InfoTip>
        ) : (
          <InfoTip label="How YuE2 covers work">
            YuE2 writes down the melody, then sings it again with your lyrics and style. Audio Influence in More Options lets it hear a clip of the original first, so some of its singer, groove and mix comes along.
          </InfoTip>
        )}
      </div>
      {!flash && <OptionRow ariaLabel="What YuE2 keeps from the source" value={mode} onChange={switchMode} info={yue2ScoreModeInfo} />}
      {continuation ? (
        <KeepRow abc={score} />
      ) : changed ? (
        <p className="px-1 text-xs text-foreground-tertiary">Your edited score is {flash ? "played" : "sung"} as written, its own sections, tempo and key included.</p>
      ) : flash ? null : (
        <OptionRow ariaLabel="How YuE2 arranges the cover" value={arrange} onChange={(next) => set({ yue2Arrange: next })} info={yue2ArrangementInfo} />
      )}
      {!flash && <OptionRow ariaLabel="How your lyrics meet the score" value={fit} onChange={(next) => set({ yue2Fit: next })} info={yue2LyricFitInfo} />}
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
          <p className="min-w-0 flex-1 px-1 text-xs text-foreground-tertiary">Transcribed when you hit Create, or now to read or edit it first.</p>
          <Button variant="standard" size="xs" onClick={() => start(false)}>
            <PenLine size={14} strokeWidth={1.75} />
            Transcribe now
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-left">
            <ChevronDown size={14} strokeWidth={2} className={cn("shrink-0 transition-transform", !open && "-rotate-90")} />
            <span className="shrink-0 text-xs text-foreground-secondary">{changed ? "Your edit" : own ? "Its own score" : "Transcribed"}</span>
            <ScoreSummary abc={score} />
          </button>
          {changed && (
            <Button variant="tertiary" size="xs" onClick={() => set({ yue2Abc: "" })}>
              <RotateCcw size={13} strokeWidth={1.75} />
              Revert
            </Button>
          )}
          {!own && (
            <Button variant="tertiary" size="xs" onClick={() => start(true)} disabled={!abc && !!edited}>
              Redo transcription
            </Button>
          )}
        </div>
      )}
      {!busy && !changed && !own && !flash && odd > 0 && (
        <div className="flex items-center gap-2 px-1">
          <Switch checked={even} onChange={(next) => set({ yue2EvenBars: next })} label="Drop odd bars" size="sm" />
          <span className="min-w-0 flex-1 truncate text-xs text-foreground-secondary">
            Drop {odd} odd {odd === 1 ? "bar" : "bars"}
          </span>
          <InfoTip label="About odd bars">
            <p className="font-medium text-foreground-primary">Drop odd bars</p>
            <p>The transcriber found {odd === 1 ? "a bar" : "bars"} only a beat or two long, where the source stretched a phrase. Those make {flash ? "the model" : "YuE2"} lose the beat and speed up. On keeps every bar the same length, and leaves out those few beats.</p>
          </InfoTip>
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
    </div>
  );
}
