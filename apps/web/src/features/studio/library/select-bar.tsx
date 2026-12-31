import { useState } from "react";
import { FolderInput, Trash2, X } from "lucide-react";
import type { StudioFolder, StudioProjectSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { say } from "../actions";
import { placesFor } from "./move";
import { projectCount } from "./rows";
import { isTheirs, setSelecting, usePicked } from "./selecting";
import { useLibraryActions } from "./use-folders";

const leaveThem = "To get rid of a project someone else owns, pick Leave project in its menu.";

export function SelectBar({ projects, folders }: { projects: StudioProjectSummary[]; folders: StudioFolder[] }) {
  const ids = usePicked((s) => s.ids);
  const set = usePicked((s) => s.set);
  const { bulk } = useLibraryActions();
  const [asking, setAsking] = useState(false);
  const picked = projects.filter((p) => ids.includes(p.id));
  const own = picked.filter((p) => !isTheirs(p));
  const theirs = picked.length - own.length;
  const together = own.filter((p) => p.people.length > 0).length;
  const warning = [
    `You can put ${own.length === 1 ? "it" : "them"} back for 30 days.`,
    together > 0 && `${together === own.length ? (together === 1 ? "It is" : "They are") : `${together} of them ${together === 1 ? "is" : "are"}`} shared, so the others can't open ${together === 1 ? "it" : "them"} anymore.`,
    theirs > 0 && `${projectCount(theirs)} someone else owns will stay. ${leaveThem}`,
  ];
  const all = projects.length > 0 && picked.length === projects.length;
  const none = picked.length === 0 || bulk.isPending;
  const places = placesFor(folders);

  const move = (folderId: string, name: string) =>
    bulk.mutate(
      { action: "move", ids: picked.map((p) => p.id), folderId },
      {
        onSuccess: ({ done }) => {
          toast.success(`${projectCount(done)} moved to ${name}`);
          setSelecting(false);
        },
        onError: say,
      },
    );

  const trash = () => {
    setAsking(false);
    bulk.mutate(
      { action: "trash", ids: own.map((p) => p.id) },
      {
        onSuccess: ({ done, kept }) => {
          if (done > 0) toast.success(`${projectCount(done)} moved to the trash for 30 days`);
          if (kept > 0) toast.info(`${projectCount(kept)} stayed, because someone else owns ${kept === 1 ? "it" : "them"}`);
          setSelecting(false);
        },
        onError: say,
      },
    );
  };

  return (
    <div className="pointer-events-none sticky bottom-0 z-20 mt-auto flex justify-center pt-6 animate-pop-in">
      <div role="toolbar" aria-label="Selected projects" className="pointer-events-auto flex items-center gap-2 rounded-full border border-border-primary bg-background-tertiary/95 p-1.5 pl-4 shadow-2xl backdrop-blur-xl max-md:gap-1">
        <span className="mr-1 text-sm font-medium whitespace-nowrap tabular-nums" role="status">
          {picked.length} selected
        </span>
        <Button variant="standard" size="sm" disabled={projects.length === 0} onClick={() => set(all ? [] : projects.map((p) => p.id))}>
          {all ? "None" : "All"}
        </Button>
        <Menu
          side="top"
          align="center"
          items={places.map((p) => ({ label: p.label, disabled: picked.every((x) => x.folderId === p.id), onClick: () => move(p.id, p.label) }))}
          trigger={
            <Button variant="standard" size="sm" disabled={none || places.length < 2} title={places.length < 2 ? "Make a folder first" : undefined}>
              <FolderInput size={14} strokeWidth={1.75} /> Move to
            </Button>
          }
        />
        <Button variant="danger" size="sm" disabled={none} onClick={() => setAsking(true)}>
          <Trash2 size={14} strokeWidth={1.75} /> Trash
        </Button>
        <Button variant="tertiary" size="icon-sm" aria-label="Stop selecting" onClick={() => setSelecting(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={own.length > 0 ? `Move ${projectCount(own.length)} to the trash?` : "You can only delete your own projects"}
        description={own.length > 0 ? warning.filter(Boolean).join(" ") : leaveThem}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setAsking(false)}>
              {own.length > 0 ? "Keep" : "Okay"}
            </Button>
            {own.length > 0 && (
              <Button variant="danger" onClick={trash}>
                Move to trash
              </Button>
            )}
          </>
        }
      >
        {null}
      </Dialog>
    </div>
  );
}
