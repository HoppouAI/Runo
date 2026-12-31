import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Popover } from "@base-ui/react/popover";
import { LogOut } from "lucide-react";
import { arrowClass, Nub } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { say } from "./actions";
import { stopRecording } from "./engine/recorder";
import { useStudio } from "./studio-store";

const askMs = 4000;

export function useLeave() {
  const navigate = useNavigate();
  return async () => {
    if (useStudio.getState().recording) await stopRecording().catch(say);
    await navigate("/studio");
  };
}

export function LeaveButton() {
  const leave = useLeave();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const recording = useStudio((s) => s.recording);
  const edits = useStudio((s) => s.rights.edit);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), askMs);
    return () => window.clearTimeout(timer);
  }, [asking]);
  return (
    <Popover.Root
      open={asking}
      onOpenChange={(on, { event }) => {
        if (!on && !button.current?.contains(event.target as Node | null)) setAsking(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={asking ? "Click again to exit Studio" : "Exit Studio"}
        title={asking ? undefined : "Exit Studio"}
        onClick={() => (asking ? void leave() : setAsking(true))}
        onKeyDown={(e) => e.key === "Escape" && setAsking(false)}
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,scale] duration-150 active:scale-92", asking ? "bg-accent-error text-foreground-on-error" : "text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary")}
      >
        <LogOut size={17} className="-scale-x-100" />
      </button>
      <Popover.Portal>
        <Popover.Positioner anchor={button} side="bottom" align="start" sideOffset={10} collisionPadding={8} className="z-50">
          <Popover.Popup initialFocus={false} finalFocus={false} role="alertdialog" className="popup w-76 p-3.5 text-foreground-primary">
            <Popover.Arrow className={arrowClass}>
              <Nub />
            </Popover.Arrow>
            <Popover.Title className="text-sm font-semibold">Are you sure you want to exit Studio?</Popover.Title>
            <Popover.Description className="mt-1 text-xs text-foreground-tertiary">Click the button again to leave.{recording ? " Your take gets finished first." : edits ? " Your project is saved." : ""}</Popover.Description>
            <span aria-hidden className="mt-3 block h-0.5 overflow-hidden rounded-full bg-background-glass-thick">
              <span className="block h-full origin-left animate-run-out rounded-full bg-accent-error" style={{ animationDuration: `${askMs}ms` }} />
            </span>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
