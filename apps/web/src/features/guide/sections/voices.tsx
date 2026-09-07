import { Bullets, GuideSection, Note, P, Path, Steps, Strong, Terms, Ui } from "../guide-ui";

export function VoicesSection() {
  return (
    <>
      <GuideSection title="What a voice is" body="A saved timbre reference. Attach it and the engine shapes the singer, tone and mixing of a new song after the source you picked.">
        <P>
          A voice is built from up to 30 seconds of a song that you pick on a waveform (the start, a third in and the end by default) and stored separately, so the source can be trashed later and the voice keeps working. It steers <Strong>how</Strong> things sound, not <Strong>what</Strong> is
          played. Melody, lyrics and structure still come from your prompt or your cover source.
        </P>
      </GuideSection>

      <GuideSection title="Creating a voice">
        <Steps
          items={[
            <>
              Open <Path parts={["Library", "Voices"]} /> and click <Ui>Create Voice</Ui>, or use <Ui>Voice</Ui> next to Audio on the Create page and pick Create there.
            </>,
            <>
              Choose a source: <Ui>Record</Ui> from your microphone, <Ui>Upload Audio</Ui>, drag a file onto the panel, or <Ui>Select from library</Ui> to reuse a song that already has the singer you want.
            </>,
            <>Wait for the status to say Ready. Uploads go through the same import as other audio, so this can take a little while on a long file.</>,
            <>
              Pick the parts of the song with the clearest singing on the waveform. Drag across empty space to add a part, drag its edges to trim, drag the middle to move it, the x on a chip removes it. Up to three parts and 30 seconds in total, the meter under the waveform shows what is left. <Ui>Auto</Ui> puts back the default three slices, the play button plays only the picked parts so you can check them.
            </>,
            <>Give it a name and a short description. The description shows in the picker, so write what it sounds like, not where it came from.</>,
            <>
              <Ui>Create voice</Ui>. It appears under My Voices right away.
            </>,
          ]}
        />
        <Bullets
          items={[
            <>Sing in the style and language you want the results in. A recording of you rapping will not give you an opera voice.</>,
            <>At least 10 seconds of clear vocals, a quiet room, and no music bed if you can manage it. A built in laptop mic is fine.</>,
            <>The engine squeezes the whole reference into one tonal fingerprint, so what you pick matters more than how much. Skip intros, breakdowns and solos, aim the parts at the lead vocal, and for the cleanest result make the voice from a Vocals stem (song menu, Edit, Get Stems) instead of the full mix.</>,
            <>Instrumental songs cannot become voices. If the menu entry is greyed out, that is why.</>,
            <>
              The fastest way to a voice from a generation you like: song menu, <Path parts={["Remix", "Voice"]} />. It opens the same dialog with the song already picked.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Using a voice">
        <Bullets
          items={[
            <>
              On Create, click <Ui>Voice</Ui> and pick one. The chip under the audio row shows the active voice, the x removes it.
            </>,
            <>Works with text prompts, covers, extends and edits. Remaster ignores it because Remaster already uses the source song as its own reference.</>,
            <>Songs made with a voice show a voice chip in the Library. Reuse Prompt does not carry the voice over, attach it again if you want it.</>,
            <>Hover a voice card for a preview button that plays the source, and the three dot menu for favorites, edit and delete. Deleting a voice leaves the songs made with it alone.</>,
          ]}
        />
        <Note kind="tip" title="Voice plus cover">
          The strongest combination is a cover with a voice: the source song gives the melody, your Styles give the genre, the voice gives the singer. Keep Audio Influence around 50 or above so the phrasing the voice has to follow stays intact.
        </Note>
      </GuideSection>

      <GuideSection title="The Voices tab">
        <Terms
          rows={[
            { term: "My Voices, Favorites", body: "Toggle at the top. Heart a voice from its menu to pin it under Favorites." },
            { term: "Sort and search", body: "Newest first, Name or Most used, and a search box that matches names and descriptions." },
            { term: "Card", body: "Art from the source song in a blob mask, the name, your description or From plus the source title. The pink name means it is the one currently attached in Create." },
          ]}
        />
      </GuideSection>
    </>
  );
}
