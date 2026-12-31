import { Download, FileMusic, Layers, Library } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { SegmentedTabs } from "@/components/ui/tabs";
import { DelayDialog } from "./delay-dialog";
import { exportFormats, useExportFormat } from "./export-format";
import { exportMixdown, exportStems, sendToLibrary } from "./exports";
import { LinkDialog } from "./link-dialog";
import { saveProjectFile } from "./project-file/save";
import { useStudio } from "./studio-store";
import type { StudioDialog } from "./title-bar";
import { TunerDialog } from "./tuner-dialog";
import { shortcutList } from "./use-shortcuts";

function ExportDialog({ close }: { close: () => void }) {
  const mastered = useStudio((s) => s.doc.master.preset !== "" || s.doc.master.eqOn);
  const empty = useStudio((s) => s.doc.tracks.every((t) => t.regions.length === 0));
  const format = useExportFormat((s) => s.format);
  const picked = exportFormats.find((f) => f.value === format);
  const whole = useStudio((s) => s.rights.copy);
  const options = [
    { icon: Download, title: "Mixdown", body: `One stereo ${picked?.label} of the whole song${mastered ? ", with mastering" : ""}.`, run: exportMixdown },
    { icon: Layers, title: "Stems", body: `One ${picked?.label} for each track with its effects. They all start at the same point.`, run: exportStems },
    { icon: Library, title: "Runo library", body: "Puts the mix in your library so you can cover, extend or share it.", run: sendToLibrary },
    ...(whole ? [{ icon: FileMusic, title: "Project file", body: "A .runo file with everything in it: audio, notes, effects and settings. Import it here or in any other Runo.", run: () => saveProjectFile(useStudio.getState().projectId) }] : []),
  ];
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="Export" description={empty ? "There is nothing on the timeline yet." : undefined}>
      <div className="flex flex-col gap-2 pb-1">
        <SegmentedTabs ariaLabel="File type" value={format} onChange={(next) => useExportFormat.setState({ format: next })} tabs={exportFormats} />
        <span className="px-1 text-xs text-foreground-tertiary">{picked?.about}</span>
      </div>
      {options.map((o) => (
        <button
          key={o.title}
          type="button"
          disabled={empty}
          onClick={() => {
            close();
            void o.run();
          }}
          className="flex items-center gap-4 rounded-xl bg-background-tertiary p-4 text-left hover:bg-background-quaternary disabled:opacity-40"
        >
          <o.icon size={20} strokeWidth={1.75} className="shrink-0 text-accent-brand" />
          <span className="flex flex-col">
            <span className="font-medium">{o.title}</span>
            <span className="text-xs text-foreground-tertiary">{o.body}</span>
          </span>
        </button>
      ))}
    </Dialog>
  );
}

function ShortcutsDialog({ close }: { close: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="Keyboard shortcuts" className="max-w-3xl">
      <div className="grid max-h-[70dvh] gap-x-10 gap-y-6 overflow-y-auto sm:grid-cols-2">
        {shortcutList.map((g) => (
          <div key={g.group} className="flex flex-col">
            <h3 className="pb-2 text-sm font-semibold">{g.group}</h3>
            {g.items.map(([what, keys]) => (
              <div key={what} className="flex items-baseline justify-between gap-4 border-t border-border-primary py-1.5 text-[13px]">
                <span className="text-foreground-secondary">{what}</span>
                <kbd className="text-right font-mono text-xs">{keys}</kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function StudioDialogs({ open, close }: { open: StudioDialog | null; close: () => void }) {
  if (open === "export") return <ExportDialog close={close} />;
  if (open === "tuner") return <TunerDialog close={close} />;
  if (open === "latency") return <DelayDialog close={close} />;
  if (open === "link") return <LinkDialog close={close} />;
  if (open === "shortcuts") return <ShortcutsDialog close={close} />;
  return null;
}
