import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import type { ModelEngine, SetupState } from "@runo/shared";
import { AlertTriangle, ArrowRight, BookOpen, Check, Loader2, Settings2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { SettingsNote } from "@/features/settings/settings-section";
import { useLocations } from "@/features/settings/use-storage";
import { prefillFirstSong } from "./first-song";
import { engineCards } from "./plans";

type Props = { finished: Pick<SetupState, "ready" | "engineInstalled"> | undefined; engines: ModelEngine[]; primary: ModelEngine; runsOn: string; nothingNew: boolean; versions: Partial<Record<ModelEngine, string>> };

function Status({ state }: { state: "checking" | "ready" | "missing" }) {
  if (state === "checking")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-foreground-tertiary">
        <Loader2 size={12} className="animate-spin" />
        Checking
      </span>
    );
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium", state === "ready" ? "bg-accent-success/15 text-accent-success" : "bg-accent-warning/15 text-accent-warning")}>
      {state === "ready" ? <Check size={12} strokeWidth={2.5} /> : <AlertTriangle size={12} />}
      {state === "ready" ? "Ready" : "Not complete"}
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <span className="shrink-0 text-xs text-foreground-tertiary">{label}</span>
      <span className="min-w-0 truncate text-right text-sm text-foreground-primary">{children}</span>
    </div>
  );
}

export function ReadyStep({ finished, engines, primary, runsOn, nothingNew, versions }: Props) {
  const navigate = useNavigate();
  const locations = useLocations().data;
  const folder = (key: "models" | "songs") => locations?.find((l) => l.key === key)?.path ?? "";
  const ordered = engineCards.filter((c) => engines.includes(c.id));
  const missing = ordered.filter((c) => finished && !finished.ready[c.id]);

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center gap-5">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-accent-success/15 text-accent-success">
          <Check size={30} strokeWidth={2.5} />
        </span>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground-primary">You are all set</h1>
          <p className="max-w-2xl text-sm leading-6 text-foreground-secondary">
            {nothingNew ? "Nothing new to download, everything you picked was already here and your choices are saved." : "Everything is downloaded."} The engine loads a model the first time you use it, so your first song takes a little longer.
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-foreground-primary">Your models</h2>
        <div className={cn("grid grid-cols-1 gap-3", ordered.length > 1 && "md:grid-cols-2", ordered.length > 2 && "lg:grid-cols-3")}>
          {ordered.map((c) => (
            <div key={c.id} className={cn("flex flex-col gap-3 rounded-2xl border p-4", c.id === primary ? "border-foreground-primary/60 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin")}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold tracking-tight text-foreground-primary">{c.label}</span>
                    <span className="rounded-md bg-background-glass-thick px-1.5 py-0.5 font-mono text-[11px] text-foreground-secondary">{versions[c.id] ?? c.version}</span>
                  </span>
                  {c.id === primary && <span className="text-[11px] font-medium text-foreground-secondary">Default on Create</span>}
                </div>
                <Status state={!finished ? "checking" : finished.ready[c.id] ? "ready" : "missing"} />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                {c.features.map((f) => (
                  <span key={f.label} className="inline-flex items-center gap-1 text-[11px] text-foreground-tertiary">
                    <f.icon size={12} strokeWidth={1.75} className="shrink-0" />
                    {f.label}
                  </span>
                ))}
              </div>
              <Link to={`/settings/${c.id}`} className="mt-auto inline-flex items-center gap-1 self-start text-xs text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
                {c.label} settings
                <ArrowRight size={12} />
              </Link>
            </div>
          ))}
        </div>
        {missing.length > 0 && <SettingsNote tone="warning">{missing.map((c) => c.label).join(" and ")} {missing.length === 1 ? "is" : "are"} missing some files. Open its settings page to download what is left, or run setup again.</SettingsNote>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-foreground-primary">This computer</h2>
        <div className="flex flex-col divide-y divide-border-primary rounded-2xl border border-border-primary bg-background-glass-thin px-4">
          <Row label="Runo engine">{!finished ? "Checking" : finished.engineInstalled ? "Installed" : <span className="text-accent-warning">Missing, the Engine page in Settings has the log and a start button</span>}</Row>
          <Row label="Runs on">{runsOn}</Row>
          {folder("models") && (
            <Row label="Models">
              <span className="font-mono text-xs" title={folder("models")}>
                {folder("models")}
              </span>
            </Row>
          )}
          {folder("songs") && (
            <Row label="Songs">
              <span className="font-mono text-xs" title={folder("songs")}>
                {folder("songs")}
              </span>
            </Row>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="aura"
          size="lg"
          onClick={() => {
            prefillFirstSong();
            void navigate("/create");
          }}
          className="gap-2"
        >
          <Sparkles size={16} />
          Make your first song
        </Button>
        <Button variant="standard" size="lg" onClick={() => void navigate("/guide")} className="gap-2">
          <BookOpen size={16} />
          Read the guide
        </Button>
        <Button variant="tertiary" size="lg" onClick={() => void navigate("/settings")} className="gap-2">
          <Settings2 size={16} />
          Settings
        </Button>
      </div>
    </div>
  );
}
