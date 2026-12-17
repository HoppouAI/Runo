import { Gauge, KeyRound, Lock, Palette, Users } from "lucide-react";
import { useAuth, useUsers } from "@/features/auth/use-auth";
import { PeopleTab } from "./people-tab";
import { SectionSplit, type SplitItem } from "./section-split";
import type { TabProps } from "./settings-tabs";
import { SiteTab } from "./site-tab";

export function AccessTab(props: TabProps) {
  const auth = useAuth().data;
  const users = useUsers(auth?.user?.role === "staff").data ?? [];
  const waiting = users.filter((u) => u.role === "pending").length;
  const discord = !!auth?.discordReady;
  const items: SplitItem[] = [
    { id: "look", label: "Look", blurb: "Name, icon and address", icon: Palette, panel: <SiteTab {...props} part="look" /> },
    { id: "discord", label: "Discord sign in", blurb: "The app and your account", icon: KeyRound, ready: discord, status: discord ? "Ready" : "Not set up", panel: <SiteTab {...props} part="discord" /> },
    { id: "access", label: "Who can get in", blurb: "Sign in and approvals", icon: Lock, ready: props.settings.loginRequired, status: props.settings.loginRequired ? "Sign in" : "Open", panel: <SiteTab {...props} part="access" /> },
    { id: "limits", label: "Limits", blurb: "Queue and invites", icon: Gauge, panel: <PeopleTab {...props} part="limits" /> },
    { id: "people", label: "People", blurb: `${users.length} ${users.length === 1 ? "account" : "accounts"}`, icon: Users, ready: waiting > 0, status: waiting ? `${waiting} waiting` : undefined, panel: <PeopleTab {...props} part="people" /> },
  ];
  return <SectionSplit label="Access" items={items} />;
}
