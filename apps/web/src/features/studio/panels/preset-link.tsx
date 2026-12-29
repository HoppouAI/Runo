import { Copy } from "lucide-react";
import type { StudioPreset } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { copyText } from "@/features/share/share-dialog";
import { say } from "../actions";
import { onlyHere, useLinkTo } from "../people/use-people";
import { unlinkPreset } from "../presets";

export function PresetLink({ preset, close }: { preset: StudioPreset; close: () => void }) {
  const url = useLinkTo("preset")(preset.link);
  const copy = () => void copyText(url).then(() => toast.success("Preset link copied"), say);
  const off = () =>
    void unlinkPreset(preset.id).then(() => {
      toast.success(`The link to ${preset.name} is off`);
      close();
    }, say);
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title={`Share ${preset.name}`} description="Send this link to the people you want to have it. They get their own copy.">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Input aria-label="Preset link" readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1" />
          <Button variant="primary" size="sm" onClick={copy}>
            <Copy size={15} /> Copy
          </Button>
        </div>
        <p className="text-xs text-foreground-tertiary">{onlyHere(url) ? "This link only opens on this computer. To send it to someone else, set your public address in the site settings." : "Anyone with this link who can sign in here can add the preset. Nobody else sees it."}</p>
        <button type="button" onClick={off} className="self-start text-xs text-accent-error hover:underline">
          Turn the link off
        </button>
      </div>
    </Dialog>
  );
}
