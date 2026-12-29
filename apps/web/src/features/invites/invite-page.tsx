import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { Check, Copy } from "lucide-react";
import { inviteLimits, listSiteParts, seesEverything } from "@runo/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toaster, toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api";
import { DiscordMark, Frame } from "@/features/auth/login-page";
import { useAuth } from "@/features/auth/use-auth";
import { useInvitePreview, useJoinAsGuest, useJoinWithDiscord } from "./use-invites";
import { usePageTitle } from "@/lib/use-page-title";

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

export function InvitePage() {
  const { code = "" } = useParams<{ code: string }>();
  const preview = useInvitePreview(code);
  const auth = useAuth().data;
  const [nickname, setNickname] = useState("");
  const [key, setKey] = useState("");
  const guest = useJoinAsGuest();
  const discord = useJoinWithDiscord();
  const name = preview.data?.loginName || auth?.loginName || "";
  const signedIn = auth?.mode === "discord" && auth.user && auth.user.role !== "pending";
  usePageTitle("You're invited");

  const body = (() => {
    if (key) return <SavedKey value={key} />;
    if (preview.isPending || !auth) return <p className="text-sm text-foreground-tertiary">Checking the invite</p>;
    if (signedIn && auth.user) {
      return (
        <div className="flex w-full flex-col gap-4">
          <p className="text-sm text-foreground-tertiary">You're already signed in as {auth.user.displayName}, so you don't need this invite.</p>
          <Link to="/create" className={buttonClass("primary", "lg", "pill", "w-full")}>
            Open it
          </Link>
        </div>
      );
    }
    const info = preview.data;
    if (!info?.valid) {
      return (
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">This invite doesn't work</h1>
          <p className="text-sm text-foreground-tertiary">{info?.reason || "Ask whoever sent it for a new one."}</p>
        </div>
      );
    }
    const ready = nickname.trim().length > 0;
    const busy = guest.isPending || discord.isPending;
    const joinGuest = (e?: FormEvent) => {
      e?.preventDefault();
      if (!ready) return;
      guest.mutate({ code, nickname: nickname.trim() }, { onSuccess: (r) => setKey(r.key), onError: (err) => toast.error(message(err, "Could not join")) });
    };
    const joinDiscord = () => {
      if (!ready) return;
      discord.mutate({ code, nickname: nickname.trim() }, { onError: (err) => toast.error(message(err, "Could not start Discord sign in")) });
    };
    return (
      <form onSubmit={joinGuest} className="flex w-full flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">{info.inviterName} invited you</h1>
          <p className="text-sm text-foreground-tertiary">You can make up to {info.songLimit} {info.songLimit === 1 ? "song" : "songs"}{seesEverything(info.parts) ? "" : ` and use ${listSiteParts(info.parts)}`}. Pick a nickname so the people running this know who you are.</p>
        </div>
        <Input aria-label="Nickname" placeholder="Nickname" autoFocus maxLength={inviteLimits.nickname} value={nickname} onChange={(e) => setNickname(e.target.value)} />
        {info.discordReady && (
          <Button type="button" variant="primary" size="lg" disabled={!ready || busy} onClick={joinDiscord} className="w-full gap-2 bg-[#5865F2] text-white hover:bg-[#4752c4]">
            <DiscordMark />
            Continue with Discord
          </Button>
        )}
        <Button type="submit" variant={info.discordReady ? "secondary" : "primary"} size="lg" disabled={!ready || busy} className="w-full">
          Join with just the nickname
        </Button>
        {info.discordReady && <p className="text-xs text-foreground-tertiary">Discord lets you sign back in from anywhere. Without it you get a key to save instead.</p>}
      </form>
    );
  })();

  return (
    <>
      <Frame name={name}>{body}</Frame>
      <Toaster />
    </>
  );
}

function SavedKey({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(value).then(
      () => setCopied(true),
      () => toast.error("Could not copy, select it and copy by hand"),
    );
  };
  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-medium">You're in, save this key</h1>
        <p className="text-sm text-foreground-tertiary">It's how you get back in on another browser or after clearing cookies. It won't be shown again, but you can make a new one from your account menu.</p>
      </div>
      <div className="flex items-center gap-2 rounded-lg bg-background-fog-thin px-3 py-2">
        <code className="min-w-0 flex-1 truncate text-left font-mono text-sm select-all">{value}</code>
        <Button variant="tertiary" size="icon-sm" aria-label="Copy key" onClick={copy}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </Button>
      </div>
      <Button variant="primary" size="lg" className="w-full" onClick={() => window.location.assign("/create")}>
        I saved it, let me in
      </Button>
    </div>
  );
}
