import { SplitPane } from "@/components/ui/split-pane";
import { useUi } from "@/app/ui-store";
import { CreateForm } from "./create-form";
import { useCreateStore } from "./create-store";
import { SongsPanel } from "./songs-panel";

export function CreatePage() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const width = useUi((s) => s.createFormWidth);
  const setWidth = useUi((s) => s.setCreateFormWidth);
  return <SplitPane width={width} minWidth={368} maxWidth={720} onWidthChange={setWidth} left={<CreateForm />} right={<SongsPanel workspaceId={workspaceId} />} />;
}
