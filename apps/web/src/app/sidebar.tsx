import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { AudioLines, Blend, BookOpen, ChevronLeft, Library, MicVocal, NotebookPen, Settings, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { SitePart } from "@runo/shared";
import { cn } from "@/lib/cn";
import { sidebarFade } from "@/lib/sidebar-fade";
import { useUi } from "@/app/ui-store";
import { EngineBadge } from "@/features/engine/engine-badge";
import { UserMenu } from "@/features/auth/user-menu";
import { useIsStaff } from "@/features/auth/use-auth";
import { homeFor, useParts } from "@/features/auth/use-parts";
import { RunoLogoHover, StudioLogoHover } from "./logo";
import { useIsCompact } from "@/lib/use-mobile";

const nav: { to: string; label: string; icon: LucideIcon; part?: SitePart; staff?: boolean }[] = [
  { to: "/create", part: "create", label: "Create", icon: Sparkles },
  { to: "/library", part: "library", label: "Library", icon: Library },
  { to: "/studio", part: "studio", label: "Studio", icon: AudioLines },
  { to: "/voice", part: "voice", label: "Voice Conversion", icon: MicVocal },
  { to: "/notes", part: "notes", label: "Notes", icon: NotebookPen },
  { to: "/lora-lab", label: "LoRA Lab", icon: Blend, staff: true },
  { to: "/guide", part: "guide", label: "Guide", icon: BookOpen },
  { to: "/staff", label: "Staff", icon: ShieldCheck, staff: true },
];

const linkClass = (active: boolean) =>
  cn(
    "relative flex h-12 w-full items-center gap-3 overflow-hidden rounded-full px-[15px] text-left text-sm leading-8 font-medium text-foreground-tertiary transition-colors hover:text-foreground-primary",
    "before:absolute before:inset-0 before:rounded-full before:bg-background-glass-dense before:opacity-0 before:transition-opacity hover:before:opacity-30",
    active && "text-foreground-primary before:opacity-50 hover:before:opacity-80",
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
  const parts = useParts();
  const panel = (
    <aside className={cn("relative flex h-full shrink-0 flex-col gap-1 overflow-x-hidden border-r border-border-secondary bg-background-primary transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none", collapsed ? "w-18" : "w-62", compact && floating && "absolute inset-y-0 left-0 z-40 shadow-[8px_0_32px_rgba(0,0,0,0.45)] animate-fade-in")}>
      <div className="flex h-18 items-center p-4 pl-6">
        <NavLink to={homeFor(parts)} tabIndex={collapsed ? -1 : undefined} aria-hidden={collapsed || undefined} className={cn("flex items-center gap-2 text-foreground-primary", sidebarFade(collapsed))}>
          {location.pathname.startsWith("/studio") ? <StudioLogoHover className="h-6" /> : <RunoLogoHover className="h-6" />}
        </NavLink>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute top-4 right-4 z-10 flex size-10 items-center justify-center rounded-full text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary"
      >
        <ChevronLeft size={20} strokeWidth={2} className={cn("transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]", collapsed && "rotate-180")} />
      </button>
      <nav className="flex flex-col gap-px px-3">
        {nav.filter((item) => (item.staff ? staff : !item.part || parts.includes(item.part))).map((item) => (
          <NavLink key={item.to} to={item.to} title={collapsed ? item.label : undefined} className={({ isActive }) => linkClass(isActive)}>
            <span className="relative z-1 flex items-center gap-3">
              <item.icon size={18} strokeWidth={1.75} className="shrink-0" />
              <span className={cn("whitespace-nowrap", sidebarFade(collapsed))}>{item.label}</span>
            </span>
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-px px-3 pb-4">
        <EngineBadge collapsed={collapsed} />
        <NavLink to="/settings" title={collapsed ? "Settings" : undefined} className={({ isActive }) => linkClass(isActive)}>
          <span className="relative z-1 flex items-center gap-3">
            <Settings size={18} strokeWidth={1.75} className="shrink-0" />
            <span className={cn("whitespace-nowrap", sidebarFade(collapsed))}>Settings</span>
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
