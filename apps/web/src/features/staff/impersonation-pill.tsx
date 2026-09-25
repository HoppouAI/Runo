import { Eye, LogOut } from "lucide-react";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth, useStopImpersonating } from "@/features/auth/use-auth";

export function ImpersonationPill() {
  const auth = useAuth().data;
  const leave = useStopImpersonating();
  if (!auth?.actor || !auth.user) return null;
  return (
    <div className="group fixed top-3 right-3 z-60 flex max-md:top-auto max-md:bottom-[calc(8.75rem+env(safe-area-inset-bottom))] items-center gap-2 rounded-full bg-accent-brand/90 py-1 pr-1.5 pl-1 text-sm font-medium text-white shadow-card backdrop-blur-md">
      <UserAvatar user={auth.user} className="size-7 ring-2 ring-white/30" />
      <span className="flex items-center gap-1.5 pr-1">
        <Eye size={14} strokeWidth={2} />
        Viewing as {auth.user.displayName}
      </span>
      <button
        type="button"
        onClick={() => leave.mutate()}
        disabled={leave.isPending}
        className="flex h-7 max-w-0 items-center gap-1.5 overflow-hidden rounded-full bg-white px-0 text-xs font-semibold whitespace-nowrap text-accent-brand opacity-0 transition-all duration-200 group-focus-within:max-w-24 group-focus-within:px-3 group-focus-within:opacity-100 group-hover:max-w-24 group-hover:px-3 group-hover:opacity-100 max-md:max-w-24 max-md:px-3 max-md:opacity-100"
      >
        <LogOut size={13} strokeWidth={2.25} />
        Leave
      </button>
    </div>
  );
}
