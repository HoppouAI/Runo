import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { GuideNav } from "./guide-nav";
import { guidePages, guidePath, type GuidePage, type GuideTab } from "./guide-pages";
import { usePageTitle } from "@/lib/use-page-title";

type TocItem = { id: string; title: string };

export function GuidePage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const known = guidePages.some((p) => p.value === params.tab);
  const index = known ? guidePages.findIndex((p) => p.value === params.tab) : 0;
  const page = guidePages[index]!;
  usePageTitle(index === 0 ? "Guide" : `${page.label} | Guide`);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const shown = useRef<GuideTab | null>(null);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [current, setCurrent] = useState("");
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (params.tab && !known) void navigate("/guide", { replace: true });
  }, [params.tab, known, navigate]);

  useLayoutEffect(() => {
    const items = [...(content.current?.querySelectorAll<HTMLElement>("section[data-anchor]") ?? [])].map((el) => ({ id: el.dataset.anchor ?? "", title: el.dataset.title ?? "" }));
    setToc(items);
    setCurrent(items[0]?.id ?? "");
  }, [page.value]);

  useEffect(() => {
    const samePage = shown.current === page.value;
    shown.current = page.value;
    const id = decodeURIComponent(hash.slice(1));
    const target = id ? content.current?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`) : null;
    if (target) target.scrollIntoView({ block: "start", behavior: samePage ? "smooth" : "auto" });
    else if (!samePage) scroller.current?.scrollTo({ top: 0 });
  }, [page.value, hash]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || toc.length === 0) return;
    const onScroll = () => {
      const top = el.getBoundingClientRect().top + 120;
      let active = toc[0]!.id;
      for (const item of toc) {
        const node = content.current?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(item.id)}"]`);
        if (node && node.getBoundingClientRect().top <= top) active = item.id;
      }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) active = toc[toc.length - 1]!.id;
      setCurrent(active);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [toc]);

  const Section = page.Section;
  return (
    <Panel className="@container h-full">
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-border-primary px-3 py-6 @3xl:block">
          <GuideNav active={page.value} />
        </aside>
        <div ref={scroller} className="@container/main min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl gap-10 px-5 py-8 @2xl/main:px-10">
            <article className="min-w-0 max-w-3xl flex-1">
              <div className="mb-6 @3xl:hidden">
                <button type="button" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="flex h-10 w-full items-center justify-between rounded-lg bg-background-glass-thin px-3 text-sm text-foreground-primary">
                  <span>
                    <span className="text-foreground-tertiary">Guide / </span>
                    {page.label}
                  </span>
                  <ChevronDown size={16} className={cn("transition-transform", menu && "rotate-180")} />
                </button>
                {menu && (
                  <div className="mt-2 rounded-lg border border-border-primary p-2">
                    <GuideNav active={page.value} onPick={() => setMenu(false)} />
                  </div>
                )}
              </div>
              <p className="text-xs text-foreground-tertiary">
                <Link to="/guide" className="hover:text-foreground-primary">
                  Guide
                </Link>
                <span className="px-1.5 text-foreground-inactive">/</span>
                {page.group}
              </p>
              <h1 className="mt-2 font-display font-bold text-4xl leading-tight tracking-tight text-foreground-primary">{page.label}</h1>
              <p className="mt-3 text-base leading-7 text-foreground-secondary">{page.description}</p>
              <div ref={content} key={page.value} className="mt-10 flex flex-col gap-10 animate-fade-in">
                <Section />
              </div>
              <Pager prev={guidePages[index - 1]} next={guidePages[index + 1]} />
            </article>
            <aside className="hidden w-48 shrink-0 @4xl/main:block">
              <Toc items={toc} current={current} onJump={(id) => content.current?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" })} />
            </aside>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function Toc({ items, current, onJump }: { items: TocItem[]; current: string; onJump: (id: string) => void }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="On this page" className="sticky top-8 flex flex-col gap-2">
      <h2 className="text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">On this page</h2>
      <ul className="flex flex-col border-l border-border-primary">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={`#${item.id}`}
              replace
              onClick={() => onJump(item.id)}
              className={cn("-ml-px block border-l py-1 pl-3 text-[13px] leading-snug transition-colors", item.id === current ? "border-accent-brand text-foreground-primary" : "border-transparent text-foreground-tertiary hover:text-foreground-primary")}
            >
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Pager({ prev, next }: { prev?: GuidePage; next?: GuidePage }) {
  const card = "flex flex-1 flex-col gap-1 rounded-xl border border-border-primary px-4 py-3 transition-colors hover:border-accent-brand/60";
  return (
    <div className="mt-14 flex flex-col gap-3 border-t border-border-primary pt-8 sm:flex-row">
      {prev ? (
        <Link to={guidePath(prev.value)} className={card}>
          <span className="flex items-center gap-1 text-xs text-foreground-tertiary">
            <ChevronLeft size={13} />
            Previous
          </span>
          <span className="text-sm font-medium text-foreground-primary">{prev.label}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next && (
        <Link to={guidePath(next.value)} className={cn(card, "items-end text-right")}>
          <span className="flex items-center gap-1 text-xs text-foreground-tertiary">
            Next
            <ChevronRight size={13} />
          </span>
          <span className="text-sm font-medium text-foreground-primary">{next.label}</span>
        </Link>
      )}
    </div>
  );
}
