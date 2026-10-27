import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { settingsTabs, tabPath, type SettingsScope, type SettingsTabId } from "./settings-tabs";

type Props = { scope: SettingsScope; active: SettingsTabId; staff: boolean };

export function SettingsNav({ scope, active, staff }: Props) {
  const tabs = settingsTabs.filter((t) => t.scope === scope);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>("[aria-current=page]");
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2;
  }, [active]);

  return (
    <nav aria-label={scope === "server" ? "Server settings" : "Your settings"} className="flex flex-col gap-3 md:sticky md:top-0 md:self-start">
      {scope === "server" && (
        <span className="hidden items-center gap-1.5 px-3 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase md:flex">
          <ShieldCheck size={13} strokeWidth={2} className="text-accent-brand" />
          Staff only
        </span>
      )}
      <div ref={row} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:flex-col md:gap-0.5 md:overflow-visible md:px-0">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <Link
              key={t.id}
              to={tabPath(t.id)}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group flex h-9 shrink-0 items-center gap-2.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 md:h-10 md:rounded-xl md:border-transparent md:px-3",
                on ? "border-accent-brand/40 bg-accent-brand/12 font-medium text-foreground-primary md:bg-background-fog-thin" : "border-border-primary text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary",
              )}
            >
              <t.icon size={16} strokeWidth={1.85} className={cn("shrink-0 transition-colors", on ? "text-accent-brand" : "text-foreground-tertiary group-hover:text-foreground-secondary")} />
              {t.label}
            </Link>
          );
        })}
      </div>
      {scope === "server" && staff && (
        <Link to="/setup" className="hidden items-center gap-1.5 px-3 pt-2 text-xs text-foreground-tertiary transition-colors hover:text-foreground-primary md:flex">
          Run setup again
          <ArrowUpRight size={13} strokeWidth={2} />
        </Link>
      )}
    </nav>
  );
}
