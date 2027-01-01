import { autoParts, coverRanges, sepLabels } from "@runo/shared";
import { Bullets, GuideSection, Note, P, Path, Steps, Strong, Table, Terms, Ui } from "../guide-ui";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const ctxLow = pct(coverRanges.context.min);
const ctxHigh = pct(coverRanges.context.min + coverRanges.context.span);
const noiseLow = pct(coverRanges.noise.min);
const noiseHigh = pct(coverRanges.noise.min + coverRanges.noise.span);

export function CoversSection() {
  return (
    <>
      <GuideSection title="Adding a source" body="Every cover, remaster, extend and edit starts from a song that has saved engine audio. Generated songs always do, uploads get it during import. YuE2 covers only need the audio file.">
        <Terms
          rows={[
            { term: <Ui>Browse</Ui>, body: "Pick any finished song from your library. Only songs with saved audio show up." },
            { term: <Ui>Upload</Ui>, body: "MP3, WAV, FLAC, OGG, M4A, AAC or WebM. The file is converted, encoded for the engine and analysed for style, tempo, key and lyrics before it can be used." },
            { term: "Drag and drop", body: "Drop audio files anywhere on the page. On Create the first one is attached as the source right away, the rest (and drops on any other page) land under Uploads in the Library. Files that are not audio are skipped with a message." },
            { term: <Ui>Record</Ui>, body: "Capture from your microphone. Good for humming a melody or singing a hook you want built out." },
            { term: "From a song", body: "Any song menu has Remix and Edit entries that attach that song and jump to Create with the right mode picked." },
          ]}
        />
        <P>
          The attached card shows the waveform, a play button and a mode picker. While an upload is still importing the card says what it is doing (Converting the audio, Encoding for the engine, Listening for style and lyrics) and Create waits.
        </P>
        <Note kind="info" title="Uploads and lyrics">
          Pick who listens under <Path parts={["Settings", "AI", "Imported songs"]} />. With nothing set up the engine guesses the lyrics of an upload and it is usually wrong. Qwen3-ASR writes them down on your own card. A Gemini key does it too and recognized songs get credited to the artist with the real title, Whisper and OpenAI also work. You can rerun it any time from <Path parts={["Song Details", "Retranscribe"]} />.
        </Note>
      </GuideSection>

      <GuideSection title="The modes">
        <Table
          head={["Mode", "What it does", "Length", "Uses"]}
          rows={[
            ["Cover", "Keeps the song's structure, melody and rhythm, rebuilds everything else from your Styles and Lyrics.", "Same as source", "Genre swaps, new lyrics on a known tune, reinterpretations."],
            ["Cover V2", "Edits the original recording toward your Styles and Lyrics instead of rebuilding it, so the melody, vocal line and timing stay put. Style Influence sets how hard it pushes, Source Retention on Auto keeps the melody and vocal line, lower lets the edit change more. Guidance and Style Boost under More Options pull in more of your styles, Audio Influence and Fine Detail do not apply.", "Same as source", "Parodies and remixes where the tune has to stay exact but the sound and words change."],
            ["Cover V3", "Plays the whole original to the model as a reference, then has it write and sing a brand new take next to it. The melody, flow and vocal delivery carry over, but nothing is locked to the original's timing, so new lyrics with a different syllable count still land cleanly and it sounds as bright as a fresh song. On Auto, every take gets its own length around the original's, scaled to your lyrics with room for an intro, and the model arranges the song to fit, so no two come out the same. Set a length under Duration to lock it, and give it more if it starts singing too soon. Audio Influence sets how long the model keeps listening to the original: all the way up it hears it the whole time, lower it lets go partway and makes more of its own song. New Song Goes under More Options picks whether the model writes it as if it comes after the original (the default) or before it, the same trick as Add Intro. Try both. It follows the original about half the time, so make a few.", "Up to you", "Parodies with rewritten lyrics, full genre swaps that should still sound like the same song."],
            ["Remaster", "Same song, cleaner render. Feeds the untouched source detail to the model and uses the source as its own timbre reference.", "Same as source", "Fixing a rough take, upgrading an old generation to a better model."],
            ["Extend", "Continues the song after its end. Drag the marker on the waveform to choose how much to add, 10 seconds to 5 minutes.", "Source plus the extension", "Songs that stopped early, adding an outro or another verse."],
            ["Add Intro", "Writes a new opening before the song starts. Drag the marker to choose how long, 10 seconds to 5 minutes.", "Source plus the intro", "Songs that start too abruptly, adding a build up or a spoken intro."],
            ["Join", "Runs the song into another one. Pick the next song under Then and set how long the new bridge between them is, 0 to 60 seconds. The last and first few seconds around the bridge get rewritten too so the join blends.", "Both songs plus the bridge", "Stitching two takes into one long track, a mixtape style transition."],
            ["New Render", "Takes the melody, lyrics and structure the composer wrote for a song and renders them again. Pick another model, seed, LoRA or Styles and the song stays the same song. Songs the composer did not write (uploads, covers, edits) get their melody and structure read back out of the audio instead, which lands very close but not note for note.", "Same as source", "Hearing one composition on Quality or Studio, or through a LoRA, without rolling the dice on the writing again."],
            ["Mashup", "Mixes two songs into one. Add a second song under the first, and the two trade whole sections, cut where each song moves from one part to the next and each one picking up where it would be in its own song, then the whole thing gets sung again as one song in your styles. Audio Influence sets how close it stays to the originals. The lyrics fill in with the lines from each section, edit them freely.", "The average of both songs, or Duration under More Options", "Two of your songs in one track, a duet between two takes, a remix built from pieces."],
            ["Replace Section", "Regenerates only the range between the two handles and keeps the rest untouched.", "Same as source", "A weak intro, a flubbed line, a section that needs different lyrics."],
          ]}
        />
        <P>
          Remaster, Extend, Add Intro, Join, New Render and Replace reuse the source's Styles and Lyrics when you leave the boxes empty. Cover reuses the lyrics but expects a new Styles prompt, that is the whole point. To sing new words in an extended or replaced part, paste the full lyrics with the new section added, the engine reads the whole text and lines it up with the audio.
        </P>
      </GuideSection>

      <GuideSection title="Cover goals" body="With Cover picked, the row of chips under the waveform says what you want to change. Each one sets Audio Influence and Style Influence, prepares the Styles and Lyrics boxes, and tells Enhance what to keep.">
        <Table
          head={["Goal", "What you write", "What stays", "Sliders"]}
          rows={[
            ["Restyle", "The whole new sound in Styles, like a Suno cover prompt. Mention a voice and that voice replaces the singer, say nothing about it and the original singer stays.", "Melody, structure, words", "Audio 40, Style 60"],
            ["New instruments", "Only the new arrangement, instruments and production in Styles. Press Enhance and it writes the original singer back in around them.", "Singer, melody, words", "Audio 70, Style 70"],
            ["New singer", "Only the new voice in Styles (gender, accent, delivery, language), then Enhance merges it with the original arrangement. Add a Voice for a specific timbre.", "Instruments, arrangement, melody, words", "Audio 80, Style 60"],
            ["New lyrics", "Nothing in Styles, it is prefilled with the original description. Rewrite the words in Lyrics and keep the line count close to the original so they land on the melody.", "Everything but the words", "Audio 75, Style 50"],
          ]}
        />
        <P>
          Picking a goal never deletes text you typed. Restyle and New instruments only empty the Styles box while it still holds the untouched original description, New singer and New lyrics only fill it when it is empty. The sliders are a starting point, move them afterwards like any other cover.
        </P>
        <P>
          On ACE Music v1 Flash, Enhance also ends a cover's Styles with a sentence that tells Flash to preserve the original's melody, lyrics and chords. It helps the cover keep the song's structure, most of all with Use Score on Remix. Turn Rewrite Style off in More Options so Flash reads that sentence word for word.
        </P>
        <P>
          BPM in More Options starts at the original's tempo on Flash covers. Runo reads it from the song's score, so a song it hasn't transcribed yet says Original until the first cover. Drag it all the way left for Auto, which leaves the tempo up to Flash, or pick your own. With Use Score on, the score sets the tempo, so Auto keeps the original's there too.
        </P>
        <P>
          Keep Singer shows up in More Options when Use Score is on Remix. It is an experiment: Flash also hears the original's first verse and chorus, so the remix can carry the same singer into your new style. Some of the old band can come along with the voice. Only copy voices you have the okay to use.
        </P>
        <P>
          On Flash, Audio Influence starts at 42, where Flash simply hears a clip of the original. Higher pushes the cover toward it, lower leaves more room for your Styles, and 0 plays it nothing. For a stronger pull there is the Reference Slot v2 LoRA by mcnameface, get it from the Recommended tab under Library, LoRAs. It was trained to follow the clip Flash hears, so the singer and sound land closer to the original, but the original's words can come back over new lyrics. Pick it for one cover under More Options, or staff can turn on Reference LoRA on covers in the ACE Music Flash settings to add it to every cover.
        </P>
        <P>
          Flash's renderer hears up to 80 seconds of the original as well on those covers, so more of the singer and production carries over. It makes rendering slower. Staff can shorten it or turn it off with Renderer hears the original in the ACE Music Flash settings.
        </P>
      </GuideSection>

      <GuideSection title="How Audio Influence works" body="One slider in More Options drives two engine controls at once.">
        <Terms
          rows={[
            {
              term: "Structure context",
              body: `How many rendering steps look at the source. Runs from ${ctxLow} at the left to ${ctxHigh} at the right, so even Reimagined keeps the song form.`,
            },
            {
              term: "Source retention",
              body: `The original take is blended into the starting noise so the tune survives, words and sound come along with it. Runs from ${noiseLow} to ${noiseHigh}, the range the engine authors recommend. Zero on the slider turns it off completely for a pure restyle.`,
            },
          ]}
        />
        <Table
          head={["Slider", "Zone", "Expect"]}
          rows={[
            ["0 to 19", "Reimagined", "Song form and rough chord movement survive, melody and arrangement are new. Big genre jumps like country to metal."],
            ["20 to 39", "Loose cover", "Recognisable hooks, everything else reinterpreted. Pop to jazz, rock to electronic."],
            ["40 to 59", "Balanced", "The default. Melody and phrasing follow the original, sound and instruments follow your Styles."],
            ["60 to 79", "Faithful", "Close melody, close arrangement, new timbre. Rock to indie rock, changing the singer."],
            ["80 to 100", "Close to the original", "Nearly a remaster with a style tint. Use Remaster instead if you want it identical."],
          ]}
        />
        <Note kind="tip" title="Rule of thumb">
          The further apart source and target genres are, the lower the slider. If the result still sounds like the original genre, lower it. If you cannot recognise the song any more, raise it.
        </Note>
      </GuideSection>

      <GuideSection title="Cover controls" body="With Cover picked on an ACE-Step model, four more rows appear in More Options. Source Retention and Tempo join the sliders at the top, Key and Fine Detail sit below with the other switches. Cover V2 adds Guidance and Style Boost under Source Retention. All of them are Auto or off until you touch them, and Reset All puts them back.">
        <Terms
          rows={[
            {
              term: <Ui>Source Retention</Ui>,
              body: "Takes over the take blend half of Audio Influence. All the way left is Auto, which follows the slider above and shows the value it lands on when you hover. It keeps the original take as a whole: tune, sound and words. Keep it at 10 to 20 for new lyrics or a new singer and let Audio Influence carry the structure. Raise it only when the result must stay very close to the recording, above 50 the original words and voice come back.",
            },
            {
              term: <Ui>Guidance</Ui>,
              body: "Cover V2 only. Pushes the edit harder toward your styles. 1.5 brings in a bit more of the new instruments while the melody holds, 2 and up can bend the melody and timing, and 3 sounds about the same as 2 on the HoppouAI models. All the way left is Off, how Cover V2 always worked. Adds a little render time.",
            },
            {
              term: <Ui>Style Boost</Ui>,
              body: "Cover V2 only. Makes the model listen to your style words more than to the lyrics, so the new instruments come through over the original's in the busy parts of the song. 1.5 is a little, 3 is clearly there and the most tested, higher is untested and may start to hurt the vocals. All the way left is Off. Works on top of Guidance and adds no render time.",
            },
            {
              term: <Ui>Key</Ui>,
              body: "Moves the source up or down in semitones before the cover. The row shows the new key next to the shift and the engine is told about it. Two or three semitones either way keeps the character, a full octave is a different instrument.",
            },
            {
              term: <Ui>Tempo</Ui>,
              body: "Speeds the source up or slows it down, 50% to 200%, with the new BPM shown on the right. All the way left is Auto, the original tempo. The cover gets shorter or longer to match. Stay between 80% and 125% unless you want the wobble.",
            },
            {
              term: <Ui>Fine Detail</Ui>,
              body: "Feeds the source to the model without the tokenizer step, the same path Remaster uses. Textures, transients and mix details survive, so the cover stays close to the recording, singer included. Use it for a closer version, a cleaner render or small instrument changes. Turn it off for New singer, New lyrics or a genre jump, it holds the original take in place.",
            },
          ]}
        />
        <P>
          Key and Tempo re-encode the shifted audio for the engine first, the sidebar shows <Strong>Changing the key and tempo of the source</Strong> while that runs. The reference for <Ui>Sound like</Ui> is never shifted, only the material the cover follows.
        </P>
        <Note kind="tip" title="Two recipes that look backwards but work">
          Parody (same tune, new words) on XL Quality: Audio Influence 70 to 80, Source Retention 10 to 20, Fine Detail off, Style Influence 60 to 70, new lyrics with the same section tags and line count. The structure and tune come through the codes, the low retention keeps the old words out. Genre swap on XL Blend: Audio Influence 25 to 40, Source Retention 0 to 10, a LoRA of the target genre, Sound like from that genre, and a caption that leads with genre, instruments and voice. Turbo follows the caption but has no guidance dial, so the style has to win on those terms.
        </Note>
      </GuideSection>

      <GuideSection title="Sound like" body="Next to the Voice pill under an attached source there is a second pill, Sound like. It gives the model a whole song to borrow the sound from, the way Voice lends a singer.">
        <Terms
          rows={[
            { term: "This song, for a closer version", body: "Uses the source as its own reference. The cover keeps more of the original timbre and production on top of the melody, handy when a plain cover drifts too far. Remaster does this by default." },
            { term: "A song from the library", body: "Pick any finished song with saved engine audio. The cover takes its melody and words from the source and its overall sound, mix and timbre from the reference. Remake this track, but sounding like that one." },
          ]}
        />
        <Bullets
          items={[
            <>Voice and Sound like share one reference slot, picking one drops the other. A Voice is a 30 second vocal crop, a Sound like reference is three 10 second slices spread across the picked song.</>,
            <>The strongest combination for a genre swap is an XL model with a LoRA of the target genre, new lyrics with the same section layout, and a Sound like reference from that genre. Styles still matter, describe the target sound as usual.</>,
            <>Remaster ignores both pills, it always references the source itself.</>,
            <>The details panel lists <Strong>Sounds like</Strong> with a link to the reference under Show More.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Which model for covers" body="Every model can cover. They differ in what you can tune and how faithfully they follow.">
        <Table
          head={["Model", "Behaviour on covers", "Pick it when"]}
          rows={[
            [
              "Fast, XL Fast, XL Blend",
              "8 real steps, no guidance control. Style Influence does nothing to the render here. Runo automatically asks for extra steps so Source Retention does not eat into the 8.",
              "You want to roll many variations quickly. XL Fast sounds cleanest.",
            ],
            [
              "Quality, XL Quality",
              "50 steps with guidance. Style Influence maps to guidance 1 to 2.5, kept low on purpose because more guidance garbles the vocals on a cover. Set Source Retention around 60 to keep the original tune.",
              "The cover drifts from your Styles, or the vocals miss lines on Fast models.",
            ],
            [
              "Studio, XL Studio",
              "The untuned base model. Follows melody and chord progression most literally, sounds a little rawer. The only models that can also do stems and layering.",
              "The tune must stay recognisable, or the result feeds a remaster or stems later.",
            ],
          ]}
        />
        <Note kind="warning" title="Turn Steps back to Auto">
          If <Path parts={["Settings", "ACE-Step", "Diffusion steps"]} /> is set to a number, Quality and Studio covers run that many steps instead of 50. Leave it on Auto unless you are deliberately trading quality for time.
        </Note>
      </GuideSection>

      <GuideSection title="Covers with YuE2" body="Pick YuE2 in the model picker and Cover becomes a re-performance instead of an edit. The melody survives, and Audio Influence decides how much of the recording's sound comes along.">
        <Steps
          items={[
            <>Attach the source as usual. Any finished song works, it only needs its audio file, so songs without engine latents are fine here.</>,
            <>The card only offers Cover and the cover goal chips are gone. Audio Influence in More Options works differently here: YuE2 hears a clip of the original first, usually its first chorus, and the slider sets how closely it follows that clip. 0 sings only the transcribed score, higher carries more of the source's singer, groove and mix into the cover, and the whole range still restyles. It only works with Keep arrangement on the transcribed score with no BPM in the style, and it needs the YuE2 audio tokenizer, see the Models section. Style Influence and Weirdness keep working on top of it. Composing takes about twice as long below 100, and about three times with Style Influence above the middle. A Voice or LoRA picked before switching is hidden and left out of the song, and comes back when you switch to an ACE-Step model. Write the target sound in Styles, including the singer you want (warm male vocal, raspy female lead), because YuE2 takes no Voice input.</>,
            <>The Score card has three rows, hover the info icon at the end of a row to read what the selected choice does. The first picks what YuE2 keeps: Melody and chords is the default and keeps the original harmony, so the cover sticks closest to the source, Melody only keeps the tune and lets YuE2 pick chords for the new style. The second picks the arrangement: Keep arrangement is the default and keeps the source's sections, tempo and key, so your lines come in where the original vocals do, and a tempo like 140 BPM in Styles changes the speed. Rearrange for style lets YuE2 write the whole song itself from your style and lyrics, its own melody, tempo, key and sections, so the original's tune is not used, only your lyrics carry over. The third picks how your lyrics meet the score: Fit to sections lays your lyric blocks over the sung sections in order, As written sends them exactly as typed and lets YuE2 place the lines, like Suno. Both work with either arrangement. Transcribe now shows the score before you create, so you can fix wrong notes in the ABC tab, Revert drops your edits and Redo transcription runs the transcriber again.</>,
            <>Leave Lyrics empty to sing the source's words, or write new ones for a parody. With Fit to sections, keep the same number and order of sung sections and roughly the same syllables per line so they land on the tune. If the lines still come in at the wrong places, switch to As written.</>,
            <>
              Create. The sidebar shows <Strong>Transcribing the melody</Strong> first (SheetSage2 listens and writes a score, a few seconds per minute of audio, skipped for Rearrange for style with As written), then <Strong>Writing the score</Strong> if you picked Rearrange for style, then <Strong>Composing the performance</Strong> with the amount of music so far, then the render.
            </>,
          ]}
        />
        <Bullets
          items={[
            <>The score is kept per source song and per Score choice, so a second cover of the same song skips the transcription. Delete the song and the score goes with it. The download button next to it also offers a MIDI file timed to the source recording.</>,
            <>The cover follows the transcribed melody closely but not slavishly. Ornaments, rhythm and octave choices come from the performance, and a new seed gives a new take on the same tune.</>,
            <>If the vocal was buried in the source the transcriber may have heard only instruments, and YuE2 then sings its own line over the hook. Try a cleaner source or an ACE-Step cover instead.</>,
            <>Cover V2, Cover V3, New Render, Mashup, Remaster, Extend, Add Intro, Join, Replace Section and stems always need an ACE-Step model. Switch the picker and the source card unlocks them again.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="The best cover recipe">
        <Steps
          items={[
            <>
              Attach the source and switch the form to <Ui>Advanced</Ui>. Write Styles for the <Strong>target</Strong> sound, not the source. Genre, instruments, vocal style, energy. <Strong>heavy metal, heavily distorted guitars, double bass drums, powerful screaming male vocals, fast, dark</Strong>.
            </>,
            <>Leave Lyrics empty to keep the original words, or paste new ones with the same section layout to change what is sung over the same melody.</>,
            <>
              Pick the <Ui>Restyle</Ui> goal, it starts <Ui>Audio Influence</Ui> at 40 and <Ui>Style Influence</Ui> at 60, the sweet spot for a full genre swap that keeps the tune. Set <Ui>Songs per Create</Ui> to 2 or more in General settings.
            </>,
            <>Run it on XL Fast first. It takes seconds and tells you whether the prompt and slider are in the right zone.</>,
            <>Too much of the old genre left: lower Audio Influence by 15. Cannot hear the song any more: raise it by 15. Target genre too weak: switch to XL Quality and raise Style Influence to 80.</>,
            <>
              Happy with the structure but not the sound? Send the cover itself through <Ui>Remaster</Ui> on Quality or Studio for a cleaner final render, or cover the cover for a second push in the same direction.
            </>,
            <>
              Add a <Ui>Voice</Ui> if you want a specific singer on it, or <Ui>Sound like</Ui> with a song from the target genre so the whole production leans that way. Both work with every mode except Remaster.
            </>,
          ]}
        />
        <Bullets
          items={[
            <>
              Check what a finished cover actually used: open the details panel, press <Ui>Show More</Ui> under Styles. Audio Influence, Style Influence, any Source Retention, Key, Tempo or Fine Detail you changed, the Sound like reference and the Seed are listed, and the <Strong>Cover of</Strong> card links back to the source.
            </>,
            <>
              Reuse a seed you liked by typing it into <Ui>Seed</Ui> under More Options (or under <Path parts={["Settings", "Personal", "Seed"]} /> for every song), then change one thing at a time. Remember to clear it afterwards.
            </>,
            <>Covers of covers work, and are the way to make big jumps in two smaller hops when a single hop loses the song.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Extend and Replace tips">
        <Bullets
          items={[
            <>
              Extend shows the whole possible reach on the waveform. The lit part is the existing song, the marker is the new end. Default is your <Path parts={["Settings", "Personal", "Extend length"]} />.
            </>,
            <>Extensions carry the source's tempo, key and style, so a strong Styles change on Extend is a bad idea. Use Cover for that, then Extend the cover.</>,
            <>Replace Section works on 3 seconds to 90 seconds. Give the handles a little slack on both sides so the join has room to blend.</>,
            <>Both are also the way to fix a single bad line: replace just that section, with the corrected full lyrics in the Lyrics box.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Extract Stems" body="Split a finished song into vocals, drums, bass and the rest, the same way UVR does it.">
        <Steps
          items={[
            <>
              Open the song menu, <Path parts={["Edit", "Extract Stems"]} />. Works on any finished song, including uploads and covers.
            </>,
            <>
              <Ui>Auto split</Ui> pulls out {autoParts.uvr.map((p) => sepLabels[p]).join(", ")} in one go and skips any that come out silent.
            </>,
            <>
              <Ui>Split from mix</Ui> takes one part, like Lead Vocal or Drums, and gives you that part plus <Strong>Everything but</Strong> it. Lead Vocal plus Everything but Lead Vocal is the karaoke track with the backing vocals still in.
            </>,
            <>
              <Ui>Advanced split</Ui> lets you tick exactly the parts you want. <Ui>Remove reverb</Ui> takes the room and echo off the vocal stems and hands you the reverb as its own track.
            </>,
          ]}
        />
        <Bullets
          items={[
            <>Stems land in the Library as their own rows titled after the source, like <Strong>My Song (Lead Vocal)</Strong>, with a Stem badge. The Hide stems filter tucks them away.</>,
            <>The source song gets a <Ui>Stems</Ui> block on its page and in the details panel: one row per stem with play, download and its own menu, plus <Ui>Download all</Ui> which zips every finished stem.</>,
            <>
              <Ui>Separate with</Ui> picks what does the splitting. <Ui>Stem Fission</Ui> is Meta's model for vocals, drums, bass and other, <Ui>UVR models</Ui> know the most parts. The default, the model size and Fast splitting are under <Path parts={["Settings", "Models", "Stem splitting"]} />.
            </>,
            <>Splitting Lead Vocal, Backing Vocals or Dry Vocals is quicker when the song already has a vocal stem from the same splitter and size. Runo starts from that one instead of splitting the song again.</>,
            <>On a stem, <Path parts={["Edit", "Remove Reverb and Echo"]} /> takes off the reverb, the echo, both, or all effects. You get a clean copy and what was taken off by itself, both next to the song's other stems. It is made for vocals.</>,
            <>In Studio the stems play while they are still being split, and the original track mutes itself once they are ahead of the playhead.</>,
            <>Both take the stems out of the real audio instead of generating them, so they line up sample for sample and add back up to the original.</>,
            <>It runs on the GPU and does not need a Studio model.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Add Stem" body="The opposite direction: describe a new part and the Studio model plays it along to the finished song.">
        <Steps
          items={[
            <>
              Song menu, <Path parts={["Edit", "Add Stem"]} />. Pick which part to add from the twelve tracks.
            </>,
            <>
              Describe it: instrument, sound, playing style and where it sits, like <Strong>funky wah guitar riff, syncopated, plays in the chorus</Strong>. The placeholder shows an example for each track. For Vocals or Backing Vocals you also write the lyrics the new voice sings.
            </>,
            <>Pick Studio or XL Studio and hit <Ui>Add</Ui>. One full render, same length, tempo and key as the source.</>,
          ]}
        />
        <Note kind="info" title="What comes back">
          A new row titled <Strong>Song (+ Guitar)</Strong> with a Layer badge. It is the whole song re rendered with the new part on top, not the part on its own. Want the part alone? Run Extract Stems on the layered version and pull that track out.
        </Note>
      </GuideSection>

      <GuideSection title="Add Instrumental" body="Keeps the singing and plays a whole new band around it, like recording a vocal and handing it to a different group of musicians.">
        <Steps
          items={[
            <>
              Song menu, <Path parts={["Edit", "Add Instrumental"]} />. Tick the instruments you want, drums, bass, guitar and keyboard are on by default.
            </>,
            <>Describe the new sound in the style box, or leave it empty to keep the song's own styles.</>,
            <>Pick Studio, XL Studio or Turbo Studio and hit <Ui>Add instrumental</Ui>. The vocals are pulled out of the song first, then the new band is built around them at the same tempo, key and length.</>,
            <>On Turbo Studio and other 8 step merges a <Ui>Max Mode</Ui> switch shows up. It renders at 16 steps instead of 8 for a cleaner band and takes a bit longer.</>,
          ]}
        />
        <Note kind="info" title="Good to know">
          Run it on a Vocals stem from Extract Stems and the separation step is skipped. The singing is re rendered together with the new band, so it can come out slightly different from the original take. Instrumentals have nothing to build under, so the menu item is greyed out for them.
        </Note>
      </GuideSection>

      <GuideSection title="Crop, Reverse, Adjust Speed, Fade In, Fade Out, Normalize Volume" body="Plain audio edits, no model involved. Each one makes a copy of the song with an Edit badge and leaves the original alone.">
        <Terms
          rows={[
            { term: "Crop", body: "Drag the handles or type the start and end times to keep only that part, at least 1 second long. The play button only plays the selection. The ends are cut clean, so trim at a quiet spot or add a Fade Out afterwards." },
            { term: "Reverse", body: "Plays the whole song backwards. Runs straight from the menu, no dialog." },
            { term: "Adjust Speed", body: "0.5x to 2x with presets at 0.75, 1.25 and 1.5. Keep pitch on (the default) changes only the tempo. Off gives the tape effect where faster is higher. The copy's tempo is updated to match, and its key is cleared when the pitch moved." },
            { term: "Fade In", body: "Fades up from silence over the first 0.5 to 30 seconds." },
            { term: "Fade Out", body: "Fades down to silence over the last 0.5 to 30 seconds." },
            { term: "Normalize Volume", body: "Brings the song to a normal streaming level and keeps the peaks just under the top, one fixed volume change with no compression. Songs mastered too loud stop clipping, quiet ones come up a little. If it is already at a normal level nothing is made." },
          ]}
        />
        <P>
          Edits take a few seconds. The copy is re encoded for the engine when it finishes, so you can cover, extend or split a cropped, reversed or sped up version like any other song. If the engine is off the copy still plays but cannot be a source until you import it again.
        </P>
      </GuideSection>
    </>
  );
}
