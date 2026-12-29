import type { PointerEvent } from "react";
import { create } from "zustand";
import { dragScroll } from "../frames";
import { canPlace, place, rowsOf, type Drop } from "../groups";
import { useStudio } from "../studio-store";
import { groupHeight, headWidth, indentOf, rowHeight, rulerHeight, useView } from "./view";

type Mark = Drop & { into: string; y: number; left: number };

export const useRowDrag = create<{ id: string; mark: Mark | null }>(() => ({ id: "", mark: null }));

function markAt(y: number): Mark {
  const { doc } = useStudio.getState();
  let top = rulerHeight;
  for (const row of rowsOf(doc)) {
    const tall = "track" in row ? rowHeight(row.track.collapsed) : groupHeight;
    const part = (y - top) / tall;
    const left = indentOf(row.depth);
    if (part < 1) {
      if ("track" in row) return { parentId: row.track.groupId, beside: row.track.id, after: part >= 0.5, into: "", y: part < 0.5 ? top : top + tall, left };
      const { id, parentId, collapsed } = row.group;
      if (part < 0.3) return { parentId, beside: id, into: "", y: top, left };
      if (part > 0.7 && (collapsed || row.empty)) return { parentId, beside: id, after: true, into: "", y: top + tall, left };
      return { parentId: id, into: id, y: top, left };
    }
    top += tall;
  }
  return { parentId: "", into: "", y: top, left: 0 };
}

export function dragRow(e: PointerEvent<HTMLElement>, id: string) {
  const target = e.target as HTMLElement;
  const { scroller } = useView.getState();
  if (e.button !== 0 || e.pointerType === "touch" || !scroller || !useStudio.getState().rights.edit) return;
  if (!target.closest("[data-grip]") || target.closest("button,input,[role=slider]")) return;
  dragScroll(
    e,
    scroller,
    { left: headWidth, top: rulerHeight, sideways: false, upright: true },
    (event) => {
      const mark = markAt(event.clientY - scroller.getBoundingClientRect().top + scroller.scrollTop);
      useRowDrag.setState({ id, mark: mark.beside !== id && canPlace(useStudio.getState().doc, id, mark.parentId) ? mark : null });
    },
    () => {
      const { mark } = useRowDrag.getState();
      useRowDrag.setState({ id: "", mark: null });
      if (mark) useStudio.getState().edit((doc) => place(doc, id, mark));
    },
  );
}

export function DropLine() {
  const mark = useRowDrag((s) => s.mark);
  if (!mark || mark.into) return null;
  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 z-12 w-full">
      <div className="sticky left-0 h-0" style={{ width: headWidth }}>
        <div className="absolute right-0 h-0.5 rounded-full bg-accent-brand" style={{ top: mark.y - 1, left: mark.left + 4 }} />
      </div>
    </div>
  );
}
