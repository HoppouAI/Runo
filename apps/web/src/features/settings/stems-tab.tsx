import type { FissionSize, Separator } from "@runo/shared";
import { useStemModels } from "@/features/stems/split-picker";
import { CardGrid, ModelCard } from "./model-card";
import { ResetButton } from "./reset-button";
import { SettingsNote, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

type Pick = { separator: Separator; size: FissionSize };

export function StemsTab({ settings, update, pending }: TabProps) {
  const { stems } = settings;
  const { ready, fission, supported, loading } = useStemModels();
  const set = (patch: Partial<typeof stems>) => update({ stems: { ...stems, ...patch } });
  const byFission = stems.separator === "fission";

  const cards: { title: string; blurb: string; meta: string; installed: boolean; pick: Pick }[] = [
    { title: "Stem Fission Small", blurb: "Meta's model for vocals, drums, bass and other. Quick enough to listen while it splits.", meta: "0.9 GB", installed: !!fission?.small, pick: { separator: "fission", size: "small" } },
    { title: "Stem Fission Large", blurb: "The same four stems, cleaner. Takes about 10 times longer than Small.", meta: "2.1 GB", installed: !!fission?.large, pick: { separator: "fission", size: "large" } },
    { title: "UVR models", blurb: "Knows the most parts: lead and backing vocals, guitar and piano on top of the usual four.", meta: "0.9 GB", installed: ready, pick: { separator: "uvr", size: stems.size } },
  ];

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      <SettingsSection plain title="Stem model" body="What Extract Stems and Studio start with. You can still switch between Stem Fission and the UVR models in the dialog. When the picked one is missing, Runo uses one you have.">
        <CardGrid>
          {cards.map((c) => (
            <ModelCard key={c.title} title={c.title} blurb={c.blurb} meta={c.meta} installed={c.installed} selected={stems.separator === c.pick.separator && (c.pick.separator === "uvr" || stems.size === c.pick.size)} onClick={() => set(c.pick)} />
          ))}
        </CardGrid>
        {!loading && !supported && <SettingsNote tone="warning">Your engine is too old for Stem Fission. Run Setup again to update it, until then stems use the UVR models.</SettingsNote>}
      </SettingsSection>

      <SettingsSection title="Speed and streaming" body="In Studio the stems always play while they are still being split.">
        <ToggleRow
          title="Fast splitting"
          body={byFission ? "Stem Fission goes over the song with less overlap, which takes a bit more than half the time. Most stems sound the same, the other stem and quiet endings can come out a little worse." : "Only works with Stem Fission."}
          label="Fast splitting"
          checked={stems.fast && byFission}
          disabled={!byFission}
          onChange={(fast) => set({ fast })}
        />
        <ToggleRow title="Stream stems on Create" body="Lets you play stems from Extract Stems on Create and in the Library before the split is done, like songs that are still rendering." label="Stream stems on Create" checked={stems.stream} onChange={(stream) => set({ stream })} />
      </SettingsSection>

      <ResetButton inline title="Reset stem splitting?" description="This goes back to Stem Fission Small with Fast splitting and streaming on Create off." onReset={() => set({ separator: "fission", size: "small", fast: false, stream: false })} disabled={pending} />
    </div>
  );
}
