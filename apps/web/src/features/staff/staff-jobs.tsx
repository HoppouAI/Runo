import { Ban, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { progressFraction, tierInfo, type ModelTier, type StaffJob } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { etaText } from "@/features/engine/progress-store";
import { useStaffCancel, useStaffJobs } from "./use-staff";

const kindWord: Record<string, string> = { song: "Song", cover: "Cover", remaster: "Remaster", extend: "Extend", replace: "Edit", stem: "Stems", layer: "Add part", upload: "Upload" };

const phaseWord: Record<string, string> = { queued: "Waiting", compose: "Composing", encode: "Reading the source", analyze: "Listening", render: "Rendering", decode: "Decoding", save: "Saving" };

function modelName(tier: string) {
  return tier in tierInfo ? tierInfo[tier as ModelTier].label : tier;
}

function Owner({ job }: { job: StaffJob }) {
  if (!job.owner) return <span className="text-xs text-foreground-tertiary">Unknown</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <UserAvatar user={job.owner} className="size-6" />
      <span className="truncate text-xs text-foreground-secondary">{job.owner.displayName}</span>
    </span>
  );
}

function Chips({ job }: { job: StaffJob }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-foreground-tertiary">
      {job.kind && <span className="rounded-md bg-background-glass-thin px-1.5 py-0.5">{kindWord[job.kind] ?? job.kind}</span>}
      {job.modelTier && job.kind !== "upload" && <span className="rounded-md bg-background-glass-thin px-1.5 py-0.5">{modelName(job.modelTier)}</span>}
      {job.songs > 1 && <span className="rounded-md bg-background-glass-thin px-1.5 py-0.5">{job.songs} clips</span>}
    </span>
  );
}

function ActiveCard({ job }: { job: StaffJob }) {
  const cancel = useStaffCancel();
  const running = job.position === 0;
  const p = job.progress;
  const fraction = running && p ? progressFraction(p) : 0;
  const left = Math.max(0, job.estimate - job.elapsed);
  const status = running
    ? [job.where ? `On ${job.where}` : "", p ? p.detail || phaseWord[p.phase] : "Starting", job.estimate > 0 ? etaText(left) : ""].filter(Boolean).join(", ")
    : job.position > 0
      ? `#${job.position} in the ${job.lane === "import" ? "import" : "create"} queue`
      : "Waiting";
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl bg-background-glass-thin p-4", running && "ring-1 ring-accent-brand/40")}>
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", running ? "bg-accent-brand/15 text-accent-brand" : "bg-background-glass-thick text-foreground-tertiary")}>
          {running ? <Loader2 size={16} className="animate-spin" /> : <Clock size={16} />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-sm font-medium text-foreground-primary" title={job.label}>
            {job.label || "Untitled"}
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Owner job={job} />
            <Chips job={job} />
          </div>
        </div>
        {job.lane === "create" && (
          <Button variant="tertiary" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(job.id, { onError: (e) => toast.error(e.message) })}>
            <Ban size={14} />
            Cancel
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="min-w-0 truncate text-foreground-secondary">{status}</span>
          <span className="shrink-0 font-mono text-foreground-tertiary">
            {running ? `${Math.round(fraction * 100)}%, ${formatDuration(job.elapsed)}` : job.estimate > 0 ? `about ${formatDuration(job.estimate)} of work` : ""}
          </span>
        </div>
        {running && (
          <div className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
            <div className="h-full rounded-full bg-accent-brand transition-[width] duration-700" style={{ width: `${Math.max(2, fraction * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

const endIcon = {
  done: <CheckCircle2 size={16} className="text-accent-success" />,
  failed: <XCircle size={16} className="text-accent-error" />,
  cancelled: <Ban size={16} className="text-foreground-tertiary" />,
};

function took(job: StaffJob) {
  if (!job.startedAt || !job.finishedAt) return "";
  return formatDuration(Math.max(0, (Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 1000));
}

function RecentRow({ job }: { job: StaffJob }) {
  const icon = endIcon[job.stage as keyof typeof endIcon] ?? <Clock size={16} className="text-foreground-tertiary" />;
  return (
    <div className="flex items-start gap-3 border-b border-border-primary px-4 py-3 last:border-b-0">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-sm text-foreground-primary" title={job.label}>
            {job.label || "Untitled"}
          </span>
          <Chips job={job} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-tertiary">
          <Owner job={job} />
          <span>{formatRelative(job.finishedAt ?? job.createdAt)}</span>
          {took(job) && <span>took {took(job)}</span>}
        </div>
        {job.stage === "failed" && job.error && <p className="text-xs break-words text-accent-error">{job.error}</p>}
      </div>
    </div>
  );
}

export function StaffJobsTab() {
  const jobs = useStaffJobs();
  const active = jobs.data?.active ?? [];
  const recent = jobs.data?.recent ?? [];
  const running = active.filter((j) => j.position === 0).length;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-medium">Generating now</h2>
          <span className="text-xs text-foreground-tertiary">{active.length === 0 ? "Nothing in the queue" : `${running} running, ${active.length - running} waiting`}</span>
        </div>
        {jobs.isLoading && <p className="text-sm text-foreground-tertiary">Loading the queue</p>}
        {!jobs.isLoading && active.length === 0 && <p className="rounded-xl bg-background-glass-thin px-4 py-6 text-center text-sm text-foreground-tertiary">The server is idle right now.</p>}
        <div className="grid gap-3 lg:grid-cols-2">
          {active.map((job) => (
            <ActiveCard key={job.id} job={job} />
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-medium">Recently finished</h2>
        <div className="rounded-xl bg-background-glass-thin">
          {recent.length === 0 && !jobs.isLoading && <p className="px-4 py-6 text-center text-sm text-foreground-tertiary">No finished jobs yet.</p>}
          {recent.map((job) => (
            <RecentRow key={job.id} job={job} />
          ))}
        </div>
      </section>
    </div>
  );
}
