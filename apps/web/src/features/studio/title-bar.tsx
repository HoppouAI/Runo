import { useState } from "react";
import { useNavigate } from "react-router";
import { Check, CircleAlert, LoaderCircle, Menu as MenuIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { useIsMobile } from "@/lib/use-mobile";
import { StudioLogoHover } from "@/app/logo";
import { pickAudio, pickProject, say, showBusy, toggleCycle } from "./actions";
import { player } from "./engine/player";
import { useExportFormat } from "./export-format";
import { exportMixdown, exportStems } from "./exports";
import { LeaveButton, useLeave } from "./leave-button";
import { LinkNote } from "./link-dialog";
import { useLinksGoing } from "./link-import";
import { useMayMake } from "./make/open";
import { gridSizes } from "./model";
import { saveProjectFile } from "./project-file/save";
import { PeopleButton } from "./people/people-button";
import { useProjects } from "./project-list";
import { useStudio } from "./studio-store";
import { saveProject, useProjectActions } from "./use-project";

export type StudioDialog = "export" | "tuner" | "latency" | "link" | "shortcuts";

const tick = (on: boolean) => (on ? <Check size={14} className="text-accent-brand" /> : undefined);

function useMainMenu(open: (dialog: StudioDialog) => void): MenuItemSpec[] {
  const navigate = useNavigate();
  const leave = useLeave();
  const projects = useProjects().data ?? [];
  const { create } = useProjectActions();
  const rights = useStudio((s) => s.rights);
  const format = useExportFormat((s) => s.format);
  const { projectId, grid, snap, metronome, countIn, follow, side, set } = useStudio();
  const s = useStudio.getState;
  const mayMake = useMayMake();
  return [
    {
      type: "submenu",
      label: "Project",
      items: [
        { label: "New Project", onClick: () => create.mutate({}, { onSuccess: (p) => void navigate(`/studio/${p.id}`), onError: say }) },
        { type: "submenu", label: "Recent Projects", disabled: projects.length < 2, items: projects.filter((p) => p.id !== projectId).slice(0, 10).map((p) => ({ label: p.title, onClick: () => void navigate(`/studio/${p.id}`) })) },
        { label: "Import Project File...", onClick: () => pickProject(showBusy) },
        { type: "separator" },
        { label: "Import Audio or MIDI", disabled: !rights.edit, onClick: () => pickAudio() },
        { label: "Save", disabled: !rights.edit, onClick: () => void saveProject() },
        { type: "separator" },
        { label: "Download Project File", disabled: !rights.export || !rights.copy, onClick: () => void saveProjectFile(projectId) },
        { label: "Export...", disabled: !rights.export, onClick: () => open("export") },
        { label: `Download Mixdown (${format.toUpperCase()})`, disabled: !rights.export, onClick: () => void exportMixdown() },
        { label: `Download Stems (${format.toUpperCase()})`, disabled: !rights.export, onClick: () => void exportStems() },
      ],
    },
    {
      type: "submenu",
      label: "Edit",
      items: [
        { label: "Undo", disabled: s().past.length === 0, onClick: () => s().undo() },
        { label: "Redo", disabled: s().future.length === 0, onClick: () => s().redo() },
        { type: "separator" },
        { label: "Slice at Playhead", onClick: () => s().slice(player.position()) },
      ],
    },
    {
      type: "submenu",
      label: "Tools",
      items: [
        { label: "Cycle", icon: tick(s().doc.cycle.on), onClick: toggleCycle },
        { label: "Tuner", onClick: () => open("tuner") },
        { label: "Recording Delay Test", onClick: () => open("latency") },
        { label: "Import Audio From URL", disabled: !rights.edit, onClick: () => open("link") },
      ],
    },
    {
      type: "submenu",
      label: "View",
      items: [
        { type: "submenu", label: "Grid Size", items: gridSizes.map((g) => ({ label: g === "smart" ? "Smart" : g === "bar" ? "Bar" : g, icon: tick(g === grid), onClick: () => set({ grid: g }) })) },
        ...(mayMake ? [{ label: "Generate", icon: tick(side === "make"), onClick: () => set({ side: side === "make" ? null : "make" }) }] : []),
        { label: "Library", icon: tick(side === "library"), onClick: () => set({ side: side === "library" ? null : "library" }) },
        { label: "Lyrics and Notes", icon: tick(side === "notes"), onClick: () => set({ side: side === "notes" ? null : "notes" }) },
        { label: "Full Screen", onClick: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) },
      ],
    },
    {
      type: "submenu",
      label: "Settings",
      items: [
        { label: "Snap to Grid", icon: tick(snap), onClick: () => set({ snap: !snap }) },
        { label: "Metronome", icon: tick(metronome), onClick: () => set({ metronome: !metronome }) },
        { label: "Follow Playhead", icon: tick(follow), onClick: () => set({ follow: !follow }) },
        { type: "submenu", label: "Count In", items: ([0, 1, 2] as const).map((n) => ({ label: n === 0 ? "Off" : n === 1 ? "1 Bar" : "2 Bars", icon: tick(n === countIn), onClick: () => set({ countIn: n }) })) },
      ],
    },
    { label: "Keyboard Shortcuts", onClick: () => open("shortcuts") },
    { type: "separator" },
    { label: "Back to Runo", onClick: () => void leave() },
  ];
}

