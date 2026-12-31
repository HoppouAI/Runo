import type { StudioPerson } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { say } from "../actions";
import { useSharing, useSharingActions } from "./use-people";

type Props = { id: string; title: string; open: boolean; close: () => void; onLeave: () => void };

export function LeaveDialog({ title, open, close, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()} title={`Leave ${title}?`}>
      <LeaveBody close={close} {...rest} />
    </Dialog>
  );
}

function LeaveBody({ id, close, onLeave }: Pick<Props, "id" | "close" | "onLeave">) {
  const { data, error } = useSharing(id);
  const next = data?.next;
  const text = !data ? (error?.message ?? "Loading") : next ? `${next.name} joined first after you, so the project will be theirs. You need an invite to get back in.` : "Nobody else in this project can take it over. Move it to the trash instead.";
  return (
    <>
      <p className="text-sm text-foreground-tertiary">{text}</p>
      <div className="flex justify-end gap-2">
        <Button variant="tertiary" onClick={close}>
          Stay
        </Button>
        <Button
          variant="danger"
          disabled={!next}
          onClick={() => {
            close();
            onLeave();
          }}
        >
          Leave and hand over
        </Button>
      </div>
    </>
  );
}

export function OwnerDialog({ id, person, open, close }: { id: string; person: StudioPerson | null; open: boolean; close: () => void }) {
  const { handOver } = useSharingActions(id);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && close()}
      title={`Make ${person?.name ?? ""} the owner?`}
      description="They can delete the project then, and pick what everyone can do in it. You stay in the project and can still edit it. Only they can give it back."
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (person) handOver.mutate(person.id, { onSuccess: () => toast.success(`${person.name} owns this project now`), onError: say });
              close();
            }}
          >
            Hand it over
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}
