import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { Blend, BookOpen, ChevronLeft, ChevronRight, Library, Settings, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { useUi } from "@/app/ui-store";
import { EngineBadge } from "@/features/engine/engine-badge";
import { UserMenu } from "@/features/auth/user-menu";
import { useIsStaff } from "@/features/auth/use-auth";
import { OpenSunoLogo } from "./logo";
import { useIsCompact } from "@/lib/use-mobile";

const nav = [
  { to: "/create", label: "Create", icon: Sparkles },
  { to: "/library", label: "Library", icon: Library },
  { to: "/lora-lab", label: "LoRA Lab", icon: Blend, staff: true },
  { to: "/guide", label: "Guide", icon: BookOpen },
  { to: "/staff", label: "Staff", icon: ShieldCheck, staff: true },
];

const linkClass = (collapsed: boolean, active: boolean) =>
  cn(
    "relative flex h-12 w-full items-center gap-3 overflow-hidden rounded-full px-4 text-left text-sm leading-8 font-medium text-foreground-tertiary transition-colors hover:text-foreground-primary",
    "before:absolute before:inset-0 before:rounded-full before:bg-background-glass-dense before:opacity-0 before:transition-opacity hover:before:opacity-30",
    active && "text-foreground-primary before:opacity-50 hover:before:opacity-80",
    collapsed && "justify-center px-0",
  );

export function Sidebar() {
  const compact = useIsCompact();
  const saved = useUi((s) => s.sidebarCollapsed);
  const toggleSaved = useUi((s) => s.toggleSidebar);
  const [floating, setFloating] = useState(false);
  const location = useLocation();
  useEffect(() => setFloating(false), [location.key, compact]);
  const collapsed = compact ? !floating : saved;
  const toggle = compact ? () => setFloating((v) => !v) : toggleSaved;
  const staff = useIsStaff();
  const panel = (
    <aside className={cn("relative flex h-full shrink-0 flex-col gap-1 overflow-x-hidden border-r border-border-secondary bg-background-primary transition-[width] duration-200", collapsed ? "w-18" : "w-62", compact && floating && "absolute inset-y-0 left-0 z-40 shadow-[8px_0_32px_rgba(0,0,0,0.45)] animate-fade-in")}>
      <div className={cn("flex h-18 items-center p-4 pl-6", collapsed && "justify-center pl-4")}>
        <NavLink to="/create" className={cn("flex items-center gap-2 text-foreground-primary transition-opacity", collapsed && "invisible w-0 opacity-0")}>
          <OpenSunoLogo className="h-[18px] w-auto" />
        </NavLink>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={cn("absolute top-4 z-10 flex size-10 items-center justify-center rounded-full text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary", collapsed ? "left-1/2 -translate-x-1/2" : "right-3")}
      >
        {collapsed ? <ChevronRight size={20} strokeWidth={2} /> : <ChevronLeft size={20} strokeWidth={2} />}
      </button>
      <nav className="flex flex-col gap-px px-3">
        {nav.filter((item) => staff || !item.staff).map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => linkClass(collapsed, isActive)}>
            <span className="relative z-1 flex items-center gap-3">
              <item.icon size={18} strokeWidth={1.75} className="shrink-0" />
              {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
            </span>
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-px px-3 pb-4">
        <EngineBadge collapsed={collapsed} />
        <NavLink to="/settings" className={({ isActive }) => linkClass(collapsed, isActive)}>
          <span className="relative z-1 flex items-center gap-3">
            <Settings size={18} strokeWidth={1.75} className="shrink-0" />
            {!collapsed && <span className="whitespace-nowrap">Settings</span>}
          </span>
        </NavLink>
        <UserMenu collapsed={collapsed} />
      </div>
    </aside>
  );
  if (!compact) return panel;
  return (
    <div className="relative h-full w-18 shrink-0">
      {floating && <div aria-hidden className="fixed inset-0 z-39 bg-black/30" onClick={() => setFloating(false)} />}
      {panel}
    </div>
  );
}
