import type { StudioFileCheck } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { saveUrl } from "../engine/render";
import { allSaved } from "../engine/uploads";
import { useStudio } from "../studio-store";
import { saveProject } from "../use-project";

export async function saveProjectFile(id: string) {
  try {
    if (useStudio.getState().projectId === id) {
      await allSaved();
      await saveProject();
      if (useStudio.getState().saveState === "error") throw new Error("Your last changes are not saved yet, try again in a moment");
    }
    const { name, missing } = await api.get<StudioFileCheck>(`/studio/projects/${id}/file/check`);
    saveUrl(`/api/studio/projects/${id}/file`, name);
    if (missing.length > 0) toast.info(`The audio for ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? " and more" : ""} is gone, so it is not in the file`);
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "The project file could not be saved");
  }
}
