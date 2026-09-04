import { useEffect } from "react";
import { useUi } from "@/app/ui-store";
import { usePlayer } from "./player-store";

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable || target.closest('[role="dialog"]') !== null;
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const p = usePlayer.getState();
      if (e.key === " ") {
        if (p.index < 0) return;
        e.preventDefault();
        p.toggle();
      } else if (e.key === "ArrowRight" && e.shiftKey) p.next();
      else if (e.key === "ArrowLeft" && e.shiftKey) p.prev();
      else if (e.key === "ArrowRight") p.seek(Math.min(p.duration || Infinity, p.position + 5));
      else if (e.key === "ArrowLeft") p.seek(Math.max(0, p.position - 5));
      else if (e.key === "m" || e.key === "M") p.toggleMute();
      else if (e.key === "q" || e.key === "Q") useUi.getState().toggleQueue();
      else return;
      if (e.key.startsWith("Arrow")) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
