import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { offloadTaskInfo, offloadTasks, type OffloadServing, type OffloadStatus, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { settingsKeys } from "@/features/setup/use-setup";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";

type Offload = { status: OffloadStatus; serving: OffloadServing };

const offloadKey = ["engine", "offload"] as const;

const stateText: Record<OffloadStatus["state"], string> = {
  off: "Not set up",
  connecting: "Connecting",
  online: "Connected",
  offline: "Not reachable",
};

const stateDot: Record<OffloadStatus["state"], string> = {
  off: "bg-foreground-inactive",
  connecting: "bg-accent-warning animate-pulse",
  online: "bg-accent-success",
  offline: "bg-accent-error",
};

function useOffload() {
  return useQuery({
    queryKey: offloadKey,
    queryFn: () => api.get<Offload>("/engine/offload"),
    refetchInterval: (q) => (q.state.data?.status.state === "connecting" ? 2000 : 15000),
  });
}

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast.success(`Copied the ${what}`),
    () => toast.error("Could not copy, select it and copy by hand"),
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">{children}</span>;
}

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function OffloadSection({ settings, update }: Props) {
  const client = useQueryClient();
  const offload = useOffload();
  const status = offload.data?.status;
  const state = status?.state ?? "off";
  const check = useMutation({
    mutationFn: () => api.post<Offload>("/engine/offload/check"),
    onSuccess: (data) => client.setQueryData(offloadKey, data),
  });
  const refresh = () => setTimeout(() => void client.invalidateQueries({ queryKey: offloadKey }), 400);

  return (
    <>
      <SettingsSection title="Offload server" body="A second computer running Runo in offload mode can take work off this one. It can make the songs themselves, or only the side work, so songs keep generating here while it encodes, listens, syncs lyrics and splits stems. Anything it cannot do, or if it goes offline, runs here like before.">
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn("size-3 shrink-0 rounded-full", stateDot[state])} />
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium text-foreground-primary">{stateText[state]}</span>
              {status?.message ? <span className="text-xs wrap-anywhere text-foreground-tertiary">{status.message}</span> : null}
              {state === "online" && status && (
                <span className="text-xs text-foreground-tertiary">
                  {status.dit} sound {status.dit === 1 ? "model" : "models"}, {status.lm} {status.lm === 1 ? "composer" : "composers"}, {status.vae.length} {status.vae.length === 1 ? "decoder" : "decoders"}, {status.sep} separation {status.sep === 1 ? "model" : "models"}
                  {status.flash ? ", ACE Music Flash" : ""}
                </span>
              )}
            </div>
          </div>
          <Button size="sm" variant="tertiary" disabled={!settings.offloadUrl || check.isPending} onClick={() => check.mutate()} className="gap-1.5">
            <RefreshCw size={14} className={cn(check.isPending && "animate-spin")} />
            Check now
          </Button>
        </div>
        <SettingsRow title="Server address" body="The address the offload server shows when it starts, like http://192.168.1.20:8788. Leave empty to do everything here.">
          <TextSetting
            ariaLabel="Offload server address"
            maxLength={300}
            placeholder="http://192.168.1.20:8788"
            className="w-72 text-left font-mono text-xs"
            value={settings.offloadUrl}
            onCommit={(offloadUrl) => {
              update({ offloadUrl });
              refresh();
            }}
          />
        </SettingsRow>
        <SettingsRow title="Offload key" body="Also shown when the offload server starts. Only computers with the key can use it.">
          <TextSetting
            ariaLabel="Offload key"
            type="password"
            maxLength={200}
            placeholder="Paste the key"
            className="w-72 text-left font-mono text-xs"
            value={settings.offloadKey}
            onCommit={(offloadKey) => {
              update({ offloadKey });
              refresh();
            }}
          />
        </SettingsRow>
        {offloadTasks.map((task) => {
          const info = offloadTaskInfo[task];
          const on = settings.offloadTasks[task];
          const ready = status?.ready[task] ?? false;
          const note = !settings.offloadUrl || !on ? "" : state !== "online" ? "Runs here while the offload server is not reachable." : ready ? "Goes to the offload server." : `Runs here, the offload server needs ${info.needs}.`;
          return (
            <SettingsRow key={task} title={info.label} body={note ? `${info.body} ${note}` : info.body}>
              <Switch
                checked={on}
                disabled={!settings.offloadUrl}
                label={`Offload ${info.label.toLowerCase()}`}
                onChange={(value) => {
                  update({ offloadTasks: { ...settings.offloadTasks, [task]: value } });
                  refresh();
                }}
              />
            </SettingsRow>
          );
        })}
      </SettingsSection>
      {offload.data?.serving.enabled && <ServingCard serving={offload.data.serving} settings={settings} />}
    </>
  );
}

function ServingCard({ serving, settings }: { serving: OffloadServing; settings: Settings }) {
  const client = useQueryClient();
  const rotate = useMutation({
    mutationFn: () => api.post<{ key: string }>("/engine/offload/key"),
    onSuccess: ({ key }) => {
      client.setQueryData<Settings>(settingsKeys.all, (old) => (old ? { ...old, offloadServeKey: key } : old));
      toast.success("Made a new key, paste it into the main server");
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const key = settings.offloadServeKey;

  return (
    <SettingsSection title="This computer is an offload server" body={`Started in offload mode, so other Runo servers can send work to the engine here on port ${serving.port}. Put one of these addresses and the key into their Offload server settings.`}>
      <div className="flex flex-col gap-2 py-4">
        {serving.addresses.length ? (
          serving.addresses.map((address) => (
            <div key={address} className="flex items-center justify-between gap-3">
              <Chip>{address}</Chip>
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
