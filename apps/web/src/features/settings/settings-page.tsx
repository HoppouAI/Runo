import { useEffect, useState, type ComponentType } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowUpRight, Check, Loader2, RotateCw } from "lucide-react";
import type { Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageTitle, Panel } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { useSettings, useUpdateSettings } from "@/features/setup/use-setup";
import { useAuth } from "@/features/auth/use-auth";
import { useSees } from "@/features/auth/use-parts";
import { ConnectorTab } from "@/features/connector/connector-tab";
import { AccessTab } from "./access-tab";
import { AceTab } from "./ace-tab";
import { AiTab } from "./ai-tab";
import { FlashTab } from "./flash-tab";
import { GeneralTab } from "./general-tab";
import { PickerSection } from "./picker-section";
import { ServersTab } from "./servers-section";
import { restartNotice, type RestartNotice } from "./restart-notice";
import { SettingsNav } from "./settings-nav";
import { settingsTabs, tabAliases, tabPath, type SettingsTabId, type TabProps } from "./settings-tabs";
import { StemsTab } from "./stems-tab";
import { VoiceTab } from "./voice-tab";
import { StorageTab } from "./storage-tab";
import { SystemTab } from "./system-tab";
import { Yue2Tab } from "./yue2-tab";

const views: Record<SettingsTabId, ComponentType<TabProps>> = {
  general: GeneralTab,
  connector: ConnectorTab,
  ace: AceTab,
  yue2: Yue2Tab,
  flash: FlashTab,
  stems: StemsTab,
  voice: VoiceTab,
  picker: PickerSection,
  system: SystemTab,
  servers: ServersTab,
  storage: StorageTab,
  ai: AiTab,
  access: AccessTab,
};

export function SettingsPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const settings = useSettings();
  const mutation = useUpdateSettings();
  const auth = useAuth();
  const staff = auth.data?.user?.role === "staff";
  const sees = useSees();
  const [savedAt, setSavedAt] = useState(0);
  const [showSaved, setShowSaved] = useState(false);
  const [confirm, setConfirm] = useState<{ patch: Partial<Settings>; notice: RestartNotice } | null>(null);
  const [asking, setAsking] = useState(false);
  const [revision, setRevision] = useState(0);
  usePageTitle("Settings");

  const wanted = params.tab ? (tabAliases[params.tab] ?? params.tab) : "general";
  const found = settingsTabs.find((t) => t.id === wanted && (staff || t.scope === "you") && (t.id !== "connector" || sees("connector")));
  const active = found ?? settingsTabs[0];
  const View = views[active.id];
  const fill = active.id !== "ai" && active.id !== "picker" && active.id !== "connector";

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

  return (
    <Panel className="flex h-full flex-col overflow-hidden">
      <div className="z-20 shrink-0 border-b border-border-primary bg-background-secondary/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-5 pb-3 sm:px-6 sm:pt-6">
          <div className="flex items-center justify-between gap-4">
            <PageTitle>Settings</PageTitle>
            <div className="flex items-center gap-3">
              <span className={cn("inline-flex items-center gap-1.5 text-xs text-foreground-tertiary transition-opacity", mutation.isPending || showSaved ? "opacity-100" : "opacity-0")}>
                {mutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} className="text-accent-success" />}
                {mutation.isPending ? "Saving" : "Saved"}
              </span>
              {staff && (
                <Link to="/setup" className="inline-flex items-center gap-1 text-xs text-foreground-tertiary transition-colors hover:text-foreground-primary">
                  Run setup again
                  <ArrowUpRight size={13} strokeWidth={2} />
                </Link>
              )}
            </div>
          </div>
          <SettingsNav active={active.id} staff={staff} />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div key={active.id} className={cn("mx-auto flex w-full max-w-6xl animate-fade-in flex-col gap-8 px-4 pt-7 pb-8 sm:px-6", fill && "lg:h-full")}>
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-2xl leading-tight font-bold text-foreground-primary">{active.label}</h2>
            <p className="max-w-3xl text-sm text-foreground-tertiary">{active.blurb} Changes save as you go.</p>
          </div>
          {settings.data && (
            <div key={revision} className={cn("flex flex-col", fill && "lg:min-h-0 lg:flex-1")}>
              <View settings={settings.data} update={update} pending={mutation.isPending} />
            </div>
          )}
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
