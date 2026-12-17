import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Disc3, Heart, LayoutList, Scissors, Search, Upload, X, type LucideIcon } from "lucide-react";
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

const flagIcons: Partial<Record<SongFlag, LucideIcon>> = { liked: Heart, uploads: Upload, covers: Disc3, extensions: Scissors };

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
      <div className="flex flex-col gap-2.5 px-4 pt-4 pb-2 @6xl:flex-row @6xl:items-center">
        <SearchBox value={state.search} onCommit={onSearch} placeholder={placeholder} />
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap @max-xl:flex-wrap">
          {quickFilters.length > 0 && (
            <div role="group" aria-label="Quick filters" className="flex min-w-0 items-center gap-1.5 overflow-x-auto scrollbar-hide @max-xl:order-last @max-xl:basis-full">
              {quickFilters.map((f) => {
                const on = state.flags.includes(f.value);
                const Icon = flagIcons[f.value];
                return (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange({ flags: toggleFlag(state.flags, f.value) })}
                    className={cn(
                      "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-border-focus/60",
                      on ? "bg-background-button-primary text-foreground-button-primary hover:bg-ink-800" : "bg-background-tertiary text-foreground-secondary hover:bg-ink-200 hover:text-foreground-primary",
                    )}
                  >
                    {Icon && <Icon size={14} strokeWidth={2} fill={on && f.value === "liked" ? "currentColor" : "none"} />}
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}
          {children}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <FilterMenu state={state} onChange={onChange} responsive compact />
            <Select ariaLabel="Sort" variant="standard" value={state.sort} onChange={(sort) => onChange({ sort })} options={sortOptions} icon={<LayoutList />} className="h-9 shrink-0 px-3.5 text-xs" valueClassName="@max-3xl:hidden" />
            <div className="flex h-9 shrink-0 items-center rounded-full bg-background-tertiary p-0.5">
              <Button variant="inherit" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="size-8 rounded-full hover:bg-ink-200">
                <ChevronLeft size={15} strokeWidth={2} />
              </Button>
              <input
                aria-label="Current page number"
                value={page}
                onChange={(e) => onPage(Number(e.target.value) || 1)}
                className="h-8 w-8 bg-transparent text-center text-xs font-medium tabular-nums outline-none focus:text-accent-brand"
              />
              <Button variant="inherit" size="icon-sm" aria-label="Next page" onClick={() => onPage(page + 1)} className="size-8 rounded-full hover:bg-ink-200">
                <ChevronRight size={15} strokeWidth={2} />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
