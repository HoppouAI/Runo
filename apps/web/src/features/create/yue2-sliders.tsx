import { X } from "lucide-react";
import { yue2SliderLimit, yue2SliderMax } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TickSlider } from "@/components/ui/tick-slider";
import { useYue2Status } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreateStore } from "./create-store";
import { EditableValue } from "./editable-value";
import { Row } from "./option-rows";

function strengthLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 50) return "Subtle";
  if (v < 90) return "Light";
  if (v <= 110) return "As trained";
  if (v <= 130) return "Strong";
  return "Overdriven";
}

export function Yue2SliderRows() {
  const picked = useCreateStore((s) => s.yue2Sliders);
  const set = useCreateStore((s) => s.set);
  const installed = useYue2Status().data?.installed.sliders ?? [];
  const mode = useSettings().data?.yue2.sliderMode ?? "full";
  if (!installed.length) return null;
  const ids = Object.keys(picked);
  const full = ids.length >= yue2SliderLimit;
  const options = [{ value: "", label: full ? `${yue2SliderLimit} is the limit` : "Add one" }, ...installed.filter((s) => !(s.id in picked)).map((s) => ({ value: s.id, label: s.label, disabled: full }))];
  const put = (id: string, v: number) => set({ yue2Sliders: { ...picked, [id]: v } });
  const drop = (id: string) => {
    const next = { ...picked };
    delete next[id];
    set({ yue2Sliders: next });
  };
  return (
    <>
      <Row label="Add Slider" hint={`Pushes the song toward one genre or voice the slider was trained on, on top of your style prompt. Works on new songs and covers. Up to ${yue2SliderLimit} at once.${mode === "full" ? " Each one makes composing slower, the fast versions under Settings cost less" : ""}`}>
        <div className="-mr-2 flex flex-1 justify-end">
          <Select ariaLabel="Add slider" size="sm" value="" onChange={(id) => id && put(id, 100)} options={options} />
        </div>
      </Row>
      {ids.map((id) => {
        const label = installed.find((s) => s.id === id)?.label ?? id;
        const value = picked[id] ?? 100;
        return (
          <Row key={id} label={label} hint={`How hard the ${label} slider pushes. 100 is how it was trained, lower blends it in, up to ${yue2SliderMax} pushes past it and can get messy`} onReset={value === 100 ? undefined : () => put(id, 100)}>
            <TickSlider label={label} value={value} max={yue2SliderMax} ticks={7} onChange={(v) => put(id, v)} thresholdLabel={strengthLabel} />
            <EditableValue label={label} value={value} onCommit={(v) => put(id, v)} text={String(value)} clamp={(v) => Math.min(yue2SliderMax, Math.max(0, Math.round(v)))} />
            <Button variant="tertiary" size="icon-xs" aria-label={`Remove ${label}`} onClick={() => drop(id)}>
              <X size={12} strokeWidth={2} />
            </Button>
          </Row>
        );
      })}
      {installed.length > 0 && ids.some((id) => !installed.some((s) => s.id === id)) && <p className="-mt-1 px-1 text-xs text-accent-warning">A picked slider is no longer installed, remove it before creating.</p>}
    </>
  );
}
