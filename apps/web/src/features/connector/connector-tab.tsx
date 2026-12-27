import { useState, type FormEvent } from "react";
import { AppWindow, KeyRound, Trash2 } from "lucide-react";
import type { ConnectorAccess, ConnectorGrant, ConnectorState } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/features/auth/use-auth";
import { SettingsBlock, SettingsNote, SettingsSection, ToggleRow } from "@/features/settings/settings-section";
import type { TabProps } from "@/features/settings/settings-tabs";
import { formatRelative } from "@/lib/format";
import { ConnectSteps } from "./connect-steps";
import { CopyLine } from "./copy-line";
import { useConnector, useNewConnectorKey, useRemoveGrant } from "./use-connector";

const accessNames: Record<ConnectorAccess, string> = { full: "Full access", read: "Only look" };
const accessOptions = [
  { value: "full" as const, label: accessNames.full, description: "Make, edit and delete, like you can" },
  { value: "read" as const, label: accessNames.read, description: "Search, listen and check, nothing changes" },
];

const say = (err: Error) => toast.error(err.message);

function GrantRow({ grant, onRemove }: { grant: ConnectorGrant; onRemove: () => void }) {
  const Icon = grant.kind === "key" ? KeyRound : AppWindow;
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon size={17} strokeWidth={1.8} className="shrink-0 text-foreground-tertiary" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground-primary">{grant.name}</span>
        <span className="truncate text-xs text-foreground-tertiary">
          {accessNames[grant.access]}, {grant.kind === "key" ? <span className="font-mono">{grant.hint}</span> : grant.hint}, {grant.lastUsedAt ? `last used ${formatRelative(grant.lastUsedAt)}` : "never used"}
        </span>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${grant.name}`} title="Remove" onClick={onRemove}>
        <Trash2 size={16} />
      </Button>
    </div>
  );
}

function KeyForm({ onMade }: { onMade: (key: string) => void }) {
  const [name, setName] = useState("");
  const [access, setAccess] = useState<ConnectorAccess>("full");
  const make = useNewConnectorKey();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || make.isPending) return;
    make.mutate(
      { name: name.trim(), access },
      {
        onSuccess: ({ key }) => {
          onMade(key);
          setName("");
        },
        onError: say,
      },
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input aria-label="Key name" placeholder="What it is for, like My script" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="sm:flex-1" />
      <Select ariaLabel="What the key can do" value={access} options={accessOptions} onChange={setAccess} className="sm:w-40" />
      <Button type="submit" variant="primary" disabled={!name.trim() || make.isPending}>
        Make a key
      </Button>
    </form>
  );
}

function Connections({ state, onMade }: { state: ConnectorState; onMade: (key: string) => void }) {
  const [leaving, setLeaving] = useState<ConnectorGrant | null>(null);
  const [asking, setAsking] = useState(false);
  const remove = useRemoveGrant();
  const cut = () => {
    if (!leaving) return;
    remove.mutate(leaving.id, { onSuccess: () => toast.success(`${leaving.name} can't use your account anymore`), onError: say });
    setAsking(false);
  };
  const ask = (grant: ConnectorGrant) => {
    setLeaving(grant);
    setAsking(true);
  };
  const row = (g: ConnectorGrant) => <GrantRow key={g.id} grant={g} onRemove={() => ask(g)} />;
  const signedIn = state.grants.filter((g) => g.kind === "app");
  const keys = state.grants.filter((g) => g.kind === "key");
  return (
    <>
      <SettingsSection title="Connected apps" body="Apps you signed in with. Removing one stops it right away.">
        {signedIn.length > 0 ? signedIn.map(row) : <p className="py-4 text-sm text-foreground-tertiary">No apps yet.</p>}
      </SettingsSection>
      <SettingsSection title="Keys" body="For scripts and apps that can't sign in. A key works like your password for this, so don't share it.">
        {keys.map(row)}
        <div className="py-4">
          <KeyForm onMade={onMade} />
        </div>
      </SettingsSection>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={`Remove ${leaving?.name ?? ""}?`}
        description={leaving?.kind === "key" ? "Anything using this key stops working. You can't get the same key back." : "The app loses access now. You can connect it again later."}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" size="sm" onClick={cut}>
              Remove
            </Button>
          </>
        }
      >
        {null}
      </Dialog>
    </>
  );
}

export function ConnectorTab({ settings, update }: TabProps) {
  const connector = useConnector();
  const auth = useAuth().data;
  const [key, setKey] = useState("");
  const [showing, setShowing] = useState(false);
  const state = connector.data;
  const staff = auth?.user?.role === "staff";
  const url = state ? state.publicUrl || state.url : "";
  const local = !!state?.publicUrl && state.publicUrl !== state.url ? state.url : "";
  const made = (next: string) => {
    setKey(next);
    setShowing(true);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-9">
      {staff && (
        <SettingsSection title="This server">
          <ToggleRow
            title="Let other apps connect"
            body="Everyone with an account here can connect their own AI apps. They act as that person, with the same limits. Turning it off stops every app at once and keeps the connections for later."
            label="Let other apps connect"
            checked={settings.connectorOn}
            onChange={(connectorOn) => update({ connectorOn })}
          />
        </SettingsSection>
      )}
      {state && !settings.connectorOn && !staff && <SettingsNote>Connecting other apps is turned off on this server. Staff can turn it on.</SettingsNote>}
      {state && settings.connectorOn && (
        <>
          <SettingsSection title="Connect an app" body={`Ask Claude, ChatGPT or another AI app to make songs, covers and playlists for you${state.studio ? ", or to compose, edit, mix and export in Studio" : ""}. It uses your account, so songs count toward your limits.`}>
            <SettingsBlock title="Address" body={local ? "Use this one in apps. The second one only works on this network." : undefined}>
              <CopyLine big label="address" text={url} />
              {local && <CopyLine label="local address" text={local} />}
            </SettingsBlock>
            <ConnectSteps url={url} open={state.open} token={key || "YOUR_KEY"} />
          </SettingsSection>
          {state.open && <SettingsNote>This server has no sign in, so apps on this computer connect without a key.</SettingsNote>}
          <Connections state={state} onMade={made} />
        </>
      )}
      <Dialog
        open={showing}
        onOpenChange={setShowing}
        title="Your new key"
        description="Copy it now, it won't be shown again. The commands above have it filled in until you leave this page."
        footer={
          <Button variant="primary" size="sm" onClick={() => setShowing(false)}>
            Done
          </Button>
        }
      >
        <CopyLine label="key" text={key} />
      </Dialog>
    </div>
  );
}
