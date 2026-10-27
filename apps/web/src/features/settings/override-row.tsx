import { Switch } from "@/components/ui/switch";
import { NumberSetting } from "./setting-input";
import { SettingsRow } from "./settings-section";

type Props = {
  title: string;
  body: string;
  value: number;
  autoVal?: number;
  defaultVal: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  className?: string;
};

export function OverrideRow({ title, body, value, autoVal = 0, defaultVal, min, max, step, onChange, className }: Props) {
  const auto = value === autoVal;
  return (
    <SettingsRow title={title} body={body}>
      <div className="flex items-center gap-3">
        {!auto && <NumberSetting ariaLabel={title} min={min} max={max} step={step} value={value} onCommit={onChange} className={className} />}
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border-primary py-1 pr-1 pl-3 select-none">
          <span className="text-xs font-medium text-foreground-secondary">Auto</span>
          <Switch checked={auto} onChange={(on) => onChange(on ? autoVal : defaultVal)} label={`Auto ${title}`} />
        </label>
      </div>
    </SettingsRow>
  );
}
