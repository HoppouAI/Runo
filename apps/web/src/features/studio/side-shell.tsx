import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./controls";
import { useStudio } from "./studio-store";

export function Shell({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <aside data-spot={`side ${title}`} aria-label={title} className={cn("flex w-88 shrink-0 flex-col border-l border-border-primary bg-background-secondary max-md:absolute max-md:inset-0 max-md:z-30 max-md:w-full max-md:border-l-0", className)}>
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border-primary pr-2 pl-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        <IconButton label="Close" onClick={() => useStudio.getState().set({ side: null })}>
          <X size={16} />
        </IconButton>
      </div>
      {children}
    </aside>
  );
}
