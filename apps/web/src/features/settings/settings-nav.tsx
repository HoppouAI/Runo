import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { settingsTabs, tabPath, type SettingsTabId } from "./settings-tabs";

type Props = { active: SettingsTabId; staff: boolean };

export function SettingsNav({ active, staff }: Props) {
  const tabs = settingsTabs.filter((t) => staff || t.scope === "you");
  const groups = [...new Set(tabs.map((t) => t.group))];
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>("[aria-current=page]");
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2;
  }, [active]);

  return (
    <nav aria-label="Settings" className="flex flex-col gap-3 md:sticky md:top-0 md:self-start">
      <div ref={row} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:flex-col md:gap-5 md:overflow-visible md:px-0">
        {groups.map((group) => (
          <div key={group} className="contents md:flex md:flex-col md:gap-0.5">
            {staff && <span className="hidden px-3 pb-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase md:block">{group}</span>}
            {tabs
              .filter((t) => t.group === group)
              .map((t) => {
                const on = t.id === active;
                return (
                  <Link
                    key={t.id}
                    to={tabPath(t.id)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "group flex h-9 shrink-0 items-center gap-2.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 md:rounded-xl md:border-transparent md:px-3",
                      on ? "border-accent-brand/40 bg-accent-brand/12 font-medium text-foreground-primary md:bg-background-fog-thin" : "border-border-primary text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary",
                    )}
                  >
                    <t.icon size={16} strokeWidth={1.85} className={cn("shrink-0 transition-colors", on ? "text-accent-brand" : "text-foreground-tertiary group-hover:text-foreground-secondary")} />
                    {t.label}
                  </Link>
                );
              })}
          </div>
        ))}
      </div>
      {staff && (
        <Link to="/setup" className="hidden items-center gap-1.5 px-3 pt-1 text-xs text-foreground-tertiary transition-colors hover:text-foreground-primary md:flex">
          Run setup again
          <ArrowUpRight size={13} strokeWidth={2} />
        </Link>
      )}
    </nav>
  );
}
