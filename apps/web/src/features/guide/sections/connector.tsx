import { Bullets, GuideSection, Note, P, Path, Steps, Table, Terms, Ui } from "../guide-ui";

export function ConnectorSection() {
  return (
    <>
      <GuideSection title="What it does" body="The connector lets an AI app like Claude or ChatGPT use Runo for you. You ask in plain words, it does the work here, and everything it makes shows up in your library and Studio.">
        <P>
          It acts as you, with your songs, your limits and nothing more. It can't open staff pages or other people's songs. The address, the steps for each app and everything you connected are under <Path parts={["Settings", "Connector"]} />.
        </P>
      </GuideSection>

      <GuideSection title="Connecting an app">
        <Steps
          items={[
            <>
              Open <Path parts={["Settings", "Connector"]} />, copy the address and pick your app from the tabs. The steps under it are for that app.
            </>,
            <>The app opens a Runo page that asks if it can use your account. Check that it names the app you came from.</>,
            <>
              Pick <Ui>Full access</Ui> or <Ui>Only look</Ui>, then press <Ui>Allow</Ui>.
            </>,
          ]}
        />
        <Terms
          rows={[
            { term: "Full access", body: "Can make songs and change or delete things in your library and Studio, like you can." },
            { term: "Only look", body: "Can search, listen and check things. It can't make or change anything." },
            { term: "Keys", body: "For scripts and apps that can't sign in. A key is shown once and works until you remove it. Anyone who has it can use your account through the connector, so treat it like a password." },
          ]}
        />
        <Note kind="info" title="Claude and ChatGPT need a public address">
          They connect from the internet, so a Runo that only runs on your own computer is out of their reach. Apps that run on the same computer, like Claude Code, Codex and Cursor, work without one.
        </Note>
      </GuideSection>

      <GuideSection title="What you can ask for">
        <Table
          head={["Area", "It can", "Try"]}
          rows={[
            ["Songs", "Write lyrics, make songs, pick the model, use LoRAs and voices.", "Make a slow synthwave song about driving home, on Flash, two versions."],
            ["Songs you have", "Cover, remix, mash up, extend, replace a part, sample, remaster, split into stems, master.", "Cover my last song as acoustic folk and keep the melody."],
            ["Library", "Search, rename, sort into workspaces and playlists, edit lyrics, share, bring in songs.", "Put every song I liked this month in a playlist."],
            ["Studio parts", "Start projects, add tracks, write chords, melodies, bass and drums, load sampler pads.", "Start a 90 bpm lofi beat in A minor with drums, chords and bass."],
            ["Studio edits", "Rename, cut, move, copy, loop, fade, change pitch and speed, tune vocals note by note.", "Cut the intro to four bars and tune the vocal to the key."],
            ["Studio mix", "Set volume and panning, add effects and automation, master, check loudness, export.", "Make the chorus wider, master it and export a WAV."],
          ]}
        />
        <P>If the project is open in your browser, you see each change as it happens, and you can keep working at the same time. Undo takes back what the app did, one step at a time.</P>
      </GuideSection>

      <GuideSection title="Good to know">
        <Bullets
          items={[
            <>Songs it makes count toward your limits and wait in the same queue as everyone else's.</>,
            <>It can delete things when it has full access. Most AI apps ask you before they do, leave that on.</>,
            <>AI apps can't really hear. It checks the tempo, key, loudness and notes that Runo measures, so tell it what you hear.</>,
            <>For mixing, mastering and vocals it can read a guide written for Studio. The settings in there are places to start, so listen before you keep them.</>,
            <>
              To stop an app, remove it under <Ui>Connected apps</Ui>. That works right away.
            </>,
            <>Staff can turn the connector off for the whole server at the top of the same page.</>,
          ]}
        />
      </GuideSection>
    </>
  );
}
