import { useState } from "react";
import { Search } from "lucide-react";
import type { UserRole } from "@runo/shared";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { PromoteButton } from "@/features/auth/promote-button";
import { useAuth, useSetRole, useUsers } from "@/features/auth/use-auth";
import { useInvites } from "@/features/invites/use-invites";
import { NumberSetting } from "./setting-input";
import { SettingsCard, SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const roleOptions: { value: UserRole; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "user", label: "User" },
  { value: "pending", label: "Waiting" },
  { value: "banned", label: "Banned" },
];

const roleOrder: Record<UserRole, number> = { pending: 0, staff: 1, user: 2, banned: 3 };

export function PeopleTab({ settings, update, part }: TabProps & { part: "limits" | "people" }) {
  const me = useAuth().data?.user;
  const users = useUsers(me?.role === "staff");
  const invites = useInvites(me?.role === "staff");
  const inviter = new Map((invites.data ?? []).flatMap((i) => i.members.map((m) => [m.userId, i.creatorName] as const)));
  const setRole = useSetRole();
  const [query, setQuery] = useState("");

  const all = users.data ?? [];
  const waiting = all.filter((u) => u.role === "pending").length;
  const needle = query.trim().toLowerCase();
  const list = all.filter((u) => !needle || [u.displayName, u.username, u.nickname].some((v) => v?.toLowerCase().includes(needle))).sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.displayName.localeCompare(b.displayName));

  const changeRole = (id: string, role: UserRole) => setRole.mutate({ id, role }, { onError: (e) => toast.error(e.message) });

  if (part === "limits")
    return (
      <SettingsSection title="Limits" body="Staff are never limited.">
        <SettingsRow title="Queue limit per person" body="How many creates one person can have waiting at once. 0 means no limit.">
          <NumberSetting ariaLabel="Queue limit per person" value={settings.maxQueuedPerUser} min={0} max={50} onCommit={(v) => update({ maxQueuedPerUser: v })} />
        </SettingsRow>
        <SettingsRow title="Invite songs per person" body="The most songs a normal user can give each person on an invite they make. 0 means only staff can make invites.">
          <NumberSetting ariaLabel="Invite songs per person" value={settings.inviteSongCap} min={0} max={1000} onCommit={(v) => update({ inviteSongCap: v })} />
        </SettingsRow>
      </SettingsSection>
    );

  return (
    <SettingsSection plain title={`Everyone (${all.length})`} body={`Staff can change models, the engine and every server setting. Users get their own library and can use every model and LoRA on the server.${waiting ? ` ${waiting} waiting to be let in.` : ""}`}>
      {all.length > 6 && (
        <div className="relative">
          <Search size={15} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-tertiary" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find someone" aria-label="Find someone" className="pl-9" />
        </div>
      )}
      <SettingsCard>
        {list.length === 0 && <p className="py-6 text-center text-sm text-foreground-tertiary">{users.isLoading ? "Loading" : "Nobody matches that"}</p>}
        {list.map((user) => (
          <div key={user.id} className="flex items-center justify-between gap-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar user={user} className="size-9" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground-primary">
                  {user.nickname && !user.guest ? `${user.displayName} (${user.nickname})` : user.displayName}
                  {user.id === me?.id && <span className="ml-2 text-xs font-normal text-foreground-tertiary">you</span>}
                </span>
                <span className="truncate text-xs text-foreground-tertiary">
                  {user.discordLinked ? `@${user.username}` : user.guest ? "Guest, no Discord" : "Not linked to Discord"}
                  {user.inviteId || user.promoted ? `, invited by ${inviter.get(user.id) ?? "someone"}` : ""}
                  {user.promoted ? ", full account" : ""}
                  {user.lastSeenAt ? `, seen ${formatRelative(user.lastSeenAt)}` : ""}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 max-sm:flex-col-reverse max-sm:items-end">
              {(user.inviteId || user.promoted) && <PromoteButton id={user.id} promoted={user.promoted} />}
              <Select size="sm" ariaLabel={`Role for ${user.displayName}`} value={user.role} options={roleOptions} disabled={user.id === me?.id || user.id === "local" || setRole.isPending} onChange={(role) => changeRole(user.id, role)} />
            </div>
          </div>
        ))}
      </SettingsCard>
    </SettingsSection>
  );
}
