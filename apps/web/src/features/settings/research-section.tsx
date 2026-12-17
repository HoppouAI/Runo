import { useMutation } from "@tanstack/react-query";
import { Globe, Loader2, PlugZap } from "lucide-react";
import { lyricsSearchReady, type SearxngTestResult, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { TickSlider } from "@/components/ui/tick-slider";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function ResearchSection({ settings, update }: Props) {
  const test = useMutation({
    mutationFn: (url: string) => api.post<SearxngTestResult>("/research/test", { url }),
  });

  const hasKey = settings.geminiApiKey.trim().length > 0;
  const hasUrl = settings.searxngUrl.trim().length > 0;
  const ready = lyricsSearchReady(settings);

  const runTest = () =>
    test.mutate(settings.searxngUrl, {
      onSuccess: (result) =>
        result.results === 0
          ? toast.error("SearXNG answered but found nothing, check that its engines are switched on")
          : toast.success(`SearXNG returned ${result.results} results${result.sample ? `, top lyric site ${result.sample}` : ""}`),
      onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
    });

  return (
    <SettingsSection
      title="Lyric lookup"
      body="Gemini can search your own SearXNG for a published lyric sheet while it transcribes an import, and use it to fix words it could not make out. What is actually sung always wins, so covers, live takes and edits keep their real words."
    >
      <SettingsRow title="Look up lyrics on the web" body={hasKey ? "Runs on imports and on Retranscribe. Costs one extra Gemini call per song." : "Needs a Gemini key, add it under Gemini on the left."}>
        <Switch checked={settings.lyricsSearch} disabled={!hasKey} onChange={(lyricsSearch) => update({ lyricsSearch })} label="Look up lyrics on the web" />
      </SettingsRow>
      <SettingsRow title="SearXNG address" body="Your own instance, like http://10.0.0.8:8888. Its JSON output has to be switched on.">
        <div className="flex items-center gap-2">
          <TextSetting
            ariaLabel="SearXNG address"
            maxLength={300}
            placeholder="http://127.0.0.1:8888"
            className="w-64 font-mono text-xs"
            value={settings.searxngUrl}
            onCommit={(searxngUrl) => update({ searxngUrl })}
          />
          <Button variant="tertiary" size="sm" className="gap-1.5" disabled={!hasUrl || test.isPending} onClick={runTest}>
            {test.isPending ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} strokeWidth={1.75} />}
            Test
          </Button>
        </div>
      </SettingsRow>
      <SettingsRow title="Sheets to read" body="How many lyric pages it opens per search. More views cost more time, not more Gemini calls.">
        <TickSlider
          label="Sheets to read"
          value={settings.lyricsSearchSources}
          min={1}
          max={5}
          step={1}
          ticks={5}
          thresholdLabel={(v) => String(v)}
          onChange={(lyricsSearchSources) => update({ lyricsSearchSources })}
          className="w-56"
        />
      </SettingsRow>
      <div className="flex items-center gap-2 py-3.5 text-xs text-foreground-tertiary">
        <Globe size={14} strokeWidth={1.75} className="shrink-0" />
        <span>
          {ready
            ? "On. If the first search brings back the wrong song, it reads the results, rewrites the query and tries once more."
            : "Off. It needs the toggle on, a Gemini key, and the address of a SearXNG you can reach."}
        </span>
      </div>
    </SettingsSection>
  );
}
