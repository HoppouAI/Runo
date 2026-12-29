import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { rvcPretrained, rvcPretrainedFile, type VoicePretrained } from "@runo/shared";
import { CardGrid, ModelCard } from "./model-card";
import { SettingsNote, SettingsSection } from "./settings-section";
import { fileGb, useFileDownload } from "./use-file-download";

const kilo = (rate: number) => `${rate / 1000}k`;

export function PretrainedSection({ installed }: { installed: VoicePretrained[] }) {
  const { card } = useFileDownload();
  const client = useQueryClient();
  const known = rvcPretrained.map((p) => {
    const have = installed.find((x) => x.key === p.key)?.rates ?? [];
    const left = p.rates.filter((r) => !have.includes(r));
    const files = (left.length ? left : p.rates).map((r) => ({ path: rvcPretrainedFile(p.key, r), label: `${p.name} ${kilo(r)}` }));
    return { ...p, have, left, files, ...card(p.name, files) };
  });
  const own = installed.filter((p) => !rvcPretrained.some((x) => x.key === p.key));
  const loading = known.filter((p) => p.download).map((p) => p.download?.id).join();
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ["voice-trainer"] });
    void client.invalidateQueries({ queryKey: ["voice-training"] });
  }, [client, loading]);
  return (
    <SettingsSection plain title="Pretrained models for RVC" body="What a new RVC voice starts from. People can pick any of the installed ones when they train, and never see the others.">
      <CardGrid>
        {known.map((p) => (
          <ModelCard key={p.key} title={p.name} blurb={`${p.body}. ${p.rates.map(kilo).join(", ")}.${p.note ? ` ${p.note}.` : ""}`} meta={fileGb(p.files.map((f) => f.path))} selected={false} installed={!p.left.length} otherInstalled={p.have.map(kilo)} download={p.download} onDownload={p.onDownload} />
        ))}
        {own.map((p) => (
          <ModelCard key={p.key} title={p.name} blurb={`Added by you. ${p.rates.map(kilo).join(", ")}.`} meta="" selected={false} installed />
        ))}
      </CardGrid>
      <SettingsNote>To take one away again, delete its files from the rvc-pretrained folder inside your models folder.</SettingsNote>
    </SettingsSection>
  );
}
