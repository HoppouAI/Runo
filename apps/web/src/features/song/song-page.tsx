import { useParams } from "react-router";
import { Panel, EmptyState } from "@/components/ui/panel";

export function SongPage() {
  const { id } = useParams();
  return (
    <Panel className="h-full">
      <EmptyState title="Song" body={`Song page for ${id ?? "unknown"} arrives with the library phase.`} />
    </Panel>
  );
}
