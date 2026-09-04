import { Link } from "react-router";
import type { Settings } from "@opensuno/shared";
import { Panel, PageTitle } from "@/components/ui/panel";
import { buttonClass } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { EngineSettings } from "./engine-settings";
import { GenerationSettings } from "./generation-settings";

export function SettingsPage() {
  const settings = useSettings();
  const mutation = useUpdateSettings();
  const update = (patch: Partial<Settings>) => mutation.mutate(patch, { onError: (e) => toast.error(e.message) });

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
        <header className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <PageTitle>Settings</PageTitle>
            <p className="text-sm text-foreground-tertiary">Everything runs locally. Changes save as you go.</p>
          </div>
          <Link to="/setup" className={buttonClass("tertiary", "sm")}>
            Open setup
          </Link>
        </header>
        {settings.data && (
          <>
            <EngineSettings settings={settings.data} update={update} />
            <GenerationSettings settings={settings.data} update={update} />
          </>
        )}
      </div>
    </Panel>
  );
}
