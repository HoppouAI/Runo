import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { useCancelDownloads, useSetupState } from "@/features/setup/use-setup";
import { SettingsSection } from "./settings-section";

export function DownloadsSection() {
  const setup = useSetupState();
  const cancelDownloads = useCancelDownloads();
  const activeDownloads = (setup.data?.downloads ?? []).filter((d) => d.state === "downloading" || d.state === "pending");
  if (!setup.data?.downloading && activeDownloads.length === 0) return null;

  return (
    <SettingsSection
      title="Downloading"
      body="Model downloads keep going in the background, you can leave this page."
      action={
        <Button variant="tertiary" size="sm" onClick={() => cancelDownloads.mutate()} disabled={cancelDownloads.isPending} className="gap-1.5 text-xs">
          <X size={14} strokeWidth={1.75} />
          Cancel all
        </Button>
      }
    >
      {activeDownloads.map((item) => {
        const pct = item.bytes ? Math.min(100, Math.round((item.received / item.bytes) * 100)) : 0;
        return (
          <div key={item.id} className="flex flex-col gap-2 py-4">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-medium text-foreground-primary">{item.label}</span>
              <span className="shrink-0 tabular-nums text-foreground-tertiary">{item.bytes ? `${formatBytes(item.received)} of ${formatBytes(item.bytes)} (${pct}%)` : "Starting"}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-glass-thick">
              <div style={{ width: `${Math.max(2, pct)}%` }} className="h-full rounded-full bg-accent-brand transition-[width] duration-300" />
            </div>
            {item.error && <span className="text-xs wrap-anywhere text-accent-error">{item.error}</span>}
          </div>
        );
      })}
    </SettingsSection>
  );
}
