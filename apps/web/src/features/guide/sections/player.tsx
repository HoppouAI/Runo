import { Bullets, GuideSection, Kbd, Note, P, Strong, Table, Terms, Ui } from "../guide-ui";

const shortcuts: [string[], string][] = [
  [["Space"], "Play or pause the current song"],
  [["Right"], "Skip ahead 5 seconds"],
  [["Left"], "Back 5 seconds"],
  [["Shift", "Right"], "Next song in the queue"],
  [["Shift", "Left"], "Previous song"],
  [["M"], "Mute or unmute"],
  [["Q"], "Show or hide the queue"],
];

export function PlayerSection() {
  return (
    <>
      <GuideSection title="The player bar" body="Always at the bottom. Playing a song from anywhere loads it here.">
        <Terms
          rows={[
            { term: "Left", body: "Art, title (click for the song page) and duration. Says Generating while the song is still rendering." },
            { term: "Middle", body: "Shuffle, previous, play or pause, next, repeat (off, all, one). The progress bar underneath is draggable and shows the exact time on hover." },
            { term: "Right", body: "Queue toggle, like and dislike, the three dots (the full song menu for whatever is playing: Remix, Edit, Download, Manage, Play Next, Add to Queue, Add to Playlist, Move to Trash), volume (hover the speaker to reveal the slider) and the song details toggle." },
          ]}
        />
        <P>
          Clicking a song in the Library replaces the queue with the current list and starts from that row, so next and previous walk through what you were looking at. Songs from a playlist page do the same with the playlist.
        </P>
      </GuideSection>

      <GuideSection title="Queue" body="Press Q or the queue button to open it on the left.">
        <Bullets
          items={[
            <>The current song is highlighted, click any entry to jump to it.</>,
            <>
              <Ui>Play Next</Ui> in a song menu slots it right after the current one, <Ui>Add to Queue</Ui> appends it to the end.
            </>,
            <>Hover an entry for the remove button. The trash icon at the top clears everything.</>,
            <>The queue and playback position survive a page reload.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Song details panel" body="The info button in the player bar opens a panel on the right for whatever is playing. Clicking a song row in the Library points the panel at that song instead, until you play something else.">
        <Bullets
          items={[
            <>Art, then play count, like, dislike and download pills, then the title and its model.</>,
            <>
              <Ui>Remix/Edit</Ui> attaches the song to Create as a cover source.
            </>,
            <>
              The <Strong>Styles</Strong> card shows the style prompt with a copy button. <Ui>Show More</Ui> expands the whole prompt and lists the settings that shaped the song: Weirdness, Style Influence, Audio Influence (covers only) and the Seed. Values at their default are hidden.
            </>,
            <>
              A <Strong>Cover of</Strong>, <Strong>Remaster of</Strong>, <Strong>Extended from</Strong> or <Strong>Edited from</Strong> card links to the source song with its own play button and menu.
            </>,
            <>The full lyrics with a copy button, and when the song was made.</>,
            <>
              <Ui>Sync lyrics to the song</Ui> under the lyrics times every line to the audio through the running engine. Synced lines light up while the song plays and clicking one jumps there. The same view is on the song page. <Strong>Lyric match</Strong> is how clearly the model lined the sung words up with your lyrics, higher is better and most songs land between 0.05 and 0.2.
            </>,
            <>Drag the left edge to resize between 260 and 560 pixels. Double click the edge to snap back to the default width.</>,
          ]}
        />
        <Note kind="tip">The seed and slider values in Show More are what you need to reproduce a song. Put the seed on the Generation tab in Settings, keep the same model and prompt, and you get the same track.</Note>
      </GuideSection>

      <GuideSection title="Keyboard shortcuts" body="They work anywhere except while typing in a text box or inside a dialog.">
        <Table
          head={["Keys", "Action"]}
          rows={shortcuts.map(([keys, action]) => [
            <span key={action} className="inline-flex items-center gap-1">
              {keys.map((k, i) => (
                <span key={k} className="inline-flex items-center gap-1">
                  {i > 0 && <span className="text-foreground-inactive">+</span>}
                  <Kbd>{k}</Kbd>
                </span>
              ))}
            </span>,
            action,
          ])}
        />
      </GuideSection>

      <GuideSection title="Downloads">
        <Terms
          rows={[
            { term: "MP3", body: "The playback file. Bitrate follows Settings, General, MP3 quality at the time the song was made. Download from the row, the details panel, the song page or the menu." },
            { term: "WAV", body: "Lossless 48 kHz stereo, decoded on demand from the saved engine audio through the running engine. Only in the song menu under Download. The first request takes a moment, later ones are cached." },
            { term: "SRT and LRC", body: "The synced lyrics as subtitles (SRT, for video editors) or timed lyrics (LRC, for music players). In the song menu under Download, or the Synced lyrics button under the lyrics. If the song was never synced, it syncs first. Section tags like [Chorus] are left out." },
          ]}
        />
      </GuideSection>
    </>
  );
}
