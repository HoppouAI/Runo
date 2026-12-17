import { ditFile, ditQualities, resolveQuality, yue2BackboneFiles, yue2Files, type Settings, type Yue2Backbone, type Yue2Tokenizer, type Yue2Transcriber, type Yue2Vae } from "@runo/shared";
import { useYue2Status } from "@/features/engine/use-engine";
import { useSetupState } from "@/features/setup/use-setup";
import { CardGrid, ModelCard } from "./model-card";
import { Segmented, SettingsSection } from "./settings-section";
import { fileGb, useFileDownload } from "./use-file-download";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

const backbones: { id: Yue2Backbone; title: string; blurb: string }[] = [
  { id: "stock", title: "YuE2 3B", blurb: "m-a-p's YuE2-3B as released. The song model, planner and performance in one file." },
  { id: "rs-tw", title: "RS-TW 2.0", blurb: "Ruach Studio's fine-tune of YuE2-3B, retrained on about 1,800 hours of music. Non-commercial only." },
  { id: "ftw", title: "FTW 4.6B", blurb: "Ruach Studio's deeper YuE2 with ten trained layers added, about a third slower. Non-commercial only." },
];

export function Yue2SongModels({ settings, update }: Props) {
  const installed = useYue2Status().data?.installed;
  const setup = useSetupState();
  const files = useFileDownload();
  const quality = resolveQuality(ditQualities.yue2, settings.modelQuality);
  const have = setup.data?.installedQualities.yue2 ?? installed?.lm ?? [];
  const pick = (backbone: Yue2Backbone) => update({ yue2: { ...settings.yue2, backbone } });

  return (
    <SettingsSection
      plain
      title="Song model"
      body="YuE2 writes a lead sheet before singing, and covers re-sing the transcribed melody instead of reusing the recording. Clicking one makes it the model for every YuE2 song, it loads on the next song. Quality is shared with the ACE-Step sound models and only changes the stock model, BF16 needs SheetSage2 unloaded on 12 GB cards."
      action={<Segmented label="YuE2 quality" value={quality} onChange={(v) => update({ modelQuality: v })} options={ditQualities.yue2} />}
    >
      <CardGrid>
        {backbones.map((b) => {
          const path = `yue2/${b.id === "stock" ? ditFile("yue2", quality) : yue2BackboneFiles[b.id]}.gguf`;
          const on = b.id === "stock" ? have.includes(quality) : b.id === "ftw" ? !!installed?.ftw : !!installed?.rsTw;
          const label = `${b.title}${b.id === "stock" ? ` ${quality}` : ""}`;
          return (
            <ModelCard
              key={b.id}
              title={b.title}
              blurb={b.blurb}
              meta={[fileGb([path]), b.id === "stock" ? quality : "Q8_0"].filter(Boolean).join(" · ")}
              selected={settings.yue2.backbone === b.id}
              installed={on}
              otherInstalled={b.id === "stock" ? have.filter((q) => q !== quality) : []}
              onClick={() => pick(b.id)}
              {...files.card(label, [{ path, label }])}
            />
          );
        })}
      </CardGrid>
    </SettingsSection>
  );
}

export function Yue2Decoders({ settings, update }: Props) {
  const installed = useYue2Status().data?.installed;
  const files = useFileDownload();
  const options: { id: Yue2Vae; title: string; blurb: string; file: string; on: boolean }[] = [
    { id: "standard", title: "Standard", blurb: "The current YuE2-Vae release. Turns YuE2's output into 48 kHz stereo audio.", file: yue2Files.vae, on: !!installed?.vae },
    { id: "legacy", title: "Legacy", blurb: "The older release the YuE2 benchmarks were scored with. Same model, sounds a little different.", file: yue2Files.vaeLegacy, on: !!installed?.vaeLegacy },
  ];

  return (
    <SettingsSection plain title="Decoder" body="Which audio codec turns YuE2's output into sound. Every render needs one. Switching takes a second on the next song.">
      <CardGrid>
        {options.map((o) => {
          const path = `yue2/${o.file}.gguf`;
          const label = `YuE2 ${o.title.toLowerCase()} decoder`;
          return <ModelCard key={o.id} title={o.title} blurb={o.blurb} meta={fileGb([path])} selected={settings.yue2.vae === o.id} installed={o.on} onClick={() => update({ yue2: { ...settings.yue2, vae: o.id } })} {...files.card(label, [{ path, label }])} />;
        })}
      </CardGrid>
    </SettingsSection>
  );
}

export function Yue2Listening({ settings, update }: Props) {
  const installed = useYue2Status().data?.installed;
  const files = useFileDownload();
  const transcribers: { id: Yue2Transcriber; title: string; blurb: string; file: string; on: boolean }[] = [
    { id: "refined", title: "SheetSage2 Refined", blurb: "anime-song's fine tune of SheetSage2. Gets chords, keys and odd meters right more often. Non-commercial only.", file: yue2Files.transcriberRefined, on: !!installed?.transcriberRefined },
    { id: "stock", title: "SheetSage2", blurb: "The original release.", file: yue2Files.transcriber, on: !!installed?.transcriber },
  ];
  const tokenizers: { id: Yue2Tokenizer; title: string; blurb: string; file: string; on: boolean }[] = [
    { id: "wannabe", title: "Wannabe V3", blurb: "ManyOtherFunctions' tokenizer, fine tuned on real songs. Stays closer to the original's sound. Non-commercial only.", file: yue2Files.tokenizerWannabe, on: !!installed?.tokenizerWannabe },
    { id: "v9", title: "v9", blurb: "Mothersuperior's joint v9 head, the original one. Non-commercial only.", file: yue2Files.tokenizer, on: !!installed?.tokenizer },
  ];

  return (
    <>
      <SettingsSection plain title="Transcriber" body="Writes down a source song's melody and chords as a score. Only covers need it. Switching transcribes each source again the next time it is used.">
        <CardGrid>
          {transcribers.map((o) => {
            const path = `common/${o.file}.gguf`;
            return <ModelCard key={o.id} title={o.title} blurb={o.blurb} meta={fileGb([path])} selected={settings.yue2.transcriber === o.id} installed={o.on} onClick={() => update({ yue2: { ...settings.yue2, transcriber: o.id } })} {...files.card(o.title, [{ path, label: o.title }])} />;
          })}
        </CardGrid>
      </SettingsSection>
      <SettingsSection plain title="Audio tokenizer" body="Turns a source song into YuE2's own audio tokens for Audio Influence on covers. Switching reads each source again the next time it is used.">
        <CardGrid>
          {tokenizers.map((o) => {
            const path = `common/${o.file}.gguf`;
            const label = `YuE2 ${o.title} tokenizer`;
            return <ModelCard key={o.id} title={o.title} blurb={o.blurb} meta={fileGb([path])} selected={settings.yue2.tokenizer === o.id} installed={o.on} onClick={() => update({ yue2: { ...settings.yue2, tokenizer: o.id } })} {...files.card(label, [{ path, label }])} />;
          })}
        </CardGrid>
      </SettingsSection>
    </>
  );
}
