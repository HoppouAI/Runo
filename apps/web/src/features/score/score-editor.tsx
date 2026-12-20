import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Download, FileMusic, Music, ZoomIn, ZoomOut } from "lucide-react";
import { checkAbc } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { AbcSheet } from "./abc-sheet";
import { downloadAbc, downloadMidi } from "./score-files";
import { sheetAbc, sheetFacts } from "./sheet-abc";
import { hasChords } from "./use-score";

const zoomKey = "runo.sheetZoom";
const zoomSteps = [0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5];

function savedZoom() {
  const v = Number(localStorage.getItem(zoomKey));
  return zoomSteps.includes(v) ? v : 1;
}

const keyName = (key: string) => key.replace(/b(?=\s|m|$)/, "♭").replace(/#/, "♯").replace(/\s*(m|min|minor)$/i, " minor").replace(/\s*(maj|major)$/i, " major");

function factsLine(abc: string) {
  const f = sheetFacts(abc);
  return [f.meter, f.key ? (/minor|major/.test(keyName(f.key)) ? keyName(f.key) : `${keyName(f.key)} major`) : ""].filter(Boolean).join("  ·  ");
}

export type ScoreView = "sheet" | "text";

type Props = {
  abc: string;
  onChange?: (abc: string) => void;
  title: string;
  view?: ScoreView;
  onViewChange?: (view: ScoreView) => void;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  extraDownloads?: { label: string; onClick: () => void }[];
  sheetTitle?: string;
  singer?: string;
};

const views: { value: ScoreView; label: string }[] = [
  { value: "sheet", label: "Sheet" },
  { value: "text", label: "ABC" },
];

export function ScoreSummary({ abc, lead, className }: { abc: string; lead?: string; className?: string }) {
  const check = useMemo(() => checkAbc(sheetAbc(abc)), [abc]);
  const bits = [...(lead ? [lead] : []), `${check.measures} bars`, `${check.sections.length} ${check.sections.length === 1 ? "section" : "sections"}`, hasChords(abc) ? "melody and chords" : "melody only"];
  return (
    <span title={bits.join(" · ")} className={cn("block truncate text-xs text-foreground-tertiary", className)}>
      {bits.join(" · ")}
    </span>
  );
}

export function ScoreEditor({ abc, onChange, title, view: controlled, onViewChange, actions, className, bodyClassName, extraDownloads = [], sheetTitle, singer = "YuE2" }: Props) {
  const [own, setOwn] = useState<ScoreView>("sheet");
  const view = controlled ?? own;
  const setView = onViewChange ?? setOwn;
  const shown = useDeferredValue(abc);
  const check = useMemo(() => checkAbc(view === "sheet" ? sheetAbc(shown) : shown), [shown, view]);
  const [openIssues, setOpenIssues] = useState(false);
  const [zoom, setZoomState] = useState(savedZoom);
  const setZoom = (step: number) => {
    const next = zoomSteps[Math.max(0, Math.min(zoomSteps.length - 1, zoomSteps.indexOf(zoom) + step))] ?? 1;
    setZoomState(next);
    localStorage.setItem(zoomKey, String(next));
  };

  const midi = () => void downloadMidi(title, abc).catch((err: Error) => toast.error(err.message));
  const items = [
    { label: "Score (.abc)", icon: <FileMusic />, onClick: () => downloadAbc(title, abc) },
    { label: "MIDI from the score", icon: <Music />, onClick: midi },
    ...extraDownloads.map((d) => ({ label: d.label, icon: <Music />, onClick: d.onClick })),
  ];

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-col gap-2", className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <SegmentedTabs ariaLabel="Score view" value={view} onChange={setView} tabs={views} className="w-40 shrink-0" />
        <div className="min-w-0 flex-1">
          <ScoreSummary abc={shown} />
        </div>
        {check.issues.length > 0 && (
          <Button variant="tertiary" size="xs" onClick={() => setOpenIssues((v) => !v)} aria-expanded={openIssues} className="text-accent-warning">
            <AlertTriangle size={14} strokeWidth={1.75} />
            {check.issues.length} {check.issues.length === 1 ? "problem" : "problems"}
          </Button>
        )}
        {view === "sheet" && (
          <div className="flex items-center rounded-lg bg-background-glass-thin">
            <Button variant="tertiary" size="icon-xs" aria-label="Zoom out" onClick={() => setZoom(-1)} disabled={zoom === zoomSteps[0]}>
              <ZoomOut size={14} strokeWidth={1.75} />
            </Button>
            <button type="button" onClick={() => setZoom(zoomSteps.indexOf(1) - zoomSteps.indexOf(zoom))} aria-label="Reset the zoom" className="w-10 text-center text-xs tabular-nums text-foreground-secondary hover:text-foreground-primary">
              {Math.round(zoom * 100)}%
            </button>
            <Button variant="tertiary" size="icon-xs" aria-label="Zoom in" onClick={() => setZoom(1)} disabled={zoom === zoomSteps.at(-1)}>
              <ZoomIn size={14} strokeWidth={1.75} />
            </Button>
          </div>
        )}
        {actions}
        <Menu
          trigger={
            <Button variant="tertiary" size="icon-sm" aria-label="Download the score">
              <Download size={16} strokeWidth={1.75} />
            </Button>
          }
          items={items}
        />
      </div>
      {openIssues && check.issues.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-xl bg-accent-warning/10 px-3 py-2 text-xs text-foreground-secondary">
          {check.issues.map((issue, i) => (
            <li key={i} className="wrap-anywhere">
              <span className="font-mono text-foreground-tertiary">line {issue.line}</span> {issue.message}
            </li>
          ))}
          <li className="pt-1 text-foreground-tertiary">{singer} can still try to sing it, but bars that do not add up often come out rushed or dropped.</li>
        </ul>
      )}
      <div className={cn("min-h-0 overflow-auto rounded-xl bg-background-glass-thin", bodyClassName)}>
        {view === "sheet" ? (
          <div className="@container p-2 @2xl:p-4">
            <AbcSheet abc={shown} zoom={zoom} title={sheetTitle} subtitle={factsLine(shown)} className="mx-auto max-w-5xl" />
          </div>
        ) : (
          <textarea
            value={abc}
            onChange={(e) => onChange?.(e.target.value)}
            readOnly={!onChange}
            spellCheck={false}
            aria-label="ABC score"
            className="block h-full min-h-60 w-full resize-none bg-transparent p-3 font-mono text-xs leading-5 whitespace-pre text-foreground-primary outline-none"
          />
        )}
      </div>
    </div>
  );
}