function SaveNote() {
  const state = useStudio((s) => s.saveState);
  const at = useStudio((s) => s.savedAt);
  if (state === "error") {
    return (
      <button type="button" onClick={() => void saveProject()} className="flex items-center gap-1.5 text-xs whitespace-nowrap text-accent-error">
        <CircleAlert size={13} /> Not saved<span className="max-md:hidden">, try again</span>
      </button>
    );
  }
  if (state === "saving" || state === "dirty") return <span className="text-xs whitespace-nowrap text-foreground-tertiary max-lg:hidden">Saving</span>;
  return <span className="text-xs whitespace-nowrap text-foreground-tertiary max-lg:hidden">{at ? `Saved ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Saved"}</span>;
}

function ExportNote() {
  const going = useStudio((s) => s.exporting);
  if (!going) return null;
  const percent = Math.round(going.ratio * 100);
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-foreground-secondary">
      <span className="truncate">{going.label}</span>
      <span role="progressbar" aria-label={going.label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-background-quaternary">
        <span className="block h-full rounded-full bg-accent-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </span>
      <span className="w-8 shrink-0 tabular-nums">{percent}%</span>
      <button type="button" aria-label="Stop the export" onClick={going.stop} className="flex size-5 shrink-0 items-center justify-center rounded text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary">
        <X size={13} />
      </button>
    </span>
  );
}

export function MobileBusy() {
  const busy = useStudio((s) => s.busy);
  const exporting = useStudio((s) => s.exporting);
  const links = useLinksGoing().length > 0;
  if (!busy && !exporting && !links) return null;
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border-primary bg-background-tertiary px-3 py-2">
      <Busy />
      <LinkNote />
      <ExportNote />
    </div>
  );
}

function Busy() {
  const busy = useStudio((s) => s.busy);
  if (!busy) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-foreground-secondary" role="status">
      <LoaderCircle size={13} className="shrink-0 animate-spin" />
      <span className="truncate">{busy}</span>
    </span>
  );
}

export function TitleBar({ open }: { open: (dialog: StudioDialog) => void }) {
  const title = useStudio((s) => s.title);
  const [draft, setDraft] = useState<string | null>(null);
  const items = useMainMenu(open);
  const rights = useStudio((s) => s.rights);
  const mobile = useIsMobile();
  return (
    <div data-spot={mobile ? undefined : "title"} className="grid h-11 shrink-0 grid-cols-[1fr_minmax(0,24rem)_1fr] items-center gap-3 border-b border-border-primary bg-background-primary px-3 max-md:flex max-md:h-12 max-md:gap-1.5 max-md:px-2">
      <div className="flex min-w-0 items-center gap-3 max-md:shrink-0">
        <span className="flex items-center gap-0.5">
          <LeaveButton />
          <Menu
            align="start"
            popupClassName="min-w-52"
            items={items}
            trigger={
              <button type="button" aria-label="Main menu" className="flex size-8 items-center justify-center rounded-lg text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary data-popup-open:bg-background-glass-thick data-popup-open:text-foreground-primary">
                <MenuIcon size={18} />
              </button>
            }
          />
        </span>
        <StudioLogoHover className="h-6 shrink-0 max-md:hidden" />
        {!mobile && <Busy />}
        {!mobile && <LinkNote />}
        {!mobile && <ExportNote />}
      </div>
      <input
        aria-label="Project name"
        readOnly={!rights.edit}
        value={draft ?? title}
        maxLength={120}
        onFocus={(e) => {
          if (!rights.edit) return;
          setDraft(title);
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const next = draft?.trim();
          if (next && next !== title) useStudio.getState().set({ title: next, saveState: "dirty" });
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="h-8 w-full rounded-lg bg-transparent px-2 text-center text-sm font-medium text-ellipsis outline-none read-only:cursor-default max-md:min-w-0 max-md:flex-1 max-md:text-left max-md:text-[15px] hover:bg-background-glass-thin focus:bg-background-glass-thick"
      />
      <div className="flex items-center justify-end gap-3 max-md:shrink-0 max-md:gap-1.5">
        {rights.edit ? <SaveNote /> : <span className="rounded-md bg-background-glass-thick px-2 py-1 text-xs whitespace-nowrap text-foreground-secondary">Listen only</span>}
        <PeopleButton />
        {rights.export && (
          <Button variant="primary" size="xs" onClick={() => open("export")}>
            Export
          </Button>
        )}
      </div>
    </div>
  );
}
