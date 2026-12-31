import { flashAttribution, modelTiers, tierInfo, type ModelTier } from "@runo/shared";
import { Bullets, GuideSection, Note, P, Path, Table, Terms, Ui } from "../guide-ui";

const useFor: Record<ModelTier, string> = {
  fast: "Daily driver on small cards, prototyping prompts.",
  quality: "Final versions on 8 GB cards, better lyric timing, tunable guidance.",
  "xl-fast": "Best sounding fast model. The default once you have 12 GB of video memory.",
  "xl-blend": "Fast model with a little of XL Quality's richness folded in. Try it against XL Fast on the same seed.",
  "hoppouai-fast": "XL Fast with the HoppouAI style trained in, 8 steps. Not a download, it only shows up if its file is in your models folder.",
  hoppouai: "XL Blend with the HoppouAI style trained in, 8 steps. Not a download, it only shows up if its file is in your models folder.",
  "hoppouai-v2": "HoppouAI V1 with its layers rebalanced: no hiss, a little better vocals, and covers that lean harder into the new style. Same 8 steps. Only shows up if its file is in your models folder.",
  "xl-quality": "Highest audio quality overall. Slow, worth it for the keeper.",
  studio: "Stems, layering and the most literal covers. Rawer sound.",
  "xl-studio": "Same jobs as Studio with the 4B sound. The slowest model here.",
  "turbo-studio": "Add Stem, Add Instrumental and covers in 8 steps with cleaner instrumentals. It cannot pull stems out of a song, use XL Studio or the UVR models for that. Not a download, it only shows up if the merged file is in your models folder.",
  yue2: "A different model family. Lead sheet first, then the performance. Parodies and melody faithful covers, expressive singing.",
  flash: "Its own engine. Plans the song, writes a score, then the music, and the songs start playing while they are still being made. Covers follow the source melody.",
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
              body: "A diffusion model that turns the plan into audio. This is what the model picker on Create and the engine pages in Settings choose. Fast models do it in 8 steps, Quality and Studio in 50.",
            },
          ]}
        />
      </GuideSection>

      <GuideSection title="Sound models" body="Pick one on the Create page (top right) or under Settings, Model picker. Download the ones you want under Settings, ACE-Step. Sizes below are for the default Q8_0 quality.">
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
            <>
              <Ui>YuE2</Ui> is a separate engine, not an ACE-Step variant. It is in the same picker so you can flip between them on the same prompt, see the section below for what changes.
            </>,
            <>Songs remember which model made them. The tier shows on the row and in the details panel, so you can compare models on the same prompt and seed.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="YuE2" body="A 3B song model from the YuE team, ported to run locally next to ACE-Step. It plans a lead sheet (melody, chords, sections) before it sings, then performs it. Expressive vocals, strong on covers and parodies.">
        <Terms
          rows={[
            { term: "What it needs", body: "Style and lyrics. Simple mode still works: the lyrics helper (composer or Gemini, whichever you picked under Settings, AI) writes the words from your description first, then YuE2 sings them. Instrumental sends an instrumental marker instead of words." },
            { term: "What it ignores", body: "Duration (the lyrics decide), LoRAs, Voices, and the Composer size and quality. Vocal Gender still works because it lands in the style prompt. Extend, Replace Section, Remaster, stems and layering need an ACE-Step model." },
            { term: "Weirdness", body: "Middle is the model's own sampling. Left is a more literal performance of the score, right a looser one." },
            { term: "Style Influence", body: "Up to the middle nothing changes. Above it turns on text guidance, which follows the style prompt harder and roughly doubles the composing time." },
            { term: "Planning", body: "The Planning row under More Options, default under Settings, Personal. Full score (melody and chords) is the default and most coherent, Melody plans only the vocal line, None skips the score for the fastest and loosest result. A score attached in the Score card replaces this row." },
            { term: "Score", body: "The Score card under Styles. Write score has YuE2 write the lead sheet first, about a minute, so you can read it as sheet music, change notes and chords in the ABC tab, then Create sings exactly that. Open or paste an ABC file of your own the same way. A score with chord symbols is sung with its chords, one without them as a melody that YuE2 harmonizes itself." },
            { term: "Revise", body: "A YuE2 song's details panel has a Score card with the sheet, downloads (the ABC file, or MIDI with the vocal line, the instrument line and the chords), Use in Create and Revise. Revise opens a page where you tell the score agent what to change, like new chords, a solo, another genre or other words. It rewrites the score, style and lyrics, you look them over and edit them, and Render makes the next version. Every version stays listed, so you can compare them or start the next edit from an older one." },
            { term: "Score agent", body: "The model that does the rewriting on Revise. Staff set it under Settings, AI, Score agent, any server that speaks the OpenAI API works. Nothing renders until you press Render, and the seed of the version you started from is kept unless you untick it, so you hear the change and not a new take." },
            { term: "Render quality", body: "Also under More Options and, for staff, under Settings, YuE2. Fast is 16 steps and fine for auditioning, Quality is 32 and the model's default. Only the last render phase changes, composing takes the same time either way." },
            { term: "Files", body: "Pick YuE2 in Setup and it downloads the model (3B or FTW 4.6B), the audio codec, the melody transcriber and the audio tokenizer. Settings, YuE2 shows which parts are found. The tier appears in the picker once the model and the codec are there." },
          ]}
        />
        <Bullets
          items={[
            <>A 100 second song lands in about 90 seconds on a 12 GB card with Q8_0. The sidebar shows the score being written (notes so far), the performance being composed (music so far) and the render steps.</>,
            <>YuE2 keeps its weights in video memory after the first song. When an ACE-Step or Flash song needs the room, YuE2 gives up whatever it is not using, and the other models do the same for YuE2. Nothing has to restart.</>,
            <>Finished YuE2 songs get ACE-Step latents right after the render when that engine is installed, so they can be covered, extended, remastered and turned into voices like any other song. The details panel shows the planning mode, render steps and seed that made them.</>,
            <>Q8_0 is the file for 12 GB cards. BF16 is twice the size and evicts the transcriber while composing, which costs a reload on every cover.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="ACE Music Flash" body="The open ACE Music v1 Flash model, running in its own engine next to ACE-Step and YuE2. A language model writes a plan (tempo, key, length), a score in ABC notation, then the music, and a diffusion model turns that into audio.">
        <Terms
          rows={[
            { term: "What it needs", body: "Style and lyrics, like YuE2. Leave Duration at 0 and the model picks the length itself, anywhere from 30 seconds to 10 minutes. BPM, key and time signature are written into its plan when you set them." },
            { term: "Covers", body: "A cover transcribes the source melody with the melody transcriber Setup downloads with Flash, then Flash plays that score in your new style. An edited score in the Score card is used as it is." },
            { term: "Streaming", body: "The Streaming row under More Options works here too, the first seconds play while the rest is still being composed." },
            { term: "Files", body: "Pick ACE Music Flash in Setup and choose the composer size (16, 8 or 4 bit). It downloads the composer, the music and decoder models, the drafter for faster planning, and the encoder, transcriber and tokenizer that covers use." },
          ]}
        />
        <P>
          Based on ACE Music v1 Flash by{" "}
          <a href={flashAttribution.url} target="_blank" rel="noreferrer">
            {flashAttribution.label}
          </a>
          .
        </P>
      </GuideSection>

      <GuideSection title="Composer sizes" body="Under Settings, ACE-Step, Composer. Bigger knows more music and keeps longer songs coherent, at the cost of memory and a few seconds per song.">
        <Terms
          rows={[
            { term: "0.6B", body: "Fits next to any sound model on a 6 GB card. Basic knowledge, quick prototypes." },
            { term: "1.7B", body: "The recommended default. Good lyrics and structure for most prompts." },
            { term: "4B", body: "Best lyrics, long tail genres and long songs. Wants 12 GB or more alongside an XL sound model." },
          ]}
        />
        <Note kind="info">The composer size changes nothing for covers, remasters, extends or edits. Those never run the composer.</Note>
      </GuideSection>

      <GuideSection title="Quality" body="Every model comes in several file sizes. The Quality chips under the sound model cards and under the composer cards pick one for each, Q8_0 is the default.">
        <Terms
          rows={[
            { term: "Q4_K_M, Q5_K_M, Q6_K", body: "Smaller files, less video memory, a little less detail. Q4_K_M is about 60 percent of the Q8_0 size. Good when a model does not fit otherwise." },
            { term: "Q8_0", body: "The default. Almost indistinguishable from the original weights at roughly half the size." },
            { term: "BF16", body: "The original weights, twice the size of Q8_0 and slower. For the keeper render when memory is no issue." },
          ]}
        />
        <Bullets
          items={[
            <>Each card shows its size at the picked quality and whether that exact file is installed. A card that says Installed at Q8_0 has the model, just not the quality you picked, and the download button fetches the missing one.</>,
            <>Small composers only come in Q8_0 and BF16, the 4B composer adds Q5_K_M and Q6_K. Picking a quality a model does not have falls back to the nearest one below it.</>,
            <>Nothing breaks if you switch quality before downloading. Songs use the closest installed quality and a toast tells you so, download the file when you want the exact one.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="LoRAs" body="Small add-ons trained on top of a sound model that pull every render toward what they learned, a genre, an instrument, a language, a voice. Managed under Library, LoRAs, picked on Create under More Options.">
        <Terms
          rows={[
            { term: "Getting them in", body: "The Recommended tab in the Library's LoRAs tab is a hand picked list of LoRAs from HuggingFace. In the picker on Create it only shows the ones for the sound model you picked, elsewhere you switch between 2B, XL and Flash. Each card has the author's caption tag and strength where they gave one, and our own Flash LoRAs are in there too, next to Reference Slot v2 by mcnameface, which makes Flash covers follow the original's voice and sound harder. Download grabs the files, Installed means every file is already in the folder. Add LoRA takes a .safetensors file, a zip of a LoRA folder, or a HuggingFace repo name or link (a link to a single weights file also picks up the adapter_config.json next to it). Files you copy into the LoRAs folder yourself show up after Rescan. The folder path is in the Add dialog and under Settings, Storage." },
            { term: "Formats", body: "A single .safetensors file (ComfyUI or LyCORIS style) or a folder holding adapter_model.safetensors and adapter_config.json (the trainer default). Both LoRA and LoKr weights load." },
            { term: "2B, XL or Flash", body: "A LoRA only fits the model family it was trained on. The badge on each card says 2B (Fast, Quality, Studio), XL or Flash. The picker on Create only lists the ones for the picked sound model, a link under the list shows the rest greyed out, and Create refuses the mismatch with a message instead of rendering noise. A 1.0 badge means it was trained for the old ACE-Step 1.0 model, which the engine does not run, and Unknown means the file is not a LoRA the scanner recognises (a LoHa, a Stable Audio LoRA, a plain checkpoint), so it will most likely do nothing." },
            { term: "Two kinds for Flash", body: "Flash has a composer that writes the song and a DiT that turns it into sound, and each takes its own LoRAs. A FLASH badge means the composer, picked in the LoRA row. A FLASH DIT badge means the sound part, picked in the DiT LoRA row right under it. You can use one of each on the same song. Some files don't say which part they are for, so if a badge is wrong, open the menu on the card and pick Use as a DiT LoRA or Use as a composer LoRA. DiT LoRAs can be LoRA files in the trainer default or ComfyUI style, LoKr is not supported there." },
            { term: "Strength", body: "The LoRA Strength slider under More Options. 100 percent is how it was trained. Go lower when it takes over the whole song, higher when you barely hear it. Above about 130 expect artifacts." },
            { term: "Loading", body: "The engine reads the LoRAs folder when it starts, so after adding or deleting one it restarts on its own once nothing is rendering. A card saying Not loaded yet means that restart has not happened, hit Rescan if it seems stuck." },
          ]}
        />
        <Bullets
          items={[
            <>LoRAs work on every kind of render: text prompts, covers, remasters, extends, stems. The LoRA is merged into the sound model when it loads, so the first song after switching LoRAs takes a few extra seconds.</>,
            <>Songs remember the LoRA and strength. Open the details panel or the song page to see it, and Reuse Prompt puts it back on the Create form.</>,
            <>Keep notes on each card: trigger words the trainer mentioned, the strength that worked, what it is good at. Notes show in the picker.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Downloading and switching">
        <Bullets
          items={[
            <>
              Every model card in <Path parts={["Settings", "ACE-Step"]} /> has a download button that fetches the picked quality. Downloads run in parallel chunks and resume if you close the app, progress shows on the card.
            </>,
            <>When a download finishes the engine restarts on its own so it can see the new file. A song you start during the restart just waits for it.</>,
            <>Switching the sound model in the Create picker is instant, the engine loads the new model on the first song that uses it. With Model memory on Keep what fits, the last used models stay loaded while they fit in about half the card, so back to back songs on the same model skip reloading and switching models swaps the old one out.</>,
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
            ["12 GB", "Any XL model plus 1.7B, or 2B models plus 4B. Set Model memory to Low memory if you hit out of memory errors."],
            ["16 GB and up", "Everything, including XL Quality with the 4B composer and Model memory on Keep everything."],
          ]}
        />
        <P>
          Out of memory errors show up as a failed song with an engine error. Open <Path parts={["Settings", "Engine"]} /> to read the log, then step down a size or set Model memory to Low memory.
        </P>
      </GuideSection>
    </>
  );
}
