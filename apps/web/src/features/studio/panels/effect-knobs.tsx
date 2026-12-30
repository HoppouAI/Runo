import type { StudioEffect, StudioTrack } from "@runo/shared";
import { Select } from "@/components/ui/select";
import type { FxDef } from "../engine/fx-core";
import { useStudio } from "../studio-store";
import { ParamControl } from "./param-control";

const [menuRows, menuWidth, knobRows, knobWidth] = [4, 146, 2, 76];
const shapeOf = ({ params, source }: FxDef) => {
  const menus = params.filter((p) => p.options);
  const knobs = params.filter((p) => !p.options);
  return { menus, knobs, menuColumns: Math.ceil((menus.length + (source ? 1 : 0)) / menuRows), knobColumns: Math.ceil(knobs.length / knobRows) };
};

export function wideWidth(def: FxDef) {
  const { menuColumns, knobColumns } = shapeOf(def);
  return menuColumns * (menuWidth + 12) + knobColumns * knobWidth + 32;
}

function SourcePicker({ track, effect, source }: { track: StudioTrack; effect: StudioEffect; source: NonNullable<FxDef["source"]> }) {
  const tracks = useStudio((s) => s.doc.tracks);
  const others = tracks.filter((t) => t.id !== track.id);
  const known = others.some((t) => t.id === effect.state) ? (effect.state ?? "") : "";
  const pick = (state: string) => {
    const change = (e: StudioEffect): StudioEffect => (e.id === effect.id ? { ...e, state, params: { ...e.params, ...(state ? source.picked : source.cleared) } } : e);
    useStudio.getState().editTrack(track.id, (t) => ({ ...t, effects: t.effects.map(change) }));
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate text-center text-[11px] leading-tight text-foreground-tertiary">{source.label}</span>
      <Select ariaLabel={source.label} size="sm" className="h-7 min-w-0 px-2" value={known} options={[{ value: "", label: source.none }, ...others.map((t) => ({ value: t.id, label: t.name }))]} onChange={pick} />
    </div>
  );
}

export function WideBody({ track, effect, def }: { track: StudioTrack; effect: StudioEffect; def: FxDef }) {
  const { menus, knobs, menuColumns, knobColumns } = shapeOf(def);
  return (
    <div className="flex items-center gap-4">
      {menuColumns > 0 && (
        <div className="grid shrink-0 gap-x-3 gap-y-2.5" style={{ gridTemplateColumns: `repeat(${menuColumns}, ${menuWidth}px)` }}>
          {def.source && <SourcePicker track={track} effect={effect} source={def.source} />}
          {menus.map((p) => (
            <ParamControl key={p.key} track={track} effect={effect} param={p} kind="plugin" />
          ))}
        </div>
      )}
      <div className="grid flex-1 justify-items-center gap-y-4" style={{ gridTemplateColumns: `repeat(${knobColumns}, minmax(0, 1fr))` }}>
        {knobs.map((p) => (
          <ParamControl key={p.key} track={track} effect={effect} param={p} kind="knob" />
        ))}
      </div>
    </div>
  );
}
