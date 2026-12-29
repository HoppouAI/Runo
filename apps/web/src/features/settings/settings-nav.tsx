import { Menu as BaseMenu } from "@base-ui/react/menu";
import { useNavigate } from "react-router";
import { Check, ChevronDown } from "lucide-react";
import { chevronFlip, MenuArrow } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useSees } from "@/features/auth/use-parts";
import { settingsTabs, tabPath, type SettingsTabId } from "./settings-tabs";

type Props = { active: SettingsTabId; staff: boolean };

type Tab = (typeof settingsTabs)[number];

const pill = "group flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60";
const on = "bg-background-button-primary text-foreground-button-primary hover:bg-ink-800";
const off = "text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary data-popup-open:bg-background-glass-thick data-popup-open:text-foreground-primary";

function Single({ tab, active }: { tab: Tab; active: SettingsTabId }) {
  const navigate = useNavigate();
  const here = tab.id === active;
  return (
    <button type="button" onClick={() => void navigate(tabPath(tab.id))} aria-current={here ? "page" : undefined} className={cn(pill, here ? on : off)}>
      <tab.icon size={15} strokeWidth={1.9} />
      {tab.label}
    </button>
  );
}

function Group({ name, tabs, active }: { name: string; tabs: Tab[]; active: SettingsTabId }) {
  const navigate = useNavigate();
  const current = tabs.find((t) => t.id === active);
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger className={cn(pill, "pr-2.5", current ? on : off)}>
        {current ? (
          <>
            <current.icon size={15} strokeWidth={1.9} />
            <span className="font-normal opacity-60">{name}</span>
            <span>{current.label}</span>
          </>
        ) : (
          name
        )}
        <ChevronDown size={15} strokeWidth={2} className={cn("opacity-60", chevronFlip)} />
      </BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner align="start" side="bottom" sideOffset={10} className="z-50 outline-none">
          <BaseMenu.Popup className="popup w-80 p-1.5">
            <MenuArrow />
            {tabs.map((t) => (
              <BaseMenu.Item key={t.id} onClick={() => void navigate(tabPath(t.id))} className="flex cursor-default items-start gap-3 rounded-lg px-2.5 py-2.5 outline-none select-none data-highlighted:bg-background-glass-thick">
                <t.icon size={16} strokeWidth={1.85} className={cn("mt-0.5 shrink-0", t.id === active ? "text-foreground-primary" : "text-foreground-tertiary")} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground-primary">{t.label}</span>
                  <span className="line-clamp-2 text-xs leading-4.5 text-foreground-tertiary">{t.blurb}</span>
                </span>
                {t.id === active && <Check size={15} strokeWidth={2.5} className="mt-0.5 shrink-0 text-foreground-primary" />}
              </BaseMenu.Item>
            ))}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export function SettingsNav({ active, staff }: Props) {
  const sees = useSees();
  const tabs: Tab[] = settingsTabs.filter((t) => (staff || t.scope === "you") && (t.id !== "connector" || sees("connector")));
  const groups = [...new Set(tabs.map((t) => t.group))];
  return (
    <nav aria-label="Settings" className="-mx-4 flex items-center gap-1 overflow-x-auto px-4 scrollbar-hide sm:-mx-6 sm:px-6">
      {groups.map((g) => {
        const inGroup = tabs.filter((t) => t.group === g);
        return inGroup.length === 1 ? <Single key={g} tab={inGroup[0]!} active={active} /> : <Group key={g} name={g} tabs={inGroup} active={active} />;
      })}
    </nav>
  );
}
