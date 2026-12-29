import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import type { SongFlag } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { chevronFlip, MenuArrow } from "@/components/ui/menu";
import type { SongListState } from "./song-toolbar";

const flagItems: { value: SongFlag; label: string }[] = [
  { value: "liked", label: "Liked" },
  { value: "disliked", label: "Disliked" },
  { value: "uploads", label: "Uploads" },
  { value: "songs", label: "Full songs" },
  { value: "covers", label: "Covers" },
  { value: "remasters", label: "Remasters" },
  { value: "extensions", label: "Extensions" },
  { value: "stems", label: "Stems" },
  { value: "voices", label: "Voice conversions" },
  { value: "instrumental", label: "Instrumental" },
  { value: "vocals", label: "With vocals" },
];

const itemClass = "flex h-9 cursor-default items-center gap-2.5 rounded-lg pr-2 pl-2.5 text-sm outline-none select-none data-highlighted:bg-background-glass-thick";

function Row({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <BaseMenu.CheckboxItem checked={checked} onCheckedChange={onChange} closeOnClick={false} className={itemClass}>
      <span className="flex-1">{label}</span>
      <BaseMenu.CheckboxItemIndicator className="text-foreground-primary">
        <Check size={14} strokeWidth={2.5} />
      </BaseMenu.CheckboxItemIndicator>
    </BaseMenu.CheckboxItem>
  );
}

export function FilterMenu({ state, onChange, responsive = false, compact = false }: { state: SongListState; onChange: (patch: Partial<SongListState>) => void; responsive?: boolean; compact?: boolean }) {
  const count = state.flags.length + (state.hideDisliked ? 1 : 0) + (state.hideStems ? 1 : 0);
  const lit = count > (state.hideDisliked ? 1 : 0);
  const toggle = (flag: SongFlag) => (checked: boolean) => onChange({ flags: checked ? [...state.flags.filter((f) => f !== flag), flag] : state.flags.filter((f) => f !== flag) });
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger
        render={
          <Button variant={lit ? "primary" : "standard"} size={compact ? "sm" : "md"} aria-label={count > 0 ? `Filters (${count})` : "Filters"} className={cn("group whitespace-nowrap", compact && "px-3.5", responsive && "@max-3xl:px-3.5")}>
            <SlidersHorizontal size={16} strokeWidth={1.75} />
            <span className={cn(responsive && "@max-3xl:hidden")}>{count > 0 ? `Filters (${count})` : "Filters"}</span>
            {responsive && count > 0 && <span className="@3xl:hidden">{count}</span>}
            <ChevronDown size={14} strokeWidth={2} className={cn("-mr-1", chevronFlip)} />
          </Button>
        }
      />
      <BaseMenu.Portal>
        <BaseMenu.Positioner align="start" side="bottom" sideOffset={10} className="z-50 outline-none">
          <BaseMenu.Popup className={cn("popup min-w-52 p-1")}>
            <MenuArrow />
            {flagItems.map((f) => (
              <Row key={f.value} checked={state.flags.includes(f.value)} label={f.label} onChange={toggle(f.value)} />
            ))}
            <BaseMenu.Separator className="my-1 h-px bg-border-primary" />
            <Row checked={state.hideDisliked} label="Hide disliked" onChange={(hideDisliked) => onChange({ hideDisliked })} />
            <Row checked={state.hideStems} label="Hide stems" onChange={(hideStems) => onChange({ hideStems })} />
            {count > 0 && (
              <>
                <BaseMenu.Separator className="my-1 h-px bg-border-primary" />
                <BaseMenu.Item onClick={() => onChange({ flags: [], hideDisliked: false, hideStems: false })} className={cn(itemClass, "text-foreground-tertiary")}>
                  Clear filters
                </BaseMenu.Item>
              </>
            )}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
