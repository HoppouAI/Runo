import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api";
import { useNewGuestKey } from "./use-invites";

export function GuestKeyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const make = useNewGuestKey();
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState(false);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setKey("");
      setCopied(false);
    }
  };
  const generate = () => make.mutate(undefined, { onSuccess: (r) => setKey(r.key), onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not make a key") });
  const copy = () => void navigator.clipboard.writeText(key).then(() => setCopied(true), () => toast.error("Could not copy, select it and copy by hand"));

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title="Sign in key"
      description={key ? "Save it somewhere safe. It won't be shown again." : "Your account has no Discord, so a key is how you get back in on another browser. Making a new one stops the old one from working."}
      footer={
        key ? (
          <Button variant="primary" size="sm" onClick={() => close(false)}>
            Done
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={generate} disabled={make.isPending}>
            Make a new key
          </Button>
        )
      }
    >
      {key && (
        <div className="flex items-center gap-2 rounded-lg bg-background-fog-thin px-3 py-2">
          <code className="min-w-0 flex-1 truncate font-mono text-sm select-all">{key}</code>
          <Button variant="tertiary" size="icon-sm" aria-label="Copy key" onClick={copy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
