import { useState } from "react";
import { KeyRound, LogOut, Music, Ticket, Users } from "lucide-react";
import { useNavigate } from "react-router";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { sidebarFade } from "@/lib/sidebar-fade";
import { UserAvatar } from "./user-avatar";
import { useAuth, useLogout } from "./use-auth";
import { GuestKeyDialog } from "@/features/invites/guest-key-dialog";

export function UserMenu({ collapsed }: { collapsed: boolean }) {
  const auth = useAuth().data;
  const logout = useLogout();
  const navigate = useNavigate();
  const [keyOpen, setKeyOpen] = useState(false);
  const user = auth?.user;
  if (!user || (auth.mode === "local" && !user.discordLinked)) return null;
  const quota = auth.quota;
  const subtitle = user.role === "staff" ? "Staff" : quota ? `${Math.max(0, quota.songLimit - quota.songsUsed)} of ${quota.songLimit} songs left` : user.promoted && user.guest ? "Full account" : user.guest ? "Guest" :`@${user.username}`;
  const items = [
    ...(collapsed && quota ? [{ label: subtitle, icon: <Music />, onClick: () => {}, disabled: true }] : []),
    ...(user.role === "staff" ? [{ label: "Accounts", icon: <Users />, onClick: () => void navigate("/settings/access") }] : []),
    ...(auth.mode === "discord" && !user.inviteId ? [{ label: "Invites", icon: <Ticket />, onClick: () => void navigate("/invites") }] : []),
    ...(user.guest && !auth.actor ? [{ label: "New sign in key", icon: <KeyRound />, onClick: () => setKeyOpen(true) }] : []),
    ...(auth.mode === "discord" ? [{ label: "Sign out", icon: <LogOut />, onClick: () => logout.mutate() }] : []),
  ];
  const button = (
    <button
      type="button"
      title={`${user.displayName}, ${subtitle}`}
      className="flex h-12 w-full items-center gap-3 overflow-hidden rounded-full px-2.5 text-left text-sm font-medium text-foreground-tertiary transition-colors hover:bg-background-glass-thin hover:text-foreground-primary"
    >
      <UserAvatar user={user} />
      <span className={cn("flex w-40 shrink-0 flex-col leading-tight", sidebarFade(collapsed))}>
        <span className="truncate text-foreground-primary">{user.displayName}</span>
        <span className="truncate text-xs font-normal">{subtitle}</span>
      </span>
    </button>
  );
  if (items.length === 0) return button;
  return (
    <>
      <Menu trigger={button} items={items} side="top" align="start" />
      <GuestKeyDialog open={keyOpen} onOpenChange={setKeyOpen} />
    </>
  );
}
