import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Check, Loader2 } from "lucide-react";
import type { Settings } from "@opensuno/shared";
import { buttonClass } from "@/components/ui/button";
import { PageTitle, Panel } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { useIsStaff } from "@/features/auth/use-auth";
import { AccountsTab } from "./accounts-tab";
import { AdvancedTab } from "./advanced-tab";
import { EngineTab } from "./engine-tab";
import { GeneralTab } from "./general-tab";
import { IntegrationsTab } from "./integrations-tab";
import { ModelsTab } from "./models-tab";
import { StorageTab } from "./storage-tab";
import { usePageTitle } from "@/lib/use-page-title";

const allTabs = [
  { value: "general", label: "General", staff: false },
  { value: "models", label: "Models", staff: true },
  { value: "engine", label: "Engine", staff: true },
  { value: "integrations", label: "Integrations", staff: true },
  { value: "storage", label: "Storage", staff: true },
  { value: "accounts", label: "Accounts", staff: true },
  { value: "advanced", label: "Advanced", staff: false },
] as const;

type SettingsTab = (typeof allTabs)[number]["value"];

export function SettingsPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const settings = useSettings();
  const mutation = useUpdateSettings();
  const staff = useIsStaff();
  const tabs = allTabs.filter((t) => staff || !t.staff).map(({ value, label }) => ({ value, label }));
  const [savedAt, setSavedAt] = useState(0);
  const [showSaved, setShowSaved] = useState(false);

  const isKnownTab = tabs.some((t) => t.value === params.tab);
  const activeTab: SettingsTab = isKnownTab ? (params.tab as SettingsTab) : "general";
  usePageTitle("Settings");

  useEffect(() => {
    if (params.tab && !isKnownTab) {
      void navigate("/settings", { replace: true });
    }
  }, [params.tab, isKnownTab, navigate]);

  const go = (next: SettingsTab) => {
    void navigate(next === "general" ? "/settings" : `/settings/${next}`);
  };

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
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs transition-opacity",
                  mutation.isPending || showSaved ? "opacity-100" : "opacity-0",
                )}
              >
                {mutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} className="text-accent-success" />}
                {mutation.isPending ? "Saving" : "Saved"}
              </span>
            </p>
          </div>
          {staff && (
            <Link to="/setup" className={buttonClass("tertiary", "sm")}>
              Open setup
            </Link>
          )}
        </header>

        <SegmentedTabs variant="underline" ariaLabel="Settings sections" value={activeTab} onChange={go} tabs={tabs} />

        {settings.data && (
          <div key={activeTab} className="animate-fade-in">
            {activeTab === "general" && <GeneralTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "models" && <ModelsTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "engine" && <EngineTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "integrations" && <IntegrationsTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "storage" && <StorageTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "accounts" && <AccountsTab settings={settings.data} update={update} pending={mutation.isPending} />}
            {activeTab === "advanced" && <AdvancedTab settings={settings.data} update={update} pending={mutation.isPending} />}
          </div>
        )}
      </div>
    </Panel>
  );
}
