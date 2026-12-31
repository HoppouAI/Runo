import { useState } from "react";
import { useNavigate } from "react-router";
import { Copy, MoreHorizontal, UserPlus } from "lucide-react";
import type { StudioHere, StudioPerson } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { copyText } from "@/features/share/share-dialog";
import { useIsMobile } from "@/lib/use-mobile";
import { say } from "../actions";
import { useStudio } from "../studio-store";
import { saveProject } from "../use-project";
import { Face, Faces } from "./faces";
import { LeaveDialog, OwnerDialog } from "./leave-dialog";
import { RightsMenu } from "./rights";
import { SyncButton } from "./sync-button";
import { onlyHere, useHere, useLinkTo, usePresence, useSharing, useSharingActions } from "./use-people";

const single = (here: StudioHere[]) => [...new Map(here.map((h) => [h.id, h])).values()];

export function PeopleButton() {
  const id = useStudio((s) => s.projectId);
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const invites = useStudio((s) => s.rights.invite);
  const title = useStudio((s) => s.title);
  const [leaving, setLeaving] = useState(false);
  const [heir, setHeir] = useState<StudioPerson | null>(null);
  const [giving, setGiving] = useState(false);
  const navigate = useNavigate();
  const { remove } = useSharingActions(id);
  const goOut = () => void saveProject().then(() => remove.mutateAsync("me")).then(() => navigate("/studio"), say);
  const give = (person: StudioPerson) => {
    setOpen(false);
    setHeir(person);
    setGiving(true);
  };
  const leave = (mine: boolean) => {
    setOpen(false);
    if (mine) setLeaving(true);
    else goOut();
  };
  const here = single(useHere((s) => s.here));
  usePresence(id);
  return (
    <>
      {!mobile && <SyncButton />}
      {here.length > 0 && <Faces people={here} ring most={mobile ? 1 : 4} />}
      <Button variant="secondary" size="xs" onClick={() => setOpen(true)}>
        <UserPlus size={14} /> <span className="max-md:sr-only">{invites ? "Invite" : "People"}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Work on this together" description="Everyone here hears changes as they happen.">
        {open && <PeopleBody id={id} here={here} onLeave={leave} onGive={give} />}
      </Dialog>
      <LeaveDialog id={id} title={title} open={leaving} close={() => setLeaving(false)} onLeave={goOut} />
      <OwnerDialog id={id} person={heir} open={giving} close={() => setGiving(false)} />
    </>
  );
}

function PeopleBody({ id, here, onLeave, onGive }: { id: string; here: StudioHere[]; onLeave: (mine: boolean) => void; onGive: (person: StudioPerson) => void }) {
  const { data, error } = useSharing(id);
  const { link, closeLink, remove, setRights, setLinkRights } = useSharingActions(id);
  const joinUrl = useLinkTo("join");
  if (error) return <p className="text-sm text-accent-error">{error.message}</p>;
  if (!data) return <p className="text-sm text-foreground-tertiary">Loading</p>;
  const url = data.token ? joinUrl(data.token) : "";
  const copy = (text: string) => void copyText(text).then(() => toast.success("Invite link copied"), say);
  const make = (fresh: boolean) => link.mutate(fresh, { onSuccess: (s) => copy(joinUrl(s.token)), onError: say });
  const drop = (person: StudioPerson) => remove.mutate(person.id, { onSuccess: () => toast.success(`${person.name} was removed`), onError: say });
  return (
    <div className="flex flex-col gap-5">
      {data.rights.invite && !url && (
        <Button variant="primary" onClick={() => make(false)} disabled={link.isPending}>
          <UserPlus size={16} /> Make an invite link
        </Button>
      )}
      {url && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Input aria-label="Invite link" readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1" />
            <Button variant="primary" size="sm" onClick={() => copy(url)}>
              <Copy size={15} /> Copy
            </Button>
          </div>
          <p className="text-xs text-foreground-tertiary">{onlyHere(url) ? "This link only opens on this computer. To invite someone else, set your public address in the site settings." : "Anyone who can sign in here can join with this link."}</p>
          {data.mine && (
            <div className="flex gap-4 text-xs">
              <button type="button" onClick={() => make(true)} className="text-foreground-secondary hover:text-foreground-primary">
                Make a new link
              </button>
              <button type="button" onClick={() => closeLink.mutate(undefined, { onError: say })} className="text-accent-error hover:underline">
                Turn the link off
              </button>
            </div>
          )}
        </div>
      )}
      {data.mine && url && (
        <div className="flex items-center justify-between gap-3 border-t border-border-primary pt-4 text-sm">
          <span>People who join with this link</span>
          <RightsMenu label="What people who join can do" rights={data.linkRights} disabled={setLinkRights.isPending} onChange={(rights) => setLinkRights.mutate(rights, { onError: say })} />
        </div>
      )}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {[{ ...data.owner, rights: null }, ...data.members].map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-1.5">
            <Face person={p} />
            <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
            {here.some((h) => h.id === p.id) && <span className="text-xs text-accent-success">Here now</span>}
            {!p.rights && <span className="px-2 text-xs text-foreground-tertiary">Owner</span>}
            {p.rights && !data.mine && <span className="px-2 text-xs text-foreground-tertiary">{p.rights.edit ? "Can edit" : "Can listen"}</span>}
            {p.rights && data.mine && <RightsMenu label={`What ${p.name} can do`} rights={p.rights} disabled={setRights.isPending} onChange={(rights) => setRights.mutate({ userId: p.id, rights }, { onError: say })} />}
            {data.mine && p.id !== data.owner.id && (
              <Menu
                align="end"
                trigger={
                  <Button variant="ghost" size="icon-xs" aria-label={`Options for ${p.name}`}>
                    <MoreHorizontal size={18} />
                  </Button>
                }
                items={[
                  { label: "Make owner", onClick: () => onGive(p) },
                  { label: "Remove", danger: true, onClick: () => drop(p) },
                ]}
              />
            )}
          </li>
        ))}
      </ul>
      {(!data.mine || data.members.length > 0) && (
        <Button variant="danger" size="sm" className="self-start" onClick={() => onLeave(data.mine)}>
          Leave project
        </Button>
      )}
    </div>
  );
}
