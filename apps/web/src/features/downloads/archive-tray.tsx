import { create } from "zustand";
import { FileArchive, X } from "lucide-react";
import type { ArchiveFormat, ArchiveStatus } from "@opensuno/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";

type ArchiveState = {
  items: ArchiveStatus[];
  put: (status: ArchiveStatus) => void;
  remove: (id: string) => void;
};

const useArchives = create<ArchiveState>((set) => ({
  items: [],
  put: (status) => set((s) => ({ items: s.items.some((a) => a.id === status.id) ? s.items.map((a) => (a.id === status.id ? status : a)) : [...s.items, status] })),
  remove: (id) => set((s) => ({ items: s.items.filter((a) => a.id !== id) })),
}));

const tracked = () => useArchives.getState();

function save(status: ArchiveStatus) {
  const a = document.createElement("a");
  a.href = `/api/archives/${status.id}/file`;
  a.download = status.name;
  a.click();
}

async function follow(id: string) {
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    if (!tracked().items.some((a) => a.id === id)) return;
    let status: ArchiveStatus;
    try {
      status = await api.get<ArchiveStatus>(`/archives/${id}`);
    } catch (err) {
      tracked().remove(id);
      toast.error(err instanceof Error ? err.message : "Lost track of the download");
      return;
    }
    if (!tracked().items.some((a) => a.id === id)) return;
    tracked().put(status);
    if (status.state === "failed") {
      tracked().remove(id);
      toast.error(status.error || "Could not build the zip");
      return;
    }
    if (status.state === "ready") {
      save(status);
      toast.success(status.skipped > 0 ? `Downloading ${status.count} songs, ${status.skipped} had no audio and were left out` : `Downloading ${status.count} ${status.count === 1 ? "song" : "songs"}`);
      setTimeout(() => tracked().remove(id), 4000);
      return;
    }
  }
}

export async function downloadSongs(ids: string[], format: ArchiveFormat) {
  try {
    const status = await api.post<ArchiveStatus>("/archives", { ids, format });
    tracked().put(status);
    void follow(status.id);
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Could not start the download");
  }
}

function cancel(id: string) {
  tracked().remove(id);
  void api.del(`/archives/${id}`).catch(() => undefined);
}

export function ArchiveTray() {
  const items = useArchives((s) => s.items);
  return items.map((a) => (
    <div key={a.id} role="status" className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-border-primary bg-background-tertiary px-4 py-3 text-sm shadow-popover animate-pop-in">
      <div className="flex items-center gap-3">
        <FileArchive size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
        <span className="min-w-0 flex-1 truncate text-foreground-primary">{a.state === "ready" ? `${a.name} (${formatBytes(a.size)})` : `Zipping ${a.count} ${a.count === 1 ? "song" : "songs"}`}</span>
        {a.state !== "ready" && (
          <button type="button" onClick={() => cancel(a.id)} aria-label="Cancel download" className="text-foreground-tertiary hover:text-foreground-primary">
            <X size={14} />
          </button>
        )}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-background-glass-thick">
        <div className="h-full rounded-full bg-accent-brand transition-[width] duration-500" style={{ width: `${a.percent}%` }} />
      </div>
      <span className="text-xs text-foreground-tertiary tabular-nums">{a.state === "ready" ? "Saving to your downloads" : `${a.detail}, ${a.percent}%`}</span>
    </div>
  ));
}
