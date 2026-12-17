import { useState } from "react";
import { ExternalLink, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import type { Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TextSetting } from "./setting-input";
import { SettingsFooter, SettingsRow, SettingsSection } from "./settings-section";
import { useRemoteModels } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function ClaudeSection({ settings, update }: Props) {
  const [showKey, setShowKey] = useState(false);
  const models = useRemoteModels("anthropic");
  const hasKey = settings.anthropicApiKey.trim().length > 0;
  const list = models.data?.models ?? [];
  const options = list.includes(settings.anthropicModel) || !settings.anthropicModel ? list : [settings.anthropicModel, ...list];

  return (
    <SettingsSection title="Claude" body="Anthropic's Claude can run the writing helpers: Enhance on the Styles box and Write lyrics. Pick it under Writing helpers above once a key is in.">
      <SettingsRow title="API key" body="The key stays on this computer.">
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <TextSetting
              ariaLabel="Claude API key"
              type={showKey ? "text" : "password"}
              maxLength={300}
              placeholder="Paste your key"
              className="w-72 pr-9 text-left font-mono text-xs"
              value={settings.anthropicApiKey}
              onCommit={(anthropicApiKey) => update({ anthropicApiKey })}
            />
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide key" : "Show key"} className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary">
              {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
            </button>
          </div>
          {hasKey && (
            <Button variant="tertiary" size="sm" onClick={() => update({ anthropicApiKey: "" })}>
              Clear
            </Button>
          )}
        </div>
      </SettingsRow>
      <SettingsRow title="Model" body="claude-opus-5-5 is the default. Load the list to pick another one.">
        {list.length > 0 ? (
          <Select ariaLabel="Claude model" value={settings.anthropicModel} onChange={(anthropicModel) => update({ anthropicModel })} options={options.map((id) => ({ value: id, label: id }))} />
        ) : (
          <TextSetting ariaLabel="Claude model" maxLength={200} placeholder="claude-opus-5-5" className="w-72" value={settings.anthropicModel} onCommit={(anthropicModel) => update({ anthropicModel })} />
        )}
      </SettingsRow>
      <div className="flex flex-wrap items-center gap-2 py-3.5">
        <Button variant="tertiary" size="sm" disabled={!hasKey || models.isFetching} onClick={() => void models.refetch()} className="gap-1.5">
          {models.isFetching ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} strokeWidth={1.75} />}
          Load model list
        </Button>
        {models.error && <span className="text-xs text-accent-error">{models.error.message}</span>}
      </div>
      <SettingsFooter>
        <span className="min-w-0 flex-1">Billed to your Anthropic account per request.</span>
        <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-brand hover:underline">
          Get a key
          <ExternalLink size={12} strokeWidth={2} />
        </a>
      </SettingsFooter>
    </SettingsSection>
  );
}
