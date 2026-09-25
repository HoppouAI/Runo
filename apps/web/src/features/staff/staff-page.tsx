import { useState } from "react";
import { Eye } from "lucide-react";
import type { UserRole, UserStats } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { PageTitle, Panel } from "@/components/ui/panel";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatBytes, formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useImpersonate, useMe, useSetRole, useUserStats } from "@/features/auth/use-auth";

const roleOptions: { value: UserRole; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "user", label: "User" },
  { value: "pending", label: "Waiting" },
  { value: "banned", label: "Banned" },
];

const made = (s: UserStats) => s.songs + s.covers + s.remasters + s.extends + s.edits + s.stems;
const other = (s: UserStats) => s.remasters + s.extends + s.edits + s.stems;

const sorts = {
  storage: { label: "Most storage", key: (s: UserStats) => s.storageBytes },
  made: { label: "Most songs", key: made },
  recent: { label: "Recently active", key: (s: UserStats) => Date.parse(s.user.lastSeenAt ?? s.lastSongAt ?? s.user.createdAt) },
  newest: { label: "Newest accounts", key: (s: UserStats) => Date.parse(s.user.createdAt) },
} as const;

type SortKey = keyof typeof sorts;

const grid = "grid grid-cols-[minmax(14rem,2fr)_7.5rem_repeat(6,minmax(4.5rem,1fr))_7rem] items-center gap-3";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-background-glass-thin px-4 py-3">
      <span className="text-xs text-foreground-tertiary">{label}</span>
      <span className="font-mono text-xl text-foreground-primary">{value}</span>
    </div>
  );
}

function Num({ value }: { value: number }) {
  return <span className="text-right font-mono text-sm text-foreground-primary">{value.toLocaleString()}</span>;
}

export function StaffPage() {
  const stats = useUserStats();
  const me = useMe();
  const setRole = useSetRole();
  const impersonate = useImpersonate();
  const [sort, setSort] = useState<SortKey>("storage");
  const rows = [...(stats.data ?? [])].sort((a, b) => sorts[sort].key(b) - sorts[sort].key(a));
  const sum = (f: (s: UserStats) => number) => rows.reduce((t, s) => t + f(s), 0);

  const changeRole = (id: string, role: UserRole) => setRole.mutate({ id, role }, { onError: (e) => toast.error(e.message) });
  const viewAs = (id: string) => impersonate.mutate(id, { onError: (e) => toast.error(e.message) });

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <PageTitle>Staff</PageTitle>
            <p className="text-sm text-foreground-tertiary">Everyone on this server, what they made and how much space it takes. View as someone to see exactly what they see.</p>
          </div>
          <Select size="sm" ariaLabel="Sort people" value={sort} onChange={setSort} options={(Object.keys(sorts) as SortKey[]).map((k) => ({ value: k, label: sorts[k].label }))} />
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="People" value={String(rows.length)} />
          <Stat label="Songs made" value={sum(made).toLocaleString()} />
          <Stat label="Covers" value={sum((s) => s.covers).toLocaleString()} />
          <Stat label="Uploads" value={sum((s) => s.uploads).toLocaleString()} />
          <Stat label="Hours of audio" value={(sum((s) => s.minutes) / 60).toFixed(1)} />
          <Stat label="Storage" value={formatBytes(sum((s) => s.storageBytes))} />
        </div>

        <div className="grid gap-2 md:grid-cols-2 xl:hidden">
          {rows.map((s) => {
            const self = s.user.id === me?.id;
            return (
              <div key={s.user.id} className="flex flex-col gap-3 rounded-xl bg-background-glass-thin p-4">
                <div className="flex items-center gap-3">
                  <UserAvatar user={s.user} className="size-10" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-foreground-primary">
                      {s.user.displayName}
                      {self && <span className="ml-1.5 text-xs font-normal text-foreground-tertiary">(you)</span>}
                    </span>
                    <span className="truncate text-xs text-foreground-tertiary">
                      {s.user.discordLinked ? `@${s.user.username}` : "Not linked"}
                      {s.user.lastSeenAt ? `, seen ${formatRelative(s.user.lastSeenAt)}` : ""}
                    </span>
                  </div>
                  <span className="font-mono text-sm text-foreground-primary">{formatBytes(s.storageBytes)}</span>
                </div>
                <p className="text-xs text-foreground-tertiary">
                  {s.songs.toLocaleString()} songs, {s.covers.toLocaleString()} covers, {s.uploads.toLocaleString()} uploads, {other(s).toLocaleString()} other, {s.minutes.toLocaleString()} min
                  {s.activeJobs > 0 ? `, ${s.activeJobs} in queue` : ""}
                </p>
                <div className="flex items-center gap-2">
                  <Select size="sm" ariaLabel={`Role for ${s.user.displayName}`} value={s.user.role} options={roleOptions} disabled={self || s.user.id === "local" || setRole.isPending} onChange={(role) => changeRole(s.user.id, role)} className="flex-1" />
                  <Button variant="secondary" size="sm" disabled={self || impersonate.isPending} onClick={() => viewAs(s.user.id)}>
                    <Eye size={14} />
                    View as
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="overflow-x-auto rounded-xl bg-background-glass-thin max-xl:hidden">
          <div className="min-w-[60rem]">
            <div className={`${grid} border-b border-border-primary px-4 py-2.5 text-xs text-foreground-tertiary`}>
              <span>Person</span>
              <span>Role</span>
              <span className="text-right">Songs</span>
              <span className="text-right">Covers</span>
              <span className="text-right">Uploads</span>
              <span className="text-right" title="Remasters, extends, edits and stems">
                Other
              </span>
              <span className="text-right">Minutes</span>
              <span className="text-right">Storage</span>
              <span />
            </div>
            {stats.isLoading && <p className="px-4 py-6 text-sm text-foreground-tertiary">Counting everything up</p>}
            {rows.map((s) => {
              const self = s.user.id === me?.id;
              return (
                <div key={s.user.id} className={`${grid} border-b border-border-primary px-4 py-3 last:border-b-0`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar user={s.user} className="size-9" />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium text-foreground-primary">
                        {s.user.displayName}
                        {self && <span className="ml-1.5 text-xs font-normal text-foreground-tertiary">(you)</span>}
                      </span>
                      <span className="truncate text-xs text-foreground-tertiary">
                        {s.user.discordLinked ? `@${s.user.username}` : "Not linked"}
                        {s.user.lastSeenAt ? `, seen ${formatRelative(s.user.lastSeenAt)}` : ""}
                        {s.activeJobs > 0 ? `, ${s.activeJobs} in queue` : ""}
                      </span>
                    </div>
                  </div>
                  <Select size="sm" ariaLabel={`Role for ${s.user.displayName}`} value={s.user.role} options={roleOptions} disabled={self || s.user.id === "local" || setRole.isPending} onChange={(role) => changeRole(s.user.id, role)} className="w-full" />
                  <Num value={s.songs} />
                  <Num value={s.covers} />
                  <Num value={s.uploads} />
                  <Num value={other(s)} />
                  <Num value={s.minutes} />
                  <span className="text-right font-mono text-sm text-foreground-primary">{formatBytes(s.storageBytes)}</span>
                  <Button variant="secondary" size="sm" disabled={self || impersonate.isPending} onClick={() => viewAs(s.user.id)} className="justify-self-end">
                    <Eye size={14} />
                    View as
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}
