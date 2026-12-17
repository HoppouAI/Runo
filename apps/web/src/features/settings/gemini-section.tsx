import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import type { Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { GeminiModels } from "./gemini-models";
import { TextSetting } from "./setting-input";
import { SettingsFooter, SettingsRow, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function GeminiSection({ settings, update }: Props) {
  const [showKey, setShowKey] = useState(false);
  const hasKey = settings.geminiApiKey.trim().length > 0;

  return (
    <SettingsSection title="Gemini" body="Transcribes imported songs far better than the built in engine and can run the writing helpers too. Needs a free key from Google AI Studio.">
      <SettingsRow title="API key" body="The key stays on this computer.">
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
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide key" : "Show key"} className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary">
              {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
            </button>
          </div>
          {hasKey && (
            <Button variant="tertiary" size="sm" onClick={() => update({ geminiApiKey: "" })}>
              Clear
            </Button>
          )}
        </div>
      </SettingsRow>
      <GeminiModels settings={settings} update={update} />
      <SettingsFooter>
        <span className="min-w-0 flex-1">Recognized songs get their real title when Gemini transcribes them.</span>
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-brand hover:underline">
          Get a key
          <ExternalLink size={12} strokeWidth={2} />
        </a>
      </SettingsFooter>
    </SettingsSection>
  );
}
