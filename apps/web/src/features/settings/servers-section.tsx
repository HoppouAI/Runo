import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Copy, KeyRound, ListOrdered, Loader2, Plus, RefreshCw, Server, Share2, Trash2 } from "lucide-react";
import { maxServers, serverName, serverTaskInfo, serverTasks, type ServerLink, type ServerServing, type ServerStatus, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { settingsKeys } from "@/features/setup/use-setup";
import { SectionSplit, type SplitItem } from "./section-split";
import { TextSetting } from "./setting-input";
import { Chip, SettingsCard, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

type ServersView = { servers: ServerStatus[]; local: number; serving: ServerServing };

const serversKey = ["engine", "servers"] as const;

const stateText: Record<ServerStatus["state"], string> = {
  off: "Turned off",
  connecting: "Connecting",
  online: "Connected",
  offline: "Not reachable",
};

const stateDot: Record<ServerStatus["state"], string> = {
  off: "bg-foreground-inactive",
  connecting: "bg-accent-warning animate-pulse",
  online: "bg-accent-success",
  offline: "bg-accent-error",
};

function useServers() {
  return useQuery({
    queryKey: serversKey,
    queryFn: () => api.get<ServersView>("/engine/servers"),
    refetchInterval: (q) => (q.state.data?.servers.some((s) => s.state === "connecting") ? 2000 : 5000),
  });
}

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast.success(`Copied the ${what}`),
    () => toast.error("Could not copy, select it and copy by hand"),
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function ServersTab({ settings, update }: TabProps) {
  const client = useQueryClient();
  const view = useServers();
  const check = useMutation({
    mutationFn: () => api.post<ServersView>("/engine/servers/check"),
    onSuccess: (data) => client.setQueryData(serversKey, data),
  });
  const refresh = () => setTimeout(() => void client.invalidateQueries({ queryKey: serversKey }), 400);
  const save = (servers: ServerLink[]) => {
    update({ servers });
    refresh();
  };
  const [, setParams] = useSearchParams();
  const add = () => {
    const id = `s-${crypto.randomUUID().slice(0, 8)}`;
    save([...settings.servers, { id, name: "", url: "", key: "", enabled: true, both: true, tasks: { generate: true, decode: true, encode: true, analyze: true, lyrics: true, stems: true } }]);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("section", id);
        return next;
      },
      { replace: true },
    );
  };
  const making = (view.data?.local ?? 0) + (view.data?.servers.reduce((n, s) => n + s.making, 0) ?? 0);
  const full = settings.servers.length >= maxServers;

  const queue = (
    <SettingsSection
      title="Servers"
      body="Other computers running Runo in server mode can make songs and do side work for this one. Every waiting song goes to whichever machine is free and has its models, so several generate at once and the queue clears faster. If a server drops out, its songs are made somewhere else."
      action={
        <>
          <Button size="sm" variant="tertiary" disabled={!settings.servers.length || check.isPending} onClick={() => check.mutate()} className="gap-1.5">
            <RefreshCw size={14} className={cn(check.isPending && "animate-spin")} />
            Check all
          </Button>
          <Button size="sm" disabled={full} onClick={add} className="gap-1.5">
            <Plus size={14} />
            Add a server
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3 py-4">
        <span className={cn("size-3 shrink-0 rounded-full", making ? "animate-pulse bg-accent-brand" : "bg-foreground-inactive")} />
        <span className="text-sm text-foreground-secondary">{making ? `Making ${plural(making, "song", "songs")} right now${view.data?.local ? ", one of them on this computer" : ""}` : "Nothing is generating right now"}</span>
      </div>
      <ToggleRow
        title="This computer makes songs too"
        body="On, this computer takes songs from the queue alongside the servers. Off, it only makes the songs no server can, like YuE2 songs or ones that need a model or LoRA the servers do not have, and otherwise keeps to the site, the library and the queue."
        label="This computer makes songs too"
        checked={settings.localSongs}
        onChange={(localSongs) => update({ localSongs })}
      />
    </SettingsSection>
  );

  const items: SplitItem[] = [
    { id: "queue", label: "Queue", blurb: making ? `Making ${plural(making, "song", "songs")}` : "Nothing generating", icon: ListOrdered, panel: queue },
    ...settings.servers.map((server): SplitItem => {
      const status = view.data?.servers.find((s) => s.id === server.id);
      const state = !server.enabled || !server.url ? "off" : (status?.state ?? "connecting");
      return {
        id: server.id,
        label: server.url || server.name ? serverName(server) : "New server",
        blurb: server.url ? (server.name ? server.url : "Server") : "Not set up yet",
        icon: Server,
        ready: state === "online",
        status: server.url ? stateText[state] : "New",
        panel: <ServerCard server={server} status={status} change={(patch) => save(settings.servers.map((s) => (s.id === server.id ? { ...s, ...patch } : s)))} remove={() => save(settings.servers.filter((s) => s.id !== server.id))} />,
      };
    }),
    ...(view.data?.serving.enabled ? [{ id: "serving", label: "This computer", blurb: "Serving other installs", icon: Share2, ready: true, status: "On", panel: <ServingCard serving={view.data.serving} settings={settings} /> }] : []),
  ];

  return <SectionSplit label="Servers" items={items} />;
}

type CardProps = { server: ServerLink; status: ServerStatus | undefined; change: (patch: Partial<ServerLink>) => void; remove: () => void };

function ServerCard({ server, status, change, remove }: CardProps) {
  const state = !server.enabled ? "off" : !server.url ? "off" : (status?.state ?? "connecting");
  const line = !server.url ? "Add its address and key to connect" : !server.enabled ? "Nothing is sent to it while it is off" : (status?.message ?? "");
  return (
    <SettingsSection
      title={server.url || server.name ? serverName(server) : "New server"}
      plain
      action={
        <Button size="sm" variant="tertiary" onClick={remove} className="gap-1.5">
          <Trash2 size={14} />
          Remove
        </Button>
      }
    >
      <SettingsCard>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn("size-3 shrink-0 rounded-full", stateDot[state])} />
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium text-foreground-primary">
                {server.url ? stateText[state] : "Not set up yet"}
                {state === "online" && status && status.making > 0 ? `, making ${plural(status.making, "song", "songs")}` : ""}
              </span>
              {line ? <span className="text-xs wrap-anywhere text-foreground-tertiary">{line}</span> : null}
              {state === "online" && status && (
                <span className="text-xs text-foreground-tertiary">
                  {plural(status.dit, "sound model", "sound models")}, {plural(status.lm, "composer", "composers")}, {plural(status.vae.length, "decoder", "decoders")}, {plural(status.sep, "separation model", "separation models")}
                  {status.flash ? ", ACE Music Flash" : ""}
                </span>
              )}
            </div>
          </div>
          <Switch checked={server.enabled} label={`Use ${serverName(server)}`} onChange={(enabled) => change({ enabled })} />
        </div>
        <SettingsRow title="Name" body="What the queue and the staff page call this server.">
          <TextSetting ariaLabel="Server name" maxLength={60} placeholder="Studio PC" className="w-72 text-left text-xs" value={server.name} onCommit={(name) => change({ name })} />
        </SettingsRow>
        <SettingsRow title="Address" body="The address that computer shows when it starts in server mode, like http://192.168.1.20:8788.">
          <TextSetting ariaLabel="Server address" maxLength={300} placeholder="http://192.168.1.20:8788" className="w-72 text-left font-mono text-xs" value={server.url} onCommit={(url) => change({ url })} />
        </SettingsRow>
        <SettingsRow title="Key" body="Also shown when it starts. Only computers with the key can use it.">
          <TextSetting ariaLabel="Server key" type="password" maxLength={200} placeholder="Paste the key" className="w-72 text-left font-mono text-xs" value={server.key} onCommit={(key) => change({ key })} />
        </SettingsRow>
        <ToggleRow
          title="Two songs at once"
          body="Lets it make an ACE-Step song and a Flash song at the same time. Each engine still makes one song at a time, so two songs of the same kind take turns. Turn this off if the server runs out of memory."
          label={`Two songs at once on ${serverName(server)}`}
          checked={server.both}
          onChange={(both) => change({ both })}
        />
        {serverTasks.map((task) => {
          const info = serverTaskInfo[task];
          const on = server.tasks[task];
          const ready = status?.ready[task] ?? false;
          const note = !server.url || !server.enabled || !on ? "" : state !== "online" ? "Runs elsewhere while this server is not reachable." : ready ? "Goes to this server." : `Runs elsewhere, this server needs ${info.needs}.`;
          return <ToggleRow key={task} title={info.label} body={note ? `${info.body} ${note}` : info.body} label={`${info.label} on ${serverName(server)}`} checked={on} onChange={(value) => change({ tasks: { ...server.tasks, [task]: value } })} />;
        })}
      </SettingsCard>
    </SettingsSection>
  );
}

