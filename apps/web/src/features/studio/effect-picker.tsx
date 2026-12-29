import { toast } from "@/components/ui/toaster";
import { effectCategories, effectDefs } from "./engine/effects";
import { addEffectLane, addEffectOver, useEffectPicker } from "./keyframes";
import { Browser } from "./panels/browser";

export function EffectPicker() {
  const { trackId, spans } = useEffectPicker();
  const pick = (type: string) => {
    if (spans.length === 0) return addEffectLane(trackId, type);
    if (!addEffectOver(type, spans)) toast.error("That track already has 24 effects, remove one first");
  };
  return (
    <Browser
      open={!!trackId || spans.length > 0}
      onClose={() => useEffectPicker.setState({ trackId: "", spans: [] })}
      title={spans.length > 0 ? "Effect for this part" : "Add an effect"}
      groups={effectCategories}
      items={effectDefs.map((d) => ({ key: d.type, name: d.name, blurb: d.blurb, group: d.category, words: d.words, pick: () => pick(d.type) }))}
    />
  );
}
