import type { DiscordProfile } from "../db/repos/users";

const authorizeUrl = "https://discord.com/oauth2/authorize";
const tokenUrl = "https://discord.com/api/oauth2/token";
const meUrl = "https://discord.com/api/users/@me";

export type DiscordApp = { clientId: string; clientSecret: string; redirectUri: string };

export function discordAuthorizeUrl(app: DiscordApp, state: string) {
  const params = new URLSearchParams({ client_id: app.clientId, response_type: "code", redirect_uri: app.redirectUri, scope: "identify", state, prompt: "none" });
  return `${authorizeUrl}?${params.toString()}`;
}

export async function discordProfile(app: DiscordApp, code: string): Promise<DiscordProfile> {
  const body = new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, grant_type: "authorization_code", code, redirect_uri: app.redirectUri });
  const tokenRes = await fetch(tokenUrl, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10_000) });
  if (!tokenRes.ok) {
    const reason = ((await tokenRes.json().catch(() => ({}))) as { error?: string }).error ?? "";
    if (reason === "invalid_client" || tokenRes.status === 401) throw new Error("Discord rejected the client secret, reset it in the Discord developer portal and paste the new one in Accounts");
    if (reason === "invalid_grant") throw new Error("That login link expired or the redirect address is missing in Discord, try again");
    throw new Error(`Discord said no (${tokenRes.status}${reason ? ` ${reason}` : ""})`);
  }
  const token = (await tokenRes.json()) as { access_token?: string; token_type?: string };
  if (!token.access_token) throw new Error("Discord did not send a login token");
  const meRes = await fetch(meUrl, { headers: { Authorization: `${token.token_type ?? "Bearer"} ${token.access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (!meRes.ok) throw new Error(`Could not read your Discord profile (${meRes.status})`);
  const me = (await meRes.json()) as { id?: string; username?: string; global_name?: string | null; avatar?: string | null };
  if (!me.id || !/^\d{5,25}$/.test(me.id)) throw new Error("Discord sent a weird profile");
  return { id: me.id, username: (me.username ?? "user").slice(0, 64), globalName: (me.global_name ?? me.username ?? "").slice(0, 64), avatar: /^(a_)?[0-9a-f]{32}$/.test(me.avatar ?? "") ? (me.avatar as string) : "" };
}
