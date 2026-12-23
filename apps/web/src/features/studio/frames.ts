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
