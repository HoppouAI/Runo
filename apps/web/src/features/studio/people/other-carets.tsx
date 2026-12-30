import { useEffect, useState } from "react";
import type { StudioHere } from "@runo/shared";
import { cn } from "@/lib/cn";
import { personColor } from "./faces";
import { useHere } from "./use-people";
import { placesOf, useWriters, type Writer } from "./writing";

const nameMs = 2500;

export function useWritingPeople() {
  const here = useHere((s) => s.here);
  const writers = useWriters((s) => s.writers);
  return here.flatMap((person) => {
    const writer = writers[person.clientId];
    return writer ? [{ person, writer }] : [];
  });
}

function Caret({ person, writer }: { person: StudioHere; writer: Writer }) {
  const [named, setNamed] = useState(true);
  const color = personColor(person.id);
  useEffect(() => {
    setNamed(true);
    if (writer.typing) return;
    const timer = setTimeout(() => setNamed(false), nameMs);
    return () => clearTimeout(timer);
  }, [writer]);
  return (
    <span className="relative" data-caret={person.clientId}>
      <span className="absolute top-0 -left-px h-[1.2em] w-0.5 rounded-full" style={{ background: color }}>
        <span className={cn("absolute bottom-full left-0 max-w-36 origin-bottom-left truncate rounded-md rounded-bl-none px-1.5 text-[11px] leading-4 font-semibold whitespace-nowrap text-ink-50 transition-[opacity,scale] duration-150", !named && "scale-0 opacity-0")} style={{ background: color }}>
          {person.name}
        </span>
        <span className={cn("absolute -top-1 -left-0.5 size-1.5 rounded-xs transition-opacity duration-150", named && "opacity-0")} style={{ background: color }} />
      </span>
    </span>
  );
}

export function OtherCarets({ text }: { text: string }) {
  const people = useWritingPeople().map((p) => ({ ...p, ...placesOf(text, p.writer) }));
  const stops = [...new Set([0, text.length, ...people.flatMap((p) => [p.caret, p.from, p.to])])].sort((a, b) => a - b);
  return stops.map((stop, i) => {
    const next = stops[i + 1] ?? stop;
    const marked = next > stop && people.find((p) => p.from <= stop && p.to >= next && p.from < p.to);
    const piece = text.slice(stop, next);
    return (
      <span key={stop}>
        {people.filter((p) => p.caret === stop).map((p) => <Caret key={p.person.clientId} person={p.person} writer={p.writer} />)}
        {marked ? <span style={{ background: `color-mix(in srgb, ${personColor(marked.person.id)} 32%, transparent)` }}>{piece}</span> : piece}
      </span>
    );
  });
}
