import { useRef } from "react";
import { Copy } from "lucide-react";
import { letterIcon, siteIconHref, type Settings, type UserRole } from "@opensuno/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { formatRelative } from "@/lib/format";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth, useSetRole, useUsers } from "@/features/auth/use-auth";
import { useInvites } from "@/features/invites/use-invites";
import { useSiteIcon } from "@/features/setup/use-setup";
import { NumberSetting, TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

const roleOptions: { value: UserRole; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "user", label: "User" },
  { value: "pending", label: "Waiting" },
  { value: "banned", label: "Banned" },
];

function SiteSection({ settings, update }: Pick<Props, "settings" | "update">) {
  const input = useRef<HTMLInputElement>(null);
  const { upload, remove } = useSiteIcon();
  const icon = siteIconHref(settings.siteIcon) || (settings.loginName.trim() ? letterIcon(settings.loginName) : "/favicon.svg");
  const pick = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, { onSuccess: () => toast.success("Site icon updated"), onError: (e) => toast.error(e.message) });
  };
  return (
    <SettingsSection title="Site" body="How the site shows up in browser tabs and in links shared on Discord and other apps.">
      <SettingsRow title="Site name" body="Shown instead of OpenSuno in tab titles, on the sign in page and on shared song cards. Leave empty to show OpenSuno.">
        <TextSetting ariaLabel="Site name" value={settings.loginName} maxLength={60} placeholder="OpenSuno" className="w-56 text-left" onCommit={(v) => update({ loginName: v.trim() })} />
      </SettingsRow>
      <SettingsRow title="Site icon" body="Used as the tab icon and next to the site name on shared song cards. A square PNG, JPG or SVG under 1 MB works best.">
        <div className="flex items-center gap-2">
          <img src={icon} alt="" className="size-8 rounded-md object-cover" />
          <input ref={input} type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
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
    </SettingsSection>
  );
}

export function AccountsTab({ settings, update }: Props) {
  const auth = useAuth().data;
  const me = auth?.user;
  const users = useUsers(me?.role === "staff");
  const invites = useInvites(me?.role === "staff");
  const inviter = new Map((invites.data ?? []).map((i) => [i.id, i.creatorName]));
  const setRole = useSetRole();
  const callback = (base: string) => `${base}/api/auth/discord/callback`;
  const publicBase = settings.publicUrl.trim().replace(/\/+$/, "");
  const redirects = [...new Set([callback(window.location.origin), ...(publicBase ? [callback(publicBase)] : [])])];
  const redirect = redirects.join("\n");
  const ready = !!auth?.discordReady;

  const copy = () => {
    void navigator.clipboard.writeText(redirect).then(() => toast.success(redirects.length > 1 ? "Copied both, add each one on its own line in Discord" : "Copied the redirect address"));
  };

  const changeRole = (id: string, role: UserRole) =>
    setRole.mutate({ id, role }, { onError: (e) => toast.error(e.message) });

  return (
    <div className="flex flex-col gap-6">
      <SiteSection settings={settings} update={update} />
      <SettingsSection title="Discord login" body="Make an application at discord.com/developers, open OAuth2, paste the redirect address below into Redirects, then copy the client id and secret here.">
        <SettingsRow title={redirects.length > 1 ? "Redirect addresses" : "Redirect address"} body={redirects.join(" and ")}>
          <Button variant="tertiary" size="sm" onClick={copy}>
            <Copy size={14} />
            Copy
          </Button>
        </SettingsRow>
        <SettingsRow title="Client ID">
          <TextSetting ariaLabel="Discord client id" value={settings.discordClientId} maxLength={40} className="w-56 text-left" onCommit={(v) => update({ discordClientId: v })} />
        </SettingsRow>
        <SettingsRow title="Client secret">
          <TextSetting ariaLabel="Discord client secret" type="password" value={settings.discordClientSecret} maxLength={200} className="w-56 text-left" onCommit={(v) => update({ discordClientSecret: v })} />
        </SettingsRow>
        <SettingsRow title="Public address" body="Where people open OpenSuno from, like https://music.example.com. Leave empty to use whatever address they typed.">
          <TextSetting ariaLabel="Public address" value={settings.publicUrl} maxLength={300} placeholder={window.location.origin} className="w-56 text-left" onCommit={(v) => update({ publicUrl: v })} />
        </SettingsRow>
        <SettingsRow title="Your Discord" body={me?.discordLinked ? `Signed in as @${me.username}` : "Link it first so you stay staff once sign in is required."}>
          {me?.discordLinked ? <UserAvatar user={me} /> : <a href="/api/auth/discord" aria-disabled={!ready} className={buttonClass("secondary", "sm", "pill", ready ? "" : "pointer-events-none opacity-40")}>Link Discord</a>}
        </SettingsRow>
        <SwitchRow
          title="Require sign in"
          body={auth?.forcedLocal ? "Turned off by the OPENSUNO_AUTH environment variable." : "Everyone has to sign in with Discord and gets their own songs and folders."}
          label="Require sign in"
          checked={settings.loginRequired}
          disabled={!ready || auth?.forcedLocal}
          onChange={(v) => update({ loginRequired: v })}
        />
        <SwitchRow title="Approve new accounts" body="New people wait until someone on staff lets them in." label="Approve new accounts" checked={settings.approveNewUsers} onChange={(v) => update({ approveNewUsers: v })} />
      </SettingsSection>

      <SettingsSection title="People" body="Staff can change models, the engine and server settings. Users get their own library and can use every model and LoRA on the server.">
        <SettingsRow title="Queue limit per person" body="How many creates one person can have waiting at once, staff are never limited. 0 means no limit.">
          <NumberSetting ariaLabel="Queue limit per person" value={settings.maxQueuedPerUser} min={0} max={50} onCommit={(v) => update({ maxQueuedPerUser: v })} />
        </SettingsRow>
        <SettingsRow title="Invite songs per person" body="The most songs a normal user can give each person on an invite they make. Staff can give any amount. 0 means only staff can make invites.">
          <NumberSetting ariaLabel="Invite songs per person" value={settings.inviteSongCap} min={0} max={1000} onCommit={(v) => update({ inviteSongCap: v })} />
        </SettingsRow>
        {(users.data ?? []).map((user) => (
          <div key={user.id} className="flex items-center justify-between gap-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar user={user} className="size-8" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground-primary">{user.nickname && !user.guest ? `${user.displayName} (${user.nickname})` : user.displayName}</span>
                <span className="truncate text-xs text-foreground-tertiary">
                  {user.discordLinked ? `@${user.username}` : user.guest ? "Guest, no Discord" : "Not linked to Discord"}
                  {user.inviteId ? `, invited by ${inviter.get(user.inviteId) ?? "someone"}` : ""}
                  {user.lastSeenAt ? `, seen ${formatRelative(user.lastSeenAt)}` : ""}
                </span>
              </div>
            </div>
            <Select size="sm" ariaLabel={`Role for ${user.displayName}`} value={user.role} options={roleOptions} disabled={user.id === me?.id || user.id === "local" || setRole.isPending} onChange={(role) => changeRole(user.id, role)} />
          </div>
        ))}
      </SettingsSection>
    </div>
  );
}
