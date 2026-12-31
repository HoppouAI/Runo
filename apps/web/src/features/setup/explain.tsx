import { stemPackInfo, stemPacks, type ModelEngine, type StemPack } from "@runo/shared";
import { Check, HelpCircle } from "lucide-react";
import { SettingsSection } from "@/features/settings/settings-section";
import { glossary } from "./plans";
import { Choice, gb, Recommended } from "./setup-parts";

export function CardAdvice({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border-primary bg-background-glass-thin p-4">
      <span className="text-sm font-semibold text-foreground-primary">{title}</span>
      <ul className="flex flex-col gap-1.5">
        {lines.map((l) => (
          <li key={l} className="flex gap-2 text-xs leading-5 text-foreground-secondary">
            <Check size={14} className="mt-0.5 shrink-0 text-accent-success" />
            {l}
          </li>
        ))}
      </ul>
      <span className="text-[11px] text-foreground-tertiary">The next step is already set up for this, you only have to change things if you want to.</span>
    </div>
  );
}

export function Glossary() {
  return (
    <details className="group max-w-2xl rounded-xl border border-border-primary bg-background-glass-thin px-3.5 py-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-foreground-secondary hover:text-foreground-primary">
        <HelpCircle size={14} className="shrink-0" />
        What do these words mean?
      </summary>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {glossary.map((g) => (
          <div key={g.term} className="flex flex-col gap-0.5">
            <dt className="text-xs font-semibold text-foreground-primary">{g.term}</dt>
            <dd className="text-xs leading-5 text-foreground-tertiary">{g.body}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function FlashRenderChoice({ on, advised, haveYue2, onChange }: { on: boolean; advised: boolean; haveYue2: boolean; onChange: (on: boolean) => void }) {
  return (
    <SettingsSection plain title="How Flash songs turn into sound" body="Flash writes the song either way, this only picks what renders it. You can switch any time in Settings, under ACE Music Flash then Rendering.">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Choice
          selected={on}
          onClick={() => onChange(true)}
          title="YuE2's renderer"
          body={`${advised ? "Fits next to Flash's composer on your card, so songs start playing within seconds while Flash writes. " : "Same song note for note with YuE2's sound, and it streams while Flash writes. "}${haveYue2 ? "Uses the YuE2 model you already picked." : "Needs the YuE2 model, picked below."}`}
          tag={advised ? <Recommended /> : undefined}
        />
        <Choice
          selected={!on}
          onClick={() => onChange(false)}
          title="Flash's own renderer"
          body={`${advised ? "Does not fit next to the composer on your card, so each song only starts playing once it is fully written." : "Streams while Flash writes on your card."} Extend, Replace Section and Start From Recording always use it.`}
          tag={advised ? undefined : <Recommended />}
        />
      </div>
    </SettingsSection>
  );
}

export function StemChoice({ picked, sizes, onChange }: { picked: StemPack[]; sizes?: Record<StemPack, number>; onChange: (picked: StemPack[]) => void }) {
  return (
    <SettingsSection plain title="Stem splitting" body="Pulls songs apart into vocals, drums, bass and the rest, for Extract Stems and Studio. It works with whichever models you picked above. Take one or more, or untick them all to skip it. Each one comes with the small models that remove reverb and echo.">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {stemPacks.map((p) => (
          <Choice key={p} selected={picked.includes(p)} onClick={() => onChange(stemPacks.filter((x) => (x === p ? !picked.includes(p) : picked.includes(x))))} title={stemPackInfo[p].label} body={stemPackInfo[p].body} tag={p === "small" ? <Recommended /> : undefined}>
            <span className="mt-auto text-[11px] tabular-nums text-foreground-tertiary">{gb(sizes?.[p] ?? 0)}</span>
          </Choice>
        ))}
      </div>
    </SettingsSection>
  );
}

type SummaryProps = { engines: ModelEngine[]; primary: ModelEngine; stems: StemPack[]; yue2Render: boolean; preload: ModelEngine[]; totalGb: number; labels: Record<ModelEngine, string> };

export function SetupSummary({ engines, primary, stems, yue2Render, preload, totalGb, labels }: SummaryProps) {
  const rows: [string, string][] = [
    ["Models", [...engines.map((e) => labels[e]), ...(yue2Render && !engines.includes("yue2") ? ["YuE2, for rendering Flash songs"] : [])].join(", ")],
    ["Opens on Create", labels[primary]],
    ...(engines.includes("flash") ? ([["Flash songs render with", yue2Render ? "YuE2, they stream while Flash writes" : "Flash's own renderer"]] as [string, string][]) : []),
    ["Stem splitting", stems.length ? stems.map((p) => stemPackInfo[p].label).join(", ") : "Skipped"],
    ["Loads at startup", preload.length ? preload.map((e) => labels[e]).join(", ") : "Nothing, each model loads the first time you use it"],
    ["Download", totalGb < 0.1 ? "Everything is already installed" : `About ${totalGb.toFixed(1)} GB, only once`],
  ];
  return (
    <SettingsSection plain title="Your setup" body="What you get with these picks. Everything here can be changed later in Settings or by running setup again.">
      <div className="flex flex-col divide-y divide-border-primary rounded-2xl border border-border-primary bg-background-glass-thin px-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-6 py-2.5">
            <span className="shrink-0 text-xs text-foreground-tertiary">{label}</span>
            <span className="min-w-0 text-right text-sm text-foreground-primary">{value}</span>
          </div>
        ))}
      </div>
    </SettingsSection>
  );
}
