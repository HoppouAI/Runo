import { useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { BrowserCard, type BrowserItem } from "./browser-card";
import { groupIcon } from "./group-icons";

type Props = { open: boolean; onClose: () => void; title: string; groups: string[]; items: BrowserItem[]; pinned?: string[]; empty?: Record<string, string>; current?: string; start?: string; action?: ReactNode; removes?: string };

const reveal = (tab: HTMLElement | null) => tab?.scrollIntoView({ block: "nearest", inline: "center" });
const within = (item: BrowserItem, group: string) => item.group === group || item.also === group;

export function Browser({ open, onClose, title, groups, items, pinned = [], empty = {}, current, start = "", action, removes = "preset" }: Props) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const words = search.trim().toLowerCase();
  const wanted = group ?? (words ? "All" : start);
  const picked = [...pinned, ...groups].includes(wanted) ? wanted : "All";
  const found = words ? items.filter((i) => `${i.name} ${i.blurb} ${i.group} ${i.also ?? ""} ${i.tags?.join(" ") ?? ""} ${i.by?.name ?? ""} ${i.words ?? ""}`.toLowerCase().includes(words)) : items;
  const inGroup = (name: string) => (name === "All" ? found.filter((i) => !i.stay) : found.filter((i) => within(i, name)));
  const sections = (picked === "All" ? [...pinned, ...groups].map((name) => ({ name, items: found.filter((i) => i.group === name && !i.stay) })) : [{ name: picked, items: inGroup(picked) }]).filter((s) => s.items.length > 0);
  const shut = () => {
    if (start) setGroup(null);
    setSearch("");
    onClose();
  };
  const tab = (name: string) => {
    const Icon = groupIcon(name);
    const on = name === picked;
    return (
      <button key={name} ref={on ? reveal : undefined} type="button" aria-pressed={on} onClick={() => setGroup(name)} className={cn("flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 max-md:gap-1.5 max-md:rounded-full max-md:px-3", on ? "bg-background-glass-thick font-medium text-foreground-primary" : "text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary")}>
        <Icon size={16} strokeWidth={1.75} className={cn("shrink-0", !on && "text-foreground-tertiary")} />
        <span className="flex-1 truncate">{name}</span>
        <span className="text-xs text-foreground-tertiary tabular-nums">{inGroup(name).length}</span>
      </button>
    );
  };
  return (
    <DialogShell open={open} onOpenChange={(o) => !o && shut()} label={title} className="h-[min(44rem,90dvh)] max-w-5xl rounded-2xl border border-border-primary">
      <div className="flex shrink-0 items-center gap-3 p-4 max-md:flex-wrap max-md:gap-2.5 max-md:p-3">
        <h2 className="w-52 shrink-0 truncate pl-1.5 font-display text-xl font-bold max-md:w-auto max-md:flex-1 max-md:text-base">{title}</h2>
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-background-glass-thin px-3.5 focus-within:bg-background-glass-thick max-md:order-last max-md:basis-full">
          <Search size={15} className="shrink-0 text-foreground-tertiary" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${inGroup("All").length}`} className="w-full bg-transparent text-sm outline-none" />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="shrink-0 text-foreground-tertiary hover:text-foreground-primary">
              <X size={15} />
            </button>
          )}
        </label>
        {action}
        <DialogClose className="size-9" />
      </div>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <div className="flex w-56 shrink-0 flex-col gap-0.5 overflow-y-auto pr-2 pb-4 pl-3 [scrollbar-width:none] max-md:w-full max-md:flex-row max-md:gap-1 max-md:overflow-x-auto max-md:px-3 max-md:pb-2.5">
          {["All", ...pinned].map(tab)}
          <span className="mx-2.5 my-2 h-px shrink-0 bg-border-primary max-md:hidden" />
          {groups.map(tab)}
        </div>
        <div key={picked} className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 [scrollbar-gutter:stable] [scrollbar-width:thin] max-md:px-3">
          {sections.map((s) => (
            <section key={s.name} className="mb-5">
              <h3 className="sticky top-0 z-10 bg-background-secondary py-2 text-[13px] font-semibold text-foreground-secondary">{s.name}</h3>
              <div className="grid grid-cols-3 gap-2 max-lg:grid-cols-2 max-md:grid-cols-1">
                {s.items.map((i) => (
                  <BrowserCard key={i.key} item={i} on={i.key === current} removes={removes} onClose={shut} onGroup={setGroup} />
                ))}
              </div>
            </section>
          ))}
          {sections.length === 0 && <p className="mx-auto max-w-sm py-20 text-center text-sm text-foreground-tertiary">{words ? "Nothing matches that" : (empty[picked] ?? "Nothing here yet")}</p>}
        </div>
      </div>
    </DialogShell>
  );
}
