import { toast } from "@/components/ui/toaster";
import { addEffectLane, addEffectOver, useEffectPicker } from "./keyframes";
import { Browser } from "./panels/browser";
import { useEffectItems } from "./panels/plugin-items";

export function EffectPicker() {
  const { trackId, spans } = useEffectPicker();
  const pick = (type: string) => {
    if (spans.length === 0) return addEffectLane(trackId, type);
    if (!addEffectOver(type, spans)) toast.error("That track already has 24 effects, remove one first");
  };
  const choices = useEffectItems(pick);
  return (
    <Browser
      open={!!trackId || spans.length > 0}
      onClose={() => useEffectPicker.setState({ trackId: "", spans: [] })}
      title={spans.length > 0 ? "Effect for this part" : "Add an effect"}
      {...choices}
    />
  );
}
