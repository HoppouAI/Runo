import { Bullets, GuideSection, Kbd, Note, P, Path, Steps, Strong, Table, Terms, Ui } from "../guide-ui";

export function CreateSection() {
  return (
    <>
      <GuideSection title="Simple and Advanced" body="The two tabs at the top of the Create form decide how much you write yourself.">
        <Terms
          rows={[
            {
              term: <Ui>Simple</Ui>,
              body: "One box, Song Description. Describe the vibe, story, genre and mood in plain words. The composer turns it into a full style prompt, structure and lyrics. Best when you have an idea but not the words.",
            },
            {
              term: <Ui>Advanced</Ui>,
              body: "Two boxes. Styles is the sound (genre, instruments, vocal type, mood, era, production). Lyrics is exactly what gets sung, with section tags. Best when you already know what you want.",
            },
          ]}
        />
        <P>
          In Simple mode a <Ui>+ Lyrics</Ui> button lets you paste your own lyrics while still describing the song loosely. The <Ui>Instrumental</Ui> toggle on either card removes vocals entirely and greys out the lyrics box.
        </P>
      </GuideSection>

      <GuideSection title="Writing a good style prompt" body="Styles is the single biggest lever. Specific beats vague, every time.">
        <Bullets
          items={[
            <>
              Combine dimensions: genre, mood, instruments, vocal character, era, production. <Strong>sad piano ballad, breathy female vocal, sparse strings, intimate, lo-fi warmth</Strong> lands far closer than <Strong>a sad song</Strong>.
            </>,
            <>Texture words work: warm, crisp, airy, punchy, raw, polished, muddy, bright.</>,
            <>References work too: 80s synthwave, 90s grunge, modern trap, bedroom pop.</>,
            <>
              Do not put tempo, key or BPM in Styles. The composer picks them, and you can edit them afterwards in <Path parts={["Song menu", "Manage", "Song Details"]} />. Tempo in words is fine: slow, mid tempo, driving, up tempo.
            </>,
            <>
              Avoid contradictions like classical strings plus hardcore metal in one line. If you want both, describe an evolution: <Strong>starts as soft strings, turns into heavy metal halfway, ends as hip hop</Strong>. To make one side win, repeat its words.
            </>,
            <>
              Styles and Lyrics must tell the same story. A <Strong>[Guitar Solo]</Strong> tag wants a guitar in Styles, a <Strong>[Chorus - whispered]</Strong> wants a hushed vocal described, an <Strong>intimate piano ballad</Strong> should not carry <Strong>[Drop]</Strong> tags. The model is bad at settling arguments between the two boxes.
            </>,
            <>How much you write sets how much freedom the model has. Three words leave room for surprises, a full paragraph pins the result down. Both are valid, pick on purpose.</>,
            <>Iterate in small moves. Change one thing in Styles (tempo word, mood, an instrument) or one section of the lyrics between runs, not everything at once, or you cannot tell what helped.</>,
            <>The chips under the Styles box add a genre with one click, the refresh button rolls new suggestions.</>,
          ]}
        />
        <P>
          Two shortcuts live on the Styles card. The glowing <Ui>Enhance</Ui> sparkle under the box takes whatever you typed, even three words, and rewrites it into a full paragraph like the ones above. It keeps every element you asked for (genre, instruments, vocal gender, language) and adds
          the missing dimensions. When lyrics are in the box it reads them for mood and delivery too. With a song attached for a cover, remaster or extend, it also reads that song's description and follows the cover goal you picked on the audio card: Restyle lets your prompt decide the singer, New instruments keeps the singer and rewrites the arrangement, New singer keeps the arrangement and swaps the voice, New lyrics keeps the whole sound. An undo arrow appears next to it until you edit the text again. Who does the rewriting is chosen under <Path parts={["Settings", "AI", "Writing helpers"]} />.
        </P>
        <P>
          The library icon in the card header opens your styles, with a switch at the top. <Ui>Notes</Ui> lists every style prompt in your notes, and picking one only fills the Styles box, the lyrics in that note stay where they are. <Ui>Saved</Ui> is your saved styles. Press <Ui>+</Ui> to keep what is in the box under a name, click a row to load it into the box, hover a row to rename or delete it, and search when the list gets long. The saved list also lives under the <Ui>Styles</Ui> tab in the Library.
        </P>
      </GuideSection>

      <GuideSection title="Writing lyrics" body="Lyrics are a script for time, not just words.">
        <P>Section tags in square brackets tell the model what each part is and how to perform it. Leave a blank line between sections.</P>
        <Table
          head={["Tag", "What it does"]}
          rows={[
            ["[Intro], [Verse], [Pre-Chorus], [Chorus], [Bridge], [Outro]", "Song structure. [Verse 1], [Verse 2] work too. Tags alone push the model into song form instead of a loop."],
            ["[Chorus - anthemic], [Bridge - whispered]", "A dash after the tag adds one performance hint. One hint per tag, a stack like [Chorus - anthemic - harmonies - epic] gets sung as words."],
            ["[raspy vocal], [falsetto], [powerful belting], [spoken word], [harmonies], [call and response], [ad-lib]", "Vocal hints, on their own line or after a dash."],
            ["[Guitar Solo], [Piano Interlude], [Drum Break]", "Instrumental sections inside a vocal song. Name the instrument in Styles too."],
            ["[Build], [Drop], [Breakdown], [high energy], [low energy], [Fade Out]", "Energy changes and endings."],
            ["[Instrumental]", "No vocals at all. The Instrumental toggle writes this for you."],
            ["[Intro - ambient] [Main Theme - piano] [Climax - powerful] [Outro - fade out]", "An instrumental with a shape: tags only, no words under them, Instrumental toggle off. Repeat the instruments in Styles."],
            ["(backing words)", "Text in parentheses is sung as background vocals or harmonies. Short echoes like (ooh) or (together), not whole lines."],
            ["WORDS IN CAPS", "Sung louder, shouted. Once or twice per song."],
            ["Feeeling so aliiive", "Repeated vowels stretch a note. Works sometimes, gets mispronounced sometimes."],
          ]}
        />
        <Bullets
          items={[
            <>Six to ten syllables per line, and lines in the same slot of each verse within a syllable or two of each other. The model lands syllables on beats, a fourteen syllable line next to a four syllable one comes out garbled.</>,
            <>Think rhythm, not prose. Short percussive phrases, a hook that comes back word for word, room to breathe at the end of each line. Repetition is a feature here.</>,
            <>Stick to one image per song. Water, then fire, then flying in three verses reads as random. Piles of vague adjectives (neon skies, electric hearts, endless dreams) read as generated.</>,
            <>Keep sections clean. Verse lines belong to the verse, the chorus is the chorus every time, a blank line between sections.</>,
            <>Leave the box empty and the composer writes lyrics that fit your Styles. Set the language under <Path parts={["Settings", "Personal", "Lyrics language"]} />.</>,
            <>
              Or ask for them: the gold wand in the bottom left of the Lyrics box opens a prompt. Type something like <Strong>a country song about my truck breaking down in the rain</Strong>, or pick a suggestion chip, and press <Kbd>Enter</Kbd>. The lyrics land in the box with section tags, and if Styles or Song Title were empty they get filled in too. An undo arrow in the card header brings your old text back. Who writes is chosen under <Path parts={["Settings", "AI", "Writing helpers"]} />, the built in composer follows the request loosely, the Local LLM, OpenAI and Gemini follow it closely.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="More Options" body="The sliders and quick settings under the text cards. Sliders sit at the top, the choices, steppers, switches and inputs follow below. Hover the label for a hint, the small text on the right names the current zone.">
        <Note kind="tip" title="Exact values">
          Double click the value on the right of any slider to type an exact number instead of snapping to the ticks. Enter keeps it, Escape cancels. Clicking the value no longer resets the slider. Once a slider sits away from its default a small reset arrow appears next to its label, click it to jump back.
        </Note>
        <Table
          head={["Control", "What it changes", "Zones"]}
          rows={[
            ["Weirdness", "How adventurous the composer gets with structure, melody and lyrics. Low is safe and predictable, high is chaotic. On YuE2 it is how freely the score gets performed.", "Very predictable, Safe, Expected results, Experimental, Chaotic"],
            ["Style Influence", "How strictly the result follows your Styles text. On Quality and Studio models it also drives the diffusion guidance. On YuE2 anything above the middle turns on text guidance.", "Loose, Light, Moderate, Strong, Strict"],
            ["Guidance", "Advanced view, new songs on the 8 step models only. Makes the render follow your Styles harder, the way Style Influence already does on Quality and Studio models. The 8 step models are trained to work without it, so 1.25 to 1.5 is plenty, higher can sound harsh. Makes the render take longer. Overrides the server's Guidance setting for that song.", "Off, then 1.25 to 3"],
            ["Audio Influence", "Only with a Cover or Cover V3 source. On an ACE-Step Cover it sets how much of the original survives, on Cover V3 how long the model keeps listening to the original before it finishes the song on its own, on a YuE2 cover how closely it follows a clip of the original it hears first. See the Covers section.", "Reimagined, Loose cover, Balanced, Faithful, Close to the original"],
            ["Source Retention", "Cover only. How much of the original take the render starts from, tune, sound and words together. All the way left is Auto, which follows Audio Influence. Keep it low for new lyrics or a new singer. Details in the Covers section.", "Auto, or Fresh start to Almost the same take"],
            ["Tempo", "Cover only. Speeds the source up or slows it down before the cover, the new BPM is shown on the right and the length changes to match. All the way left is Auto, the original tempo.", "Auto, or 50% to 200%"],
            ["Duration", "Target length in seconds, 30 to 600. Auto lets the composer decide, on Cover V3 and Flash covers each take gets its own length around the original's, scaled to your lyrics with room for an intro. Hidden when a source song sets the length and on YuE2, where the lyrics decide.", "Auto or a number"],
            ["New Song Goes", "Cover V3 only. Whether the model writes the new song as if it comes after the original or before it, like Add Intro does. Both return only the new song, they just come out differently, so try both.", "After or Before"],
            ["Exclude Styles","Styles the composer should steer away from, like autotune or trap drums. It shapes the melody, structure and arrangement it writes, the sound itself still follows your Styles. Only shows when the composer runs, so not on covers and edits, and not on YuE2.", "Free text"],
            ["Vocal Gender", "Adds male vocals or female vocals to the style prompt. Click again to clear.", "Male, Female"],
            ["Key", "Cover only. Shifts the source up or down in semitones before the cover, the new key is shown next to it.", "-12 to +12 semitones"],
            ["Fine Detail", "Cover only. Skips the tokenizer step on the source so textures and mix details survive, the same path Remaster uses. Keeps the original singer too, turn it off for a voice or lyrics change.", "Standard, Keep the source texture"],
            ["Planning", "YuE2 only, without a source or an attached score. What the model writes down before it sings. Full score is melody and chords, Melody is just the vocal line, None goes straight to audio. Covers pick between melody only and melody and chords in the Audio card instead.", "Full score, Melody, None"],
            ["Render Quality", "YuE2 only. Fast is 16 render steps for auditioning, Quality is 32, the model's default. Composing time is the same either way.", "Fast, Quality"],
            ["Max Mode", "Renders at 16 steps instead of 8 on the 8 step models (Fast, XL Fast and XL Blend) for a little more detail. It only adds a few seconds, most of the time goes to decoding the audio either way. Hidden on the 50 step models, which already take the long way. A Diffusion steps override that staff set for the server wins over it. Songs made with it say Max Mode On in the details panel.", "Off or On"],
            ["Songs", "How many versions this Create makes. Starts on the Songs per Create value from General settings, the pick here wins for the form until you reset.", "1 to 4"],
            ["Seed", "Type a number to reproduce a song exactly with the same prompt, model and settings, extra songs count up from it. The dice rolls a random seed you can keep. Empty means fresh noise every time, unless a Seed is set on the General tab in Settings, which then applies. A number here always wins.", "Random or a number"],
            ["LoRA", "Pick a LoRA add-on for the sound model. The button opens the picker, the x removes it. Cards made for a different model family than the one picked top right are greyed out. See the Models section.", "None or a name"],
            ["LoRA Strength", "Only with a LoRA picked. 100 is how it was trained, lower blends it in gently, up to 150 pushes harder and can add artifacts.", "Off, Subtle, Light, As trained, Strong, Overdriven"],
            ["DiT LoRA", "Flash only. A second add-on for the part of Flash that turns the written song into sound, so it changes the instruments, mix and voice tone and leaves the melody and words alone. It has its own strength slider and works together with the LoRA above it. Does nothing on songs that render with YuE2.", "None or a name"],
          ]}
        />
        <Note kind="info" title="Defaults are the sweet spot">
          Weirdness 50 and Style Influence 50 match the engine authors' defaults. The reset arrow on the card puts everything back, including Songs, Seed, the cover rows and the YuE2 rows. Songs remember what you used, open the details panel and hit Show More to see it.
        </Note>
      </GuideSection>

      <GuideSection title="Everything else on the form">
        <Terms
          rows={[
            { term: "Model picker", body: "Top right of the form. Only installed models are selectable, the rest say Not installed. YuE2 is a different engine in the same list, picking it hides the controls it does not use (Duration, Voice, LoRA) and limits the source card to Cover. A voice, sound reference, LoRA or ACE-Step only audio mode you picked earlier is kept but left out while YuE2 is picked, and comes back when you switch back. Details in the Models section." },
            { term: "Audio", body: "Browse your library, Upload a file, Record a clip or import from YouTube to use as a source. Dropping an audio file anywhere on the page does the same as Upload. Once attached, the card switches to Cover mode with a waveform and a row of cover goals (Restyle, New instruments, New singer, New lyrics) that set up the sliders and boxes for what you want to change." },
            { term: "YouTube", body: "Paste a video link and the audio is downloaded on this machine and imported like an upload. It reads the video first so you can check the title and length, then Import closes the window and the download finishes in the background, watch the sidebar until the song shows up in your Library. Longer than 10 minutes cannot be used as a source. The first import downloads the downloader itself (about 17 MB) once. Only links you have the right to use." },
            { term: "Voice", body: "Attach a saved voice so the singer sounds like a specific song you picked. Remove it with the x on the chip." },
            { term: "Sound like", body: "Shows next to Voice once a source is attached. Hands the model a whole song to borrow the sound from, either the source itself for a closer version or any song from the library. Voice and Sound like share one slot. Details in the Covers section." },
            { term: "Song Title", body: "Optional. Left empty, the title comes from the first lyric line or the style prompt, and a cover keeps the original's name. The lyrics writer only names brand new songs, never covers or edits, and its name goes away if you undo or clear those lyrics. Cleared after each Create." },
            { term: "Save to", body: "The workspace the songs go into. Only shows a picker when you have more than one workspace." },
            { term: "Clear All", body: "Trash icon next to Create. Wipes text, audio, voice, sound reference, LoRA and sliders back to defaults." },
          ]}
        />
      </GuideSection>

      <GuideSection title="What happens after Create">
        <Steps
          items={[
            <>The engine starts if it was stopped. The sidebar badge shows the phases: compose, render, decode, save. Decode turns the finished latents into audio, save encodes the MP3s (all clips at once) and writes them to disk.</>,
            <>
              With YuE2 the phases are analyze (covers only, the melody gets transcribed), compose (the score, then the performance, with notes and music time counting up), render, decode and save, followed by a short Preparing the songs for remixing step that gives the songs ACE-Step latents.
            </>,
            <>
              Rows appear in the Library right away with a shimmer while they render. For text prompts the composer runs once per song, so each version gets its own lyrics and structure.
            </>,
            <>When a song finishes it gets a duration, art, a seed and the full request saved with it, so you can reproduce or tweak it later.</>,
            <>
              Failed songs stay in the list with the error. Use <Path parts={["Remix", "Reuse Prompt"]} /> on any song to load its text back into the form, along with the LoRA it was made with.
            </>,
          ]}
        />
      </GuideSection>
    </>
  );
}
