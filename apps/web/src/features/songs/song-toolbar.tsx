import { useCallback, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, LayoutList, Search } from "lucide-react";
import type { SongFilter, SongFlag, SongSort } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { FilterMenu } from "./filter-menu";

export type SongListState = {
  search: string;
  sort: SongSort;
  filter: SongFilter;
  flags: SongFlag[];
  hideDisliked: boolean;
  hideStems: boolean;
  page: number;
};

const sortOptions: { value: SongSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "title", label: "Title" },
  { value: "duration", label: "Longest" },
  { value: "liked", label: "Liked first" },
];

export const defaultQuickFilters: { value: SongFlag; label: string }[] = [
  { value: "liked", label: "Liked" },
  { value: "uploads", label: "Uploads" },
  { value: "covers", label: "Covers" },
  { value: "extensions", label: "Edits" },
];

export function toggleFlag(flags: SongFlag[], flag: SongFlag) {
  return flags.includes(flag) ? flags.filter((f) => f !== flag) : [...flags, flag];
}

export function useSongListState(initial: Partial<SongListState> = {}) {
  const [state, setState] = useState<SongListState>({ search: "", sort: "newest", filter: "all", flags: [], hideDisliked: true, hideStems: false, page: 1, ...initial });
  const update = useCallback((patch: Partial<SongListState>) => setState((s) => ({ ...s, page: 1, ...patch })), []);
  const setPage = useCallback((page: number) => setState((s) => ({ ...s, page: Math.max(1, page) })), []);
  return { state, update, setPage };
}

type Props = {
  state: SongListState;
  onChange: (patch: Partial<SongListState>) => void;
  onPage: (page: number) => void;
  quickFilters?: { value: SongFlag; label: string }[];
  placeholder?: string;
  className?: string;
  children?: ReactNode;
};

export function SongToolbar({ state, onChange, onPage, quickFilters = defaultQuickFilters, placeholder = "Search", className, children }: Props) {
  return (
    <div className={cn("flex h-18 shrink-0 items-center gap-2 overflow-x-auto px-4 pt-4 whitespace-nowrap scrollbar-hide", className)}>
      <label className="flex h-10 min-w-40 flex-1 items-center gap-2 rounded-full bg-background-fog-thin px-4 py-2 text-sm focus-within:bg-background-fog-thick">
        <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
        <input
          value={state.search}
          onChange={(e) => onChange({ search: e.target.value })}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive"
        />
      </label>
      <FilterMenu state={state} onChange={onChange} />
      <Select ariaLabel="Sort" variant="standard" value={state.sort} onChange={(sort) => onChange({ sort })} options={sortOptions} icon={<LayoutList />} />
      {quickFilters.map((f) => {
        const on = state.flags.includes(f.value);
        return (
          <Button key={f.value} variant={on ? "primary" : "secondary"} size="md" className="h-10 p-2.5 text-xs" aria-pressed={on} onClick={() => onChange({ flags: toggleFlag(state.flags, f.value) })}>
            {f.label}
          </Button>
        );
      })}
      {children}
      <div className="ml-auto flex items-center gap-2 text-xs">
        <Button variant="standard" size="icon" aria-label="Previous page" disabled={state.page <= 1} onClick={() => onPage(state.page - 1)} className="p-2.5">
          <ChevronLeft size={16} strokeWidth={2} />
        </Button>
        <input
          aria-label="Current page number"
          value={state.page}
          onChange={(e) => onPage(Number(e.target.value) || 1)}
          className="h-10 w-13.5 rounded-full border border-border-primary bg-background-primary text-center text-xs font-medium outline-none focus:border-accent-brand"
        />
        <Button variant="standard" size="icon" aria-label="Next page" onClick={() => onPage(state.page + 1)} className="p-2.5">
          <ChevronRight size={16} strokeWidth={2} />
        </Button>
      </div>
    </div>
  );
}
