import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import type { Settings } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { TextSetting } from "./setting-input";
import { ResetButton } from "./reset-button";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

export function IntegrationsTab({ settings, update, pending }: Props) {
  const [showKey, setShowKey] = useState(false);
  const isSet = settings.geminiApiKey.trim().length > 0;

  const reset = () => {
    update({ geminiApiKey: "" });
    toast.success("Reset Gemini integration");
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-5">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-foreground-primary">Gemini</h2>
          <p className="text-xs text-foreground-tertiary">
            Uploaded songs get their lyrics transcribed by Gemini when a key is set, which is far more accurate than the built in engine, and recognized songs get their real title. The Enhance and Write lyrics helpers on the Create page can also use Gemini, pick that under Writing helpers on the General tab. Uses Gemini 3.5 Flash-Lite and falls back to 3.1 Flash-Lite, then 3.8 Flash, when Google is busy.
          </p>
        </header>

        <div className="flex flex-col gap-4 divide-y divide-border-primary pt-2">
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground-primary">API key</span>
                  {isSet ? (
                    <span className="inline-flex items-center rounded-full bg-accent-success/10 px-2.5 py-0.5 text-xs font-medium text-accent-success">
                      Set
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-background-glass-thick px-2.5 py-0.5 text-xs text-foreground-tertiary">
                      Not set
                    </span>
                  )}
                </div>
                <span className="text-xs text-foreground-tertiary">The key stays on this computer.</span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex items-center">
                  <TextSetting
                    ariaLabel="Gemini API key"
                    type={showKey ? "text" : "password"}
                    maxLength={200}
                    placeholder="Paste your key"
                    className="w-72 pr-9 text-left font-mono text-xs"
                    value={settings.geminiApiKey}
                    onCommit={(geminiApiKey) => update({ geminiApiKey })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? "Hide key" : "Show key"}
                    className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary"
                  >
                    {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
                  </button>
                </div>

                {isSet && (
                  <Button variant="tertiary" size="sm" onClick={() => update({ geminiApiKey: "" })}>
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-foreground-tertiary">
              <span>Used for transcribing imported songs and, if you choose it, the writing helpers.</span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-accent-brand hover:underline"
              >
                <span>Get a key</span>
                <ExternalLink size={12} strokeWidth={2} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <ResetButton
        title="Reset Gemini key?"
        description="This removes your saved Gemini API key."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
