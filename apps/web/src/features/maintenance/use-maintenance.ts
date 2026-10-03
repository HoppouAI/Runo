import { useIsStaff } from "@/features/auth/use-auth";
import { useSettings } from "@/features/setup/use-setup";

export function useMaintenance() {
  const settings = useSettings();
  const staff = useIsStaff();
  const on = settings.data?.maintenance ?? false;
  return { on, message: settings.data?.maintenanceMessage.trim() ?? "", staff, blocked: on && !staff };
}
