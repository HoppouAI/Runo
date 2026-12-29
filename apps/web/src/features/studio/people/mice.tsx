import { useRef } from "react";
import type { StudioHere } from "@runo/shared";
import { useFrame } from "../frames";
import { headWidth, rulerHeight, useView } from "../timeline/view";
import { personColor } from "./faces";
import { spotSize, useMice } from "./live";
import { useHere } from "./use-people";

function placeOf(clientId: string) {
  const mouse = useMice.getState().mice[clientId];
  const el = mouse && document.querySelector<HTMLElement>(`[data-spot="${CSS.escape(mouse.spot)}"]`);
  if (!mouse || !el) return null;
  const { left, top, wide, tall } = spotSize(el);
  const x = left + mouse.x * wide;
  const y = top + mouse.y * tall;
  const { scroller } = useView.getState();
  const timeline = !!scroller?.contains(el);
  const view = (timeline ? scroller : el.closest("[data-mouse-view]"))?.getBoundingClientRect();
  if (view) {
    const from = view.left + (timeline && el.dataset.beats !== undefined ? headWidth : 0);
    const under = view.top + (timeline && mouse.spot !== "ruler" ? rulerHeight : 0);
    if (x < from || x > view.right || y < under || y > view.bottom) return null;
  }
  return { x, y };
}

function Mouse({ person }: { person: StudioHere }) {
  const box = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  const color = personColor(person.id);
  useFrame(() => {
    const el = box.current;
    if (!el) return;
    const to = placeOf(person.clientId);
    const from = at.current;
    at.current = !to || !from || Math.hypot(to.x - from.x, to.y - from.y) > 600 ? to : { x: from.x + (to.x - from.x) * 0.3, y: from.y + (to.y - from.y) * 0.3 };
    el.style.opacity = to ? "1" : "0";
    if (at.current) el.style.transform = `translate(${at.current.x.toFixed(1)}px, ${at.current.y.toFixed(1)}px)`;
  });
  return (
    <div ref={box} data-mouse={person.clientId} className="absolute top-0 left-0 opacity-0 transition-opacity duration-150">
      <svg width="18" height="20" viewBox="0 0 18 20" className="drop-shadow-sm">
        <path d="M1.5 1.5 16 9.2l-6.4 1.9-3.3 6.4Z" fill={color} stroke="var(--color-ink-50)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="absolute top-4 left-3.5 max-w-32 truncate rounded-full px-2 text-[11px] leading-4.5 font-semibold whitespace-nowrap text-ink-50" style={{ background: color }}>
        {person.name}
      </span>
    </div>
  );
}

export function OthersMice() {
  const here = useHere((s) => s.here);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {here.map((h) => (
        <Mouse key={h.clientId} person={h} />
      ))}
    </div>
  );
}
