import { useNavigate } from "react-router";
import { toast } from "@/components/ui/toaster";
import { useCreateStore } from "@/features/create/create-store";
import { SavedStylesList } from "@/features/create/saved-styles";

export function LibraryStyles() {
  const navigate = useNavigate();
  const styles = useCreateStore((s) => s.styles);
  const set = useCreateStore((s) => s.set);
  return (
    <div className="flex min-h-0 flex-1 flex-col pt-4 pb-6">
      <p className="mb-1 px-4 text-sm text-foreground-tertiary">Style prompts you saved from the Create form. Pick one to load it into the Styles box, hover a row to rename or delete it.</p>
      <SavedStylesList
        current={styles}
        className="flex-1"
        onPick={(body) => {
          set({ styles: body, mode: "advanced" });
          toast.success("Loaded into Styles");
          void navigate("/create");
        }}
      />
    </div>
  );
}
