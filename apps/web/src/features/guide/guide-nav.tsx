import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { guideGroups, guidePages, guidePath, type GuideTab } from "./guide-pages";

type Entry = { page: GuideTab; id: string; title: string; parent: string; text: string; question: boolean };
type Hit = Entry & { score: number; snippet: string };

export function GuideNav({ active, onPick }: { active: GuideTab; onPick?: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<Entry[] | null>(null);
  const [wanted, setWanted] = useState(false);
  const hits = useMemo(() => (index ? search(index, query) : []), [index, query]);
  const searching = query.trim().length > 0;

  return (
    <nav aria-label="Guide" className="flex flex-col gap-5">
      <label className="flex h-9 items-center gap-2 rounded-lg bg-background-glass-thin px-3 text-sm text-foreground-tertiary focus-within:ring-2 focus-within:ring-border-focus/60">
        <Search size={15} strokeWidth={1.75} className="shrink-0" />
        <input
          value={query}
          onFocus={() => setWanted(true)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder="Search the guide"
          aria-label="Search the guide"
          className="min-w-0 flex-1 bg-transparent text-foreground-primary outline-none placeholder:text-foreground-tertiary"
        />
        {searching && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="text-foreground-tertiary hover:text-foreground-primary">
            <X size={14} />
          </button>
        )}
      </label>
      {wanted && !index && <IndexBuilder onBuilt={setIndex} />}
      {searching ? (
        <SearchResults hits={hits} ready={!!index} onPick={onPick} onClear={() => setQuery("")} />
      ) : (
        guideGroups.map((group) => (
          <div key={group} className="flex flex-col gap-0.5">
            <h3 className="px-3 pb-1.5 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{group}</h3>
            {guidePages
              .filter((p) => p.group === group)
              .map((p) => (
                <Link
                  key={p.value}
                  to={guidePath(p.value)}
                  onClick={onPick}
                  aria-current={p.value === active ? "page" : undefined}
                  className={cn(
                    "relative rounded-lg px-3 py-1.5 text-sm transition-colors",
                    p.value === active ? "bg-background-glass-thin font-medium text-foreground-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent-brand" : "text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary",
                  )}
                >
                  {p.label}
                </Link>
              ))}
          </div>
        ))
      )}
    </nav>
  );
}

function SearchResults({ hits, ready, onPick, onClear }: { hits: Hit[]; ready: boolean; onPick?: () => void; onClear: () => void }) {
  if (!ready) return <p className="px-3 text-xs text-foreground-tertiary">Reading the guide</p>;
  if (hits.length === 0) return <p className="px-3 text-xs text-foreground-tertiary">Nothing in the guide matches that. Try fewer or different words.</p>;
  const label = (page: GuideTab) => guidePages.find((p) => p.value === page)?.label ?? "";
  return (
    <ul className="flex flex-col gap-1">
      {hits.map((h) => (
        <li key={`${h.page}-${h.id}`}>
          <Link
            to={guidePath(h.page, h.id)}
            onClick={() => {
              onClear();
              onPick?.();
            }}
            className="flex flex-col gap-0.5 rounded-lg px-3 py-2 hover:bg-background-glass-thin"
          >
            <span className="text-[11px] text-foreground-tertiary">{h.question ? `${label(h.page)} / ${h.parent}` : label(h.page)}</span>
            <span className="text-sm font-medium text-foreground-primary">{h.title}</span>
            {h.snippet && <span className="line-clamp-2 text-xs text-foreground-tertiary">{h.snippet}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function IndexBuilder({ onBuilt }: { onBuilt: (entries: Entry[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const entries: Entry[] = [];
    ref.current?.querySelectorAll<HTMLElement>("[data-page]").forEach((pageEl) => {
      const page = pageEl.dataset.page as GuideTab;
      pageEl.querySelectorAll<HTMLElement>("[data-anchor]").forEach((el) => {
        const question = el.dataset.kind === "question";
        const parent = question ? (el.parentElement?.closest<HTMLElement>("[data-anchor]")?.dataset.title ?? "") : "";
        entries.push({ page, id: el.dataset.anchor ?? "", title: el.dataset.title ?? "", parent, text: readText(el), question });
      });
    });
    onBuilt(entries);
  }, [onBuilt]);
  return (
    <div ref={ref} hidden aria-hidden>
      {guidePages.map(({ value, Section }) => (
        <div key={value} data-page={value}>
          <Section />
        </div>
      ))}
    </div>
  );
}

function readText(el: HTMLElement) {
  const parts: string[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent ?? "");
  return parts
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/ ([,.;:!?)])/g, "$1")
    .trim();
}

function search(entries: Entry[], query: string): Hit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const hits: Hit[] = [];
  for (const e of entries) {
    const title = e.title.toLowerCase();
    const body = e.text.toLowerCase();
    if (!terms.every((t) => title.includes(t) || body.includes(t))) continue;
    const inTitle = terms.filter((t) => title.includes(t)).length;
    const score = inTitle * 10 + (e.question ? 2 : 0) - body.length / 20000;
    hits.push({ ...e, score, snippet: snippet(e.text, body, terms, e.title.length + 2) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 12);
}

function snippet(text: string, lower: string, terms: string[], skip: number) {
  const at = terms.map((t) => lower.indexOf(t, skip)).filter((i) => i >= 0);
  if (at.length === 0) return text.slice(skip, skip + 110).trim();
  const rough = Math.max(skip, Math.min(...at) - 40);
  const start = rough > skip ? text.indexOf(" ", rough) + 1 || rough : rough;
  return `${start > skip ? "..." : ""}${text.slice(start, start + 120).trim()}...`;
}
