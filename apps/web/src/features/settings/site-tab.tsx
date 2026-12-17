import { useRef } from "react";
import { Copy } from "lucide-react";
import { letterIcon, siteIconHref } from "@runo/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth } from "@/features/auth/use-auth";
import { useSiteIcon } from "@/features/setup/use-setup";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

export function SiteTab({ settings, update, part }: TabProps & { part: "look" | "discord" | "access" }) {
  const input = useRef<HTMLInputElement>(null);
  const { upload, remove } = useSiteIcon();
  const auth = useAuth().data;
  const me = auth?.user;
  const ready = !!auth?.discordReady;
  const icon = siteIconHref(settings.siteIcon) || (settings.loginName.trim() ? letterIcon(settings.loginName) : "/favicon.svg");
  const callback = (base: string) => `${base}/api/auth/discord/callback`;
  const publicBase = settings.publicUrl.trim().replace(/\/+$/, "");
  const redirects = [...new Set([callback(window.location.origin), ...(publicBase ? [callback(publicBase)] : [])])];

  const pick = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, { onSuccess: () => toast.success("Site icon updated"), onError: (e) => toast.error(e.message) });
  };

  const copy = () => {
    void navigator.clipboard.writeText(redirects.join("\n")).then(() => toast.success(redirects.length > 1 ? "Copied both, add each one on its own line in Discord" : "Copied the redirect address"));
  };

  if (part === "look")
    return (
      <SettingsSection title="Look" body="How the site shows up in browser tabs and in links shared on Discord and other apps.">
        <SettingsRow title="Site name" body="Shown instead of Runo in tab titles, on the sign in page and on shared song cards. Leave empty to show Runo.">
          <TextSetting ariaLabel="Site name" value={settings.loginName} maxLength={60} placeholder="Runo" className="w-56 text-left" onCommit={(v) => update({ loginName: v.trim() })} />
        </SettingsRow>
        <SettingsRow title="Site icon" body="Used as the tab icon and next to the site name on shared song cards. A square PNG, JPG or SVG under 1 MB works best.">
          <div className="flex items-center gap-2">
            <img src={icon} alt="" className="size-9 rounded-lg object-cover ring-1 ring-border-primary" />
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant="tertiary" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
              {settings.siteIcon ? "Change" : "Upload"}
            </Button>
            {settings.siteIcon && (
              <Button variant="tertiary" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onError: (e) => toast.error(e.message) })}>
                Remove
              </Button>
            )}
          </div>
        </SettingsRow>
        <SettingsRow title="Public address" body="Where people open Runo from, like https://music.example.com. Used for shared links and Discord sign in. Leave empty to use whatever address they typed.">
          <TextSetting ariaLabel="Public address" value={settings.publicUrl} maxLength={300} placeholder={window.location.origin} className="w-64 text-left" onCommit={(v) => update({ publicUrl: v })} />
        </SettingsRow>
      </SettingsSection>
    );

  if (part === "discord")
    return (
      <SettingsSection title="Discord sign in" body="Make an application at discord.com/developers, open OAuth2, paste the redirect address below into Redirects, then copy the client id and secret here.">
        <SettingsRow title={redirects.length > 1 ? "Redirect addresses" : "Redirect address"} body={<span className="font-mono break-all">{redirects.join(" and ")}</span>}>
          <Button variant="tertiary" size="sm" onClick={copy} className="gap-1.5">
            <Copy size={14} />
            Copy
          </Button>
        </SettingsRow>
        <SettingsRow title="Client ID">
          <TextSetting ariaLabel="Discord client id" value={settings.discordClientId} maxLength={40} className="w-64 text-left font-mono text-xs" onCommit={(v) => update({ discordClientId: v })} />
        </SettingsRow>
        <SettingsRow title="Client secret">
          <TextSetting ariaLabel="Discord client secret" type="password" value={settings.discordClientSecret} maxLength={200} className="w-64 text-left font-mono text-xs" onCommit={(v) => update({ discordClientSecret: v })} />
        </SettingsRow>
        <SettingsRow title="Your Discord" body={me?.discordLinked ? `Signed in as @${me.username}` : "Link it first so you stay staff once sign in is required."}>
          {me?.discordLinked ? (
            <UserAvatar user={me} />
          ) : (
            <a href="/api/auth/discord" aria-disabled={!ready} className={buttonClass("secondary", "sm", "pill", ready ? "" : "pointer-events-none opacity-40")}>
              Link Discord
            </a>
          )}
        </SettingsRow>
      </SettingsSection>
    );

  return (
    <SettingsSection title="Access" body="Who can get in. Both need Discord sign in set up first.">
      <ToggleRow
        title="Require sign in"
        body={auth?.forcedLocal ? "Turned off by the RUNO_AUTH environment variable." : "Everyone has to sign in with Discord and gets their own songs and folders."}
        label="Require sign in"
        checked={settings.loginRequired}
        disabled={!ready || auth?.forcedLocal}
        onChange={(v) => update({ loginRequired: v })}
      />
      <ToggleRow title="Approve new accounts" body="New people wait until someone on staff lets them in from the People list." label="Approve new accounts" checked={settings.approveNewUsers} onChange={(v) => update({ approveNewUsers: v })} />
    </SettingsSection>
  );
}
