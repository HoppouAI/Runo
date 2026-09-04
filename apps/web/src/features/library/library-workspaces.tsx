import { useNavigate } from "react-router";
import { useCreateStore } from "@/features/create/create-store";
import { WorkspaceList } from "@/features/workspaces/workspace-list";

export function LibraryWorkspaces() {
  const navigate = useNavigate();
  const currentId = useCreateStore((s) => s.workspaceId);
  const setCreate = useCreateStore((s) => s.set);
  return (
    <WorkspaceList
      currentId={currentId}
      onSelect={(w) => {
        setCreate({ workspaceId: w.id });
        void navigate("/create");
      }}
    />
  );
}
