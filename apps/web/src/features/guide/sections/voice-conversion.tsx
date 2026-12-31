import { Bullets, GuideSection, Note, P, Path, Steps, Strong, Terms, Ui } from "../guide-ui";

export function VoiceConversionSection() {
  return (
    <>
      <GuideSection title="What it does" body="Takes singing you already have and sings it again as someone else.">
        <P>
          The melody, timing and words stay the same, only the person changes. It uses <Strong>voice models</Strong> made with HSVC or RVC. Those are not the same as the Voices in your library, which only nudge how a new song sounds.
        </P>
        <Note>Only convert voices you have the okay to use.</Note>
      </GuideSection>

      <GuideSection title="Converting a song or a vocal">
        <Steps
          items={[
            <>
              Open <Ui>Voice Conversion</Ui> in the sidebar and pick a voice from the menu at the top. The first time, press <Ui>Upload a Voice</Ui> in there and give it the .pth of the voice. If an RVC voice came with an .index, pick both files at once.
            </>,
            <>
              Add the audio: <Ui>Browse</Ui> your library, <Ui>Upload</Ui>, <Ui>Record</Ui> or <Ui>YouTube</Ui>. <Ui>Convert Voice</Ui> in the Edit menu of a song brings you here with it filled in.
            </>,
            <>
              Say what is in it. With <Ui>Full Song</Ui>, Runo pulls the vocals out, changes the voice and puts the music back. With <Ui>Just Vocals</Ui> it goes straight to the new voice.
            </>,
            <>
              Pick a pitch and press <Ui>Convert</Ui>. The result shows up under Conversions and in your library.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Pitch" body="The one setting that matters most.">
        <P>
          A voice sounds wrong when it has to sing far outside the range it was trained on. Go <Strong>Octave Up</Strong> to put a low singer into a high voice and <Strong>Octave Down</Strong> for the other way around. Whole octaves keep the key, so the music does not have to move. With any other amount on a full song, the music moves with it.
        </P>
      </GuideSection>

      <GuideSection title="Advanced" body="Switch to Advanced at the top to get these.">
        <Terms
          rows={[
            { term: "Index Rate", body: "How much of the index to use. It pulls the way words are said toward the recordings the voice was trained on. 0 is off, too high can blur words. RVC voices need their .index for this, HSVC keeps it inside the .pth." },
            { term: "Protect", body: "RVC voices only. Keeps the index away from breaths and sounds like s and t, so they stay clear." },
            { term: "Match Volume", body: "RVC voices only. Makes the new voice get louder and quieter where the original does." },
            { term: "Breath", body: "HSVC voices only. How loud the breathy part of the voice is. 100% is how it was trained." },
            { term: "Seed", body: "The same number gives the same result. Leave it empty for a new one every time." },
            { term: "Keep the Music", body: "Off gives you only the new vocal, without the song under it." },
            { term: "Lead Vocal Only", body: "Leaves the backing vocals as they were, so the harmonies do not all turn into the same person." },
            { term: "Remove Reverb First", body: "Echo confuses the conversion. Turn it on when the result sounds blurry or doubled. Delays and repeats go too when the echo remover is installed. It takes a while the first time, after that Runo remembers the cleaned vocal for two weeks." },
          ]}
        />
        <P>
          <Ui>Reuse Voice Settings</Ui> under Remix in the menu of a converted song brings all of this back.
        </P>
      </GuideSection>

      <GuideSection title="In Studio" body="Right click a vocal track or a clip and pick Convert Voice.">
        <Bullets
          items={[
            <>The new voice lands on its own track right above the old one, with the same effects, pitch correction, volume, pan and automation.</>,
            <>Right clicking the track converts every clip on it. Right clicking a clip converts that one, or all the ones you selected.</>,
            <>It converts the plain recording, before the effects, so you can keep changing them after.</>,
            <>
              The original gets muted when the new one is in. Turn off <Ui>Mute the original track</Ui> to stack both voices.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Training a voice" body="Make a new voice from recordings of one person, without leaving Runo.">
        <P>
          This is an extra that staff can install in <Path parts={["Settings", "Voice conversion"]} />. When you do not see <Ui>Train a New Voice</Ui> in the voice menu, the server does not have it. You can still upload voices trained somewhere else.
        </P>
        <Steps
          items={[
            <>
              Open the voice menu at the top, press <Ui>Train a New Voice</Ui> and name it.
            </>,
            <>
              Add recordings from your <Ui>Library</Ui>, <Ui>Upload</Ui> files or <Ui>Record</Ui> yourself. 5 to 10 minutes of one person works well. Echo and other people in there end up in the voice.
            </>,
            <>
              Songs with music work too. Leave those on <Ui>Has Music</Ui> and Runo pulls the vocals out first.
            </>,
            <>
              Pick <Ui>RVC</Ui> or <Ui>HSVC</Ui>. RVC voices also open in other RVC apps, HSVC ones can be trained further in Runo later.
            </>,
            <>
              Pick how long to train and press <Ui>Start Training</Ui>. You can close Runo in the meantime.
            </>,
          ]}
        />
        <Bullets
          items={[
            <>Training keeps a little of your audio back and checks the voice on it. When that stops getting better, it ends by itself and keeps the best version.</>,
            <>
              The graph in the <Ui>Training</Ui> tab shows those checks, lower is better. It marks where the voice leveled off, where it started to overtrain and which step yours is from. While it runs you also see when it will likely stop.
            </>,
            <>
              An RVC voice starts from a <Ui>Pretrained model</Ui>. Original is the safe pick. The others are worth a try when you have few recordings. You only see the ones staff installed, and no choice at all when there is just one. Runo picks the sample rate by listening to your recordings, <Ui>Sample Rate</Ui> under <Ui>More Options</Ui> overrides it.
            </>,
            <>
              <Ui>Stop</Ui> keeps the best version so far, and <Ui>Resume Training</Ui> continues from there. The button is on the voice in <Ui>My Voices</Ui> too. The progress is kept for two weeks.
            </>,
            <>
              <Ui>Train Further</Ui> in the menu of a voice, or next to a finished training, starts from the HSVC voice you have. You only get a new one when it comes out better, and the old one stays either way. New recordings of the same person help the most.
            </>,
            <>Songs go first. Training waits for the queue to empty, and pauses when a new song comes in.</>,
          ]}
        />
        <Note>Only train a voice when the person it belongs to is okay with it. HSVC voices, and RVC voices that start from TITAN, are for non commercial use.</Note>
      </GuideSection>

      <GuideSection title="Your voices">
        <Bullets
          items={[
            <>Only you can see and use the voices you upload.</>,
            <>
              They are under <Ui>My Voices</Ui>. Star the ones you use most, and use the menu to rename one, leave yourself a note or delete it.
            </>,
            <>A clip can be up to 10 minutes long.</>,
            <>
              If the page says something is missing, staff can download it there or in <Path parts={["Settings", "Voice conversion"]} />.
            </>,
          ]}
        />
      </GuideSection>
    </>
  );
}
