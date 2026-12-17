import { toast } from "@/components/ui/toaster";
import { useDownloadLyricsAligner, useSetupState } from "@/features/setup/use-setup";
import { ModelCard } from "./model-card";
import { SettingsSection } from "./settings-section";

export function LyricsAlignerSection() {
  const setup = useSetupState();
  const download = useDownloadLyricsAligner();
  const installed = !!setup.data?.lyricsAligner;
  const item = setup.data?.downloads.find((d) => d.id === "model:common/lyrics-ctc-f16.gguf" && (d.state === "downloading" || d.state === "pending"));
  const start = () => download.mutate(undefined, { onSuccess: () => toast.success("Started downloading the lyrics aligner"), onError: (e) => toast.error(e.message) });
  return (
    <SettingsSection title="Lyric sync" body="Times each lyric line for synced lyrics and lyric exports. Without it, Runo falls back to the ACE-Step engine, which is slower and needs ACE-Step installed.">
      <div className="grid grid-cols-1 gap-3 py-4 lg:grid-cols-2">
        <ModelCard title="Lyrics aligner" blurb="Listens to the song and finds where every line is sung. Runs on your GPU in a few seconds." meta="1.2 GB" selected={false} installed={installed} onDownload={start} download={item} />
      </div>
      <p className="py-3.5 text-xs text-foreground-tertiary">Based on w2v-bert-2.0-music-lyrics-ctc by mrfakename. Lines in scripts it does not know, like Hindi, are placed between the lines around them.</p>
    </SettingsSection>
  );
}
