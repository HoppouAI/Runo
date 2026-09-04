import { useEffect, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { onServerEvent } from "@/lib/use-server-events";

export function EngineLog() {
  const [lines, setLines] = useState<string[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const userScrolledUp = useRef(false);

  useEffect(() => {
    let active = true;
    void api
      .get<{ lines: string[] }>("/engine/logs")
      .then((res) => {
        if (active && res?.lines) setLines(res.lines.slice(-500));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsub = onServerEvent((event) => {
      if (event.type === "log" && event.line) {
        setLines((prev) => [...prev.slice(-499), event.line]);
      }
    });
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!userScrolledUp.current && boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight;
    }
  }, [lines]);

  const onScroll = () => {
    const el = boxRef.current;
    if (!el) return;
    const atBottom = Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) < 24;
    userScrolledUp.current = !atBottom;
  };

  const copy = () => {
    if (lines.length === 0) return;
    void navigator.clipboard.writeText(lines.join("\n")).then(() => toast.success("Log copied"));
  };

  const clear = () => setLines([]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-foreground-primary">Engine log</h2>
          <span className="font-mono text-xs text-foreground-tertiary">data/logs/engine.log</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="tertiary" size="sm" onClick={copy} disabled={lines.length === 0} className="gap-1.5 h-8 text-xs">
            <Copy size={13} strokeWidth={1.75} />
            Copy
          </Button>
          <Button variant="tertiary" size="sm" onClick={clear} disabled={lines.length === 0} className="gap-1.5 h-8 text-xs">
            <Trash2 size={13} strokeWidth={1.75} />
            Clear
          </Button>
        </div>
      </div>

      <div
        ref={boxRef}
        onScroll={onScroll}
        className="h-72 overflow-auto rounded-xl border border-border-primary bg-background-primary p-3 font-mono text-xs select-text"
      >
        {lines.length === 0 ? (
          <div className="flex h-full items-center justify-center text-foreground-inactive">No log lines recorded yet.</div>
        ) : (
          lines.map((line, i) => {
            const isError = /error|failed|exception/i.test(line);
            return (
              <div
                key={i}
                className={cn("whitespace-pre-wrap break-all leading-relaxed", isError ? "text-accent-error" : "text-foreground-secondary")}
              >
                {line}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
