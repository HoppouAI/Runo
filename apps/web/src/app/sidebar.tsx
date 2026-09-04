import { NavLink } from "react-router";
import { Library, Settings, Sparkles, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/app/ui-store";
import { EngineBadge } from "@/features/engine/engine-badge";

const nav = [
  { to: "/create", label: "Create", icon: Sparkles },
  { to: "/library", label: "Library", icon: Library },
];

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggle = useUiStore((s) => s.toggleSidebar);
  return (
    <aside className={cn("flex h-full shrink-0 flex-col gap-2 px-3 py-4 transition-[width] duration-200", collapsed ? "w-16" : "w-40")}>
      <div className={cn("flex items-center gap-2 px-2", collapsed && "justify-center px-0")}>
        <NavLink to="/create" className="flex items-center gap-2 text-foreground-primary">
          <Logo />
          {!collapsed && <span className="font-serif text-xl leading-none tracking-tight">OpenSuno</span>}
        </NavLink>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="mt-1 flex h-8 w-8 items-center justify-center rounded-lg text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary"
      >
        {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
      </button>
      <nav className="mt-2 flex flex-col gap-1">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-foreground-secondary transition-colors hover:bg-background-glass-thin hover:text-foreground-primary",
                isActive && "bg-background-glass-thin text-foreground-primary",
                collapsed && "justify-center px-0",
              )
            }
          >
            <item.icon size={18} strokeWidth={1.75} />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <EngineBadge collapsed={collapsed} />
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-foreground-secondary transition-colors hover:bg-background-glass-thin hover:text-foreground-primary",
              isActive && "bg-background-glass-thin text-foreground-primary",
              collapsed && "justify-center px-0",
            )
          }
        >
          <Settings size={18} strokeWidth={1.75} />
          {!collapsed && <span>Settings</span>}
        </NavLink>
      </div>
    </aside>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#1c1c1f" />
      <path d="M11 23V9l13 7z" fill="#fd429c" />
    </svg>
  );
}
