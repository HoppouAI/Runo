import { Panel, EmptyState } from "@/components/ui/panel";

export function CreatePage() {
  return (
    <div className="flex h-full gap-2">
      <Panel className="w-[300px] shrink-0">
        <EmptyState title="Create" body="The create form lands in the next phase." />
      </Panel>
      <Panel className="flex-1">
        <EmptyState title="No songs yet" body="Generated songs will show up here." />
      </Panel>
    </div>
  );
}
