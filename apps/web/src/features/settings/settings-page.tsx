import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, Loader2 } from "lucide-react";
import type { Settings } from "@opensuno/shared";
import { Panel, PageTitle } from "@/components/ui/panel";
import { buttonClass } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { EngineSettings } from "./engine-settings";
import { GenerationSettings } from "./generation-settings";

export function SettingsPage() {
  const settings = useSettings();
  const mutation = useUpdateSettings();
  const [savedAt, setSavedAt] = useState(0);
  const [showSaved, setShowSaved] = useState(false);
  const update = (patch: Partial<Settings>) =>
    mutation.mutate(patch, {
      onSuccess: () => setSavedAt(Date.now()),
      onError: (e) => toast.error(e.message),
    });

  useEffect(() => {
    if (!savedAt) return;
    setShowSaved(true);
    const timer = setTimeout(() => setShowSaved(false), 1800);
    return () => clearTimeout(timer);
  }, [savedAt]);

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
        <header className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <PageTitle>Settings</PageTitle>
            <p className="flex items-center gap-2 text-sm text-foreground-tertiary">
              Everything runs locally. Changes save as you go.
              <span className={cn("inline-flex items-center gap-1 text-xs transition-opacity", mutation.isPending || showSaved ? "opacity-100" : "opacity-0")}>
                {mutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} className="text-accent-success" />}
                {mutation.isPending ? "Saving" : "Saved"}
              </span>
            </p>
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
