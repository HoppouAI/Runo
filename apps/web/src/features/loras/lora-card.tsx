import { useState, type ReactNode } from "react";
import { Blend, Check, Copy, FileBox, Folder, MoreHorizontal, Pencil, Star, Trash2 } from "lucide-react";
import { loraFamilyLabels, type Lora } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ContextMenu, ContextMenuPopup, Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { LoraDialog } from "./lora-dialog";
import { useLoraMutations } from "./use-loras";

type Props = {
  lora: Lora;
  selected?: boolean;
  disabledReason?: string;
  onSelect?: (lora: Lora) => void;
  extraItems?: MenuItemSpec[];
  footer?: ReactNode;
};

const familyClass: Record<Lora["family"], string> = {
  "2b": "bg-accent-blue/15 text-accent-blue",
  xl: "bg-accent-purple/15 text-accent-purple",
  flash: "bg-accent-orange/15 text-accent-orange",
  v1: "bg-accent-warning/15 text-accent-warning",
  unknown: "bg-background-glass-thick text-foreground-tertiary",
};

export function FamilyBadge({ family, className }: { family: Lora["family"]; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase", familyClass[family], className)}>{loraFamilyLabels[family]}</span>;
}

export function LoraCard({ lora, selected, disabledReason, onSelect, extraItems, footer }: Props) {
  const { patch, remove } = useLoraMutations();
  const engine = useEngineStatus();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const engineUp = engine.data?.state === "ready" || engine.data?.state === "busy";

  const pick = () => {
    if (disabledReason) return toast.error(disabledReason);
    onSelect?.(lora);
  };
  const toggleFavorite = () => patch.mutate({ id: lora.id, favorite: !lora.favorite });

  const items: MenuItemSpec[] = [
    ...(onSelect ? [{ label: selected ? "Already picked" : "Use this LoRA", icon: <Check />, disabled: !!disabledReason || selected, onClick: pick }] : []),
    ...(extraItems ?? []),
    { label: lora.favorite ? "Remove from favorites" : "Add to favorites", icon: <Star />, onClick: toggleFavorite },
    { label: "Edit name and notes", icon: <Pencil />, onClick: () => setEdit(true) },
    { label: "Copy file name", icon: <Copy />, onClick: () => void navigator.clipboard.writeText(lora.id).then(() => toast.success("File name copied")) },
    { type: "separator" },
    { label: "Delete files", icon: <Trash2 />, danger: true, onClick: () => setConfirm(true) },
  ];

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <div
            role="button"
            tabIndex={0}
            aria-label={`Use LoRA ${lora.name}`}
            aria-disabled={!!disabledReason}
            aria-pressed={selected}
            title={disabledReason}
            onClick={pick}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick())}
            className={cn(
              "group relative flex cursor-pointer flex-col gap-2 rounded-2xl border border-border-primary bg-background-glass-thin p-3 transition-colors duration-150 outline-none hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60",
              selected && "border-accent-brand/60 bg-accent-brand/5 ring-2 ring-accent-brand",
              disabledReason && "opacity-45 hover:bg-background-glass-thin",
            )}
          />
        }
      >
        <div className="flex items-start gap-3">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors", selected ? "bg-accent-brand text-background-primary" : "bg-background-tertiary text-accent-brand")}>
            {selected ? <Check size={18} strokeWidth={2.25} /> : <Blend size={18} strokeWidth={1.75} />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className={cn("truncate text-sm font-medium", selected ? "text-accent-brand" : "text-foreground-primary")}>{lora.name}</span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-foreground-tertiary">
              <FamilyBadge family={lora.family} />
              {lora.rank > 0 && <span className="tabular-nums">rank {lora.rank}</span>}
              <span className="tabular-nums">{formatBytes(lora.bytes)}</span>
              <span className="inline-flex items-center gap-1">
                {lora.layout === "folder" ? <Folder size={11} strokeWidth={1.75} /> : <FileBox size={11} strokeWidth={1.75} />}
                {lora.layout === "folder" ? "Folder" : "File"}
              </span>
              {lora.algorithm === "lokr" && <span>LoKr</span>}
            </div>
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <Button
              variant="tertiary"
              size="icon-xs"
              aria-label={lora.favorite ? `Remove ${lora.name} from favorites` : `Add ${lora.name} to favorites`}
              aria-pressed={lora.favorite}
              title={lora.favorite ? "Remove from favorites" : "Add to favorites"}
              onClick={toggleFavorite}
              className={cn(lora.favorite ? "text-accent-brand" : "text-foreground-inactive hover:text-foreground-secondary")}
            >
              <Star size={15} strokeWidth={1.75} fill={lora.favorite ? "currentColor" : "none"} />
            </Button>
            <Menu
              items={items}
              trigger={
                <Button variant="tertiary" size="icon-xs" aria-label={`${lora.name} options`} className="text-foreground-inactive hover:text-foreground-primary data-popup-open:text-foreground-primary">
                  <MoreHorizontal size={15} strokeWidth={1.75} />
                </Button>
              }
            />
          </div>
        </div>
        {lora.notes && <p className="line-clamp-2 text-xs text-foreground-secondary">{lora.notes}</p>}
        {footer}
        {engineUp && !lora.loaded && <span className="self-start rounded-full bg-accent-warning/10 px-2 py-0.5 text-[11px] font-medium text-accent-warning">{engine.data?.remote ? "Not on the engine server, copy it into the adapters folder there" : "Not loaded yet, the engine restarts when it is free"}</span>}
        <LoraDialog open={edit} onOpenChange={setEdit} lora={lora} />
        <Dialog
          open={confirm}
          onOpenChange={setConfirm}
          title={`Delete ${lora.name}?`}
          description={lora.layout === "folder" ? "This removes the whole LoRA folder from disk. Songs made with it are not affected." : "This removes the file from disk. Songs made with it are not affected."}
          footer={
            <>
              <Button variant="tertiary" size="md" onClick={() => setConfirm(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(lora.id, {
                    onSuccess: () => {
                      setConfirm(false);
                      toast.success(`Deleted ${lora.name}`);
                    },
                    onError: (err) => toast.error(err.message),
                  })
                }
              >
                {remove.isPending ? "Deleting..." : "Delete"}
              </Button>
            </>
          }
        >
          <p className="font-mono text-xs break-all text-foreground-tertiary">{lora.id}</p>
        </Dialog>
      </ContextMenu.Trigger>
      <ContextMenuPopup items={items} />
    </ContextMenu.Root>
  );
}
