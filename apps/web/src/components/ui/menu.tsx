import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type MenuItemSpec =
  | { type?: "item"; label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }
  | { type: "separator" };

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
          <BaseMenu.Popup className={cn("popup min-w-48 p-1", popupClassName)}>
            {items.map((item, i) =>
              item.type === "separator" ? (
                <BaseMenu.Separator key={i} className="my-1 h-px bg-border-primary" />
              ) : (
                <BaseMenu.Item
                  key={i}
                  disabled={item.disabled}
                  onClick={item.onClick}
                  className={cn(
                    "flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-disabled:opacity-40 data-highlighted:bg-background-glass-thick",
                    item.danger ? "text-accent-error" : "text-foreground-primary",
                    itemClassName,
                  )}
                >
                  {item.icon && <span className="text-foreground-tertiary [&>svg]:size-4">{item.icon}</span>}
                  {item.label}
                </BaseMenu.Item>
              ),
            )}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
