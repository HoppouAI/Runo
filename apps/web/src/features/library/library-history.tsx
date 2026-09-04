import { Link } from "react-router";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import type { Job } from "@opensuno/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useCancelJob, useJobs } from "@/features/songs/use-songs";

const stageLabel: Record<Job["stage"], string> = {
  queued: "Waiting in line",
  lm: "Writing the song",
  encode: "Reading the audio",
  synth: "Making the sound",
  decode: "Decoding",
  post: "Finishing up",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

function StageIcon({ stage }: { stage: Job["stage"] }) {
  if (stage === "done") return <CheckCircle2 size={18} strokeWidth={1.75} className="text-accent-success" />;
  if (stage === "failed") return <XCircle size={18} strokeWidth={1.75} className="text-accent-error" />;
  if (stage === "cancelled") return <Clock size={18} strokeWidth={1.75} className="text-foreground-tertiary" />;
  return <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-accent-brand" />;
}

function duration(job: Job) {
  if (!job.startedAt || !job.finishedAt) return "";
  const secs = Math.round((new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime()) / 1000);
  return secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
}

function JobRow({ job, active }: { job: Job; active: boolean }) {
  const cancel = useCancelJob();
  const took = duration(job);
  return (
    <div className={cn("flex h-18 items-center gap-4 rounded-[1.25rem] p-3 transition-colors hover:bg-background-fog-thin")}>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background-tertiary">
        <StageIcon stage={job.stage} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{job.label || "Untitled"}</span>
        <span className={cn("truncate text-xs", job.stage === "failed" ? "text-accent-error" : "text-foreground-inactive")}>
          {job.stage === "failed" && job.error ? job.error : stageLabel[job.stage]}
          {job.songIds.length > 1 ? `, ${job.songIds.length} clips` : ""}
          {took ? `, took ${took}` : ""}
          {`, ${formatRelative(job.createdAt)}`}
        </span>
      </div>
      {active ? (
        <Button variant="standard" size="sm" onClick={() => cancel.mutate(job.id)} disabled={cancel.isPending}>
          Cancel
        </Button>
      ) : (
        job.songIds[0] && (
          <Link to={`/song/${job.songIds[0]}`} className={buttonClass("standard", "sm")}>
            Open
          </Link>
        )
      )}
    </div>
  );
}

export function LibraryHistory() {
  const jobs = useJobs();
  if (jobs.isError) return <EmptyState title="Could not load history" body={jobs.error.message} />;
  const active = jobs.data?.active ?? [];
  const recent = (jobs.data?.recent ?? []).filter((j) => !active.some((a) => a.id === j.id));
  if (jobs.data && active.length === 0 && recent.length === 0) return <EmptyState title="Nothing generated yet" body="Every Create run shows up here with how long it took." />;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6">
      {active.length > 0 && <p className="mb-2 px-3 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">In progress</p>}
      {active.map((j) => (
        <JobRow key={j.id} job={j} active />
      ))}
      {recent.length > 0 && <p className={cn("mb-2 px-3 text-xs font-medium tracking-wide text-foreground-tertiary uppercase", active.length > 0 && "mt-6")}>Recent</p>}
      {recent.map((j) => (
        <JobRow key={j.id} job={j} active={false} />
      ))}
    </div>
  );
}
