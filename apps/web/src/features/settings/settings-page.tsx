import { Fragment, useEffect, useState, type ComponentType } from "react";
import { useNavigate, useParams } from "react-router";
import { Check, Loader2, RotateCw } from "lucide-react";
import type { Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageTitle, Panel } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { useAuth } from "@/features/auth/use-auth";
import { ConnectionsTab } from "./connections-tab";
import { CoversTab } from "./covers-tab";
import { EngineTab } from "./engine-tab";
import { GeneralTab } from "./general-tab";
import { GenerationTab } from "./generation-tab";
import { HelpersTab } from "./helpers-tab";
import { ModelsTab } from "./models-tab";
import { PeopleTab } from "./people-tab";
import { PickerSection } from "./picker-section";
import { ServersTab } from "./servers-section";
import { restartNotice, type RestartNotice } from "./restart-notice";
import { SettingsNav } from "./settings-nav";
import { settingsTabs, tabAliases, tabPath, type SettingsScope, type SettingsTabId, type TabProps } from "./settings-tabs";
import { SiteTab } from "./site-tab";
import { StorageTab } from "./storage-tab";

const views: Record<SettingsTabId, ComponentType<TabProps>> = {
  general: GeneralTab,
  generation: GenerationTab,
  covers: CoversTab,
  models: ModelsTab,
  picker: PickerSection,
  engine: EngineTab,
  servers: ServersTab,
  helpers: HelpersTab,
  connections: ConnectionsTab,
  storage: StorageTab,
  site: SiteTab,
  people: PeopleTab,
};

const scopes: { value: SettingsScope; label: string }[] = [
  { value: "you", label: "Your settings" },
  { value: "server", label: "Server" },
];

export function SettingsPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const settings = useSettings();
  const mutation = useUpdateSettings();
  const auth = useAuth();
  const staff = auth.data?.user?.role === "staff";
  const [savedAt, setSavedAt] = useState(0);
  const [showSaved, setShowSaved] = useState(false);
  const [confirm, setConfirm] = useState<{ patch: Partial<Settings>; notice: RestartNotice } | null>(null);
  const [asking, setAsking] = useState(false);
  const [revision, setRevision] = useState(0);
  usePageTitle("Settings");

  const wanted = params.tab ? (tabAliases[params.tab] ?? params.tab) : "general";
  const found = settingsTabs.find((t) => t.id === wanted && (staff || t.scope === "you"));
  const active = found ?? settingsTabs[0];
  const View = views[active.id];

  useEffect(() => {
    if (!params.tab || auth.isLoading) return;
    if (!found) void navigate("/settings", { replace: true });
    else if (found.id !== params.tab) void navigate(tabPath(found.id), { replace: true });
  }, [params.tab, found, auth.isLoading, navigate]);

  useEffect(() => {
    if (!savedAt) return;
    setShowSaved(true);
    const timer = setTimeout(() => setShowSaved(false), 1800);
    return () => clearTimeout(timer);
  }, [savedAt]);

  const save = (patch: Partial<Settings>) =>
    mutation.mutate(patch, {
      onSuccess: () => setSavedAt(Date.now()),
      onError: (e) => toast.error(e.message),
    });

  const update = (patch: Partial<Settings>) => {
    const notice = settings.data ? restartNotice(patch, settings.data) : null;
    if (!notice) return save(patch);
    setConfirm({ patch, notice });
    setAsking(true);
  };

  const cancel = () => {
    setAsking(false);
    setRevision((r) => r + 1);
  };

  const accept = () => {
    if (confirm) save(confirm.patch);
    setAsking(false);
  };

  const pickScope = (scope: SettingsScope) => {
    if (scope === active.scope) return;
    const first = settingsTabs.find((t) => t.scope === scope);
    if (first) void navigate(tabPath(first.id));
  };

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <PageTitle>Settings</PageTitle>
            <p className="flex items-center gap-2 text-sm text-foreground-tertiary">
              Changes save as you go.
              <span className={cn("inline-flex items-center gap-1 text-xs transition-opacity", mutation.isPending || showSaved ? "opacity-100" : "opacity-0")}>
                {mutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} className="text-accent-success" />}
                {mutation.isPending ? "Saving" : "Saved"}
              </span>
            </p>
          </div>
          {staff && <SegmentedTabs ariaLabel="Settings for" value={active.scope} onChange={pickScope} tabs={scopes} className="w-full sm:w-72" />}
        </header>

        <div className="flex flex-col gap-6 md:grid md:grid-cols-[12.5rem_minmax(0,1fr)] md:gap-10">
          <SettingsNav scope={active.scope} active={active.id} staff={staff} />
          <div key={active.id} className="flex min-w-0 animate-fade-in flex-col gap-8 pb-10">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-display text-2xl leading-tight font-bold text-foreground-primary">{active.label}</h2>
              <p className="max-w-2xl text-sm text-foreground-tertiary">{active.blurb}</p>
            </div>
            {settings.data && (
              <Fragment key={revision}>
                <View settings={settings.data} update={update} pending={mutation.isPending} />
              </Fragment>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={asking}
        onOpenChange={(open) => !open && cancel()}
        title={confirm?.notice.title ?? ""}
        description={confirm?.notice.body}
        footer={
          <>
            <Button variant="secondary" size="md" onClick={cancel}>
              Keep it as is
            </Button>
            <Button variant="primary" size="md" onClick={accept} className="gap-1.5">
              <RotateCw size={15} strokeWidth={2} />
              {confirm?.notice.action}
            </Button>
          </>
        }
      >
        <p className="text-sm text-foreground-secondary">Nothing changes until you confirm.</p>
      </Dialog>
    </Panel>
  );
}
