import { Bullets, GuideSection, Kbd, Note, P, Strong, Terms, Ui } from "../guide-ui";

export function StudioSection() {
  return (
    <>
      <GuideSection title="Playing and looping" body="The transport is at the top, the loop bar sits above the bar numbers.">
        <Bullets
          items={[
            <>
              <Kbd>Space</Kbd> plays and pauses. Pausing takes the playhead back to where you started, so you can hear the same part again right away.
            </>,
            <>Drag on the empty strip above the bar numbers to draw a loop. Drag its middle to move it and its ends to resize it, and click it to turn it on or off.</>,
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

      <GuideSection title="Automation" body="Press A to see it on the tracks.">
        <Bullets
          items={[
            <>Pick what to move in the list on the track. The pitch correction settings are in there when it is on.</>,
            <>The small circle next to a knob adds a point at the playhead.</>,
            <>
              The <Strong>Voice Shaper</Strong> effect has Drift, Vibrato, Formant and Gain, like the ones for single notes in the editor, but you can automate them.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Your own SoundFonts" body="Play any .sf2 file on an instrument track.">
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
