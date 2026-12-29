import { ChevronDown } from "lucide-react";
import type { StudioRight, StudioRights } from "@runo/shared";
import { Switch } from "@/components/ui/switch";
import { Pop } from "../transport";

const choices: { right: StudioRight; name: string; about: string }[] = [
  { right: "edit", name: "Edit", about: "Record, add tracks and change anything" },
  { right: "export", name: "Export", about: "Download the mix and the stems" },
  { right: "copy", name: "Copy", about: "Duplicate it into their own projects" },
  { right: "invite", name: "Invite", about: "Share the invite link" },
];

export function RightsMenu({ label, rights, onChange, disabled }: { label: string; rights: StudioRights; onChange: (rights: StudioRights) => void; disabled?: boolean }) {
  return (
    <Pop
      align="end"
      className="flex w-72 flex-col gap-3.5"
      trigger={
        <button type="button" aria-label={label} disabled={disabled} className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary disabled:opacity-50">
          {rights.edit ? "Can edit" : "Can listen"} <ChevronDown size={13} />
        </button>
      }
    >
      {choices.map(({ right, name, about }) => (
        <label key={right} className="flex cursor-pointer items-center justify-between gap-4">
          <span className="flex flex-col">
            <span className="text-sm font-medium">{name}</span>
            <span className="text-xs text-foreground-tertiary">{about}</span>
          </span>
          <Switch size="sm" label={name} checked={rights[right]} onChange={(on) => onChange({ ...rights, [right]: on })} />
        </label>
      ))}
    </Pop>
  );
}
