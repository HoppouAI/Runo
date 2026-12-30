import { Folder, Tag } from "lucide-react";
import { Select } from "@/components/ui/select";
import { useWorkspaces } from "@/features/songs/use-songs";
import { useForm } from "./form-scope";

export function TitleRows() {
  const title = useForm((s) => s.title);
  const workspaceId = useForm((s) => s.workspaceId);
  const set = useForm((s) => s.set);
  const list = (useWorkspaces().data ?? []).filter((w) => !w.archived);
  return (
    <div className="flex flex-col gap-px overflow-hidden rounded-2xl">
      <label className="flex h-14 items-center gap-2 bg-background-fog-thin px-4 text-sm">
        <Tag size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
        <input value={title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="Song Title (Optional)" className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-background-fog-dense" />
      </label>
      <div className="flex h-14 items-center justify-between gap-2 bg-background-fog-thin px-4 text-sm">
        <span className="flex items-center gap-2 text-foreground-tertiary">
          <Folder size={16} strokeWidth={1.75} />
          Save to...
        </span>
        {list.length > 1 ? (
          <Select ariaLabel="Workspace" size="sm" variant="standard" value={workspaceId} onChange={(v) => set({ workspaceId: v })} options={list.map((w) => ({ value: w.id, label: w.name }))} className="h-9" />
        ) : (
          <span className="rounded-full bg-background-tertiary px-4 py-2 text-xs font-medium">{list.find((w) => w.id === workspaceId)?.name ?? "My Workspace"}</span>
        )}
      </div>
    </div>
  );
}
