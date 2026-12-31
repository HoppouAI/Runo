import { cn } from "@/lib/cn";

export function Toggle({ on, label, letter, tone, onClick }: { on: boolean; label: string; letter: string; tone: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={onClick} className={cn("size-6 shrink-0 rounded-md text-[11px] font-bold transition-colors", on ? tone : "bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary")}>
      {letter}
    </button>
  );
}

export function NameText({ name, className, onDoubleClick }: { name: string; className?: string; onDoubleClick?: () => void }) {
  const [, start, end] = name.match(/^(.*\S)\s(\([^()]+\))$/) ?? [];
  return (
    <span className={cn("flex min-w-0", className)} title={name} onDoubleClick={onDoubleClick}>
      <span className="truncate">{start ?? name}</span>
      {end && <span className="max-w-3/4 shrink-0 truncate pl-[0.3em]">{end}</span>}
    </span>
  );
}

type NameProps ={ name: string; renaming: boolean; setRenaming: (on: boolean) => void; onName: (name: string) => void; className?: string };

export function NameField({ name, renaming, setRenaming, onName, className }: NameProps) {
  if (!renaming) {
    return <NameText name={name} className={cn("flex-1 text-[13px] font-medium", className)} onDoubleClick={() => setRenaming(true)} />;
  }
  return (
    <input
      autoFocus
      defaultValue={name}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        setRenaming(false);
        const next = e.target.value.trim().slice(0, 200);
        if (next && next !== name) onName(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setRenaming(false);
      }}
      className="h-6 min-w-0 flex-1 rounded bg-background-glass-thick px-1.5 text-[13px] outline-none"
    />
  );
}
