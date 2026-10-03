import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { TextSetting } from "@/features/settings/setting-input";
import { SettingsRow, SettingsSection } from "@/features/settings/settings-section";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";

export function MaintenanceCard() {
  const settings = useSettings();
  const update = useUpdateSettings();
  if (!settings.data) return null;
  const { maintenance, maintenanceMessage } = settings.data;

  const save = (patch: { maintenance?: boolean; maintenanceMessage?: string }) =>
    update.mutate(patch, {
      onSuccess: () => patch.maintenance !== undefined && toast.success(patch.maintenance ? "Maintenance mode is on" : "Maintenance mode is off"),
      onError: (err) => toast.error(err.message),
    });

  return (
    <SettingsSection title="Maintenance mode" body="Pauses the service for everyone but staff. They get a banner at the top and the create form greys out, their library and playback keep working. Jobs already in the queue still finish.">
      <SwitchRow title="Maintenance mode" body={maintenance ? "On, only staff can create right now." : "Off, everyone can create."} label="Maintenance mode" checked={maintenance} disabled={update.isPending} onChange={(on) => save({ maintenance: on })} />
      <SettingsRow title="Message" body="Optional, shown in the banner. Like when you expect to be back.">
        <TextSetting ariaLabel="Maintenance message" maxLength={300} placeholder="Back in about an hour" className="w-72 text-left" value={maintenanceMessage} onCommit={(v) => save({ maintenanceMessage: v })} />
      </SettingsRow>
    </SettingsSection>
  );
}
