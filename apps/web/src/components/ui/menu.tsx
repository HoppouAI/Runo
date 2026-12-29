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

export const arrowClass = "data-[side=bottom]:-top-2 data-[side=left]:-right-3.25 data-[side=left]:rotate-90 data-[side=right]:-left-3.25 data-[side=right]:-rotate-90 data-[side=top]:-bottom-2 data-[side=top]:rotate-180";

export const chevronFlip = "transition-transform duration-200 group-data-popup-open:rotate-180";

export function MenuArrow() {
  return (
    <BaseMenu.Arrow className={arrowClass}>
      <Nub />
    </BaseMenu.Arrow>
  );
}

export function Nub() {
  return (
    <svg width="20" height="10" viewBox="0 0 20 10" fill="none" aria-hidden>
      <path d="M9.66437 2.60207L4.80758 6.97318C4.07308 7.63423 3.11989 8 2.13172 8H0V10H20V8H18.5349C17.5468 8 16.5936 7.63423 15.8591 6.97318L11.0023 2.60207C10.622 2.2598 10.0447 2.25979 9.66437 2.60207Z" className="fill-background-tertiary" />
      <path d="M8.99542 1.85876C9.75604 1.17425 10.9106 1.17422 11.6713 1.85878L16.5281 6.22989C17.0789 6.72568 17.7938 7.00001 18.5349 7.00001L15.89 7L11.0023 2.60207C10.622 2.2598 10.0447 2.2598 9.66436 2.60207L4.77734 7L2.13171 7.00001C2.87284 7.00001 3.58774 6.72568 4.13861 6.22989L8.99542 1.85876Z" className="fill-border-primary" />
    </svg>
  );
}

export type MenuList = MenuItemSpec[] | (() => MenuItemSpec[]);

const stayOnScreen = { collisionPadding: 8, collisionAvoidance: { side: "flip", align: "shift", fallbackAxisSide: "end" } } as const;

function MenuScroll({ children }: { children: ReactNode }) {
  return <div className="-m-2 max-h-[calc(var(--available-height)-2px)] overflow-y-auto overscroll-contain p-2">{children}</div>;
}

export function MenuItems({ items, itemClassName }: { items: MenuList; itemClassName?: string }) {
  return (
    <>
      {(typeof items === "function" ? items() : items).map((item, i) => {
        if (item.type === "separator") return <BaseMenu.Separator key={i} className="my-1 h-px bg-border-primary" />;
        if (item.type === "submenu") {
          return (
            <BaseMenu.SubmenuRoot key={i} disabled={item.disabled}>
              <BaseMenu.SubmenuTrigger className={cn(menuItemClass, "text-foreground-primary", itemClassName)}>
                <ItemBody icon={item.icon} label={item.label} badge={<ChevronRight size={16} strokeWidth={1.75} className="-mr-2 text-foreground-primary" />} />
              </BaseMenu.SubmenuTrigger>
              <BaseMenu.Portal>
                <BaseMenu.Positioner side="right" align="start" sideOffset={12} alignOffset={-8} {...stayOnScreen} className="z-60 outline-none">
                  <BaseMenu.Popup className="popup min-w-40 p-2">
                    <MenuArrow />
                    <MenuScroll>
                      <MenuItems items={item.items} itemClassName={itemClassName} />
                    </MenuScroll>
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
  items: MenuList;
  align?: "start" | "end" | "center";
  side?: "top" | "bottom" | "left" | "right";
  popupClassName?: string;
  itemClassName?: string;
  arrow?: boolean;
  defaultOpen?: boolean;
};

export function Menu({ trigger, items, align = "end", side = "bottom", popupClassName, itemClassName, arrow = true, defaultOpen }: Props) {
  return (
    <BaseMenu.Root defaultOpen={defaultOpen}>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner align={align} side={side} sideOffset={arrow ? 10 : 6} {...stayOnScreen} className="z-50 outline-none">
          <BaseMenu.Popup className={cn("popup min-w-40 p-2", popupClassName)}>
            {arrow && <MenuArrow />}
            <MenuScroll>
              <MenuItems items={items} itemClassName={itemClassName} />
            </MenuScroll>
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export { ContextMenu };

export function ContextMenuPopup({ items }: { items: MenuList }) {
  return (
    <ContextMenu.Portal>
      <ContextMenu.Positioner collisionPadding={8} className="z-50 outline-none">
        <ContextMenu.Popup className="popup min-w-40 p-2">
          <MenuScroll>
            <MenuItems items={items} />
          </MenuScroll>
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  );
}
