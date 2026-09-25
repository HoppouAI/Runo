import { LogOut, Users } from "lucide-react";
import { useNavigate } from "react-router";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { UserAvatar } from "./user-avatar";
import { useAuth, useLogout } from "./use-auth";

export function UserMenu({ collapsed }: { collapsed: boolean }) {
  const auth = useAuth().data;
  const logout = useLogout();
  const navigate = useNavigate();
  const user = auth?.user;
  if (!user || (auth.mode === "local" && !user.discordLinked)) return null;
  const items = [
    ...(user.role === "staff" ? [{ label: "Accounts", icon: <Users />, onClick: () => void navigate("/settings/accounts") }] : []),
    ...(auth.mode === "discord" ? [{ label: "Sign out", icon: <LogOut />, onClick: () => logout.mutate() }] : []),
  ];
  const button = (
    <button
      type="button"
      title={user.displayName}
      className={cn("flex h-12 w-full items-center gap-3 rounded-full px-3 text-left text-sm font-medium text-foreground-tertiary transition-colors hover:bg-background-glass-thin hover:text-foreground-primary", collapsed && "justify-center px-0")}
    >
      <UserAvatar user={user} />
      {!collapsed && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-foreground-primary">{user.displayName}</span>
          <span className="truncate text-xs font-normal">{user.role === "staff" ? "Staff" : `@${user.username}`}</span>
        </span>
      )}
    </button>
  );
  if (items.length === 0) return button;
  return <Menu trigger={button} items={items} side="top" align="start" />;
}
