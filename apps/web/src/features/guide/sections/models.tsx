import { modelTiers, tierInfo, type ModelTier } from "@opensuno/shared";
import { Bullets, GuideSection, Note, P, Path, Table, Terms, Ui } from "../guide-ui";

const useFor: Record<ModelTier, string> = {
  fast: "Daily driver on small cards, prototyping prompts.",
  quality: "Final versions on 8 GB cards, better lyric timing, tunable guidance.",
  "xl-fast": "Best sounding fast model. The default once you have 12 GB of video memory.",
  "xl-blend": "Fast model with a little of XL Quality's richness folded in. Try it against XL Fast on the same seed.",
  "xl-quality": "Highest audio quality overall. Slow, worth it for the keeper.",
  studio: "Stems, layering and the most literal covers. Rawer sound.",
  "xl-studio": "Same jobs as Studio with the 4B sound. The slowest model here.",
};

export function ModelsSection() {
  return (
    <>
      <GuideSection title="How a song is made" body="Two models work in sequence. Knowing which one does what makes the settings obvious.">
        <Terms
          rows={[
            {
              term: "Composer",
              body: "A language model. Reads your description or styles, decides tempo, key and structure, writes the lyrics if you left them empty, and plans the music as a stream of codes. Skipped entirely for covers, remasters, extends and edits, where the source audio does that job.",
            },
            {
              term: "Sound model",
              body: "A diffusion model that turns the plan into audio. This is what the model picker on Create and the Models tab in Settings choose. Fast models do it in 8 steps, Quality and Studio in 50.",
            },
          ]}
        />
      </GuideSection>

      <GuideSection title="Sound models" body="Pick one on the Create page (top right) or under Settings, Models. Download the ones you want from the same tab.">
        <Table
          head={["Model", "Steps", "Size", "What it is", "Use it for"]}
          rows={modelTiers.map((t) => {
            const info = tierInfo[t];
            return [info.label, `${info.steps}${info.stems ? ", stems" : ""}`, `${info.sizeGb} GB`, info.blurb, useFor[t]];
          })}
        />
        <Bullets
          items={[
            <>
              <Ui>Fast</Ui> models are distilled to 8 steps and ignore guidance. They are the right tool for exploring, because you can roll four versions in the time one Quality song takes.
            </>,
            <>
              <Ui>Quality</Ui> models run 50 steps and accept guidance, so Style Influence has a real effect on the render and the vocals start on time more reliably.
            </>,
            <>
              <Ui>Studio</Ui> models are the untuned base the others were trained from. Slightly rawer for plain songs, but the only ones that can split or add stems, and they follow a cover source most faithfully.
            </>,
            <>XL models have a 4B parameter sound model instead of 2B. Cleaner mixes, more detail, more video memory. They need about 12 GB to run comfortably.</>,
            <>Songs remember which model made them. The tier shows on the row and in the details panel, so you can compare models on the same prompt and seed.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Composer sizes" body="Under Settings, Models, Composer. Bigger knows more music and keeps longer songs coherent, at the cost of memory and a few seconds per song.">
        <Terms
          rows={[
            { term: "0.6B", body: "Fits next to any sound model on a 6 GB card. Basic knowledge, quick prototypes." },
            { term: "1.7B", body: "The recommended default. Good lyrics and structure for most prompts." },
            { term: "4B", body: "Best lyrics, long tail genres and long songs. Wants 12 GB or more alongside an XL sound model." },
          ]}
        />
        <Note kind="info">The composer size changes nothing for covers, remasters, extends or edits. Those never run the composer.</Note>
      </GuideSection>

      <GuideSection title="Downloading and switching">
        <Bullets
          items={[
            <>
              Every model card in <Path parts={["Settings", "Models"]} /> has a download button. Downloads run in parallel chunks and resume if you close the app, progress shows on the card.
            </>,
            <>When a download finishes the engine restarts on its own so it can see the new file. A song you start during the restart just waits for it.</>,
            <>Switching the sound model in the Create picker is instant, the engine loads the new model on the first song that uses it. Only one sound model is in memory at a time unless Keep models loaded is on.</>,
            <>
              <Path parts={["Settings", "Storage"]} /> shows how much space models take. Delete a model file from the models folder and it goes back to Not installed.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Video memory cheat sheet">
        <Table
          head={["Card", "Comfortable setup"]}
          rows={[
            ["6 GB", "Fast plus the 0.6B composer. Quality works but is slow."],
            ["8 GB", "Fast or Quality plus 1.7B. Studio for stems."],
            ["12 GB", "Any XL model plus 1.7B, or 2B models plus 4B. Turn off Keep models loaded if you hit out of memory errors."],
            ["16 GB and up", "Everything, including XL Quality with the 4B composer and Keep models loaded on."],
          ]}
        />
        <P>
          Out of memory errors show up as a failed song with an engine error. Open <Path parts={["Settings", "Engine"]} /> to read the log, then step down a size or turn Keep models loaded off.
        </P>
      </GuideSection>
    </>
  );
}
