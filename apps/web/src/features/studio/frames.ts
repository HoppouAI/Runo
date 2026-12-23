import { useEffect, useRef } from "react";

const callbacks = new Set<() => void>();
let running = 0;

function loop() {
  for (const cb of callbacks) cb();
  running = callbacks.size > 0 ? requestAnimationFrame(loop) : 0;
}

export function useFrame(callback: () => void) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    const run = () => latest.current();
    callbacks.add(run);
    if (!running) running = requestAnimationFrame(loop);
    return () => {
      callbacks.delete(run);
    };
  }, []);
}

export function dragScroll(e: { clientX: number; clientY: number; pointerId: number }, el: HTMLElement, edge: { left: number; top: number; sideways: boolean; upright: boolean }, move: (event: PointerEvent) => void, done: (moved: boolean) => void) {
  let last: PointerEvent | null = null;
  let frame = 0;
  const push = (at: number, from: number, to: number) => {
    const past = at < from + 20 ? at - from - 20 : at > to - 20 ? at - to + 20 : 0;
    return Math.max(-14, Math.min(14, past * 0.3));
  };
  const tick = () => {
    if (!last || !el.isConnected) return;
    const box = el.getBoundingClientRect();
    const [x, y] = [el.scrollLeft, el.scrollTop];
    if (edge.upright) el.scrollTop += push(last.clientY - box.top, edge.top, el.clientHeight);
    if (edge.sideways) el.scrollLeft += push(last.clientX - box.left, edge.left, el.clientWidth);
    if (el.scrollLeft !== x || el.scrollTop !== y) move(last);
    frame = requestAnimationFrame(tick);
  };
  dragPointer(
    e,
    (_dx, _dy, event) => {
      if (!last) frame = requestAnimationFrame(tick);
      last = event;
      move(event);
    },
    (moved) => {
      cancelAnimationFrame(frame);
      last = null;
      done(moved);
    },
  );
}

export function dragPointer(e: { clientX: number; clientY: number; pointerId: number }, move: (dx: number, dy: number, event: PointerEvent) => void, done?: (moved: boolean) => void) {
  const { clientX, clientY, pointerId } = e;
  let moved = false;
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    const dx = event.clientX - clientX;
    const dy = event.clientY - clientY;
    if (!moved && Math.hypot(dx, dy) < 3) return;
    moved = true;
    move(dx, dy, event);
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    done?.(moved);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
}
