import { useEffect, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { onServerEvent } from "@/lib/use-server-events";
import { SettingsSection } from "./settings-section";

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
    <SettingsSection
      plain
      title="Engine log"
      body={<span className="font-mono">data/logs/engine.log</span>}
      action={
        <>
          <Button variant="tertiary" size="sm" onClick={copy} disabled={lines.length === 0} className="h-8 gap-1.5 text-xs">
            <Copy size={13} strokeWidth={1.75} />
            Copy
          </Button>
          <Button variant="tertiary" size="sm" onClick={clear} disabled={lines.length === 0} className="h-8 gap-1.5 text-xs">
            <Trash2 size={13} strokeWidth={1.75} />
            Clear
          </Button>
        </>
      }
    >

      <div
        ref={boxRef}
        onScroll={onScroll}
        className="h-72 overflow-auto rounded-2xl border border-border-primary bg-background-primary p-4 font-mono text-xs select-text"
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
    </SettingsSection>
  );
}
