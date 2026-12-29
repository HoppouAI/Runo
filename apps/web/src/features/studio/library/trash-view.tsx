import { useState } from "react";
import { Trash2 } from "lucide-react";
import { studioTrashDays, trashDaysLeft, type StudioProjectSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { say } from "../actions";
import { projectCount } from "./rows";
import { useLibraryActions, useTrash } from "./use-folders";

export function TrashView() {
  const { data, isLoading, error } = useTrash();
  const { restore, purge } = useLibraryActions();
  const [asking, setAsking] = useState<StudioProjectSummary | "all" | null>(null);
  const projects = data ?? [];
  const name = asking === "all" ? projectCount(projects.length) : (asking?.title ?? "");
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-foreground-tertiary">Projects stay here for {studioTrashDays} days, then they are deleted for good.</p>
        {projects.length > 0 && (
          <Button variant="tertiary" size="sm" onClick={() => setAsking("all")}>
            Empty trash
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-accent-error">The trash could not be loaded. {error.message}</p>}
      {!isLoading && !error && projects.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-20 text-foreground-tertiary">
          <Trash2 size={28} strokeWidth={1.5} />
          <span className="text-sm">The trash is empty</span>
        </div>
      )}
      <ul className="flex flex-col">
        {projects.map((p) => {
          const left = trashDaysLeft(p.deletedAt ?? p.updatedAt);
          return (
            <li key={p.id} className="flex items-center gap-3 border-b border-border-primary py-3">
              <span className="min-w-0 flex-1 truncate text-base font-medium text-foreground-secondary">{p.title}</span>
              <span className="text-sm text-foreground-tertiary tabular-nums">{left <= 0 ? "Goes today" : `${left} day${left === 1 ? "" : "s"} left`}</span>
              <Button variant="secondary" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(p.id, { onError: say })}>
                Put back
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete ${p.title} for good`} title="Delete for good" onClick={() => setAsking(p)}>
                <Trash2 size={16} />
              </Button>
            </li>
          );
        })}
      </ul>
      <Dialog
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={`Delete ${name} for good?`}
        description="The recordings inside go too, and this can't be undone. Songs in your library stay."
        footer={
          <>
            <Button variant="tertiary" onClick={() => setAsking(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (asking) purge.mutate(asking === "all" ? "" : asking.id, { onError: say });
                setAsking(null);
              }}
            >
              Delete for good
            </Button>
          </>
        }
      >
        {null}
      </Dialog>
    </>
  );
}
