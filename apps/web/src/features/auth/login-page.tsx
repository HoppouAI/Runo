import { useEffect, useState, type FormEvent } from "react";
import { Clock, Ban } from "lucide-react";
import { letterIcon, type User } from "@runo/shared";
import { buttonClass, Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { connectPath, nextPath, useGuestKeyLogin } from "@/features/invites/use-invites";
import { RunoLogoAnimated } from "@/app/logo";
import { UserAvatar } from "./user-avatar";
import { useAuth, useLogout } from "./use-auth";

export function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.3 18.3 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-2a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.8 8.18 1.8 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.78 1.37 1.23 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.22 0 2.18 1.1 2.16 2.42 0 1.34-.94 2.42-2.16 2.42Z" />
    </svg>
  );
}

function useDisguise(name: string) {
  const siteIcon = useAuth().data?.siteIcon ?? "";
  useEffect(() => {
    if (!name) return;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const before = { title: document.title, icon: icon?.getAttribute("href") };
    document.title = name;
    if (icon) {
      icon.removeAttribute("type");
      icon.href = siteIcon || letterIcon(name);
    }
    return () => {
      document.title = before.title === name ? "Runo" : before.title;
      if (icon) icon.href = siteIcon || (before.icon?.startsWith("data:") ? "/favicon.svg" : (before.icon ?? "/favicon.svg"));
    };
  }, [name, siteIcon]);
}

export function Frame({ name, children }: { name: string; children: React.ReactNode }) {
  useDisguise(name);
  return (
    <div className="flex h-dvh items-center justify-center bg-background-primary px-4 text-foreground-primary">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 rounded-2xl bg-background-glass-thin p-8 text-center">
        {name ? <span className="text-2xl leading-none font-semibold tracking-tight">{name}</span> : <RunoLogoAnimated className="block h-16 w-auto" />}
        {children}
      </div>
    </div>
  );
}

export function LoginPage({ ready, name = "" }: { ready: boolean; name?: string }) {
  const error = new URLSearchParams(window.location.search).get("login_error");
  const next = nextPath();
  if (!ready) {
    return (
      <Frame name={name}>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">Sign in is not set up yet</h1>
          <p className="text-sm text-foreground-tertiary">The owner of this server has to connect Discord login first. Check back later.</p>
        </div>
      </Frame>
    );
  }
  return (
    <Frame name={name}>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-medium">{connectPath() ? "Sign in to connect the app" : next.startsWith("/studio/preset/") ? "Sign in to get the preset" : next ? "Sign in to join the project" : "Sign in to make songs"}</h1>
        <p className="text-sm text-foreground-tertiary">This server uses your Discord account. We only see your name and profile picture.</p>
      </div>
      {error && <p className="w-full rounded-lg bg-accent-error/10 px-3 py-2 text-sm wrap-anywhere text-accent-error">{error}</p>}
      <a href={`/api/auth/discord${next ? `?next=${encodeURIComponent(next)}` : ""}`} className={buttonClass("primary", "lg", "pill", "w-full gap-2 bg-[#5865F2] text-white hover:bg-[#4752c4]")}>
        <DiscordMark />
        Continue with Discord
      </a>
      <GuestKeyForm />
    </Frame>
  );
}

function GuestKeyForm() {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const login = useGuestKeyLogin();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-foreground-tertiary hover:text-foreground-primary">
        Joined with an invite? Use your key
      </button>
    );
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (key.trim()) login.mutate(key.trim());
  };
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-2">
      <Input aria-label="Sign in key" placeholder="OS-..." autoFocus value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" />
      {login.error && <p className="text-left text-xs text-accent-error">{login.error instanceof ApiError ? login.error.message : "Could not sign in"}</p>}
      <Button type="submit" variant="secondary" size="md" disabled={!key.trim() || login.isPending} className="w-full">
        Sign in with key
      </Button>
    </form>
  );
}

export function WaitingPage({ user, name = "" }: { user: User; name?: string }) {
  const logout = useLogout();
  const banned = user.role === "banned";
  return (
    <Frame name={name}>
      <div className="flex items-center gap-3">
        <UserAvatar user={user} className="size-10" />
        <span className="min-w-0 truncate text-sm font-medium">{user.displayName}</span>
      </div>
      <div className="flex flex-col items-center gap-1.5">
        {banned ? <Ban size={20} className="text-accent-error" /> : <Clock size={20} className="text-foreground-tertiary" />}
        <h1 className="text-lg font-medium">{banned ? "This account is banned" : "Waiting for approval"}</h1>
        <p className="text-sm text-foreground-tertiary">{banned ? "Ask the server owner if you think this is a mistake." : "Someone on staff has to let you in first. This page updates once they do."}</p>
      </div>
      <Button variant="tertiary" size="sm" onClick={() => logout.mutate()}>
        Sign out
      </Button>
    </Frame>
  );
}
