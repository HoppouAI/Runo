import { useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { GeminiModelId, geminiTranscribeDefaults, geminiTranscribeMax, geminiTranscribeModels, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { SettingsBlock } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function GeminiModels({ settings, update }: Props) {
  const [draft, setDraft] = useState("");
  const models = geminiTranscribeModels(settings);
  const custom = models.join() !== geminiTranscribeDefaults.join();
  const save = (geminiTranscribeModels: string[]) => update({ geminiTranscribeModels });

  const move = (from: number, to: number) => {
    const next = [...models];
    const [picked] = next.splice(from, 1);
    next.splice(to, 0, picked as string);
    save(next);
  };

  const add = () => {
    const parsed = GeminiModelId.safeParse(draft.replace(/^models\//, ""));
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? "That is not a model name");
    if (models.includes(parsed.data)) return toast.error(`${parsed.data} is already in the list`);
    save([...models, parsed.data]);
    setDraft("");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") add();
  };

  const full = models.length >= geminiTranscribeMax;
  const suggestions = geminiTranscribeDefaults.filter((m) => !models.includes(m));

  return (
    <SettingsBlock title="Transcription models" body="Tried from the top. When one is rate limited or busy, the next one takes over right away. Any model name from Google AI Studio works.">
      <ol className="flex flex-col gap-1.5">
        {models.map((model, i) => (
          <li key={model} className="flex items-center gap-3 rounded-xl bg-background-glass-thin py-1 pr-1 pl-3">
            <span className="w-4 text-xs text-foreground-tertiary tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground-primary">{model}</span>
            {i === 0 && <span className="text-[11px] text-foreground-tertiary">first choice</span>}
            <div className="flex items-center">
              <Button variant="ghost" size="icon-xs" aria-label={`Move ${model} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                <ArrowUp size={14} strokeWidth={2} />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Move ${model} down`} disabled={i === models.length - 1} onClick={() => move(i, i + 1)}>
                <ArrowDown size={14} strokeWidth={2} />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Remove ${model}`} disabled={models.length === 1} onClick={() => save(models.filter((m) => m !== model))}>
                <X size={14} strokeWidth={2} />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Add a Gemini model"
          list="gemini-model-suggestions"
          placeholder={full ? `Up to ${geminiTranscribeMax} models` : "gemini-model-name"}
          disabled={full}
          maxLength={80}
          spellCheck={false}
          className="w-64 font-mono text-xs"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
        />
        <datalist id="gemini-model-suggestions">
          {suggestions.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <Button variant="secondary" size="sm" disabled={full || !draft.trim()} onClick={add}>
          <Plus size={14} strokeWidth={2} />
          Add
        </Button>
        {custom && (
          <Button variant="tertiary" size="sm" onClick={() => save([...geminiTranscribeDefaults])}>
            Use the defaults
          </Button>
        )}
      </div>
    </SettingsBlock>
  );
}
