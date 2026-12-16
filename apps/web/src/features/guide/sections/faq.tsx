import type { ReactNode } from "react";
import { Link } from "react-router";
import { AnchorLink, anchorId, GuideSection, Note, Path, Strong, Ui } from "../guide-ui";

function Qa({ q, children }: { q: string; children: ReactNode }) {
  const id = anchorId(q);
  return (
    <div data-anchor={id} data-title={q} data-kind="question" className="flex scroll-mt-6 flex-col gap-1.5">
      <h3 className="group flex items-baseline gap-2 text-base font-medium text-foreground-primary">
        {q}
        <AnchorLink id={id} title={q} />
      </h3>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

const go = "text-foreground-primary underline";

export function FaqSection() {
  return (
    <>
      <GuideSection title="Getting the sound you asked for">
        <Qa q="Every song comes out as generic synth pop, whatever I type.">
          <p>
            The model has a strong average it falls back to when the prompt leaves room. Fill the room: genre plus sub genre, two or three named instruments and how they are played, the vocal type, an era or production word. <Strong>guitar based post punk</Strong> is a hint,{" "}
            <Strong>post punk, jangly clean electric guitars, driving bass, tight dry drums, deadpan baritone vocal, late 70s live room mix</Strong> is an instruction. Press <Ui>Enhance</Ui> to get there fast, then raise <Ui>Style Influence</Ui>. On Quality and Studio models that slider is real guidance and 70 to 80 forces the genre through, on Fast models it only steers the composer.
          </p>
          <p>Check the lyrics too. A [Drop] tag or a whispered hint in a rock lyric pulls the render the other way. And if the genre is thin in the training data, a LoRA for it beats any amount of prompting, see the Browse tab under Library, LoRAs.</p>
        </Qa>
        <Qa q="It ignores the BPM and key I wrote in Styles.">
          <p>
            Numbers in Styles are noise to the sound model and the composer picks its own. Describe tempo in words (slow, mid tempo, driving, breakneck) and let the composer set the number. Covers, Extends and Remasters take tempo and key from the source song. After a render you can correct both in <Path parts={["Song menu", "Manage", "Song Details"]} /> so remixes inherit them.
          </p>
        </Qa>
        <Qa q="Two genres in one prompt came out as mush.">
          <p>
            The model tries to average them. Either make one win by repeating its words, or turn the clash into a timeline: <Strong>opens as a solo piano ballad, turns into drum and bass at the first chorus, ends as ambient piano again</Strong>. Time is something it understands, blends are not.
          </p>
        </Qa>
        <Qa q="How much should I write?">
          <p>
            As much as you want to control. Three words leave the model free to surprise you, a full paragraph pins it down. The authors' advice is to write a direction, listen, then add detail where it drifted. Change one thing per run (a tempo word, one instrument, one lyric section) or you will not know what helped.
          </p>
        </Qa>
      </GuideSection>

      <GuideSection title="Lyrics and vocals">
        <Qa q="The singer garbles or skips lines.">
          <p>
            Almost always a rhythm problem. Six to ten syllables per line, and lines in the same slot of each verse within a syllable or two of each other. A fourteen syllable line next to a four syllable one cannot land on the beat. Blank lines between sections, one hint per tag (a stacked tag like [Chorus - anthemic - harmonies - epic] gets sung as words). Quality and XL Quality follow lyrics more closely than the Fast models, and <Ui>Songs</Ui> set to 3 or 4 gives you takes to choose from.
          </p>
        </Qa>
        <Qa q="How do I get an instrumental?">
          <p>
            Tick <Ui>Instrumental</Ui>. That sends the [Instrumental] marker and no words. If you want the instrumental to have a shape, leave the toggle off and put tags with nothing under them in Lyrics: [Intro - ambient], [Main Theme - piano], [Build], [Climax - powerful], [Outro - fade out]. Name the same instruments in Styles. Instrumental music leans harder on the prompt than vocal music does, so be generous with instrument and production words there.
          </p>
        </Qa>
        <Qa q="How do I get vocals only, no instruments?">
          <p>
            The model does not follow no instruments or a cappella well, it was trained on mixes. Generate the song you want, then pull the vocal out: song menu, <Path parts={["Edit", "Extract Stems"]} />, Split from mix, Vocals. That stem is also the best source for a Voice.
          </p>
        </Qa>
        <Qa q="The lyrics sound like a machine wrote them.">
          <p>
            Piles of vague adjectives (neon skies, electric hearts, endless dreams), a new metaphor every verse, rhymes that bend the meaning, lines too long to sing in one breath. Pick one concrete situation and one image and stay with it, rhyme when it is natural, and keep the chorus in the simplest words you can. Gemini as the writing helper under <Path parts={["Settings", "AI helpers", "Writing helpers"]} /> already follows these rules, the built in composer only loosely.
          </p>
        </Qa>
        <Qa q="It sang the words in the wrong language.">
          <p>
            Set <Path parts={["Settings", "General", "Lyrics language"]} /> and say the language in Styles too (sung in Spanish). Uploaded songs with wrong lyrics are a different problem: without a Gemini key the engine guesses them, add a key under Settings, Connections and use <Ui>Retranscribe</Ui>.
          </p>
        </Qa>
      </GuideSection>

      <GuideSection title="Results and randomness">
        <Qa q="Same prompt, completely different song. Is something broken?">
          <p>
            No. Every render starts from random noise and the composer samples with a temperature, so the same text is a distribution, not a recipe. The intended workflow is to generate two to four, keep the best, and iterate from that one with <Ui>Cover</Ui> (keep the structure, change the sound), <Ui>Replace Section</Ui> (fix one part) or <Ui>Extend</Ui>. Treat it as a collaborator you steer, not a vending machine.
          </p>
        </Qa>
        <Qa q="How do I reproduce a song or test one setting?">
          <p>
            Type its seed into <Ui>Seed</Ui> under More Options (the details panel shows it under Show More) and change one thing. Covers, Extends, Remasters and YuE2 reproduce exactly. Plain text to music runs through the composer first, which reports its own seed, so a fixed seed narrows the result rather than pinning it. Batches count up from the seed you set.
          </p>
        </Qa>
        <Qa q="Long songs repeat themselves or fall apart.">
          <p>
            Thirty seconds to a minute and two to four minutes are the stable lengths. Past five minutes the composer starts looping. Write the song at a normal length, then <Ui>Extend</Ui> it, each extension reads the end of the previous one as context and stays coherent. Extensions can be chained.
          </p>
        </Qa>
        <Qa q="What do Weirdness and Style Influence actually change?">
          <p>
            Weirdness is the composer's temperature: how adventurous it gets with structure, melody and words. Style Influence is how hard the text is pushed, on the composer for every model and on the render as well for Quality and Studio models. Both sit at their trained defaults at 50. The full table is in the{" "}
            <Link to="/guide/create" className={go}>
              Create
            </Link>{" "}
            section.
          </p>
        </Qa>
      </GuideSection>

      <GuideSection title="Covers and voices">
        <Qa q="My cover does not sound like the song any more (or sounds exactly like it).">
          <p>
            Audio Influence. Below 20 only the song form survives, 40 to 60 keeps the melody and phrasing and changes the sound, above 80 you have a remaster with a tint. Move it 15 at a time. The zones and the recipe are in{" "}
            <Link to="/guide/covers" className={go}>
              Covers and edits
            </Link>
            . If you want the same tune with new words and little or nothing of the recording, that is a <Ui>YuE2</Ui> cover with Audio Influence low or at 0.
          </p>
        </Qa>
        <Qa q="Which model for covers?">
          <p>Fast models for exploring (seconds per try), Quality models when the genre will not take or lines get lost, Studio models when the melody must stay recognisable. Every ACE-Step model covers, YuE2 re-sings the melody from a transcription instead.</p>
        </Qa>
        <Qa q="The voice I made does not sound like the singer.">
          <p>
            A voice is a fingerprint of timbre, mixing and delivery averaged over the parts you picked, about 30 seconds of it. Instruments in those parts end up in the fingerprint too. Pick parts where the lead vocal is loud and dry, or make the voice from a Vocals stem. Then say the voice type in Styles as well (warm male vocal), the reference nudges, the caption instructs. Voices do not work on Remaster, and YuE2 has no voice input at all.
          </p>
        </Qa>
        <Qa q="Can I keep the original singer on a cover?">
          <p>
            On ACE-Step, yes: pick the <Ui>New instruments</Ui> goal, or leave the vocal out of your Styles so the original description's singer stays, and keep Audio Influence at 60 or higher. On YuE2, no, the singer is whatever you describe.
          </p>
        </Qa>
        <Qa q="The singer will not change, no matter what I write.">
          <p>
            Three things hold the original voice in place. <Ui>Fine Detail</Ui> feeds the raw recording to the model, turn it off. Turbo models (Fast, XL Fast, XL Blend) ignore guidance, so Style Influence cannot push the caption through. XL Quality with Style Influence at 80 or more pushes a little harder. High <Ui>Source Retention</Ui> blends the original take into the starting noise, voice included, set it by hand to 10 to 20 with Audio Influence around 60 to 70. Then describe the singer first in Styles, tick Vocal Gender, add a Voice for a specific timbre, and change a few words of the lyrics so the model stops copying the take. Still stuck: cover it as Instrumental first, then <Ui>Add Stem</Ui>, Vocals on the result with the Studio model, that path never hears the original singer.
          </p>
        </Qa>
        <Qa q="My parody keeps singing the old words.">
          <p>
            Check the details panel of the cover under Show More. If it lists a high Source Retention (50 or more) with a low Audio Influence, the render started from a third of the original take, words included, and the new lyrics never had a chance on any model. Turn it around: Audio Influence 70 to 80 carries the structure and tune through the codes, Source Retention 10 to 20 keeps a light anchor without the words, Fine Detail off. XL Quality with Style Influence 60 to 70 renders that cleanly. Keep the section tags, line count and syllables of the original. If nothing of the recording should survive at all, a <Ui>YuE2</Ui> cover re-sings the transcribed melody with your words.
          </p>
        </Qa>
        <Qa q="How do I get a cover that really sounds like another genre?">
          <p>
            Three things stack. An XL model with a LoRA of the target genre. New lyrics with the same section layout as the original, so the model is not tempted to copy the recording word for word. And <Ui>Sound like</Ui> with a song from that genre as the reference, which lends the production and timbre while the source keeps the melody. Then tune Audio Influence as usual. If you want the opposite, a closer version of the same song, pick <Ui>Sound like</Ui>, <Ui>This song</Ui> or turn on <Ui>Fine Detail</Ui>.
          </p>
        </Qa>
        <Qa q="Can I change the key or speed of a cover?">
          <p>
            Yes, in More Options with a Cover source. <Ui>Key</Ui> moves the source in semitones and shows the new key, <Ui>Tempo</Ui> stretches it and shows the new BPM. Both re-encode the source before the cover runs. Keep Key within a few semitones and Tempo between 80% and 125% for natural results.
          </p>
        </Qa>
      </GuideSection>

      <GuideSection title="Models and hardware">
        <Qa q="Which model should I use day to day?">
          <p>
            XL Fast or XL Blend for everything you iterate on, XL Quality when a keeper needs more detail or the prompt needs forcing, Studio or XL Studio only for stems and layering. Small cards use the 2B versions. YuE2 is a different engine for expressive vocals and melody true covers. Details in{" "}
            <Link to="/guide/models" className={go}>
              Models
            </Link>
            .
          </p>
        </Qa>
        <Qa q="I get out of memory errors.">
          <p>
            Read where it died. If the sidebar said Decoding audio, the song was already rendered and only the codec ran out, pick a smaller <Path parts={["Settings", "ACE-Step", "Decode tile"]} />. Otherwise set <Path parts={["Settings", "ACE-Step", "Model memory"]} /> to Unload after each step, pick a smaller composer, or step the Quality chips down to Q6_K. XL models want about 12 GB, 2B models about 8. YuE2 in Q8_0 fits 12 GB, BF16 evicts the transcriber while composing.
          </p>
        </Qa>
        <Qa q="The engine says the CUDA or Vulkan backend could not be loaded, or every song takes ages.">
          <p>
            The engine loads its GPU backends from ggml-cuda.dll and ggml-vulkan.dll in the engine folder when the first song starts. If neither loads it either stops with that message or, on Auto, silently renders on the CPU. Almost always the GPU driver: install or update it from the card maker (this engine build needs a recent NVIDIA driver, and Vulkan comes with the driver). Then check the engine folder holds both DLLs, about 120 MB and 50 MB, and rerun the setup wizard from Settings if one is missing. The engine log under <Path parts={["Settings", "Hardware"]} /> shows a loaded line per backend that worked.
          </p>
        </Qa>
        <Qa q="Can I teach it a style or an artist?">
          <p>
            With a LoRA. The Browse tab under Library, LoRAs has a catalog of community ones with a download button, or drop your own .safetensors in. Pick it under More Options, 100 is as trained. LoRAs set the sound, your prompt still decides structure, groove and energy, so keep writing a full Styles line. Training your own inside the app is on the roadmap, not built yet.
          </p>
        </Qa>
        <Qa q="Why does the first song take so long?">
          <p>The engine loads the model on the first request, a few seconds for 2B and longer for XL, and the composer runs once per song. Later songs skip the load while the engine stays up. YuE2 keeps its weights in memory after the first song.</p>
        </Qa>
      </GuideSection>

      <GuideSection title="Housekeeping">
        <Qa q="Something failed. Where do I look?">
          <p>
            The song row keeps the error, and <Path parts={["Settings", "Hardware"]} /> has the live log from both engines. Out of memory, a missing model file and a family mismatch on a LoRA all explain themselves there. <Ui>Reuse Prompt</Ui> on the failed row loads the text back into the form.
          </p>
        </Qa>
        <Qa q="Where are my files, and how do I back them up?">
          <p>
            Everything you make lives in the data folder shown under <Path parts={["Settings", "Storage"]} />: MP3s, the engine audio that makes songs editable, voices, uploads and the database. Copy that folder and you have your library. Models and LoRAs live in their own folders next to it.
          </p>
        </Qa>
        <Qa q="Does anything leave my computer?">
          <p>Only if you add a Gemini key: then uploads are sent for lyric transcription and the writing helpers send your prompt text. Everything else, generation included, runs locally.</p>
        </Qa>
        <Note kind="tip" title="Where these answers come from">
          The ACE-Step authors' tutorial in their repository, community threads on prompting, and testing inside Runo. When the model or the app changes, this page changes with it.
        </Note>
      </GuideSection>
    </>
  );
}
