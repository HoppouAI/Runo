import { useEffect, useRef, useState } from "react";
import { Download, FileMusic, Layers, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SegmentedTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { player } from "./engine/player";
import { closeInput, measureDelay, openInput, useInput } from "./engine/recorder";
import { exportFormats, useExportFormat } from "./export-format";
import { exportMixdown, exportStems, sendToLibrary } from "./exports";
import { useFrame } from "./frames";
import { saveProjectFile } from "./project-file/save";
import { noteName } from "./model";
import { shortcutList } from "./use-shortcuts";
import { useStudio } from "./studio-store";
import type { StudioDialog } from "./title-bar";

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

function findPitch(data: Float32Array, rate: number) {
  let energy = 0;
  for (const x of data) energy += x * x;
  if (energy / data.length < 1e-5) return null;
  const half = data.length >> 1;
  const longest = Math.min(half, Math.floor(rate / 28));
  const scores = new Float32Array(longest + 1).fill(1);
  let running = 0;
  for (let lag = 1; lag <= longest; lag++) {
    let sum = 0;
    for (let i = 0; i < half; i++) sum += ((data[i] as number) - (data[i + lag] as number)) ** 2;
    running += sum;
    scores[lag] = (sum * lag) / Math.max(1e-9, running);
  }
  for (let lag = Math.floor(rate / 1500); lag < longest; lag++) {
    if ((scores[lag] as number) > 0.12) continue;
    while (lag + 1 < longest && (scores[lag + 1] as number) < (scores[lag] as number)) lag++;
    const [a, b, c] = [scores[lag - 1] as number, scores[lag] as number, scores[lag + 1] as number];
    const bend = a + c - 2 * b;
    return rate / (lag + (bend > 0 ? (a - c) / (2 * bend) : 0));
  }
  return null;
}

function TunerDialog({ close }: { close: () => void }) {
  const [reading, setReading] = useState<{ name: string; cents: number; hz: number } | null>(null);
  const [error, setError] = useState("");
  const analyser = useRef<AnalyserNode | null>(null);
  const data = useRef(new Float32Array(4096));
  const last = useRef(0);
  useEffect(() => {
    let gone = false;
    openInput().then(
      (input) => {
        const ctx = player.ctx;
        if (gone || !input || !ctx) return;
        const node = ctx.createAnalyser();
        node.fftSize = 4096;
        input.source.connect(node);
        analyser.current = node;
      },
      (err: unknown) => setError(err instanceof Error ? err.message : "The microphone could not be opened"),
    );
    return () => {
      gone = true;
      analyser.current?.disconnect();
      if (!useInput.getState().monitor) closeInput();
    };
  }, []);
  useFrame(() => {
    const now = performance.now();
    if (!analyser.current || now - last.current < 70) return;
    last.current = now;
    analyser.current.getFloatTimeDomainData(data.current);
    const hz = findPitch(data.current, player.ctx?.sampleRate ?? 48000);
    if (!hz) return;
    const exact = 69 + 12 * Math.log2(hz / 440);
    const near = Math.round(exact);
    setReading((old) => {
      const cents = (exact - near) * 100;
      const name = noteName(near);
      return { name, hz, cents: old?.name === name ? old.cents * 0.6 + cents * 0.4 : cents };
    });
  });
  const good = reading && Math.abs(reading.cents) < 5;
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="Tuner">
      {error ? (
        <p className="py-8 text-center text-sm text-accent-error">{error}</p>
      ) : (
        <div className="flex flex-col items-center gap-4 py-4">
          <span className={cn("font-display text-7xl font-bold tabular-nums", good ? "text-accent-success" : "text-foreground-primary")}>{reading?.name ?? "..."}</span>
          <div className="relative h-10 w-full rounded-lg bg-background-base">
            <span className="absolute inset-y-0 left-1/2 w-px bg-foreground-tertiary" />
            {reading && <span className={cn("absolute inset-y-1 w-1.5 -translate-x-1/2 rounded-full", good ? "bg-accent-success" : "bg-accent-brand")} style={{ left: `${50 + reading.cents}%` }} />}
          </div>
          <span className="font-mono text-sm text-foreground-tertiary tabular-nums">{reading ? `${reading.hz.toFixed(1)} Hz, ${reading.cents >= 0 ? "+" : ""}${reading.cents.toFixed(0)} cents` : "Play or sing a note"}</span>
        </div>
      )}
    </Dialog>
  );
}

function LatencyDialog({ close }: { close: () => void }) {
  const [state, setState] = useState<{ busy: boolean; text: string; bad: boolean }>({ busy: false, text: "", bad: false });
  const delay = useInput((s) => s.delayMs);
  const run = async () => {
    setState({ busy: true, text: "Listening for the clicks", bad: false });
    try {
      const ms = await measureDelay();
      setState({ busy: false, text: `Measured ${ms} ms. New recordings will line up with the beat.`, bad: false });
    } catch (err) {
      setState({ busy: false, text: err instanceof Error ? err.message : "The test did not work", bad: true });
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title="Recording delay test"
      description="Fixes recordings that land behind the beat. Unplug your headphones, turn the speakers up and hold the microphone near them. You will hear four clicks."
      footer={
        <>
          {delay !== 0 && (
            <Button variant="tertiary" onClick={() => useInput.getState().change({ delayMs: 0 })}>
              Clear
            </Button>
          )}
          <Button variant="primary" disabled={state.busy} onClick={() => void run()}>
            {state.busy ? "Testing" : "Start the test"}
          </Button>
        </>
      }
    >
      {state.text ? <p className={cn("text-sm", state.bad ? "text-accent-error" : "text-foreground-secondary")}>{state.text}</p> : delay !== 0 && <p className="text-sm text-foreground-secondary">Using an extra {delay} ms from the last test.</p>}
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
  if (open === "latency") return <LatencyDialog close={close} />;
  if (open === "shortcuts") return <ShortcutsDialog close={close} />;
  return null;
}
