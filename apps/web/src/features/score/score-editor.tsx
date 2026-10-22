import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Download, FileMusic, Music } from "lucide-react";
import { checkAbc } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { AbcSheet } from "./abc-sheet";
import { downloadAbc, downloadMidi } from "./score-files";
import { hasChords } from "./use-score";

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
};

const views: { value: ScoreView; label: string }[] = [
  { value: "sheet", label: "Sheet" },
  { value: "text", label: "ABC" },
];

export function ScoreSummary({ abc }: { abc: string }) {
  const check = useMemo(() => checkAbc(abc), [abc]);
  const bits = [`${check.measures} bars`, `${check.sections.length} ${check.sections.length === 1 ? "section" : "sections"}`, hasChords(abc) ? "melody and chords" : "melody only"];
  return <span className="block truncate text-xs text-foreground-tertiary">{bits.join(" · ")}</span>;
}

export function ScoreEditor({ abc, onChange, title, view: controlled, onViewChange, actions, className, bodyClassName, extraDownloads = [] }: Props) {
  const [own, setOwn] = useState<ScoreView>("sheet");
  const view = controlled ?? own;
  const setView = onViewChange ?? setOwn;
  const shown = useDeferredValue(abc);
  const check = useMemo(() => checkAbc(shown), [shown]);
  const [openIssues, setOpenIssues] = useState(false);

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
          <li className="pt-1 text-foreground-tertiary">YuE2 can still try to sing it, but bars that do not add up often come out rushed or dropped.</li>
        </ul>
      )}
      <div className={cn("min-h-0 overflow-auto rounded-xl bg-background-glass-thin", bodyClassName)}>
        {view === "sheet" ? (
          <AbcSheet abc={shown} className="p-3" />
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