function ServingCard({ serving, settings }: { serving: ServerServing; settings: Settings }) {
  const client = useQueryClient();
  const rotate = useMutation({
    mutationFn: () => api.post<{ key: string }>("/engine/servers/key"),
    onSuccess: ({ key }) => {
      client.setQueryData<Settings>(settingsKeys.all, (old) => (old ? { ...old, offloadServeKey: key } : old));
      toast.success("Made a new key, paste it into the main Runo");
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const key = settings.offloadServeKey;

  return (
    <SettingsSection title="This computer is a server" body={`Started in server mode, so other Runo installs can send songs and side work to the engines here on port ${serving.port}. Put one of these addresses and the key under Servers on the main one.`}>
      <div className="flex flex-col gap-2 py-4">
        {serving.addresses.length ? (
          serving.addresses.map((address) => (
            <div key={address} className="flex items-center justify-between gap-3">
              <Chip mono>{address}</Chip>
              <Button size="xs" variant="tertiary" onClick={() => copy(address, "address")} className="gap-1.5">
                <Copy size={13} />
                Copy
              </Button>
            </div>
          ))
        ) : (
          <span className="text-xs text-foreground-tertiary">No network address found, check that this computer is on the network.</span>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-border-primary pt-2">
          <span className="flex min-w-0 items-center gap-2">
            <KeyRound size={14} className="shrink-0 text-foreground-tertiary" />
            <span className="truncate font-mono text-xs text-foreground-secondary">{key ? `${key.slice(0, 6)}${"*".repeat(12)}` : "No key yet"}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="tertiary" disabled={!key} onClick={() => copy(key, "key")} className="gap-1.5">
              <Copy size={13} />
              Copy key
            </Button>
            <Button size="xs" variant="tertiary" disabled={rotate.isPending} onClick={() => rotate.mutate()} className="gap-1.5">
              {rotate.isPending ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              New key
            </Button>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
