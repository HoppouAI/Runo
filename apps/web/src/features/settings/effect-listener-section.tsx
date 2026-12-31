import { useEffect } from "react";
import { studioListenFiles } from "@runo/shared";
import { useMatchSetup } from "@/features/studio/match-effects";
import { CardGrid, ModelCard } from "./model-card";
import { SettingsNote, SettingsSection } from "./settings-section";
import { fileGb, useFileDownload } from "./use-file-download";

export function EffectListenerSection() {
  const { data, refetch } = useMatchSetup();
  const missing = data?.missing ?? [];
  const files = studioListenFiles.filter((f) => missing.length === 0 || missing.includes(f.path));
  const { card } = useFileDownload();
  const own = card("the effect listener", files);
  const loading = !!own.download;
  useEffect(() => {
    if (!loading) void refetch();
  }, [loading, refetch]);
  return (
    <SettingsSection plain title="Match Vocal Effects" body="Studio can copy how a vocal sounds onto another one. It works without this, but then it only measures the sound.">
      <CardGrid>
        <ModelCard title="Effect listener" blurb="Two small models that hear which effects are on a vocal, like how much reverb and compression it has." meta={fileGb(files.map((f) => f.path))} installed={!!data && missing.length === 0} selected={false} {...own} />
      </CardGrid>
      <SettingsNote>One of the two is Fx-Encoder++ by Sony, which is for non commercial use.</SettingsNote>
    </SettingsSection>
  );
}
