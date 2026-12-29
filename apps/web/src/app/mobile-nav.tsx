import { NavLink, useNavigate } from "react-router";
import { Blend, BookOpen, Library, LogOut, MicVocal, NotebookPen, Settings, ShieldCheck, Sparkles, Users, type LucideIcon } from "lucide-react";
import type { SitePart } from "@runo/shared";
import { cn } from "@/lib/cn";
import { useUi } from "@/app/ui-store";
import { EngineBadge } from "@/features/engine/engine-badge";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth, useIsStaff, useLogout } from "@/features/auth/use-auth";
import { useSees } from "@/features/auth/use-parts";
import { Sheet } from "@/features/player/mobile-player";

const tabs: { to: string; label: string; icon: LucideIcon; part?: SitePart }[] = [
  { to: "/create", part: "create", label: "Create", icon: Sparkles },
  { to: "/library", part: "library", label: "Library", icon: Library },
  { to: "/guide", part: "guide", label: "Guide", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Settings },
];

const tabClass = "flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-foreground-tertiary transition-colors";

export function MobileNav() {
  const auth = useAuth().data;
  const sees = useSees();
  const sheet = useUi((s) => s.mobileSheet);
  const setSheet = useUi((s) => s.setMobileSheet);
  const user = auth?.user;
  return (
    <nav aria-label="Main" className="flex h-15 shrink-0 items-stretch border-t border-border-secondary bg-background-primary pb-[env(safe-area-inset-bottom)] box-content">
      {tabs.filter((tab) => !tab.part || sees(tab.part)).map((tab) => (
        <NavLink key={tab.to} to={tab.to} onClick={() => setSheet(null)} className={({ isActive }) => cn(tabClass, isActive && sheet !== "more" && "text-foreground-primary")}>
          <tab.icon size={22} strokeWidth={1.75} />
          {tab.label}
        </NavLink>
      ))}
      <button type="button" onClick={() => setSheet(sheet === "more" ? null : "more")} className={cn(tabClass, sheet === "more" && "text-foreground-primary")}>
        {user ? <UserAvatar user={user} className="size-5.5" /> : <Users size={22} strokeWidth={1.75} />}
        More
      </button>
    </nav>
  );
}

const rowClass = "flex h-13 w-full items-center gap-3 rounded-xl px-4 text-left text-[15px] font-medium text-foreground-primary transition-colors active:bg-background-glass-thin";

export function MoreSheet() {
  const sheet = useUi((s) => s.mobileSheet);
  const setSheet = useUi((s) => s.setMobileSheet);
  const auth = useAuth().data;
  const staff = useIsStaff();
  const sees = useSees();
  const logout = useLogout();
  const navigate = useNavigate();
  if (sheet !== "more") return null;
  const user = auth?.user;
  const go = (to: string) => {
    setSheet(null);
    void navigate(to);
  };
  return (
    <Sheet title="More" onClose={() => setSheet(null)} className="bottom-[calc(3.75rem+env(safe-area-inset-bottom))] pb-0">
      <div className="mx-auto flex w-full max-w-md flex-col gap-1 px-3 pb-6">
        {user && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-background-glass-thin p-4">
            <UserAvatar user={user} className="size-12" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-base font-medium">{user.displayName}</span>
              <span className="truncate text-sm text-foreground-tertiary">{user.role === "staff" ? "Staff" : user.discordLinked ? `@${user.username}` : "This computer"}</span>
            </div>
          </div>
        )}
        <div onClick={() => setSheet(null)}>
          <EngineBadge collapsed={false} />
        </div>
        {sees("voice") && (
          <button type="button" className={rowClass} onClick={() => go("/voice")}>
            <MicVocal size={20} strokeWidth={1.75} />
            Voice Conversion
          </button>
        )}
        {sees("notes") && (
          <button type="button" className={rowClass} onClick={() => go("/notes")}>
            <NotebookPen size={20} strokeWidth={1.75} />
            Notes
          </button>
        )}
        {staff && (
          <>
            <button type="button" className={rowClass} onClick={() => go("/staff")}>
              <ShieldCheck size={20} strokeWidth={1.75} />
              Staff
            </button>
            <button type="button" className={rowClass} onClick={() => go("/lora-lab")}>
              <Blend size={20} strokeWidth={1.75} />
              LoRA Lab
            </button>
            <button type="button" className={rowClass} onClick={() => go("/settings/access")}>
              <Users size={20} strokeWidth={1.75} />
              Accounts
            </button>
          </>
        )}
        {auth?.mode === "discord" && (
          <button type="button" className={cn(rowClass, "text-accent-error")} onClick={() => logout.mutate()}>
            <LogOut size={20} strokeWidth={1.75} />
            Sign out
          </button>
        )}
      </div>
    </Sheet>
  );
}
