import { Panel, EmptyState, PageTitle } from "@/components/ui/panel";

export function SettingsPage() {
  return (
    <Panel className="h-full">
      <div className="px-6 pt-6">
        <PageTitle>Settings</PageTitle>
      </div>
      <EmptyState title="Settings" body="Model, engine and generation settings arrive with the engine phase." />
    </Panel>
  );
}
