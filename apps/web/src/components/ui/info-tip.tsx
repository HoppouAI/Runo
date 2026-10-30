import { Tooltip } from "@base-ui/react/tooltip";
import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Nub, arrowClass } from "./menu";

export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={120}
        aria-label={label}
        className="grid size-7 shrink-0 place-items-center rounded-full text-foreground-tertiary outline-none transition-colors hover:text-foreground-primary focus-visible:ring-1 focus-visible:ring-border-focus data-popup-open:text-foreground-primary"
      >
        <Info size={14} strokeWidth={2} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={10} collisionPadding={12} className="z-60 outline-none">
          <Tooltip.Popup className="popup max-w-72 px-3 py-2 text-xs leading-relaxed text-foreground-secondary">
            <Tooltip.Arrow className={arrowClass}>
              <Nub />
            </Tooltip.Arrow>
            {children}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
