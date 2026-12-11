import { useRef, useState } from "react";
import { Loader2, PenLine, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useCreateStore } from "@/features/create/create-store";
import { ResizableCard } from "@/features/create/resizable-card";
import { useModelEngine, useSettings } from "@/features/setup/use-setup";
import { ScoreEditor, type ScoreView } from "./score-editor";
import { readAbcFile } from "./score-files";
import { hasChords, usePlanScore, useTaskRunner } from "./use-score";

export function ScoreCard() {
  const abc = useCreateStore((s) => s.yue2Abc);
  const set = useCreateStore((s) => s.set);
  const styles = useCreateStore((s) => s.styles);
  const lyrics = useCreateStore((s) => s.lyrics);
  const instrumental = useCreateStore((s) => s.instrumental);
  const title = useCreateStore((s) => s.title);
  const cot = useCreateStore((s) => s.yue2Cot);
  const settings = useSettings();
  const flash = useModelEngine() === "flash";
  const plan = usePlanScore();
  const file = useRef<HTMLInputElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [view, setView] = useState<ScoreView>(abc ? "sheet" : "text");
  const runner = useTaskRunner((task) => {
    if (task.state === "done" && task.abc) {
      set({ yue2Abc: task.abc });
      setView("sheet");
      toast.success("Score written, edit it or hit Create to sing it");
    } else if (task.state === "failed") toast.error(task.error || "YuE2 could not write the score");
  });
  const busy = runner.running || plan.isPending;
  const planning = cot ?? settings.data?.yue2.cot ?? "full";

  const write = () => {
    if (!styles.trim()) return toast.error("Add a style description first, YuE2 writes the score for it");
    if (!instrumental && !lyrics.trim()) return toast.error("Write or paste lyrics first, YuE2 shapes the melody around them");
    plan.mutate({ style: styles, lyrics, instrumental, cot: planning === "melody" ? "melody" : "full" }, { onSuccess: runner.follow, onError: (err) => toast.error(err.message) });
  };

  const upload = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      set({ yue2Abc: await readAbcFile(picked) });
      setView("sheet");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read that file");
    }
  };

  const actions = (
    <>
      {!flash && (
        <Button variant="standard" size="sm" onClick={write} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <PenLine size={14} strokeWidth={1.75} />}
          {abc ? "Write again" : "Write score"}
        </Button>
      )}
      <Button variant="tertiary" size="icon-sm" aria-label="Open an ABC file" onClick={() => file.current?.click()} disabled={busy}>
        <Upload size={16} strokeWidth={1.75} />
      </Button>
      {abc && (
        <Button variant="tertiary" size="icon-sm" aria-label="Remove the score" onClick={() => set({ yue2Abc: "" })} disabled={busy}>
          <Trash2 size={16} strokeWidth={1.75} />
        </Button>
      )}
      <input ref={file} type="file" accept=".abc,text/plain,text/vnd.abc" className="hidden" onChange={(e) => void upload(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
    </>
  );

  return (
    <ResizableCard title="Score" actions={actions} collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)}>
      <div className="flex flex-col gap-3 px-4 pb-4">
        {busy && (
          <div className="flex items-center gap-2 rounded-xl bg-background-glass-thin px-3 py-2 text-xs text-foreground-secondary">
            <Loader2 size={14} className="animate-spin" />
            <span className="min-w-0 flex-1 truncate">{runner.task?.detail || "Waiting for the engine"}</span>
            {runner.running && (
              <Button variant="tertiary" size="icon-xs" aria-label="Stop writing the score" onClick={runner.cancel}>
                <X size={14} strokeWidth={1.75} />
              </Button>
            )}
          </div>
        )}
        {abc ? (
          <>
            <ScoreEditor abc={abc} onChange={(next) => set({ yue2Abc: next })} title={`${title.trim() || (flash ? "Flash" : "YuE2")} score`} view={view} onViewChange={setView} bodyClassName="max-h-[28rem]" />
            <p className="text-xs text-foreground-tertiary">
              {flash
                ? "Flash plays this score instead of writing its own, its tempo, key and time signature go into the plan."
                : `Create sings this score ${hasChords(abc) ? "with its chords" : "as a melody, YuE2 picks the chords"}. Planning under More Options is skipped while a score is attached.`}
            </p>
          </>
        ) : (
          <>
            <p className="text-xs text-foreground-tertiary">{flash ? "Flash writes its own lead sheet before the music. Paste or open an ABC score here to have it play yours instead." : "YuE2 writes a lead sheet before it sings. Write it now to read and change the melody and chords first, or paste or open an ABC score of your own."}</p>
            <textarea
              value=""
              onChange={(e) => {
                set({ yue2Abc: e.target.value });
                setView("text");
              }}
              spellCheck={false}
              aria-label="Paste an ABC score"
              placeholder={"Paste an ABC score here\nX:1\nM:4/4\nL:1/16\nK:C"}
              className="h-24 w-full resize-none rounded-xl bg-background-glass-thin p-3 font-mono text-xs leading-5 text-foreground-primary outline-none placeholder:text-background-fog-dense"
            />
          </>
        )}
      </div>
    </ResizableCard>
  );
}
