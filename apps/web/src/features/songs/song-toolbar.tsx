import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, LayoutList, Search, X } from "lucide-react";
import type { SongFilter, SongFlag, SongSort } from "@runo/shared";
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

export const sortOptions: { value: SongSort; label: string }[] = [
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
  const [extra, setExtra] = useState(0);
  const update = useCallback((patch: Partial<SongListState>) => {
    setExtra(0);
    setState((s) => ({ ...s, page: 1, ...patch }));
  }, []);
  const setPage = useCallback((page: number) => {
    setExtra(0);
    setState((s) => ({ ...s, page: Math.max(1, page) }));
  }, []);
  const loadMore = useCallback(() => setExtra((n) => n + 1), []);
  return { state, extra, update, setPage, loadMore };
}

export function SearchBox({ value, onCommit, placeholder }: { value: string; onCommit: (search: string) => void; placeholder: string }) {
  const [draft, setDraft] = useState(value);
  const committed = useRef(value);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  useEffect(() => {
    if (value === committed.current) return;
    committed.current = value;
    setDraft(value);
  }, [value]);

  const commit = useCallback((next: string) => {
    if (next === committed.current) return;
    committed.current = next;
    commitRef.current(next);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => commit(draft), draft.trim() ? 180 : 0);
    return () => clearTimeout(t);
  }, [draft, commit]);

  return (
    <label className="flex h-10 min-w-40 flex-1 shrink-0 items-center gap-2 rounded-full bg-background-fog-thin px-4 py-2 text-sm focus-within:bg-background-fog-thick">
      <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(draft);
          if (e.key === "Escape" && draft) {
            e.preventDefault();
            setDraft("");
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive"
      />
      {draft && (
        <button type="button" aria-label="Clear search" onClick={() => setDraft("")} className="-mr-1.5 flex size-6 shrink-0 items-center justify-center rounded-full text-foreground-tertiary transition-colors hover:bg-background-glass-thick hover:text-foreground-primary">
          <X size={14} strokeWidth={2} />
        </button>
      )}
    </label>
  );
}

type Props = {
  state: SongListState;
  onChange: (patch: Partial<SongListState>) => void;
  onPage: (page: number) => void;
  shownPage?: number;
  quickFilters?: { value: SongFlag; label: string }[];
  placeholder?: string;
  className?: string;
  children?: ReactNode;
};

export function SongToolbar({ state, onChange, onPage, shownPage, quickFilters = defaultQuickFilters, placeholder = "Search", className, children }: Props) {
  const page = shownPage ?? state.page;
  const onSearch = useCallback((search: string) => onChange({ search }), [onChange]);
  return (
    <div className={cn("@container shrink-0", className)}>
    <div className="flex h-18 items-center gap-2 overflow-x-auto px-4 pt-4 whitespace-nowrap scrollbar-hide @max-6xl:h-auto @max-6xl:flex-col @max-6xl:items-stretch @max-6xl:overflow-visible @max-6xl:pb-2">
      <SearchBox value={state.search} onCommit={onSearch} placeholder={placeholder} />
      <div className="flex items-center gap-2 @max-6xl:-mx-4 @max-6xl:overflow-x-auto @max-6xl:px-4 @max-6xl:scrollbar-hide @max-xl:flex-wrap @6xl:contents">
      <FilterMenu state={state} onChange={onChange} responsive />
      <Select ariaLabel="Sort" variant="standard" value={state.sort} onChange={(sort) => onChange({ sort })} options={sortOptions} icon={<LayoutList />} className="shrink-0 @max-3xl:px-3.5" valueClassName="@max-3xl:hidden" />
      {quickFilters.length > 0 && (
        <div role="group" aria-label="Quick filters" className="flex h-10 min-w-52 flex-1 items-center @max-xl:order-last @max-xl:basis-full gap-1 rounded-full bg-background-tertiary p-1">
          {quickFilters.map((f) => {
            const on = state.flags.includes(f.value);
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ flags: toggleFlag(state.flags, f.value) })}
                className={cn(
                  "flex h-full min-w-0 flex-1 items-center justify-center truncate rounded-full px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
                  on
                    ? "bg-background-button-primary text-foreground-button-primary [transition:background-color_150ms_ease-out,color_0s_linear_25ms] hover:bg-ink-800"
                    : "[transition:background-color_150ms_ease-out,color_0s_linear_85ms] text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}
      {children}
      <div className="ml-auto flex shrink-0 items-center gap-2 text-xs">
        <Button variant="standard" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="p-2.5">
          <ChevronLeft size={16} strokeWidth={2} />
        </Button>
        <input
          aria-label="Current page number"
          value={page}
          onChange={(e) => onPage(Number(e.target.value) || 1)}
          className="h-10 w-13.5 rounded-full border border-border-primary bg-background-primary text-center text-xs font-medium outline-none focus:border-accent-brand"
        />
        <Button variant="standard" size="icon" aria-label="Next page" onClick={() => onPage(page + 1)} className="p-2.5">
          <ChevronRight size={16} strokeWidth={2} />
        </Button>
      </div>
      </div>
    </div>
    </div>
  );
}
