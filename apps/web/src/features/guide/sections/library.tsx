import { Bullets, GuideSection, Kbd, Note, P, Path, Table, Terms, Ui } from "../guide-ui";

export function LibrarySection() {
  return (
    <>
      <GuideSection title="Tabs" body="Library is split by what you are looking for. The tab is in the address, so you can bookmark one.">
        <Terms
          rows={[
            { term: <Ui>Songs</Ui>, body: "Every song and upload that is not in the trash. The main view." },
            { term: <Ui>Playlists</Ui>, body: "Hand made lists. Each tile shows a mosaic of its first four covers and the song count. Search box at the top, New Playlist tile at the start." },
            { term: <Ui>Workspaces</Ui>, body: "Folders for songs. Picking one selects it and takes you to Create so new songs land there." },
            { term: <Ui>Voices</Ui>, body: "Saved singers. My Voices and Favorites, sort, search and the Create Voice row." },
            { term: <Ui>LoRAs</Ui>, body: "Add-ons for the sound models. The Recommended tab is a hand picked list of LoRAs from HuggingFace for each model family, ours included, with a Download button on each, Add LoRA uploads a file or pulls one from a HuggingFace link, Rescan picks up files you dropped into the folder yourself. Each card shows the model family it fits, its rank and size, and a menu for favorites, notes and deleting the files. Picking one happens on Create under More Options." },
            { term: <Ui>Styles</Ui>, body: "Style prompts you saved from the Create form. Click one to load it into the Styles box and jump to Create, hover to rename or delete, search when the list gets long. The + button saves whatever is in the Styles box right now." },
            { term: <Ui>History</Ui>, body: "Every Create run with its stage, clip count and how long it took. In progress jobs have a Cancel button that stops every song in the run, finished ones an Open button." },
          ]}
        />
        <P>
          The two buttons top right are <Ui>Upload</Ui> (drop a file straight into the library, it becomes an Upload song you can cover) and <Ui>Trash</Ui>, which swaps the list for deleted songs. The upload button also has a YouTube option: paste a video link and its audio is downloaded and imported the same way. Trashed songs can be restored or deleted forever, and they are otherwise left alone. Dragging audio files from your computer onto any page uploads them the same way, several at once if you like.
        </P>
      </GuideSection>

      <GuideSection title="Notes" body="A notebook for lyrics, style prompts and song ideas. It has its own page in the sidebar, on a phone it is under More.">
        <Terms
          rows={[
            { term: "Blocks", body: "A note has a title and as many blocks as you like: lyrics, style prompts and plain text. Click a block's name to call it something else, like Chorus take 2. Its menu moves it, turns it into another kind or deletes it." },
            { term: "Section tags", body: "The tag button on a lyrics block drops in a tag like [Chorus] where your cursor is." },
            { term: "Use in Create", body: "Fills Lyrics and Styles on Create from the note, plus the Song Title when that box is empty. It uses the first lyrics and the first style in the note, the sparkle button on a block sends just that one. It asks first if you already have something written." },
            { term: "Saving into Notes", body: "The notebook button on the Lyrics box in Create saves your lyrics and styles as a note, or loads one you have. Any song can be saved too, from its menu under Manage." },
            { term: "Finding notes", body: "Search looks through titles and everything inside. Pinned notes stay at the top. Notes save by themselves while you type." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Finding songs" body="The toolbar above the song list.">
        <Terms
          rows={[
            { term: "Search", body: "Matches title, styles and lyrics." },
            { term: "Filters", body: "Checkbox menu: Liked, Disliked, Uploads, Full songs, Covers, Remasters, Extensions, Stems, Instrumental, With vocals, plus Hide disliked and Hide stems. The badge on the button counts active filters." },
            { term: "Sort", body: "Newest, Oldest, Title, Longest, Liked first." },
            { term: "Quick filters", body: "The Liked, Uploads, Covers and Edits buttons under the search box give one click views, the white ones are on and you can turn on more than one." },
            { term: "Workspace", body: "Folder picker. All workspaces or one." },
            { term: "Pages", body: "50 songs per page. Type a page number directly in the box." },
          ]}
        />
        <Note kind="tip">Hide disliked is on by default. Thumbs down a song and it disappears from the list without going to the trash, which is the fastest way to prune a big batch.</Note>
      </GuideSection>

      <GuideSection title="A song row" body="Hover a row to reveal its controls.">
        <Bullets
          items={[
            <>Click the art to play or pause. A shimmering art means it is still rendering.</>,
            <>The X on a song that is waiting or rendering cancels only that song. The others made in the same run keep going.</>,
            <>Click anywhere else on the row to open that song in the details panel on the right without changing what is playing. Double click plays it. The panel goes back to following the player when you start another song.</>,
            <>A small amber dot to the left of the art marks songs you have not listened to yet. It disappears the first time the song plays.</>,
            <>Click the title to open the song page. Hover it for the pencil to rename inline, Enter saves, Escape cancels.</>,
            <>After the title you see the model tier in small caps, a kind badge (Upload, Cover, Remaster, Extend, Edit, Stem, Layer) and a voice chip when one was used. The line under it is the style prompt, or the error when a song failed.</>,
            <>Like and dislike thumbs, a download button for the MP3, a Remix button that attaches the song as a cover source, and the three dot menu.</>,
            <>Right click anywhere on the row for the same menu. A checkbox appears on hover for multi select, shift click picks a whole run of rows.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="The song menu" body="Same menu everywhere: the three dots, right click, the song page and the details panel.">
        <Table
          head={["Entry", "Contains", "Notes"]}
          rows={[
            ["Remix", "Cover, Cover V2, Sample this song, New Render, Mashup, Reuse Prompt, Voice", "Cover, Sample, Mashup and Voice need a finished song with saved audio. New Render needs a song the composer wrote or one with saved audio. Voice is off for instrumentals. Reuse Prompt loads the song's text and sliders back into Create."],
            ["Edit", "Extend, Add Intro, Join With a Song, Replace Section, Remaster, then Crop, Reverse, Adjust Speed, Fade In, Fade Out, Normalize Volume, then Extract Stems, Add Stem, Add Instrumental", "The first five attach the song and open Create in that mode. The rest run on the spot or open a small dialog, see Covers and edits."],
            ["Open in Studio", "", "Starts a new Studio project named after the song, with the song on its own track, its tempo, key and time signature filled in and its lyrics in the notes panel. The song in your library is not changed. Not shown on phones."],
            ["Download", "MP3, WAV", "WAV is decoded from the saved engine audio on demand and needs the engine running. A toast tells you when it starts."],
            ["Manage", "Song Details, Rename, Save to Notes, Move to Workspace", "Song Details opens the full editor, see below. Save to Notes copies the title, lyrics and style into a new note."],
            ["Play Next, Add to Queue, Add to Playlist", "", "Queue entries live until you clear them. Add to Playlist can create a new playlist inline, and playlists that already hold the song are greyed out with a check."],
            ["Move to Trash", "", "Undo from the Trash view with Restore."],
          ]}
        />
      </GuideSection>

      <GuideSection title="Effect presets, groups and takes in Studio" body="How to keep a sound for later, handle many tracks at once and record a part more than once.">
        <Terms
          rows={[
            { term: "Pick a preset", body: "Click the preset name in the Effects panel. There are presets for singing, rap, backing vocals, guitar, bass, keys, drums, rooms and whole mixes, and the list opens on the ones that fit the track. Search looks through all of them." },
            { term: "Save a preset", body: "Save in the Effects panel keeps the effects on the track and their settings. Click the preset name to see them under My Presets, in every project. Saving under the same name replaces the old one. The menu on its card has Edit, Share and Delete." },
            { term: "Share a preset", body: "Turn on Share it when you save, or pick Share in the menu on its card. Everyone on this Runo finds it under Shared with your name on it. Pick one to use it, or Add to My Presets to keep your own copy. If the maker stops sharing, your copy stays." },
            { term: "Blend", body: "The slider under the preset name. At 100% you only hear the sound with effects, lower mixes the plain sound back in. In automation it is called Effects blend, and Reverb can move over time there too." },
            { term: "Groups", body: "Track menu, New Group from Track. A group has its own volume, mute and solo, and the arrow folds its tracks away. More tracks join from Move to Group in their menu." },
            { term: "Count in", body: "Record plays the bar before the playhead with clicks on top, then starts recording at the playhead. The metronome menu sets it to two bars or off. At the very start of a song there is nothing to play, so you only get the clicks." },
            { term: "Takes", body: "Recording over an audio clip keeps the old one as a take. With the loop on, every pass is a take. Pick one from the Take button on the clip or from Takes in its menu. Looped, reversed, sped up or pitched clips are replaced instead." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Studio project files" body="A .runo file is a whole Studio project in one file. Keep it as a backup, or send it to someone with their own Runo.">
        <Bullets
          items={[
            <>To save one, click <Ui>Export</Ui> in the project and pick <Ui>Project file</Ui>. It is also in the menu of each project on the Studio page.</>,
            <>All the audio is in it with its takes, plus notes, drum patterns, SoundFonts, effects, tuning, automation, groups, the master, tempo, key and lyrics.</>,
            <>To open one, click <Ui>Import project</Ui> on the Studio page or in an empty project, or drop the file there. It takes .runo and .bandlab files. An empty project is filled, otherwise you get a new one in the folder you are in.</>,
            <>VST plugins are not in the file, only their settings. The other computer needs the same plugins.</>,
            <>In a project someone invited you to, you need permission to both export and copy it.</>,
            <>On the Windows computer that runs Runo, .runo files get their own icon and open in Studio with a double click. Starting Runo with run.bat sets that up.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Opening a BandLab project in Studio" body="Studio opens the .bandlab project files the BandKit browser extension saves.">
        <Bullets
          items={[
            <>Click <Ui>Import project</Ui> on the Studio page or drop the file on it. Inside a project it is under the main menu, <Path parts={["Project", "Import Project File"]} />, and dropping it on the timeline works too. An empty project is filled, otherwise it becomes a new one.</>,
            <>Tracks, groups, clips, takes, fades, volumes, automation, tuning, effects and their blend, drum patterns, tempo, key and the master come along.</>,
            <>Its effect presets are added to <Ui>My Presets</Ui>, unless you already have one with that name.</>,
            <>The effects are Runo's own, set to match. EQs, compressors, gates, reverb, delays and the usual vocal effects come out very close. Amps, pedals and other special ones are swapped for the nearest thing Studio has.</>,
            <>A project you opened before keeps the effects it got back then. Open the file again to get the newer matching.</>,
            <>Instruments and drums play Runo's sounds, and hand drawn pitch edits do not come along.</>,
            <>Anything that needs a look is listed under <Ui>Lyrics and Notes</Ui> in the project.</>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Song Details" body="The editor behind Manage. Everything here is what the engine uses when you cover, extend or remaster the song.">
        <Terms
          rows={[
            { term: "Title, Styles, Lyrics", body: "Free text. Styles is what a Remaster or Extend reads when you leave the Create box empty." },
            { term: "Instrumental", body: "Marks the song as having no vocals. Voices cannot be made from instrumentals." },
            { term: "Tempo, Key, Time sig, Language", body: "Musical metadata. Uploads get these from the engine's analysis, generated songs from the composer. Fix them if the analysis was off before covering." },
            { term: <Ui>Retranscribe</Ui>, body: "Listens to the song again with the transcription provider from Settings, AI and rewrites the lyrics box. With Lyric lookup on it also checks a published lyric sheet from the web against the recording. Review the result, then Save." },
            { term: <Ui>Redescribe</Ui>, body: "Listens to the song again and rewrites the Styles box. Needs Style description set to Gemini under Settings, AI. Useful when the engine's own description of an import is vague or wrong. Review the result, then Save." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Selecting many songs">
        <P>
          Tick the checkbox on a row (it appears on hover) and a bar floats up at the bottom: <Ui>Like</Ui>, <Ui>Add to playlist</Ui>, <Ui>Studio</Ui>, <Ui>Download</Ui>, <Ui>Move to</Ui> a workspace and <Ui>Trash</Ui>. In the Trash view it offers <Ui>Restore</Ui> and <Ui>Delete forever</Ui>. The x clears the selection, and switching tabs clears it too.
        </P>
        <P>
          To grab a run of songs, tick one, then hold <Kbd>Shift</Kbd> and click another checkbox (or anywhere on its row) above or below. Everything in between gets ticked too. Untick a song and shift click again to clear a run the same way.
        </P>
        <P>
          <Ui>Studio</Ui> brings up to 24 selected songs into a new project or one of yours, each on its own track from the start. It works in the Library and in the list on the Create page, and a right click on the selection has it as <Ui>Bring Into Studio</Ui>. A new project takes its tempo and key from the first song. Not shown on phones.
        </P>
      </GuideSection>

      <GuideSection title="The song page" body="Click any title to open it.">
        <Bullets
          items={[
            <>Big art with a play button, the title (click to rename), duration and model, then the same like, dislike, download and menu controls.</>,
            <>A source card when the song came from another one, and a Made from this song list underneath for everything you derived from it.</>,
            <>Tabs for Lyrics and Details. Details lists style, duration, model, tempo, key, time signature, language, seed, plays and when it was made.</>,
            <>
              <Ui>Remix/Edit</Ui> attaches the song to Create as a cover source. Use the menu for the other modes.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Playlists and workspaces">
        <Terms
          rows={[
            { term: "Playlists", body: "Ordered lists for listening. Open one to play it top to bottom. Add songs from the song menu or the multi select bar." },
            { term: "Workspaces", body: "Where songs are stored. Every song is in exactly one. Pick the target in Create under Save to, move songs from the menu or the multi select bar, and filter the Library by workspace." },
          ]}
        />
        <Note kind="info">
          Trash is per song, not per workspace. Deleting forever removes the audio files from disk too. Check <Path parts={["Settings", "Storage"]} /> to see how much space songs take.
        </Note>
      </GuideSection>
    </>
  );
}
