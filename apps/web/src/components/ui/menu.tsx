import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ContextMenu } from "@base-ui/react/context-menu";
import { ChevronRight } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type MenuItemSpec =
  | { type?: "item"; label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean; badge?: ReactNode }
  | { type: "submenu"; label: string; icon?: ReactNode; items: MenuItemSpec[]; disabled?: boolean }
  | { type: "separator" };

export const menuItemClass = "flex cursor-default items-center gap-2.5 rounded-lg py-2 pr-4 pl-2.5 text-sm outline-none select-none data-disabled:opacity-40 data-highlighted:bg-background-glass-thick data-popup-open:bg-background-glass-thick";

function ItemBody({ icon, label, badge }: { icon?: ReactNode; label: string; badge?: ReactNode }) {
  return (
    <>
      {icon && <span className="text-foreground-tertiary [&>svg]:size-4">{icon}</span>}
      <span className="flex-1 truncate">{label}</span>
      {badge}
    </>
  );
}

export function MenuItems({ items, itemClassName }: { items: MenuItemSpec[]; itemClassName?: string }) {
  return (
    <>
      {items.map((item, i) => {
        if (item.type === "separator") return <BaseMenu.Separator key={i} className="my-1 h-px bg-border-primary" />;
        if (item.type === "submenu") {
          return (
            <BaseMenu.SubmenuRoot key={i} disabled={item.disabled}>
              <BaseMenu.SubmenuTrigger className={cn(menuItemClass, "text-foreground-primary", itemClassName)}>
                <ItemBody icon={item.icon} label={item.label} badge={<ChevronRight size={16} strokeWidth={1.75} className="-mr-2 text-foreground-primary" />} />
              </BaseMenu.SubmenuTrigger>
              <BaseMenu.Portal>
                <BaseMenu.Positioner side="right" align="start" sideOffset={2} alignOffset={-8} className="z-60 outline-none">
                  <BaseMenu.Popup className="popup min-w-40 p-2">
                    <MenuItems items={item.items} itemClassName={itemClassName} />
                  </BaseMenu.Popup>
                </BaseMenu.Positioner>
              </BaseMenu.Portal>
            </BaseMenu.SubmenuRoot>
          );
        }
        return (
          <BaseMenu.Item key={i} disabled={item.disabled} onClick={item.onClick} className={cn(menuItemClass, item.danger ? "text-accent-error" : "text-foreground-primary", itemClassName)}>
            <ItemBody icon={item.icon} label={item.label} badge={item.badge} />
          </BaseMenu.Item>
        );
      })}
    </>
  );
}

type Props = {
  trigger: ReactElement;
  items: MenuItemSpec[];
  align?: "start" | "end" | "center";
  side?: "top" | "bottom" | "left" | "right";
  popupClassName?: string;
  itemClassName?: string;
};

export function Menu({ trigger, items, align = "end", side = "bottom", popupClassName, itemClassName }: Props) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner align={align} side={side} sideOffset={6} className="z-50 outline-none">
          <BaseMenu.Popup className={cn("popup min-w-40 p-2", popupClassName)}>
            <MenuItems items={items} itemClassName={itemClassName} />
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export { ContextMenu };

export function ContextMenuPopup({ items }: { items: MenuItemSpec[] }) {
  return (
    <ContextMenu.Portal>
      <ContextMenu.Positioner className="z-50 outline-none">
        <ContextMenu.Popup className="popup min-w-40 p-2">
          <MenuItems items={items} />
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  );
}
