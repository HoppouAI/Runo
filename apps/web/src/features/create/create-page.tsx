import { useEffect } from "react";
import { useLocation } from "react-router";
import { SplitPane } from "@/components/ui/split-pane";
import { SegmentedTabs } from "@/components/ui/tabs";
import { useUi } from "@/app/ui-store";
import { useIsMobile } from "@/lib/use-mobile";
import { CreateForm } from "./create-form";
import { useCreateStore } from "./create-store";
import { SongsPanel } from "./songs-panel";

const views = [
  { value: "form" as const, label: "Create" },
  { value: "songs" as const, label: "Songs" },
];

export function CreatePage() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const width = useUi((s) => s.createFormWidth);
  const setWidth = useUi((s) => s.setCreateFormWidth);
  const view = useUi((s) => s.createView);
  const setView = useUi((s) => s.setCreateView);
  const mobile = useIsMobile();
  const location = useLocation();
  useEffect(() => setView("form"), [location.key, setView]);
  if (mobile) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <SegmentedTabs ariaLabel="Create or songs" value={view} onChange={setView} tabs={views} variant="underline" className="shrink-0 [&>div]:justify-center [&>div>button]:flex-1" />
        <div className="flex min-h-0 flex-1 flex-col">{view === "form" ? <CreateForm /> : <SongsPanel workspaceId={workspaceId} />}</div>
      </div>
    );
  }
  return <SplitPane width={width} minWidth={368} maxWidth={720} onWidthChange={setWidth} left={<CreateForm />} right={<SongsPanel workspaceId={workspaceId} />} />;
}
