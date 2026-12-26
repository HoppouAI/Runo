import { useState, type FormEvent } from "react";
import { Copy, Plus } from "lucide-react";
import { inviteLimits, type Invite, type InviteMember } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageTitle, Panel } from "@/components/ui/panel";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { PromoteButton } from "@/features/auth/promote-button";
import { useAuth, useIsStaff } from "@/features/auth/use-auth";
import { useSettings } from "@/features/setup/use-setup";
import { NumberSetting } from "@/features/settings/setting-input";
import { formatInviteCode, useCreateInvite, useInvites, useInviteUrl, usePatchInvite } from "./use-invites";
import { usePageTitle } from "@/lib/use-page-title";

const fail = (fallback: string) => (err: unknown) => toast.error(err instanceof ApiError ? err.message : fallback);

export function InvitesPage() {
  const auth = useAuth().data;
  const me = auth?.user;
  const staff = me?.role === "staff";
  const [everyone, setEveryone] = useState(false);
  const invites = useInvites(staff && everyone);
  const settings = useSettings().data;
  const cap = staff ? inviteLimits.songs : (settings?.inviteSongCap ?? 0);
  const blocked = !staff && (!!me?.inviteId || cap <= 0);
  const needsLogin = settings ? !settings.loginRequired : false;
  usePageTitle("Invites");

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-2">
          <PageTitle>Invites</PageTitle>
          <p className="max-w-2xl text-sm text-foreground-tertiary">Make a code for someone who does not have an account yet. They pick a nickname, then join with Discord or with just the nickname, and each person on the code can make up to the number of songs you set.</p>
        </div>
        {blocked ? (
          <EmptyState title="You can't make invites" body={me?.inviteId ? "Accounts that joined with an invite can't hand out their own." : "Only staff can make invites on this server."} />
        ) : (
          <>
            {needsLogin && <p className="rounded-lg bg-accent-warning/10 px-3 py-2 text-sm text-foreground-secondary">Require sign in is off, so nobody needs an invite right now. Staff can turn it on under Settings, Site and sign in.</p>}
            <CreateForm cap={cap} disabled={needsLogin} />
            {staff && <SwitchRow title="Everyone's invites" body="Show the codes every person on the server made, not just yours." label="Show everyone's invites" checked={everyone} onChange={setEveryone} />}
            {(invites.data ?? []).length === 0 && !invites.isPending ? <EmptyState title="No invites yet" body="Codes you make show up here with everyone who used them." /> : (invites.data ?? []).map((invite) => <InviteCard key={invite.id} invite={invite} cap={cap} showCreator={everyone} />)}
          </>
        )}
      </div>
    </Panel>
  );
}

function CreateForm({ cap, disabled }: { cap: number; disabled: boolean }) {
  const [songs, setSongs] = useState(Math.min(20, cap));
  const [note, setNote] = useState("");
  const create = useCreateInvite();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ songLimit: songs, note: note.trim() }, { onSuccess: () => { setNote(""); toast.success("Invite made, copy its link below"); }, onError: fail("Could not make the invite") });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-background-glass-thin p-4 sm:flex-row sm:items-end">
      <label className="flex flex-col gap-1.5 text-xs text-foreground-tertiary">
        Songs per person
        <NumberSetting ariaLabel="Songs per person" value={songs} min={1} max={cap} onCommit={setSongs} className="w-28 text-left" />
      </label>
      <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs text-foreground-tertiary">
        Note for yourself (optional)
        <Input aria-label="Note" placeholder="Who it's for" maxLength={inviteLimits.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Button type="submit" variant="primary" size="md" disabled={disabled || create.isPending}>
        <Plus size={16} />
        Make invite
      </Button>
    </form>
  );
}

function InviteCard({ invite, cap, showCreator }: { invite: Invite; cap: number; showCreator: boolean }) {
  const patch = usePatchInvite();
  const inviteUrl = useInviteUrl();
  const url = inviteUrl(invite.code);
  const copy = () => void navigator.clipboard.writeText(url).then(() => toast.success("Invite link copied"), () => toast.error("Could not copy the link"));
  const update = (p: Parameters<typeof patch.mutate>[0]["patch"]) => patch.mutate({ id: invite.id, patch: p }, { onError: fail("Could not change the invite") });

  return (
    <section className={cn("flex flex-col gap-4 rounded-xl bg-background-glass-thin p-4", invite.revoked && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-lg tracking-wider text-foreground-primary">{formatInviteCode(invite.code)}</span>
        {invite.revoked && <span className="rounded-full bg-background-fog-thin px-2 py-0.5 text-xs text-foreground-tertiary">Turned off</span>}
        <span className="min-w-0 flex-1 truncate text-sm text-foreground-tertiary">
          {[invite.note, showCreator ? `by ${invite.creatorName}` : "", `made ${formatRelative(invite.createdAt)}`].filter(Boolean).join(", ")}
        </span>
        <Button variant="tertiary" size="sm" onClick={copy} disabled={invite.revoked}>
          <Copy size={14} />
          Copy link
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2 text-sm text-foreground-secondary">
          Songs per person
          <NumberSetting ariaLabel={`Songs per person for ${formatInviteCode(invite.code)}`} value={invite.songLimit} min={1} max={cap} onCommit={(v) => update({ songLimit: v })} />
        </label>
        <Button variant="secondary" size="sm" onClick={() => update({ revoked: !invite.revoked })} disabled={patch.isPending}>
          {invite.revoked ? "Turn back on" : "Turn off"}
        </Button>
        <span className="text-xs text-foreground-tertiary">{invite.revoked ? "Nobody new can join with it, people already on it keep their account." : "Turning it off stops new people from joining, people already on it keep their account."}</span>
      </div>
      {invite.members.length === 0 ? (
        <p className="text-sm text-foreground-tertiary">Nobody has used it yet.</p>
      ) : (
        <div className="flex flex-col divide-y divide-border-primary">
          {invite.members.map((m) => (
            <MemberRow key={m.userId} member={m} limit={invite.songLimit} />
          ))}
        </div>
      )}
    </section>
  );
}

function MemberRow({ member, limit }: { member: InviteMember; limit: number }) {
  const staff = useIsStaff();
  const out = member.songsUsed >= limit;
  return (
    <div className="flex items-center gap-3 py-2.5">
      <UserAvatar user={member} className="size-8" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground-primary">{member.nickname || member.displayName}</span>
        <span className="truncate text-xs text-foreground-tertiary">
          {[member.guest ? "Guest, no Discord" : `@${member.username}`, member.role === "banned" ? "banned" : "", `joined ${formatRelative(member.joinedAt)}`, member.lastSeenAt ? `seen ${formatRelative(member.lastSeenAt)}` : ""].filter(Boolean).join(", ")}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-3 max-sm:flex-col max-sm:items-end max-sm:gap-1.5">
        {member.promoted ? (
          <span className="text-sm text-foreground-secondary">No song limit</span>
        ) : (
          <span className={cn("font-mono text-sm", out ? "text-accent-error" : "text-foreground-primary")}>
            {member.songsUsed} / {limit}
          </span>
        )}
        {staff && <PromoteButton id={member.userId} promoted={member.promoted} />}
      </div>
    </div>
  );
}
