import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function DialogShell({ open, onOpenChange, children, className, label }: { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode; className?: string; label: string }) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <BaseDialog.Popup
          aria-label={label}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden bg-background-secondary text-foreground-primary shadow-2xl outline-none transition-[opacity,transform] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
        >
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

export function DialogClose({ className }: { className?: string }) {
  return (
    <BaseDialog.Close
      render={
        <Button variant="standard" size="icon" aria-label="Close" className={className}>
          <X size={18} strokeWidth={1.75} />
        </Button>
      }
    />
  );
}

export function Dialog({ open, onOpenChange, title, description, children, footer, className }: Props) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <BaseDialog.Popup
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border border-border-primary bg-background-secondary p-5 shadow-2xl outline-none transition-[opacity,transform] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <BaseDialog.Title className="text-lg font-medium wrap-anywhere text-foreground-primary">{title}</BaseDialog.Title>
              {description && <BaseDialog.Description className="text-sm wrap-anywhere text-foreground-tertiary">{description}</BaseDialog.Description>}
            </div>
            <BaseDialog.Close
              render={
                <Button variant="tertiary" size="icon-xs" aria-label="Close">
                  <X size={16} strokeWidth={1.75} />
                </Button>
              }
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3">{children}</div>
          {footer && <div className="flex items-center justify-end gap-2">{footer}</div>}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
