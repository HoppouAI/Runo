import { useState } from "react";
import { Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import type { Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";
import { useRemoteModels } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

const presets = [
  { label: "OpenAI", url: "https://api.openai.com/v1" },
  { label: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { label: "OpenRouter", url: "https://openrouter.ai/api/v1" },
  { label: "LM Studio", url: "http://127.0.0.1:1234/v1" },
];

export function AgentSection({ settings, update }: Props) {
  const [showKey, setShowKey] = useState(false);
  const models = useRemoteModels("agent");
  const list = models.data?.models ?? [];

  return (
    <SettingsSection
      title="Score agent"
      body="Rewrites a YuE2 song's score, style and lyrics from what you ask for on the Revise page. Any server that speaks the OpenAI API works. Big models that think before answering write much cleaner scores than small ones."
    >
      <SettingsRow title="Server address" body="The base address, it ends in /v1 for most servers. Save it, then load the model list.">
        <div className="flex flex-col items-end gap-2">
          <TextSetting
            ariaLabel="Score agent server address"
            maxLength={300}
            placeholder="https://api.openai.com/v1"
            className="w-72 font-mono text-xs"
            value={settings.agentEndpoint}
            onCommit={(agentEndpoint) => update({ agentEndpoint })}
          />
          <div className="flex flex-wrap justify-end gap-1">
            {presets.map((p) => (
              <Button key={p.label} variant="tertiary" size="xs" onClick={() => update({ agentEndpoint: p.url })} className="text-foreground-tertiary hover:text-foreground-primary">
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </SettingsRow>
      <SettingsRow title="API key" body="Whatever key that server wants. Stays on this computer.">
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <TextSetting
              ariaLabel="Score agent API key"
              type={showKey ? "text" : "password"}
              maxLength={200}
              placeholder="Paste your key"
              className="w-72 pr-9 text-left font-mono text-xs"
              value={settings.agentApiKey}
              onCommit={(agentApiKey) => update({ agentApiKey })}
            />
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide key" : "Show key"} className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary">
              {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
            </button>
          </div>
          {settings.agentApiKey && (
            <Button variant="tertiary" size="sm" onClick={() => update({ agentApiKey: "" })}>
              Clear
            </Button>
          )}
        </div>
      </SettingsRow>
      <SettingsRow title="Model" body="The name the server knows the model by.">
        {list.length > 0 ? (
          <Select ariaLabel="Score agent model" value={settings.agentModel} onChange={(agentModel) => update({ agentModel })} options={list.map((m) => ({ value: m, label: m }))} />
        ) : (
          <TextSetting ariaLabel="Score agent model" maxLength={200} placeholder="gpt-5.4" className="w-72" value={settings.agentModel} onCommit={(agentModel) => update({ agentModel })} />
        )}
      </SettingsRow>
      <div className="flex flex-wrap items-center gap-2 py-3.5">
        <Button variant="tertiary" size="sm" disabled={models.isFetching || !settings.agentEndpoint} onClick={() => void models.refetch()} className="gap-1.5">
          {models.isFetching ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} strokeWidth={1.75} />}
          Load model list
        </Button>
        {models.error ? (
          <span className="text-xs text-accent-error">{models.error.message}</span>
        ) : models.data && list.length === 0 ? (
          <span className="text-xs text-foreground-tertiary">The server listed no models, type the name instead.</span>
        ) : null}
      </div>
    </SettingsSection>
  );
}
