import { Panel, EmptyState } from "@/components/ui/panel";

export function SetupPage() {
  return (
    <Panel className="h-full">
      <EmptyState title="Set up OpenSuno" body="The setup wizard downloads the engine and models. Coming in the engine phase." />
    </Panel>
  );
}
