import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { Stepper } from "./controls";
import { clickCount, testDelay, type DelayResult } from "./engine/delay-test";
import { player } from "./engine/player";
import { useInput } from "./engine/recorder";
import { MicPicker, useMic } from "./mic-picker";
import { clamp } from "./model";

const most = 1000;

function resultText({ heard, totalMs, delayMs }: DelayResult) {
  const count = heard.filter(Boolean).length;
  const rest = delayMs === 0 ? "The browser already counts all of it, so nothing has to change." : `The browser counts ${totalMs - delayMs} ms by itself, so the extra delay is now ${delayMs} ms.`;
  return `Heard ${count} of ${heard.length} clicks. Sound takes ${totalMs} ms to get out and back in. ${rest}`;
}

export function DelayDialog({ close }: { close: () => void }) {
  const mic = useMic();
  const { delayMs, change } = useInput();
  const [clicks, setClicks] = useState<number | null>(null);
  const [result, setResult] = useState<DelayResult | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const stop = useRef<AbortController | null>(null);
  const busy = clicks !== null;
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!mic.mic) stop.current?.abort();
  }, [mic.mic]);

  const set = (ms: number, text = "") => {
    change({ delayMs: clamp(Math.round(ms), -most, most) });
    setResult(null);
    setNote(text ? { text, bad: false } : null);
  };
  const run = async () => {
    const input = mic.mic ?? (await mic.open());
    if (!input) return;
    const run = (stop.current = new AbortController());
    if (player.playing) player.pause();
    setClicks(0);
    setResult(null);
    setNote(null);
    try {
      const found = await testDelay(input, setClicks, run.signal);
      setResult(found);
      setNote({ text: resultText(found), bad: false });
    } catch (err) {
      if (!run.signal.aborted) setNote({ text: err instanceof Error ? err.message : "The test did not work", bad: true });
    } finally {
      setClicks(null);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title="Recording Delay Test"
      description="For recordings that land behind the beat. It plays five clicks and times how long they take to come back through your microphone."
      className="max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Done
          </Button>
          <Button variant="aura" disabled={mic.state === "opening" || busy} onClick={() => void run()}>
            {busy ? "Testing" : result ? "Test Again" : "Run the Test"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <MicPicker mic={mic} locked={busy} />
        <div className="flex flex-col gap-3 rounded-xl bg-background-fog-thin p-4">
          <div className="flex items-center justify-center gap-3" role="img" aria-label={busy ? `Click ${clicks} of ${clickCount}` : result ? `Heard ${result.heard.filter(Boolean).length} of ${clickCount} clicks` : `${clickCount} clicks`}>
            {Array.from({ length: clickCount }, (_, i) => (
              <span key={i} className={cn("size-3.5 rounded-full transition-colors", result ? (result.heard[i] ? "bg-accent-success" : "bg-accent-error") : (clicks ?? 0) > i ? "bg-accent-brand" : "bg-background-glass-dense")} />
            ))}
          </div>
          <p role="status" className={cn("text-center text-sm", note?.bad ? "text-accent-error" : "text-foreground-secondary")}>
            {busy ? "Keep quiet, listening for the clicks" : (note?.text ?? "Unplug your headphones, turn the speakers up and hold the microphone near them. With headphones, hold one side right against the microphone.")}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Stepper label="Extra delay" className="flex-1" value={delayMs} min={-most} max={most} step={1} format={(v) => `${Math.round(v)} ms`} onChange={(v) => !busy && set(v)} />
          <Button variant="standard" size="xs" shape="rounded" disabled={delayMs === 0 || busy} onClick={() => set(0, "Cleared. Recordings use only what the browser reports now.")}>
            Clear
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-foreground-tertiary">New recordings get moved earlier by this much. If they still land late, raise it a little. It's saved in this browser, so run the test again when you switch your microphone or speakers.</p>
      </div>
    </Dialog>
  );
}
