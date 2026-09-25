import { useState } from "react";
import type { User } from "@opensuno/shared";
import { cn } from "@/lib/cn";

export function UserAvatar({ user, className }: { user: Pick<User, "avatarUrl" | "displayName">; className?: string }) {
  const [broken, setBroken] = useState(false);
  const initial = (user.displayName.trim()[0] ?? "?").toUpperCase();
  return (
    <span className={cn("inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-background-glass-thick text-xs font-medium text-foreground-primary", className)}>
      {user.avatarUrl && !broken ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setBroken(true)} /> : initial}
    </span>
  );
}
