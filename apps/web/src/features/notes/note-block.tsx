import { useEffect } from "react";
import { ArrowDown, ArrowUp, Copy, MoreHorizontal, Sparkles, Tag, Trash2 } from "lucide-react";
import { noteLimits, type NoteBlock, type NoteKind } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { copyText } from "@/features/share/share-dialog";
import { useSees } from "@/features/auth/use-parts";
import { cn } from "@/lib/cn";
import { GrowArea, useCaret } from "./grow-area";
import { kinds } from "./note-text";
import { fillCreate } from "./use-in-create";

const tags = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Hook", "Bridge", "Drop", "Instrumental", "Outro"];

type Props = {
  block: NoteBlock;
  first: boolean;
  last: boolean;
  focus: boolean;
  onChange: (part: Partial<NoteBlock>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
};

export function NoteBlockView({ block, first, last, focus, onChange, onMove, onRemove }: Props) {
  const { area, remember, insertTag } = useCaret();
  const canCreate = useSees()("create");
  const kind = kinds[block.kind];
  const boxed = block.kind !== "text";
  const words = block.text.trim();
  const over = !!kind.max && words.length > kind.max;

  useEffect(() => {
    if (focus) area.current?.focus();
  }, [focus, area]);

  const copy = () => void copyText(block.text).then(() => toast.success(`${kind.name} copied`), (err: Error) => toast.error(err.message));
  const use = () => fillCreate({ title: "", lyrics: block.kind === "lyrics" ? words : "", style: block.kind === "style" ? words : "" });

  const items: MenuItemSpec[] = [
    ...(boxed ? [] : [{ label: "Copy", icon: <Copy />, disabled: !words, onClick: copy }]),
    { label: "Move Up", icon: <ArrowUp />, disabled: first, onClick: () => onMove(-1) },
    { label: "Move Down", icon: <ArrowDown />, disabled: last, onClick: () => onMove(1) },
    { type: "separator" },
    ...(Object.keys(kinds) as NoteKind[])
      .filter((k) => k !== block.kind)
      .map((k) => {
        const Icon = kinds[k].icon;
        return { label: `Turn Into ${kinds[k].name}`, icon: <Icon />, onClick: () => onChange({ kind: k }) };
      }),
    { type: "separator" },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: onRemove },
  ];

  const more = (
    <Menu
      items={items}
      trigger={
        <Button variant="ghost" size="icon-xs" aria-label={`Options for ${block.label.trim() || kind.name}`}>
          <MoreHorizontal size={16} strokeWidth={1.75} />
        </Button>
      }
    />
  );

  const field = (className: string) => (
    <GrowArea
      ref={area}
      value={block.text}
      lyrics={block.kind === "lyrics"}
      maxLength={noteLimits.text}
      onChange={(e) => onChange({ text: e.target.value })}
      onSelect={remember}
      onBlur={remember}
      placeholder={kind.placeholder}
      aria-label={block.label.trim() || kind.name}
      spellCheck={!boxed}
      className={className}
    />
  );

  if (!boxed)
    return (
      <section className="group/block relative">
        {field("px-1 py-1 pr-9 text-[15px] leading-6 text-foreground-primary")}
        <div className="absolute top-0 right-0 opacity-0 transition-opacity group-focus-within/block:opacity-100 group-hover/block:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100">{more}</div>
      </section>
    );

  return (
    <section className="rounded-2xl bg-background-secondary transition-colors focus-within:bg-background-tertiary/70">
      <div className="flex h-13 items-center gap-2 pr-2.5 pl-4">
        <kind.icon size={16} strokeWidth={1.75} className="shrink-0 text-accent-brand" />
        <input
          value={block.label}
          maxLength={noteLimits.label}
          onChange={(e) => onChange({ label: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            area.current?.focus();
          }}
          placeholder={kind.name}
          aria-label={`Name for this ${kind.name.toLowerCase()} block`}
          className="h-9 min-w-0 flex-1 truncate bg-transparent text-sm font-medium text-foreground-primary outline-none placeholder:text-foreground-secondary"
        />
        <span className={cn("shrink-0 text-xs text-foreground-tertiary tabular-nums max-sm:hidden", over && "text-accent-error", !words && "hidden")} title={over ? "Create only takes this many characters, the rest is left out" : undefined}>
          {words.length.toLocaleString()} / {kind.max?.toLocaleString()}
        </span>
        <div className="flex shrink-0 items-center">
          {block.kind === "lyrics" && (
            <Menu
              items={tags.map((tag) => ({ label: tag, onClick: () => insertTag(tag) }))}
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label="Add a section tag" title="Add a section tag">
                  <Tag size={15} strokeWidth={1.75} />
                </Button>
              }
            />
          )}
          <Button variant="ghost" size="icon-xs" aria-label={`Copy ${kind.name.toLowerCase()}`} title="Copy" disabled={!words} onClick={copy}>
            <Copy size={15} strokeWidth={1.75} />
          </Button>
          {canCreate && (
            <Button variant="ghost" size="icon-xs" aria-label={`Use this ${kind.name.toLowerCase()} in Create`} title="Use in Create" disabled={!words} onClick={use}>
              <Sparkles size={15} strokeWidth={1.75} />
            </Button>
          )}
          {more}
        </div>
      </div>
      {field(cn("px-4 pb-5 text-sm leading-[1.6] text-foreground-primary", block.kind === "lyrics" ? "min-h-32" : "min-h-16"))}
    </section>
  );
}
