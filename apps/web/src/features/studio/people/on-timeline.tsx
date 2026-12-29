import type { StudioHere } from "@runo/shared";
import { headWidth, rulerHeight } from "../timeline/view";
import { useStudio } from "../studio-store";
import { Face, personColor } from "./faces";
import { useHere } from "./use-people";

export function OthersOnTrack({ trackId }: { trackId: string }) {
  const here = useHere((s) => s.here);
  const on = here.filter((h) => h.trackId === trackId);
  if (on.length === 0) return null;
  return (
    <span className="pointer-events-none absolute top-1/2 -right-2.5 z-1 flex -translate-y-1/2 flex-col gap-0.5">
      {on.slice(0, 3).map((h) => (
        <Face key={h.clientId} person={h} ring className="size-5 text-[9px]" />
      ))}
    </span>
  );
}

function Marker({ person, pxPerBeat }: { person: StudioHere; pxPerBeat: number }) {
  const color = personColor(person.id);
  return (
    <div className="pointer-events-none absolute bottom-0 left-0 z-4 w-px opacity-70" style={{ top: rulerHeight, background: color, transform: `translateX(${headWidth + person.beat * pxPerBeat}px)`, transition: person.playing ? "transform 1s linear" : "transform 150ms" }}>
      <span className="absolute top-0 left-0 max-w-24 truncate rounded-br px-1 text-[10px] leading-4 font-semibold text-ink-50" style={{ background: color }}>
        {person.name}
      </span>
    </div>
  );
}

export function OthersPlayheads() {
  const here = useHere((s) => s.here);
  const pxPerBeat = useStudio((s) => s.pxPerBeat);
  return here.map((h) => <Marker key={h.clientId} person={h} pxPerBeat={pxPerBeat} />);
}
