import { useState } from "react";
import { Check, MoreHorizontal, Trash2 } from "lucide-react";
import type { StudioPerson } from "@runo/shared";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { UserAvatar } from "@/features/auth/user-avatar";

export type BrowserItem = { key: string; name: string; blurb: string; group: string; also?: string; tags?: string[]; by?: StudioPerson; badge?: string; words?: string; stay?: string; pick: () => void; remove?: () => void; menu?: MenuItemSpec[] };
type Props = { item: BrowserItem; on: boolean; removes: string; onClose: () => void; onGroup: (group: string) => void };

const shownTags = 3;
const corner = "absolute top-2 right-2 flex h-7 items-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold";

export function BrowserCard({ item, on, removes, onClose, onGroup }: Props) {
  const [sure, setSure] = useState(false);
  const { tags = [] } = item;
  const more = tags.length - shownTags;
  return (
    <div className={cn("group/item relative flex min-w-0 rounded-xl bg-background-glass-thin transition-colors hover:bg-background-glass-thick", on && "bg-background-glass-thick ring-1 ring-accent-brand/60")} onPointerLeave={() => setSure(false)}>
      <button
        type="button"
        aria-pressed={on}
        onClick={() => {
          if (item.stay) return onGroup(item.stay);
          item.pick();
          onClose();
        }}
        className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60"
      >
        <span className={cn("flex max-w-full items-center gap-1.5", (item.menu || item.remove) && "pr-7")}>
          {on && <Check size={15} strokeWidth={2.5} className="shrink-0 text-accent-brand" />}
          <span className="truncate text-sm font-semibold">{item.name}</span>
          {item.badge && <span className="shrink-0 rounded-md bg-background-glass-thick px-1.5 text-[11px] leading-5 text-foreground-secondary">{item.badge}</span>}
        </span>
        {item.blurb && <span className="line-clamp-2 text-xs text-foreground-secondary">{item.blurb}</span>}
        {tags.length > 0 && (
          <span title={tags.join(", ")} className="line-clamp-2 text-xs text-foreground-tertiary">
            {tags.slice(0, shownTags).join(", ")}
            {more > 0 && ` and ${more} more`}
          </span>
        )}
        {item.by && (
          <span className="mt-auto flex max-w-full items-center gap-1.5 pt-1.5 text-xs text-foreground-secondary">
            <UserAvatar user={{ avatarUrl: item.by.avatarUrl, displayName: item.by.name }} className="size-5 text-[10px]" />
            <span className="truncate">{item.by.name}</span>
          </span>
        )}
      </button>
      {item.menu && (
        <Menu
          items={item.menu}
          trigger={
            <button type="button" aria-label={`Options for ${item.name}`} className={cn(corner, "text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary")}>
              <MoreHorizontal size={16} />
            </button>
          }
        />
      )}
      {item.remove && (
        <button
          type="button"
          aria-label={`Delete ${item.name}`}
          title={sure ? "Click again to delete" : `Delete this ${removes}`}
          onClick={() => (sure ? item.remove?.() : setSure(true))}
          className={cn(corner, sure ? "bg-accent-error text-ink-50" : "text-foreground-tertiary hover:text-foreground-primary")}
        >
          <Trash2 size={14} />
          {sure && "Delete"}
        </button>
      )}
    </div>
  );
}
