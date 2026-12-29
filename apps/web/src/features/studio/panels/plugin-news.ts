import { useEffect, useRef } from "react";
import { toast } from "@/components/ui/toaster";
import { readPlugins, usePlugins } from "../engine/plugin-host";

const lookMs = 700;
const plural = (count: number) => `${count} plugin${count === 1 ? "" : "s"}`;

export function usePluginNews() {
  const stage = usePlugins((s) => s.stage);
  const busy = stage === "installing" || stage === "scanning";
  const before = useRef<{ plugins: Set<string>; broken: Set<string> } | null>(null);
  useEffect(() => void readPlugins().catch(() => undefined), []);
  useEffect(() => {
    if (busy) {
      const { plugins, broken } = usePlugins.getState();
      before.current ??= { plugins: new Set(plugins.map((p) => p.id)), broken: new Set(broken) };
      const timer = setInterval(() => void readPlugins().catch(() => undefined), lookMs);
      return () => clearInterval(timer);
    }
    const had = before.current;
    before.current = null;
    if (!had) return;
    const { plugins, error, broken } = usePlugins.getState();
    if (error) return void toast.error(error);
    const names = plugins.filter((p) => !had.plugins.has(p.id)).map((p) => p.name);
    const bad = broken.filter((b) => !had.broken.has(b));
    if (names.length > 0) toast.success(names.length > 3 ? `${plural(names.length)} added` : `${names.join(", ")} ${names.length === 1 ? "is" : "are"} ready`);
    if (bad.length > 0) toast.error(bad.length > 2 ? `${plural(bad.length)} could not be opened` : bad.join(". "));
    if (names.length + bad.length === 0) toast.info(plugins.length > 0 ? `Nothing new, ${plural(plugins.length)} ready` : "No VST3 plugins were found");
  }, [busy]);
}
