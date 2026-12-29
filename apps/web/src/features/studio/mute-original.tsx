import { Switch } from "@/components/ui/switch";

export function MuteOriginal({ alone, hint, checked, onChange }: { alone: boolean; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 px-1">
      <span className="flex flex-col">
        <span className="text-sm font-medium">Mute the original track</span>
        <span className="text-xs text-foreground-tertiary">{alone ? hint : "This track has other clips on it, they would be muted too."}</span>
      </span>
      <Switch checked={checked} onChange={onChange} label="Mute the original track" />
    </label>
  );
}
