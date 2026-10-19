import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RotateCcw, Sparkles, Trash2, WandSparkles } from "lucide-react";
import type { ScoreRevision, Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreate, useSong } from "@/features/songs/use-songs";
import { ScoreEditor } from "@/features/score/score-editor";
import { hasChords, scoreKeys, useDropRevision } from "@/features/score/use-score";

type Tab = "notes" | "score" | "style" | "lyrics";
type Props = { revision: ScoreRevision; base: Song | null; sessionId: string; label: (songId: string | null) => string };

function Changed({ on, children }: { on: boolean; children: string }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px]", on ? "bg-accent-brand/15 text-foreground-primary" : "bg-background-glass-thin text-foreground-inactive line-through")}>{children}</span>;
}

export function ProposalCard({ revision, base, sessionId, label }: Props) {
  const p = revision.proposal;
  const client = useQueryClient();
  const create = useCreate();
  const drop = useDropRevision(sessionId);
  const rendered = useSong(revision.songId).data?.song ?? null;
  const [tab, setTab] = useState<Tab>("notes");
  const [abc, setAbc] = useState(p.abc);
  const [style, setStyle] = useState(p.style);
  const [lyrics, setLyrics] = useState(p.lyrics);
  const [keepSeed, setKeepSeed] = useState(true);
  const edited = abc !== p.abc || style !== p.style || lyrics !== p.lyrics;
  const tabs: { value: Tab; label: string }[] = [
    { value: "notes", label: "Notes" },
    { value: "score", label: "Score" },
    { value: "style", label: "Style" },
    { value: "lyrics", label: "Lyrics" },
  ];

  const render = () => {
    if (!base) return toast.error("The version this was based on is gone");
    const instrumental = lyrics.trim() === "[Instrumental]" || !lyrics.trim();
    create.mutate(
      {
        mode: "advanced",
        styles: style,
        lyrics: instrumental ? "" : lyrics,
        instrumental,
        title: p.title || base.title,
        workspaceId: base.workspaceId,
        modelTier: "yue2",
        seed: keepSeed && base.seed >= 0 ? base.seed : -1,
        yue2: { cot: abc.trim() ? (hasChords(abc) ? "full" : "melody") : null, abc: abc.trim(), revisionId: revision.id },
      },
      {
        onSuccess: () => {
          void client.invalidateQueries({ queryKey: scoreKeys.session(sessionId) });
          toast.success("Rendering the new version");
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <li className="flex flex-col gap-3">
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-background-tertiary px-4 py-2.5 text-sm wrap-anywhere">
        <span className="mb-0.5 block text-[11px] text-foreground-tertiary">On {label(revision.baseId)}</span>
        {revision.feedback}
      </div>
      <div className="flex flex-col gap-3 rounded-2xl rounded-bl-md bg-background-fog-thin p-4">
        <div className="flex flex-wrap items-center gap-2">
          <WandSparkles size={15} strokeWidth={1.75} className="text-foreground-tertiary" />
          <span className="text-xs text-foreground-tertiary">{revision.model || "Score agent"}</span>
          <span className="ml-auto flex flex-wrap gap-1">
            <Changed on={p.changed.score}>Score</Changed>
            <Changed on={p.changed.style}>Style</Changed>
            <Changed on={p.changed.lyrics}>Lyrics</Changed>
          </span>
        </div>
        <SegmentedTabs ariaLabel="Proposal part" value={tab} onChange={setTab} tabs={tabs} className="w-full" />
        {tab === "notes" && (
          <div className="flex flex-col gap-2">
            <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-foreground-secondary">{p.notes || "The agent did not leave notes."}</p>
            {p.issues.length > 0 && (
              <p className="flex items-start gap-1.5 text-xs text-accent-warning">
                <AlertTriangle size={14} strokeWidth={1.75} className="mt-px shrink-0" />
                The score still has {p.issues.length} bar {p.issues.length === 1 ? "problem" : "problems"}, check the Score tab before rendering.
              </p>
            )}
          </div>
        )}
        {tab === "score" &&
          (abc ? <ScoreEditor abc={abc} onChange={setAbc} title={`${p.title || base?.title || "Revision"} score`} bodyClassName="max-h-[26rem]" /> : <p className="text-sm text-foreground-tertiary">No score, YuE2 plans this version itself.</p>)}
        {tab === "style" && <textarea value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Style" rows={4} className="w-full resize-y rounded-xl bg-background-glass-thin p-3 text-sm outline-none" />}
        {tab === "lyrics" && <textarea value={lyrics} onChange={(e) => setLyrics(e.target.value)} aria-label="Lyrics" rows={12} className="w-full resize-y rounded-xl bg-background-glass-thin p-3 text-sm leading-6 outline-none" />}
        <div className="flex flex-wrap items-center gap-2 border-t border-border-primary pt-3">
          {rendered ? (
            <span className="min-w-0 flex-1 truncate text-xs text-foreground-tertiary">Rendered as {label(rendered.id)}</span>
          ) : (
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs text-foreground-tertiary">
              <input type="checkbox" checked={keepSeed} onChange={(e) => setKeepSeed(e.target.checked)} className="accent-current" />
              Keep the seed of {label(revision.baseId)}
            </label>
          )}
          {edited && (
            <Button variant="tertiary" size="xs" onClick={() => {
                setAbc(p.abc);
                setStyle(p.style);
                setLyrics(p.lyrics);
              }}>
              <RotateCcw size={13} strokeWidth={1.75} />
              Undo my edits
            </Button>
          )}
          {!rendered && (
            <Button variant="tertiary" size="icon-xs" aria-label="Discard this revision" onClick={() => drop.mutate(revision.id)} disabled={drop.isPending}>
              <Trash2 size={14} strokeWidth={1.75} />
            </Button>
          )}
          <Button variant={rendered ? "standard" : "aura"} size="sm" onClick={render} disabled={create.isPending || !base}>
            {create.isPending ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} strokeWidth={2} />}
            {rendered ? "Render again" : "Render"}
          </Button>
        </div>
      </div>
    </li>
  );
}
