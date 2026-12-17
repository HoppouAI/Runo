import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type Props = {
  title?: string;
  description: string;
  onReset: () => void;
  disabled?: boolean;
  inline?: boolean;
};

export function ResetButton({ title = "Reset to defaults?", description, onReset, disabled, inline }: Props) {
  const [open, setOpen] = useState(false);

  const confirm = () => {
    onReset();
    setOpen(false);
  };

  return (
    <>
      <div className={inline ? "flex px-1" : "flex justify-end pt-2"}>
        <Button variant="tertiary" size="sm" onClick={() => setOpen(true)} disabled={disabled} className="gap-1.5 text-xs text-foreground-tertiary hover:text-foreground-primary">
          <RotateCcw size={14} strokeWidth={1.75} />
          Reset to defaults
        </Button>
      </div>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        footer={
          <>
            <Button variant="secondary" size="md" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" onClick={confirm}>
              Reset
            </Button>
          </>
        }
      >
        <p className="text-sm text-foreground-secondary">Your other settings will stay unchanged.</p>
      </Dialog>
    </>
  );
}
