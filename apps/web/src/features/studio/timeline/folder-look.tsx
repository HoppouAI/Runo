import type { RefObject } from "react";
import { Popover } from "@base-ui/react/popover";
import { AudioLines, AudioWaveform, Bell, Crown, Disc3, Drum, Flame, FolderClosed, FolderOpen, Guitar, Headphones, Heart, KeyboardMusic, Layers, type LucideIcon, Megaphone, Mic, MicVocal, Moon, Music, Piano, Sparkles, Speaker, Star, Sun, Users, WandSparkles, Waves, Zap } from "lucide-react";
import { create } from "zustand";
import { studioColors, type StudioGroup } from "@runo/shared";
import { cn } from "@/lib/cn";

const folderIcons: Record<string, [LucideIcon, string]> = {
  mic: [MicVocal, "Lead vocals"],
  users: [Users, "Backing vocals"],
  studio: [Mic, "Microphone"],
  horn: [Megaphone, "Adlibs"],
  drum: [Drum, "Drums"],
  speaker: [Speaker, "Bass"],
  guitar: [Guitar, "Guitar"],
  piano: [Piano, "Piano"],
  synth: [KeyboardMusic, "Synths"],
  music: [Music, "Melody"],
  bell: [Bell, "Bells"],
  waves: [Waves, "Pads"],
  lines: [AudioLines, "Audio"],
  wave: [AudioWaveform, "Samples"],
  wand: [WandSparkles, "Effects"],
  sparkles: [Sparkles, "Extras"],
  layers: [Layers, "Layers"],
  disc: [Disc3, "Beat"],
  headphones: [Headphones, "Mix"],
  star: [Star, "Star"],
  heart: [Heart, "Heart"],
  flame: [Flame, "Flame"],
  zap: [Zap, "Lightning"],
  crown: [Crown, "Crown"],
  sun: [Sun, "Sun"],
  moon: [Moon, "Moon"],
};

export const useFolderLook = create<{ id: string }>(() => ({ id: "" }));

export function FolderIcon({ group, size = 15, className }: { group: StudioGroup; size?: number; className?: string }) {
  const Icon = folderIcons[group.icon]?.[0] ?? (group.collapsed ? FolderClosed : FolderOpen);
  return <Icon size={size} strokeWidth={2} className={cn("shrink-0", !group.color && "text-foreground-secondary", className)} style={group.color ? { color: group.color } : undefined} />;
}

export function FolderLook({ group, anchor, onChange }: { group: StudioGroup; anchor: RefObject<HTMLElement | null>; onChange: (patch: Partial<StudioGroup>) => void }) {
  const open = useFolderLook((s) => s.id === group.id);
  const icon = (key: string, Icon: LucideIcon, label: string) => (
    <button key={key} type="button" aria-label={label} title={label} aria-pressed={group.icon === key} onClick={() => onChange({ icon: key })} className={cn("flex size-9 items-center justify-center rounded-lg", group.icon === key ? "bg-foreground-primary text-ink-50" : "text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary")}>
      <Icon size={17} />
    </button>
  );
  return (
    <Popover.Root open={open} onOpenChange={(on) => useFolderLook.setState({ id: on ? group.id : "" })}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup aria-label="Folder icon and color" className="popup flex w-fit flex-col gap-3 p-3 text-foreground-primary">
            <div className="grid grid-cols-7 gap-1">
              {icon("", FolderClosed, "Folder")}
              {Object.entries(folderIcons).map(([key, [Icon, label]]) => icon(key, Icon, label))}
            </div>
            <div className="flex justify-between border-t border-border-primary px-1 pt-3">
              {["", ...studioColors].map((color) => (
                <button key={color} type="button" aria-label={color ? `Color ${color}` : "No color"} title={color ? undefined : "No color"} aria-pressed={group.color === color} onClick={() => onChange({ color })} className={cn("size-6 rounded-full ring-offset-2 ring-offset-background-tertiary", !color && "bg-foreground-tertiary", group.color === color && "ring-2 ring-foreground-primary")} style={color ? { background: color } : undefined} />
              ))}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
