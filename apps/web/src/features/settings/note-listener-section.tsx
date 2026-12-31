import { useEffect } from "react";
import { studioNoteFile } from "@runo/shared";
import { useMidiSetup } from "@/features/studio/make-midi";
import { CardGrid, ModelCard } from "./model-card";
import { SettingsNote, SettingsSection } from "./settings-section";
import { fileGb, useFileDownload } from "./use-file-download";

export function NoteListenerSection() {
  const { data, refetch } = useMidiSetup();
  const { card } = useFileDownload();
  const own = card("the note listener", [studioNoteFile]);
  const loading = !!own.download;
  useEffect(() => {
    if (!loading) void refetch();
  }, [loading, refetch]);
  return (
    <SettingsSection plain title="Turn Into MIDI" body="Studio can write down the notes of an instrument, a drum track or a whole song. Without this it only follows a single voice.">
      <CardGrid>
        <ModelCard title="Note listener" blurb="Four small models that hear notes, chords and drum hits, and which instrument plays them." meta={fileGb([studioNoteFile.path])} installed={!!data?.installed} selected={false} {...own} />
      </CardGrid>
      <SettingsNote>This is Dettato by KobiMusic, under the Apache 2.0 license.</SettingsNote>
    </SettingsSection>
  );
}
