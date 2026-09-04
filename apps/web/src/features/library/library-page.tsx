import { Panel, EmptyState, PageTitle } from "@/components/ui/panel";

export function LibraryPage() {
  return (
    <Panel className="h-full">
      <div className="px-6 pt-6">
        <PageTitle>Library</PageTitle>
      </div>
      <EmptyState title="Nothing here yet" body="Songs, playlists and workspaces will live here." />
    </Panel>
  );
}
