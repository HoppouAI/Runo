import { Link } from "react-router";
import { Bullets, GuideSection, Kbd, Note, P, Path, Steps, Strong, Terms, Ui } from "../guide-ui";

export function StartSection() {
  return (
    <>
      <GuideSection title="What Runo is" body="A local music studio. Everything runs on your own computer, nothing leaves it unless you turn on an integration.">
        <P>
          You describe a song, or hand over a recording, and the engine writes and renders it as a finished track with vocals, lyrics and cover art. Songs land in your Library, play in the bar at the bottom, and every finished song can
          be covered, extended, edited or turned into a voice.
        </P>
        <Terms
          rows={[
            { term: <Ui>Create</Ui>, body: "Where songs are made. Text prompts, source audio, voices and the sliders that shape the result." },
            { term: <Ui>Library</Ui>, body: "Everything you have made or uploaded, plus playlists, workspaces, voices, trash and generation history." },
            { term: <Ui>Settings</Ui>, body: "Models, engine, storage, integrations and expert overrides. Changes save as you type." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Your first song">
        <Steps
          items={[
            <>
              Open <Ui>Create</Ui> and stay on the <Ui>Simple</Ui> tab.
            </>,
            <>
              Type what you want in <Ui>Song Description</Ui>, for example <Strong>a dreamy synthpop song about driving through the city at night</Strong>. The dice button rolls a random idea if you are stuck.
            </>,
            <>
              Leave <Ui>Instrumental</Ui> off if you want singing. The composer writes the lyrics for you.
            </>,
            <>
              Hit <Ui>Create</Ui>. The first run starts the engine and loads the model, later runs are faster. Two versions appear in the Library while they render.
            </>,
            <>Click the art to listen, or click the row to read its details on the right. New songs carry a small pink dot until you have played them. Like the one you prefer, then use its menu to cover, extend or make a voice from it.</>,
          ]}
        />
        <Note kind="tip" title="Generate more than one">
          The engine has real randomness. Two or four versions per click is the normal workflow, pick the best and iterate from there. Change how many under <Path parts={["Settings", "Personal", "Songs per Create"]} /> or in the Songs row under More Options. Stuck on a result you do not like? The{" "}
          <Link to="/guide/faq" className="text-foreground-primary underline">
            FAQ
          </Link>{" "}
          covers the usual reasons.
        </Note>
      </GuideSection>

      <GuideSection title="The engine badge" body="The pill above Settings in the sidebar tells you what the music engine is doing.">
        <Terms
          rows={[
            { term: "Ready", body: "Running and waiting for work." },
            { term: "Generating", body: "A song is rendering. The badge turns into a progress card with the current phase and clip." },
            { term: "Starting", body: "The engine process is booting and loading models. Usually a few seconds." },
            { term: "Stopped", body: "Installed but not running. It starts on its own the next time you hit Create." },
            { term: "Setup needed", body: "The engine or models are missing. Click it to open the setup wizard." },
            { term: "Error", body: "Something went wrong. Click it to open the engine settings and read the log." },
          ]}
        />
        <P>
          The engine restarts itself when you download a new model so it can see the file. Anything queued waits for the restart instead of failing. Click the badge or open <Path parts={["Settings", "ACE-Step"]} /> for Start, Stop and Restart, the live log is under Hardware.
        </P>
      </GuideSection>

      <GuideSection title="Layout tips">
        <Bullets
          items={[
            <>
              The sidebar collapses with the panel button in its top corner. Collapsed, it shows icons only.
            </>,
            <>
              The song details panel on the right opens from the info button in the player bar, or by clicking a song row. Drag its left edge to resize, double click the edge to reset.
            </>,
            <>
              Press <Kbd>Q</Kbd> anywhere (outside a text box) to show the queue, <Kbd>Space</Kbd> to pause. The full list is in <Link to="/guide/player" className="text-foreground-primary underline">Player</Link>.
            </>,
            <>
              Anything with three dots has a menu. Right clicking a song row opens the same menu.
            </>,
          ]}
        />
      </GuideSection>
    </>
  );
}
