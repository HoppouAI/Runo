import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { allSiteParts, inviteLimits } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageTitle, Panel } from "@/components/ui/panel";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth/use-auth";
import { useSettings } from "@/features/setup/use-setup";
import { NumberSetting } from "@/features/settings/setting-input";
import { InviteCard } from "./invite-card";
import { PartPicker } from "./part-picker";
import { useCreateInvite, useInvites } from "./use-invites";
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
          <p className="max-w-2xl text-sm text-foreground-tertiary">Make a code for someone who does not have an account yet. They pick a nickname, then join with Discord or with just the nickname, and each person on the code can make up to the number of songs you set and sees the parts of the site you pick.</p>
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
  const [parts, setParts] = useState(allSiteParts);
  const create = useCreateInvite();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ songLimit: songs, note: note.trim(), parts }, { onSuccess: () => { setNote(""); toast.success("Invite made, copy its link below"); }, onError: fail("Could not make the invite") });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1.5 text-xs text-foreground-tertiary">
          Songs per person
          <NumberSetting ariaLabel="Songs per person" value={songs} min={1} max={cap} onCommit={setSongs} className="w-28 text-left" />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs text-foreground-tertiary">
          Note for yourself (optional)
          <Input aria-label="Note" placeholder="Who it's for" maxLength={inviteLimits.note} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-foreground-tertiary">What they can see</span>
        <PartPicker value={parts} onChange={setParts} disabled={disabled} />
      </div>
      <Button type="submit" variant="primary" size="md" disabled={disabled || create.isPending} className="sm:self-end">
        <Plus size={16} />
        Make invite
      </Button>
    </form>
  );
}
