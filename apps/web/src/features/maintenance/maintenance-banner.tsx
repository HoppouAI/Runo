import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useUpdateSettings } from "@/features/setup/use-setup";
import { useMaintenance } from "./use-maintenance";

export function MaintenanceBanner() {
  const { on, message, staff } = useMaintenance();
  const update = useUpdateSettings();
  if (!on) return null;

  const turnOff = () => update.mutate({ maintenance: false }, { onSuccess: () => toast.success("Maintenance mode is off"), onError: (err) => toast.error(err.message) });

  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-accent-warning/25 bg-accent-warning/10 px-4 py-2 text-sm text-accent-warning">
      <Wrench size={15} strokeWidth={2} className="shrink-0" />
      <p className="min-w-0 flex-1">
        <span className="font-medium">{staff ? "Maintenance mode is on." : "OpenSuno is down for maintenance."}</span>{" "}
        <span className="text-accent-warning/85">{message || (staff ? "Only staff can create right now, everyone else can still listen to their songs." : "Creating is paused for now, your songs still play.")}</span>
      </p>
      {staff && (
        <Button size="sm" variant="tertiary" className="shrink-0" disabled={update.isPending} onClick={turnOff}>
          Turn off
        </Button>
      )}
    </div>
  );
}
