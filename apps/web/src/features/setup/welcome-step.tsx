import { Link } from "react-router";
import { HardDrive, MonitorSmartphone, Sparkles } from "lucide-react";
import { RunoLogoAnimated } from "@/app/logo";
import { skipSetupKey } from "./plans";

const promises = [
  { icon: <MonitorSmartphone />, title: "Check your hardware", body: "Runo looks at your graphics card and picks the fastest way to run." },
  { icon: <Sparkles />, title: "Pick your models", body: "ACE-Step, YuE2 or ACE Music Flash. Take one or all three." },
  { icon: <HardDrive />, title: "Download once", body: "The engine and models download once and resume if they get interrupted." },
];

export function WelcomeStep({ already }: { already: boolean }) {
  return (
    <>
      <div className="flex flex-col items-center gap-4 text-center">
        <RunoLogoAnimated className="block h-20 w-auto" />
        <h1 className="font-display text-4xl leading-tight font-bold tracking-tight text-foreground-primary sm:text-5xl">{already ? "Add models or change hardware" : "Make music on your own machine"}</h1>
        <p className="max-w-2xl text-sm leading-6 text-foreground-secondary">
          {already
            ? "Pick what to add. Anything already installed is skipped, and your songs and settings stay as they are."
            : "Runo writes lyrics, plans a song and renders it, all on your own computer. Setup checks your graphics card, downloads the Runo engine and the models you pick, then starts everything for you."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {promises.map((c, i) => (
          <div key={c.title} className="flex flex-col items-center gap-2 rounded-2xl border border-border-primary bg-background-glass-thin p-4 text-center">
            <span className="flex items-center justify-center gap-2 text-foreground-tertiary [&>svg]:size-4">
              {c.icon}
              <span className="text-[11px] font-medium tabular-nums">Step {i + 1}</span>
            </span>
            <span className="text-sm font-semibold text-foreground-primary">{c.title}</span>
            <span className="text-xs leading-5 text-foreground-tertiary">{c.body}</span>
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-foreground-tertiary">
        Songs render on another computer running Runo?{" "}
        <Link to="/settings/servers" onClick={() => sessionStorage.setItem(skipSetupKey, "1")} className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
          Add it in Settings
        </Link>{" "}
        instead.
      </p>
    </>
  );
}
