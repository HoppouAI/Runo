import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { inviteRemoval, listSiteParts, seesEverything, type Invite, type InviteMember } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { PromoteButton } from "@/features/auth/promote-button";
import { useIsStaff } from "@/features/auth/use-auth";
import { NumberSetting } from "@/features/settings/setting-input";
import { PartPicker } from "./part-picker";
import { formatInviteCode, useDeleteInvite, useInviteUrl, usePatchInvite } from "./use-invites";

const fail = (fallback: string) => (err: unknown) => toast.error(err instanceof ApiError ? err.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" });

export function InviteCard({ invite, cap, showCreator }: { invite: Invite; cap: number; showCreator: boolean }) {
  const patch = usePatchInvite();
  const inviteUrl = useInviteUrl();
  const [choosing, setChoosing] = useState(false);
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
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-foreground-secondary">
        <label className="flex items-center gap-2">
          Songs per person
          <NumberSetting ariaLabel={`Songs per person for ${formatInviteCode(invite.code)}`} value={invite.songLimit} min={1} max={cap} onCommit={(v) => update({ songLimit: v })} />
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="min-w-0">
            Can see <span className="text-foreground-primary">{seesEverything(invite.parts) ? "everything" : listSiteParts(invite.parts)}</span>
          </span>
          <Button variant="tertiary" size="xs" aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>
            {choosing ? "Done" : "Change"}
          </Button>
        </div>
      </div>
      {choosing && (
        <div className="flex flex-col gap-2">
          <PartPicker value={invite.parts} disabled={patch.isPending} onChange={(parts) => update({ parts })} />
          <p className="text-xs text-foreground-tertiary">Changes count right away, also for people already on it. Hidden parts keep what they saved there.</p>
        </div>
      )}
      {invite.members.length === 0 ? (
        <p className="text-sm text-foreground-tertiary">Nobody has used it yet.</p>
      ) : (
        <div className="flex flex-col divide-y divide-border-primary">
          {invite.members.map((m) => (
            <MemberRow key={m.userId} member={m} limit={invite.songLimit} />
          ))}
        </div>
      )}
      <Ending invite={invite} busy={patch.isPending} onRevoke={() => update({ revoked: !invite.revoked })} />
    </section>
  );
}

function Ending({ invite, busy, onRevoke }: { invite: Invite; busy: boolean; onRevoke: () => void }) {
  const remove = useDeleteInvite();
  const [asking, setAsking] = useState(false);
  const removal = inviteRemoval(invite);
  const people = invite.members.length;
  const drop = () =>
    remove.mutate(invite.id, {
      onSuccess: () => toast.success("Invite deleted"),
      onError: fail("Could not delete the invite"),
      onSettled: () => setAsking(false),
    });
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-primary pt-3">
      <p className="mr-auto max-w-xl min-w-60 flex-1 text-xs text-foreground-tertiary">
        {invite.revoked ? "Nobody new can join with it, people already on it keep their account." : "Turning it off stops new people from joining, people already on it keep their account."}
        {!removal.ok && ` You can delete it once everyone on it made all their songs, or on ${day(removal.from)} if nobody uses it until then.`}
      </p>
      <Button variant="secondary" size="sm" onClick={onRevoke} disabled={busy}>
        {invite.revoked ? "Turn back on" : "Turn off"}
      </Button>
      <Button variant="danger" size="sm" onClick={() => setAsking(true)} disabled={!removal.ok || remove.isPending}>
        <Trash2 size={14} strokeWidth={1.75} />
        Delete
      </Button>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={`Delete ${formatInviteCode(invite.code)}?`}
        description="The code stops working for good and leaves this page."
        footer={
          <>
            <Button variant="secondary" size="md" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" size="md" onClick={drop} disabled={remove.isPending}>
              Delete invite
            </Button>
          </>
        }
      >
        <p className="text-sm text-foreground-secondary">
          {people === 0 ? "Nobody joined with it." : `${people === 1 ? "The person" : `The ${people} people`} on it can still sign in and keep their songs, but you can't raise their song limit or change what they see after this.`}
        </p>
      </Dialog>
    </div>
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
