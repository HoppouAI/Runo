import { fissionQualityInfo, fissionSizeInfo, sizeQualities, stemPackInfo, stemPacks, type Separator, type StemPack } from "@runo/shared";
import { useStemModels } from "@/features/stems/split-picker";
import { EffectListenerSection } from "./effect-listener-section";
import { CardGrid, ModelCard } from "./model-card";
import { NoteListenerSection } from "./note-listener-section";
import { ResetButton } from "./reset-button";
import { Segmented, SettingsNote, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { fileGb, useFileDownload, type RunoFile } from "./use-file-download";

const reverb: RunoFile = { path: "bs-roformer-dereverb-anvuew-F16.gguf", label: "UVR reverb remover" };

const echo: RunoFile = { path: "uvr-de-echo-normal-F16.gguf", label: "Echo remover" };
const effects: RunoFile = { path: "bs-roformer-deeffect-gilliaan-F16.gguf", label: "Effect remover" };

const removers: { value: Separator; file: RunoFile; blurb: string }[] = [
  { value: "uvr", file: reverb, blurb: "The UVR one. Quick, and it comes along when you download a stem model. It goes by stereo width, so wide layered vocals can lose parts and mono ones keep their reverb." },
  { value: "fission", file: { path: "stem-fission-dereverb-F16.gguf", label: "Stem Fission reverb remover" }, blurb: "Stem Fission's own, a lot slower. Splits made with Stem Fission, Studio, voice conversions and voice training always use it once it is installed." },
];

const files: Record<StemPack, RunoFile[]> = {
  small: [{ path: "stem-fission-small-F16.gguf", label: "Stem Fission Small" }],
  large: [{ path: "stem-fission-large-F16.gguf", label: "Stem Fission Large" }],
  uvr: [
    { path: "bs-roformer-sw6-jarredou-F16.gguf", label: "UVR six stem model" },
    { path: "bs-roformer-vocals-viperx1297-F16.gguf", label: "UVR vocal model" },
    { path: "bs-roformer-karaoke-becruily-F16.gguf", label: "UVR karaoke model" },
  ],
};

const qualityLabels = { medium: fissionQualityInfo.medium.label, high: fissionQualityInfo.high.label, highest: fissionQualityInfo.highest.label };

export function StemsTab({ settings, update, pending }: TabProps) {
  const { stems } = settings;
  const { ready, fission, uvrReverb, removes, supported, cleans, loading } = useStemModels();
  const { card } = useFileDownload();
  const set = (patch: Partial<typeof stems>) => update({ stems: { ...stems, ...patch } });
  const hasRemover: Record<Separator, boolean> = { uvr: uvrReverb, fission: !!fission?.dereverb };
  const byFission = stems.separator === "fission";
  const current: StemPack = byFission ? stems.size : "uvr";
  const quality = stems.quality[stems.size];
  const fine = byFission && quality !== "medium";
  const installed: Record<StemPack, boolean> = { small: !!fission?.small, large: !!fission?.large, uvr: ready };
  const pick = (p: StemPack) => set(p === "uvr" ? { separator: "uvr" } : { separator: "fission", size: p });
  const cardFor = (p: StemPack) => {
    const own = card(stemPackInfo[p].label, files[p]);
    return { download: own.download, onDownload: card(stemPackInfo[p].label, [...files[p], reverb, echo]).onDownload };
  };

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      <SettingsSection plain title="Stem model" body="What Extract Stems and Studio start with. You can still switch between Stem Fission and the UVR models in the dialog. When the picked one is missing, Runo uses one you have.">
        <CardGrid>
          {stemPacks.map((p) => (
            <ModelCard key={p} title={stemPackInfo[p].label} blurb={stemPackInfo[p].body} meta={fileGb(files[p].map((f) => f.path))} installed={installed[p]} selected={current === p} onClick={() => pick(p)} {...cardFor(p)} />
          ))}
        </CardGrid>
        {!loading && !supported && <SettingsNote tone="warning">Your engine is too old for Stem Fission. Run Setup again to update it, until then stems use the UVR models.</SettingsNote>}
      </SettingsSection>

      <SettingsSection plain title="Remove Reverb" body="What Remove Reverb in the Edit menu of a stem uses. When the picked one is missing, Runo uses the other.">
        <CardGrid>
          {removers.map((r) => (
            <ModelCard key={r.value} title={r.file.label} blurb={r.blurb} meta={fileGb([r.file.path])} installed={hasRemover[r.value]} selected={stems.reverb === r.value} onClick={() => set({ reverb: r.value })} {...card(`the ${r.file.label}`, [r.file])} />
          ))}
        </CardGrid>
      </SettingsSection>

      <SettingsSection plain title="Echo and effects" body="Two more removers for vocals, in the Edit menu of a stem and in Studio.">
        <CardGrid>
          <ModelCard title={echo.label} blurb="UVR De-Echo. Takes delays and repeats off, the room stays. Voice conversion and training use it too when they remove reverb." meta={fileGb([echo.path])} installed={removes.echo} selected={false} {...card("the echo remover", [echo])} />
          <ModelCard title={effects.label} blurb="DeEffect by gilliaan. Takes reverb, echo, widening and other effects off in one go. It can thin out doubled parts." meta={fileGb([effects.path])} installed={removes.effects} selected={false} {...card("the effect remover", [effects])} />
        </CardGrid>
        {!loading && !cleans && <SettingsNote tone="warning">Your engine is too old for these two. Run Setup again to update it.</SettingsNote>}
        <SettingsNote>DeEffect is for non commercial use.</SettingsNote>
      </SettingsSection>

      <SettingsSection title="Quality, speed and streaming" body="In Studio the stems always play while they are still being split.">
        {byFission && (
          <SettingsRow title={`${fissionSizeInfo[stems.size].label} quality`} body={fissionQualityInfo[quality].body[stems.size]}>
            <Segmented label="Split quality" value={quality} options={sizeQualities[stems.size]} labels={qualityLabels} onChange={(q) => set({ quality: { ...stems.quality, [stems.size]: q } })} />
          </SettingsRow>
        )}
        <ToggleRow
          title="Fast splitting"
          body={fine ? "Only works on Medium quality." : byFission ? "Stem Fission goes over the song with less overlap, which takes a bit more than half the time. Most stems sound the same, the other stem and quiet endings can come out a little worse." : "Only works with Stem Fission."}
          label="Fast splitting"
          checked={stems.fast && byFission && !fine}
          disabled={!byFission || fine}
          onChange={(fast) => set({ fast })}
        />
        <ToggleRow title="Stream stems on Create" body="Lets you play stems from Extract Stems on Create and in the Library before the split is done, like songs that are still rendering." label="Stream stems on Create" checked={stems.stream} onChange={(stream) => set({ stream })} />
      </SettingsSection>

      <EffectListenerSection />

      <NoteListenerSection />

      <ResetButton inline title="Reset stem splitting?" description="This goes back to Stem Fission Small on Medium quality with Fast splitting and streaming on Create off, and the UVR reverb remover." onReset={() => set({ separator: "fission", size: "small", quality: { small: "medium", large: "medium" }, fast: false, stream: false, reverb: "uvr" })} disabled={pending} />
    </div>
  );
}
