import { Bullets, GuideSection, Kbd, Note, P, Strong, Terms, Ui } from "../guide-ui";

export function StudioSection() {
  return (
    <>
      <GuideSection title="Your projects" body="The Studio page has your projects, and the ones you were invited to.">
        <Bullets
          items={[
            <>
              <Ui>New folder</Ui> makes a folder or a group. A folder opens like a page and can have folders in it. A group stays open on the page, good for an album or an EP.
            </>,
            <>Drag a project onto a folder or group, or pick <Strong>Move to</Strong> in its menu. Deleting a folder never deletes the projects in it.</>,
            <>
              <Ui>Select</Ui> moves or deletes many projects at once. Projects someone else owns can be moved like this, but not deleted. Pick <Strong>Leave project</Strong> in their menu instead.
            </>,
            <>
              Deleted projects stay in the <Ui>Trash</Ui> for 30 days. Put one back from there, or delete it for good.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Working together" body="Invite people into a project and work on it at the same time.">
        <P>
          Click <Ui>Invite</Ui> at the top of a project and send the link. Whoever opens it signs in, joins and finds the project on their own Studio page. You see who is there, and changes show up for everyone as they happen.
        </P>
        <P>Everyone's mouse shows with their name, on the same beat and track even if you scrolled or zoomed somewhere else. When someone records audio, the take grows on their track while they sing, and turns into the finished clip when they stop.</P>
        <P>
          In <Ui>Lyrics and Notes</Ui> you see everyone's cursor in their own color, with their name while they type, and what they select is marked too. You can write at the same time.
        </P>
        <P>
          Turn on <Ui>Sync</Ui> at the top of the project to listen together. It works between everyone who has it on: when one of you plays, stops or jumps somewhere, it happens for all of you, so you hear the same thing at the same time. The click of the metronome stays your own. While you record, nobody else can stop your playback.
        </P>
        <P>Mute, solo, the loop and minimized tracks, folders and effects are your own in a shared project, so you can solo a track without changing what the others hear. When two or more of you have <Ui>Sync</Ui> on, those are shared between you too, and whoever comes in last gets what the others have.</P>
        <P>The owner picks what the link allows, and can change it for each person at any time:</P>
        <Terms
          rows={[
            { term: "Edit", body: "Record, add tracks and change anything. Without it they can only listen, with their own mute and solo." },
            { term: "Export", body: "Download the mix and the stems." },
            { term: "Copy", body: "Duplicate it into their own projects." },
            { term: "Invite", body: "Share the invite link. New links are off for others until you allow it." },
          ]}
        />
        <P>
          Only the owner can delete a shared project. Everyone can pick <Strong>Leave project</Strong>, also the owner: then it goes to whoever joined first after them, with everything in it. To pick someone yourself and stay in, click <Ui>Invite</Ui>, open the menu next to their name and pick <Strong>Make owner</Strong>.
        </P>
        <Note>Anyone who can listen could still record what they hear. Turning the link off keeps new people out, and Remove takes someone out of the project.</Note>
      </GuideSection>

      <GuideSection title="Exporting" body="Export at the top of a project downloads the mix or the stems. Pick the file type first, Studio remembers it.">
        <Terms
          rows={[
            { term: "WAV", body: "Full quality and big files. Best for more editing." },
            { term: "MP3", body: "Small files at 320 kbps that play everywhere." },
            { term: "M4A", body: "Small files at 256 kbps AAC, good for Apple devices." },
          ]}
        />
        <P>
          For a single track or clip, use <Ui>Export as</Ui> in its menu.
        </P>
      </GuideSection>

      <GuideSection title="Playing and looping" body="The transport is at the top, the loop bar sits above the bar numbers.">
        <Bullets
          items={[
            <>
              <Kbd>Space</Kbd> plays and pauses. Pausing takes the playhead back to where you started, so you can hear the same part again right away.
            </>,
            <>Drag on the empty strip above the bar numbers to draw a loop. Drag its middle to move it and its ends to resize it, and click it to turn it on or off.</>,
            <>
              Click a number to type it in, like the tempo, a volume or the value under a knob. <Kbd>Enter</Kbd> keeps it and <Kbd>Esc</Kbd> puts the old one back.
            </>,
            <>The view follows the playhead until you scroll somewhere else while it plays.</>,
            <>The exit button at the top left takes you back to Runo. Click it twice, so you don't leave by accident.</>,
            <>
              Right click the strip to loop the selected regions or the whole song. Hold <Kbd>Ctrl</Kbd> while dragging to ignore the grid.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Moving and lining up regions" body="Drag a region along its track or onto another one.">
        <Bullets
          items={[
            <>Drag straight up or down and it keeps its exact time, even when it was cut between two grid lines.</>,
            <>Dragging sideways snaps to the grid, the start and end of other regions, the playhead and the loop. A line shows what it caught on. Trimming and repeating snap the same way.</>,
            <>
              Hold <Kbd>Ctrl</Kbd> to place it freely, or press <Kbd>G</Kbd> to turn snapping off. Hold <Kbd>Alt</Kbd> to drag a copy.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Generating songs and covers" body="Open Generate at the bottom of a project. It uses ACE Music Flash.">
        <Bullets
          items={[
            <>
              <Ui>New song</Ui> has the same boxes as the Create page: lyrics, styles, the lyrics helper, the enhance button, notes and saved styles. <Ui>Simple</Ui> only needs a description.
            </>,
            <>
              The tracks show up as soon as you press <Ui>Create</Ui> and you can play the song while it is still being made. Everyone in a shared project hears it too.
            </>,
            <>
              <Ui>Match Project</Ui> asks for your tempo and key. The result can still be 1 or 2 bpm off, so check it in <Ui>Results</Ui>. In an empty project the project takes the tempo and key of the song.
            </>,
            <>
              <Ui>Cover</Ui> starts from a track, the whole mix, a song in your library, a file or a YouTube link. You can also right click a track or a clip and pick <Ui>Cover This Track</Ui> or <Ui>Cover This Clip</Ui>.
            </>,
            <>
              <Ui>Keep it</Ui> follows the original melody and chords, <Ui>Remix</Ui> writes a new arrangement and <Ui>Loose</Ui> only listens to it.
            </>,
            <>
              Covering an instrument track or clip uses the track's own tempo, and Runo listens to it for the melody, chords and sections. An imported MIDI file is covered at the tempo saved in it, even when your project is set to something else. <Ui>Audio Influence</Ui> starts at 0 so the instrument's own sound doesn't carry over, and it starts as an instrumental. Turn <Ui>Instrumental</Ui> off and add lyrics to have the melody sung.
            </>,
            <>
              A cover of a track lands where the original starts. <Ui>Mute Original</Ui> mutes the old one when the cover can be heard, and <Ui>Original Length</Ui> asks for the same length.
            </>,
            <>
              Every version gets its own track, and only the first one plays. Press <Ui>Use</Ui> in <Ui>Results</Ui> to switch to another, or the X to stop one you do not want.
            </>,
          ]}
        />
        <P>Everything you generate is saved to your library too.</P>
      </GuideSection>

      <GuideSection title="Removing reverb and echo" body="Right click a vocal track or a clip and pick Remove Reverb and Echo.">
        <Bullets
          items={[
            <>Pick what goes: the reverb, the echo, both, or all effects. The clean copy lands on its own track right above, with the same effects.</>,
            <>
              Turn on <Ui>Keep the reverb on its own track</Ui> to get what was taken off as a second track, so you can turn it back up a little later.
            </>,
            <>Right clicking the track does every clip on it. Right clicking a clip does that one, or all the ones you selected.</>,
            <>
              What you added in <Ui>Effects</Ui> stays, turn that off there.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Auto Lyrics" body="Open Lyrics and Notes and press Auto Lyrics at the top of it, then pick the track to listen to. One with only the vocal works best.">
        <Bullets
          items={[
            <>
              <Ui>Align my lyrics</Ui> is for when your lyrics are already in the box. Your words stay the same and Runo finds when each line is sung.
            </>,
            <>
              <Ui>Transcribe</Ui> writes down what is sung and aligns it too. The lyrics go in the box, and if something is already there you choose to replace it or add them below.
            </>,
            <>
              The round button next to it downloads what is in the box as <Ui>.txt</Ui>. Once the lyrics are aligned you can also get subtitles as <Ui>.srt</Ui>.
            </>,
            <>You can fix words after transcribing, the .srt uses your version. It also follows along when you move the clips or change the tempo.</>,
            <>It listens with what staff picked for lyrics in Settings, under AI. Qwen3-ASR there runs on the server itself. Aligning needs Lyric sync from the same page.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Copying the effects of another vocal"body="Open Effects on a vocal track and pick Match a Vocal.">
        <Bullets
          items={[
            <>Pick a vocal you like the sound of: another track, a song from your library or a file. Runo builds EQ, compression, width, echo and reverb on your track until the two sound close.</>,
            <>
              Turn on <Ui>It's a full song</Ui> when it still has the music in it. The vocal gets split out first.
            </>,
            <>It takes about a minute and you can keep working. The button shows how far it is, and the X on it stops it. Leaving the project stops it too.</>,
            <>
              <Ui>Strength</Ui> turns all the effects up or down together. It goes away once you change one of them yourself.
            </>,
            <>
              <Ui>Match the auto-tune</Ui> turns on pitch correction until your vocal is as in tune as the other one. Change it under <Ui>Pitch</Ui>. Pick a vocal with one voice, stacked harmonies confuse it.
            </>,
            <>
              They are normal effects, so you can change every knob, or press <Ui>Save</Ui> to use them as a preset on other tracks.
            </>,
            <>It works best on a dry vocal, so remove the reverb first when there is some in the recording. It does not copy effects that only happen on a few words.</>,
            <>
              <Ui>Follow changes in the song</Ui> gives parts that sound different their own settings, like a phone effect on the intro, with keyframes where they start and end. Both vocals have to sing the same song at the same time. With another song you get one sound for the whole track.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Pitch correction" body="On every audio track, under Pitch.">
        <P>
          Pick a style and a scale and turn up <Strong>Strength</Strong>. While the song plays, the note you are pulled to lights up on the keys, and the needle under them shows how far off you sang.
        </P>
        <Bullets
          items={[
            <>
              <Ui>Detect Key</Ui> listens to the track. When it knows the key it can set the key and tempo of the whole project too.
            </>,
            <>
              With the <Strong>Custom</Strong> scale, click a note to tune to it, click again to leave that note alone, and once more to turn it off.
            </>,
          ]}
        />
        <P>The button in the corner opens the rest:</P>
        <Terms
          rows={[
            { term: "Voice", body: "What kind of voice or instrument it is, so the pitch is found faster and with fewer mistakes." },
            { term: "Notes from", body: "Tunes to the notes of an instrument track in place of the scale. Where that track is silent the scale counts again." },
            { term: "Tracking", body: "Relaxed keeps tuning breathy or rough singing, Choosy only tunes what is clearly a note." },
            { term: "Humanize", body: "Loosens long notes so they sound sung." },
            { term: "Flex", body: "Only tunes what is already close to a note. Slides and bends stay." },
            { term: "Vibrato", body: "Right brings your own vibrato back, left takes out what is left of it." },
            { term: "Transpose, Detune, Throat", body: "Move the voice in semitones, fit a song that is a bit sharp or flat, and make the throat longer or shorter on the same notes." },
            { term: "Added vibrato", body: "Puts a vibrato on held notes, with its shape, rate, depth, delay and more." },
          ]}
        />
        <Note>Throat works with the Clean and Natural algorithms, not with Live.</Note>
      </GuideSection>

      <GuideSection title="Voice, hyperpop and glitchcore effects" body="Click Add Effect in the Effects panel. The Hyperpop and Glitchcore presets are a quick way to hear them.">
        <Bullets
          items={[
            <>
              <Strong>Voice Chop</Strong> cuts a voice into pieces and plays them as a melody. <Strong>Glitchcore Chop</Strong> adds stutters, rolls, tape stops and pitch jumps on the beat. Variation gives you another version of anything random.
            </>,
            <>
              <Strong>Vocoder</Strong> makes a synth talk. It follows your pitch, holds a chord, or plays the track you pick in Play Notes From, even when that track is muted. Drums play the held chord on every hit.
            </>,
            <>
              <Strong>Synthesize</Strong> plays what you sing on a synth. <Strong>Harmonizer</Strong> adds up to four voices that stay in the key of the song.
            </>,
            <>
              <Strong>Broken Doll</Strong> turns any voice into a small, flat robot that gets stuck on words. Pick Talking or Singing, and turn up Low Twin to make it sound possessed. Speak calmly and evenly for the best result.
            </>,
            <>
              <Strong>Reverse Reverb Riser</Strong> swells up before every phrase and lands on the first word. Runo prepares it first, until then you hear the track without it.
            </>,
            <>
              <Strong>Sidechain</Strong> turns a track down each time another one hits. Pick the track in Listens To, a muted one works too, or leave it empty to duck on the beat.
            </>,
            <>
              <Strong>Hyper Voice</Strong> is the high, glossy hyperpop voice, <Strong>Blowout</Strong> breaks the sound up and can keep the bass, and <Strong>Over Squash</Strong> makes everything loud and close.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Automation" body="Press A to see it on the tracks.">
        <Bullets
          items={[
            <>Pick what to move in the list on the track. The pitch correction settings are in there when it is on.</>,
            <>The small diamond next to a knob starts its automation at the playhead and opens it on the track. Click it again to close it. Shift and click adds or removes a point at the playhead.</>,
            <>
              The <Strong>Voice Shaper</Strong> effect has Drift, Vibrato, Formant and Gain, like the ones for single notes in the editor, but you can automate them.
            </>,
            <>
              <Strong>Tape Stop</Strong> slows a track to a stop like a tape that gets switched off. Click <Strong>Stop at the playhead</Strong> on its card and the sound comes back on the next bar line. While the song plays, the stop starts on the next beat. Drag the points on the track to move the stop or its end.
            </>,
            <>
              Right click a clip and pick <Strong>Add Effect to This Part</Strong> to have Tape Stop end that clip. The Free Stop and Free Start knobs only count when you pick Free Stop or Free Start in the menus above them.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Track folders" body="Keep a big project tidy by sorting its tracks into folders.">
        <Bullets
          items={[
            <>
              <Ui>Add Track</Ui>, then <Ui>Folder</Ui> makes an empty one. <Ui>Put in New Folder</Ui> in a track's menu makes one around that track.
            </>,
            <>
              Drag a track or folder by its name to sort it, or drop it on a folder to put it inside. On a phone use <Ui>Move to Folder</Ui> in the menu.
            </>,
            <>
              Folders can hold more folders, up to 4 deep. Click a folder's icon to pick another icon and a color. <Ui>Change Color</Ui> in a track's menu does the same for a track, and <Ui>Custom</Ui> opens a color wheel where you can also type a hex code.
            </>,
            <>A folder has its own volume, mute and solo for everything in it. The arrow folds it away.</>,
            <>
              Files and songs you bring in always land outside your folders, drag them in if you want them there. <Ui>Add Track</Ui> adds to the folder of the selected track while that folder is open.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Effect presets" body="Save the effects on a track and use them again in any project.">
        <Bullets
          items={[
            <>
              <Ui>Save</Ui> in the Effects panel keeps them as a preset. Click the preset name to find it under <Strong>My Presets</Strong>.
            </>,
            <>
              <Ui>Share</Ui> in the menu on its card gives you a link to send. Whoever opens it can add their own copy, and nobody else sees it.
            </>,
            <>
              <Ui>Turn the link off</Ui> stops new people from adding it. Copies people already have stay theirs.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Turning audio into MIDI" body="Right click an audio track or a clip and pick Turn Into MIDI.">
        <Bullets
          items={[
            <>
              <Strong>One instrument</Strong> hears notes and chords. <Strong>Drums</Strong> puts every hit on a drum kit. <Strong>A voice</Strong> follows one melody.
            </>,
            <>
              <Strong>A full mix</Strong> gets sorted into one track per instrument, plus drums, in a new folder. Splitting the song into stems first and doing each stem usually comes out cleaner.
            </>,
            <>The notes land right below the original, which gets muted. Pick another instrument any time, or open the clip to fix single notes.</>,
            <>
              Notes keep the timing they were played with. Right click the new clip and pick <Ui>Quantize</Ui> to put them on the grid.
            </>,
            <>The clip shows how far it is and you can keep working. Right click it to stop.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Importing from a link" body="Open the main menu, then Tools, and pick Import Audio From URL.">
        <Bullets
          items={[
            <>Paste a link from YouTube, SoundCloud, Bandcamp and most other sites with something to play, or a direct link to an audio or video file. Put each link on its own line to bring in up to 10 at once.</>,
            <>Each one lands on its own track at the playhead. You can close the window and keep working while they download.</>,
            <>One link can be up to an hour long. Live streams, and things that need an account on their site, don't work.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Tuner and recording delay" body="Both are under Tools in the main menu.">
        <Bullets
          items={[
            <>
              <Strong>Tuner:</Strong> pick your microphone, press <Ui>Start</Ui> and play a note. Pick your instrument under <Ui>Tuning</Ui> to see its strings, and click one to hear how it should sound.
            </>,
            <>
              <Strong>Recording Delay Test:</Strong> for recordings that land behind the beat. Unplug your headphones, turn the speakers up, hold the microphone near them and click <Ui>Run the Test</Ui>.
            </>,
            <>
              You can also set the extra delay by hand there. <Ui>Clear</Ui> takes it back to nothing.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="MIDI keyboards" body="Play instrument, drum and sampler tracks with a real keyboard or pads.">
        <Bullets
          items={[
            <>Plug it into the device you use Runo on. Select an instrument, drum or sampler track, click <Ui>Connect MIDI Keyboard</Ui> in its panel and allow MIDI in the browser.</>,
            <>That button turns into a list where you pick the keyboard or turn it off. Its icon lights up when you hit a key.</>,
            <>It plays the selected track, there is nothing to arm. How hard you press and the sustain pedal both count. Press record to keep the notes.</>,
            <>The piano button at the top moves the keyboard by octaves and can make every note equally loud.</>,
            <>No sound after a refresh? Click anywhere in Studio. Browsers keep a page silent until you click it.</>,
            <>In a shared project others see the keys you press and your take as it grows. They hear it once it is recorded and they play it.</>,
          ]}
        />
        <Note>It works in Chrome, Edge and Firefox. Firefox asks to install a small add-on, and only if the keyboard was plugged in before Firefox started. Safari, iPhones and iPads can't use MIDI keyboards.</Note>
      </GuideSection>

      <GuideSection title="VST plugins" body="Use the VST3 plugins installed on the computer that runs Runo.">
        <Bullets
          items={[
            <>
              Whoever runs the server clicks <Ui>Set up VST</Ui> in the list of effects once. After that the button is called <Ui>VST plugins</Ui>. Drop a <Strong>.vst3</Strong> there or on the timeline to add it, or pick more folders to look in. <Ui>Look again</Ui> finds plugins you installed since.
            </>,
            <>
              Then they are under <Strong>VST Plugins</Strong> in the list of effects, and in the list of instruments if they play notes. Everyone who uses this Runo can use them.
            </>,
            <>You can turn, type and automate their knobs like the ones of any other effect, and they are in your exports.</>,
            <>
              When you add a plugin on the computer that runs Runo, its own window opens there. Its knobs and the ones in Studio stay the same. <Ui>Open window</Ui> brings it back. Everyone else uses the knobs in Studio.
            </>,
          ]}
        />
        <Note>After you change something, a track with a VST keeps its old sound for a moment until the new one is ready. Only 64 bit VST3 works, not VST2 or AAX.</Note>
      </GuideSection>

      <GuideSection title="On a phone" body="Studio has its own layout there.">
        <Bullets
          items={[
            <>Play and record are at the bottom, with the panels of the selected track under them. Swipe the row at the top for the tempo, key, metronome, zoom and mastering.</>,
            <>Swipe to scroll and pinch to zoom. Tap a clip to select it, then drag it to move it.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Instruments" body="Instrument tracks play the MuseScore SoundFont.">
        <Bullets
          items={[
            <>Click the name in the Instrument panel for all of them: pianos, organs, guitars, basses, strings, brass, winds, synths and drum kits.</>,
            <>MIDI files and Turn Into MIDI pick the sound that fits each part.</>,
            <>
              Runo's own instruments are under <Strong>Runo Sounds</Strong>. Projects you made before keep the sounds they had.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Your own SoundFonts"body="Play any .sf2 file on an instrument track.">
        <Bullets
          items={[
            <>
              <Ui>Load SoundFont</Ui> is in the Instrument panel and in the list of instruments. Files can be up to 500 MB.
            </>,
            <>Its sounds show up in the list under the name of the file, in every project.</>,
            <>
              Delete one under <Strong>My SoundFonts</Strong>. That only works when no project uses it anymore.
            </>,
            <>Compressed ones that end in .sf3 do not work.</>,
          ]}
        />
      </GuideSection>
    </>
  );
}
