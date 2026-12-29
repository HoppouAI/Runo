import { useState, type ReactNode } from "react";
import { Search, Trash2 } from "lucide-react";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

export type BrowserItem = { key: string; name: string; blurb: string; group: string; words?: string; stay?: string; pick: () => void; remove?: () => void };
type Props = { open: boolean; onClose: () => void; title: string; groups: string[]; items: BrowserItem[]; current?: string; start?: string; action?: ReactNode; removes?: string };

function Entry({ item, on, removes, onClose, onGroup }: { item: BrowserItem; on: boolean; removes: string; onClose: () => void; onGroup: (group: string) => void }) {
  const [sure, setSure] = useState(false);
  return (
    <div className={cn("group/item relative flex rounded-lg hover:bg-background-glass-thick", on && "bg-accent-brand/15")} onPointerLeave={() => setSure(false)}>
      <button
        type="button"
        onClick={() => {
          if (item.stay) return onGroup(item.stay);
          item.pick();
          onClose();
        }}
        className={cn("flex min-w-0 flex-1 flex-col rounded-lg px-3 py-2.5 text-left", item.remove && "pr-10")}
      >
        <span className="max-w-full truncate text-sm font-medium">{item.name}</span>
        <span className="text-xs text-foreground-tertiary">{item.blurb}</span>
      </button>
      {item.remove && (
        <button
          type="button"
          aria-label={`Delete ${item.name}`}
          title={sure ? "Click again to delete" : `Delete this ${removes}`}
          onClick={() => (sure ? item.remove?.() : setSure(true))}
          className={cn("absolute top-2 right-2 flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100", sure ? "bg-accent-error text-ink-50" : "text-foreground-tertiary hover:text-foreground-primary")}
        >
          <Trash2 size={14} />
          {sure && "Delete"}
        </button>
      )}
    </div>
  );
}

export function Browser({ open, onClose, title, groups, items, current, start = "", action, removes = "preset" }: Props) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const words = search.trim().toLowerCase();
  const wanted = group ?? (words ? "All" : start);
  const picked = groups.includes(wanted) ? wanted : "All";
  const shown = items.filter((i) => (picked === "All" ? !i.stay : i.group === picked) && (!words || `${i.name} ${i.blurb} ${i.group} ${i.words ?? ""}`.toLowerCase().includes(words)));
  const shut = () => {
    if (start) setGroup(null);
    setSearch("");
    onClose();
  };
  return (
    <DialogShell open={open} onOpenChange={(o) => !o && shut()} label={title} className="h-[34rem] max-w-3xl rounded-2xl border border-border-primary">
      <div className="flex items-center gap-4 border-b border-border-primary p-4">
        <h2 className="font-display text-xl font-bold">{title}</h2>
        <label className="flex h-9 flex-1 items-center gap-2 rounded-full bg-background-glass-thin px-3">
          <Search size={15} className="text-foreground-tertiary" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="w-full bg-transparent text-sm outline-none" />
        </label>
        {action}
        <DialogClose className="size-9" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-44 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border-primary p-2">
          {["All", ...groups].map((g) => (
            <button key={g} type="button" onClick={() => setGroup(g)} className={cn("rounded-lg px-3 py-2 text-left text-sm", g === picked ? "bg-background-glass-thick font-medium" : "text-foreground-secondary hover:bg-background-glass-thin")}>
              {g}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-1 overflow-y-auto p-2">
          {shown.map((i) => (
            <Entry key={i.key} item={i} on={i.key === current} removes={removes} onClose={shut} onGroup={setGroup} />
          ))}
          {shown.length === 0 && <span className="col-span-2 py-10 text-center text-sm text-foreground-tertiary">Nothing matches that</span>}
        </div>
      </div>
    </DialogShell>
  );
}
