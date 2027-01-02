# Library and player

Finding your songs, listening to them, and getting them out of Runo.

- [The Library](#the-library)
- [Workspaces and playlists](#workspaces-and-playlists)
- [The details panel](#the-details-panel)
- [The song page](#the-song-page)
- [Song Details](#song-details)
- [The player and the queue](#the-player-and-the-queue)
- [Downloads](#downloads)
- [Sharing](#sharing)

## The Library

<p align="center"><img src="images/library.webp" width="900" alt="The Library page with tabs, search, quick filters and the song list"></p>

The tabs across the top are **Songs**, **Playlists**, **Workspaces**, **Voices**, **LoRAs**, **Lyrics**, **Styles** and **History**. History lists every Create run with how long it took, and lets you cancel one that is still running.

Finding songs on the Songs tab:

- **Search** matches the title, the styles and the lyrics.
- The quick filters **Liked**, **Uploads**, **Covers** and **Edits** give one click views. You can turn on more than one.
- **Filters** has the rest, like Stems, Instrumental and With vocals. **Hide disliked** is on by default, so a thumbs down takes a song out of the list without deleting it.
- The workspace picker shows all workspaces or one, and the sort menu orders by newest, oldest, title, length or liked first.

On a song row:

- Click the cover art to play. A small dot next to it means you have not listened to the song yet.
- Click the row to show the song in the details panel without changing what is playing. Double click plays it.
- Click the title to open the song page.
- The X on a song that is waiting or rendering cancels only that song. The others made in the same run keep going. To stop the whole run, use Cancel on the History tab.
- The three dots, or a right click anywhere on the row, open the song menu.
- Tick the checkbox that shows up on hover to select songs. Hold Shift and click another one to select everything in between. A bar shows up at the bottom to like, add to a playlist, bring into Studio, download, move or trash all of them at once.

**+ Audio** at the top uploads a file, and the button next to it imports from YouTube. The trash can switches to the songs you deleted, where you can restore them or delete them for good.

## Workspaces and playlists

<p align="center"><img src="images/workspaces.webp" width="900" alt="The Workspaces tab"></p>

- **Workspaces** are folders. Every song is in one, and **Create new workspace** makes another. Pick a workspace and new songs from Create land there, the **Save to** row at the bottom of the Create form picks it too. **Move to Workspace** in the song menu (under Manage) moves a song.
- **Playlists** are lists for listening. Add songs with **Add to Playlist** in the song menu, which can also make a new playlist on the spot.

## The details panel

<p align="center"><img src="images/details-panel.webp" width="300" alt="The details panel with the cover art, play, like, dislike and download buttons, Remix/Edit, the styles and the score"></p>

The panel on the right shows the song that is playing, or the one you clicked in the list. The info button at the bottom right of the player opens and closes it, and you can drag its left edge to make it wider.

- **Remix/Edit** attaches the song on the Create page as a cover.
- **Styles** has the style text with a copy button. **Show More** shows the whole thing plus the settings that made the song, like the seed.
- **Score** shows whether Flash wrote a score for it, and **Use in Create** loads that score into the Create form.
- Under it are the lyrics, with **Sync lyrics to the song** so the lines light up while it plays and clicking a line jumps there.

## The song page

<p align="center"><img src="images/song-page.webp" width="900" alt="The song page with the big cover art, the title, the styles, Remix and play buttons and the lyrics"></p>

Click any song title to open its page. It has the big cover art, the styles, when it was made and with which model, the like, dislike, download and menu buttons, and tabs for **Lyrics** and **Details**. If the song came from another song (a cover, an edit, an extension) the page links back to it, and songs you made from this one are listed too.

## Song Details

<p align="center"><img src="images/song-details.webp" width="560" alt="The Song Details dialog"></p>

**Manage**, **Song Details** in the song menu edits the title, styles and lyrics of a song and whether it is an instrumental. Covers, remasters and extensions of the song start from these, so fix them if an import got something wrong.

**Open in Studio** in the song menu starts a new Studio project with the song on its own track, its tempo and key filled in and its lyrics in the notes. The song in your library stays as it is.

To bring several songs in at once, select them in the Library or the list on the Create page and click **Studio** in the bar at the bottom, or right click one of them and pick **Bring Into Studio**. Pick **New project** or one of your projects. Every song gets its own track from the start of the project, up to 24 songs at a time. A new project takes its tempo and key from the first song.

- **Redescribe** listens again and rewrites the styles.
- **Retranscribe** listens again and rewrites the lyrics.
- **Re-encode** encodes the audio again with the decoder you use now, so covers and edits start from the same one that turns them back into audio.

Check what came back, then **Save**.

## Studio projects, folders and the trash

- **New folder** on the Studio page makes a folder or a group. A folder opens like a page and can have more folders in it. A group stays open on the page, good for an album or an EP.
- Drag a project onto a folder or group, or use **Move to** in its menu. Deleting a folder never deletes the projects in it.
- Click **Select** to move or delete many projects at once. Tick them, or click one and hold Shift on another to take everything in between, then use the bar at the bottom. Your own projects can be deleted like this, also when you share them. Projects someone else owns can be moved but stay when you delete, pick **Leave project** in their menu instead.
- Deleted projects stay in the **Trash** for 30 days. You can put one back or delete it for good.
- Click a number in a project, like the tempo or a volume, to type it in.

## Working on a Studio project together

Click **Invite** at the top of a project and send the link. Whoever opens it signs in, joins, and finds the project on their own Studio page. Everyone sees the changes as they happen.

You also see everyone's mouse with their name. It points at the same beat and track for everyone, even if you scrolled or zoomed somewhere else, and hides when that part is not on your screen. When someone records audio or notes, the take grows on their track while they record. You see it but don't hear it until they stop, then the finished clip takes its place. When someone plays an instrument, the keys they press light up in the instrument panel of everyone who has that track selected. Only they hear it.

In **Lyrics and Notes** you see where the others are. Everyone has their own colored cursor, with their name next to it while they type, and what they select is marked in their color. You can write at the same time.

Turn on **Sync** at the top of the project to listen together. It works between everyone who has it on. When one of you plays, stops or jumps somewhere, it happens for all of you, so you hear the same thing at the same time. If someone turns it on while you are already playing, they come in at the same spot. The metronome click stays your own. While you record, nobody else can stop your playback.

Mute, solo, the loop and minimized tracks, folders and effects are your own in a shared project. You can solo a track without changing what the others hear, and Runo remembers it in your browser for the next time you open the project. When two or more people have **Sync** on, these are shared between them too, and whoever turns it on last gets what the others have. An export uses what you have muted and soloed yourself. Splitting a clip or picking a new version with the original muted still mutes it for everyone.

The owner picks what people can do, for the link and for each person:

| Allowed to | What it means |
|---|---|
| **Edit** | Record, add tracks and change anything. Without it they can only listen |
| **Export** | Download the mix and the stems |
| **Copy** | Duplicate it into their own projects |
| **Invite** | Share the invite link |

Changes to these count right away, even while the person has the project open. **Turn the link off** keeps new people out, **Remove** takes someone out of the project. Only the owner can delete it.

Everyone can leave with **Leave project**, in the menu of the project or under **Invite**. When the owner leaves, the project goes to whoever joined first after them, with everything in it.

To hand a project to someone else and stay in it, click **Invite**, open the menu next to their name and pick **Make owner**. They can delete the project and decide who can do what from then on, and only they can give it back.

Friends on the internet need a public address and a way to sign in, see [Settings](SETTINGS.md).

## VST plugins in Studio

Studio can use the VST3 plugins installed on the computer that runs Runo.

1. Open the list of effects on a track and click **Set up VST**. Only the person running the server sees it. It downloads a small helper the first time.
2. Pick a plugin under **VST Plugins**. The ones that play notes are in the list of instruments. On the computer that runs Runo its own window opens right away.
3. Turn its knobs in that window or in Studio, both stay the same. **Open window** brings the window back after you close it. On other computers and phones you only get the knobs in Studio.

- Knobs can be automated, and plugins are in your exports.
- After you change something, a track with a VST keeps its old sound for a moment until the new one is ready. Slow plugins need longer.
- To add plugins, click **VST plugins** in the list of effects or instruments. Drop a `.vst3` there or on the timeline, add a folder Runo should look in, or click **Look again** after you installed one. Dropping and adding folders only works on the computer that runs Runo.
- Plugins you drop go in the `vst` folder in Runo's data folder. Some plugins only work after their own installer ran.
- VST2 and AAX plugins do not work.

## MIDI keyboards in Studio

Play and record instrument, drum and sampler tracks with a MIDI keyboard or pads.

1. Plug it into the device you use Runo on, not the one that runs it.
2. Select an instrument, drum or sampler track, click **Connect MIDI Keyboard** in its panel and allow MIDI in the browser. After that it connects by itself.
3. Play. The keyboard plays whichever track is selected, there is nothing to arm. Press **Record** to keep the notes.

- How hard you press and the sustain pedal both count. The pitch and mod wheels do nothing yet.
- Drum pads that send the usual drum notes hit the matching drum. Sampler pads start at C1, which is note 36.
- Once connected, the button turns into a list where you pick the keyboard or turn it off. The piano button at the top of Studio moves it by octaves and can make every note equally loud.
- Firefox asks to install a small add-on for the site: click **Continue to Installation**, then **Add**. It says no without asking when it can't find a keyboard, so plug yours in first and restart Firefox if that happens.
- If it connects but nothing plays, click anywhere in Studio first. Browsers keep a page silent until you click it, also after a refresh. If it is still silent, close other music programs. Some keyboards only work with one program at a time.
- It works in Chrome, Edge and Firefox, not in Safari or on iPhones and iPads. Like all of Studio it needs https or the computer that runs Runo.

## Track folders in Studio

- **Add Track**, then **Folder** makes an empty folder. **Put in New Folder** in a track's menu makes one around that track.
- Drag a track or a folder by its name to sort it, or drop it on a folder to put it inside. On a phone use **Move to Folder** in the menu.
- Folders can hold more folders, up to 4 deep. **New Folder Inside** is in the folder's menu.
- Click a folder's icon to pick another icon and a color. **Change Color** in a track's menu does the same for a track. **Custom** opens a color wheel, and you can type a hex code there too.
- A folder has its own volume, mute and solo for everything in it. The arrow folds it away.
- Files and songs you bring in always land outside your folders, drag them in if you want them there. **Add Track** adds to the folder of the selected track while that folder is open.
- **Remove Folder, Keep Tracks** takes only the folder away.

## Effect presets and takes in Studio

- Click the preset name in the **Effects** panel to pick a preset. There are presets for singing, rap, backing vocals, guitar, bass, keys, drums, rooms and whole mixes, and the list opens on the ones that fit the track.
- **Save** in the Effects panel keeps the effects on a track and their settings. Click the preset name to find them under **My Presets**, in every project. Saving under the same name replaces the old one. The menu on its card has **Edit**, **Share** and **Delete**.
- To share a preset, pick **Share** in the menu on its card, or turn on **Share it** when you save. You get a link to send. Whoever opens it and signs in can add their own copy to **My Presets**. Nobody else sees it. **Turn the link off** stops new people from adding it, and copies people already have stay theirs.
- **Blend** sets how much of the effects you hear. At 100% it's only the sound with effects, lower mixes the plain sound back in. You can automate it, and the reverb too.
- Drag a clip straight up or down to another track and it keeps its exact time. Dragging sideways snaps to the grid, the edges of other clips, the playhead and the loop, and a line shows what it caught on. Hold **Ctrl** to place it freely.
- **Record** plays the bar before the playhead with clicks on top, then starts recording at the playhead. The metronome menu sets the count in to two bars or off.
- Recording over an audio clip keeps the old one as a **take**. You hear the old one during the count in, and it goes quiet where your recording starts. With the loop on, every pass is a take. Pick one from the **Take** button on the clip.

## Auto Lyrics in Studio

Open **Lyrics and Notes** and press **Auto Lyrics** at the top of it, then pick the track to listen to. One with only the vocal works best. You can keep working while it listens.

- **Align my lyrics** is for when your lyrics are already in the box. Your words stay the same and Runo finds when each line is sung.
- **Transcribe** writes down what is sung and aligns it too. If something is already in the box, you choose to replace it or add them below.
- The round button next to it downloads what is in the box as a .txt. Once the lyrics are aligned you can also get them as .srt subtitles.
- You can fix words afterwards, the .srt uses your version. It also follows along when you move the clips or change the tempo.

Runo listens with whatever staff picked for lyrics in **Settings**, under **AI**: Qwen3-ASR on your own card, Gemini, Whisper or OpenAI. Aligning needs **Lyric sync** from the same page.

## Copying the effects of another vocal in Studio

Open **Effects** on a vocal track and click **Match a Vocal**, or right click the track and pick **Match Vocal Effects**.

1. Pick a vocal you like the sound of. It can be another track, a song from your library or a file.
2. Turn on **It's a full song** when it still has the music in it. The vocal gets split out first.
3. Click **Match**. It usually takes about a minute, plus the split. The button turns into a progress bar and you can keep working, click the X on it to stop. It also stops when you leave the project.

Runo builds EQ, compression, width, echo and reverb on your track until the two sound close. They are normal effects, so you can change every knob or save them as a preset.

- **Strength** in the Effects panel turns all the effects up or down together. It goes away once you change one of them yourself.
- **Match the auto-tune** turns on Pitch Correction, as strong as it takes to sit as tight on the notes as the other vocal. It uses the project key, or the key it hears when there is none. Change it under **Pitch**. It leaves the pitch alone when the other vocal isn't tuned, or when yours is just as in tune already. Stacked harmonies confuse it, so pick a vocal with one voice.
- It works best on a dry vocal. Use **Remove Reverb and Echo** first when there is some in the recording.
- With a different singer it only goes part of the way on EQ, so your voice keeps its own tone. With the same take it goes all the way.
- **Follow changes in the song** gives parts that sound different their own settings, like a phone effect on the intro or a wider chorus. You get normal keyframes where each part starts and ends, and Strength moves those too. Both vocals have to sing the same song at the same time. With another song you get one sound for the whole track.
- Echo on a single word, stutters and chops are not copied.
- It can't bring back highs that are not in the recording. Runo tells you when that is the case.

Staff can download the **effect listener** in [Settings](SETTINGS.md#stem-splitting). Without it Runo only measures the sound.

## Turning audio into MIDI in Studio

Right click an audio track or a clip and pick **Turn Into MIDI**, then say what is on it.

- **One instrument** hears notes and chords, and puts them on an instrument track.
- **A voice** follows one melody. It works without any download.
- **Drums** puts every hit on a drum kit. The kits are in the instrument list too, under **Drum Kits**.
- **A full mix** gets sorted into one track per instrument, plus drums, in a new folder. Splitting the song into stems first and doing each stem usually comes out cleaner.

The notes land right below the original, which gets muted so you can compare. Pick another instrument any time, or open the clip to fix single notes. Notes keep the timing they were played with, so right click the new clip and pick **Quantize** to put them on the grid.

The clip shows how far it is and you can keep working. Right click it and pick **Stop Finding Notes** to stop. A recording can be up to 20 minutes long.

Staff can download the **note listener** in [Settings](SETTINGS.md#stem-splitting). It's [Dettato](https://github.com/kobimusic/dettato) by KobiMusic.

## Voice, hyperpop and glitchcore effects in Studio

All of these are under **Add Effect**, in **Voice**, **Hyperpop and Glitch** and **Rhythmic**. Every setting can be automated. The **Hyperpop and Glitchcore** presets are a quick way to hear them.

- **Voice Chop** cuts a voice into pieces on the beat and plays them as a melody in the song key. Pick the chop size, the rhythm and the melody. **New Piece Every** sets how often it grabs a new bit of the voice, and **Variation** gives you another version of anything random.
- **Glitchcore Chop** adds stutters, rolls, tape stops, crushed bits, gaps and pitch jumps. **How Often** sets how much happens, and each kind has its own knob. It sounds the same every time you play the song.
- **Vocoder** makes a synth talk. It follows your pitch, holds one chord, or plays another track: pick any track in **Play Notes From**. From a recording it plays the notes it hears, one at a time, so a voice or a lead works best. Drums play the **Held Note** and **Chord** on every hit. You can mute that track and still use it.
- **Synthesize** turns a voice into a synth that plays what you sing. **Snap** pulls it to the notes of the song key.
- **Harmonizer** sings along in up to four voices that stay in the song key. The older effect with fixed fourths, fifths and octaves is now called **Interval Stacker**.
- **Broken Doll** turns any voice into a small robot: flat words, a slide into each one, hard stops, and pieces that get stuck. **Talking** brings you to the **Talk Pitch** whatever your own voice is, and **Singing** keeps your melody. **Low Twin** adds the same voice an octave below, and with **Doubles** it sounds possessed. Speak calmly and evenly for the best result.
- **Reverse Reverb Riser** swells up before every phrase and lands on the first word. It needs to know what comes next, so Runo prepares it first. Until that is done you hear the track without it, and you don't hear it while you record.
- **Sidechain** turns a track down each time another one hits. Pick the track in **Listens To**, and what it reacts to, like only the kick. A muted track still works. Without a track it ducks on the beat.
- **Hyper Voice** is the high, glossy hyperpop voice. **Blowout** breaks the sound up but can keep the bass, and **Over Squash** makes everything loud and close.

The key comes from the project. Without one, the notes are not held to a scale.

## Instruments in Studio

Instrument tracks play the [MuseScore](https://github.com/musescore/MuseScore) SoundFont: pianos, organs, guitars, basses, strings, brass, winds, synths and drum kits. New tracks start on **Grand Piano**, and MIDI files and **Turn Into MIDI** pick the sound that fits each part.

- Click the name in the **Instrument** panel for the whole list. Runo's own instruments are still there under **Runo Sounds**.
- Projects you made before keep the sounds they had.
- Runo downloads the SoundFont (51 MB) the first time someone uses it. Your browser only loads the instruments a project plays.
- If it can't be downloaded, or your browser can't open the sounds, the closest one of Runo's own plays.

The Drum Machine still plays Runo's own kits.

## Tuning, loops and SoundFonts in Studio

- Pausing takes the playhead back to where you pressed play.
- Drag on the strip above the bar numbers to draw a **loop**. Drag the middle to move it, the ends to resize it, and click it to turn it on or off. Right click for the selected regions or the whole song.
- **Pitch Correction** lights up the note you are pulled to while the song plays. **Detect Key** can set the key and tempo of the project too.
- The button in the corner of Pitch Correction has the finer settings: voice type, tracking, humanize, flex, vibrato, transpose, detune, throat, and tuning to the notes of an instrument track.
- Press **A** to automate them, or click the small diamond next to a knob. Click it again to close the automation. The **Voice Shaper** effect adds drift, vibrato, formant and gain you can automate.
- The **Tape Stop** effect slows a track to a stop like a tape that gets switched off. Click **Stop at the playhead** on its card, and the sound comes back on the next bar line. While the song plays, the stop starts on the next beat. Drag the points on the track to change when it stops and starts.
- Right click a clip and pick **Add Effect to This Part** to put a tape stop at the end of it. **Stop Time**, **Start Time** and **Curve** set how it slows down and gets going again. The Free Stop and Free Start knobs only count when you pick Free Stop or Free Start in the menus above them.
- **Load SoundFont** in the Instrument panel adds the sounds of an `.sf2` file, up to 500 MB. They stay in the list for every project. Compressed `.sf3` files do not work.

## Importing audio from a link in Studio

Open the main menu, then **Tools**, and pick **Import Audio From URL**.

- It takes links from YouTube, SoundCloud, Bandcamp and most other sites with something to play, and direct links to audio or video files. Put each link on its own line to bring in up to 10 at once.
- Each one lands on its own track at the playhead. You can close the window and keep working while they download, the top of the project shows how far they are.
- One link can be up to an hour long and 500 MB. A playlist gives you its first song. Live streams, and things that need an account on their site, don't work.
- The computer that runs Runo does the download. Links to addresses inside your own network are refused.

## Tuner and recording delay in Studio

Both are under **Tools** in the main menu, and both let you pick the microphone.

- **Tuner:** press **Start** and play a note. **Tuning** has guitar, bass, ukulele, violin and cello. Click a string to hear how it should sound. **A4** changes what everything is tuned to.
- **Recording Delay Test:** use it when recordings land behind the beat. Unplug your headphones, turn the speakers up, hold the microphone near them and click **Run the Test**. It plays five clicks and works out the delay.
- You can also set **Extra delay** by hand. **Clear** takes it back to nothing. It's saved in the browser, so run the test again when you switch your microphone or speakers.

## Generating songs and covers in Studio

**Generate** at the bottom of a project makes songs and covers with ACE Music Flash without leaving Studio.

- **New song** has the same boxes as the Create page: lyrics, styles, the lyrics helper, the enhance button, notes and saved styles. **Simple** only needs a description. Turn on **Instrumental** for no singing.
- The tracks show up as soon as you press **Create**, and you can play the song while it is still being made. Everyone in a shared project hears it too.
- **Match Project** asks for your tempo and key. The result can still be 1 or 2 bpm off, so check it in **Results**. In an empty project the project takes the tempo and key of the song.
- **Cover** starts from a track, the whole mix, a song in your library, a file or a YouTube link. You can also right click a track or a clip and pick **Cover This Track** or **Cover This Clip**.
- **Keep it** follows the original melody and chords, **Remix** writes a new arrangement, and **Loose** only listens to the original.
- Covering an instrument track or clip uses the track's own tempo, and Runo listens to it for the melody, chords and sections. An imported MIDI file is covered at the tempo and time signature saved in it, even when your project is set to something else. Notes you recorded or drew use the tempo you made them at, and if they don't line up with any beat, Runo listens for the tempo. The key is your project's, or worked out from the notes when none is set. **Audio Influence** starts at 0 so the instrument's own sound doesn't carry over, and it starts as an instrumental. Turn **Instrumental** off and add lyrics to have the melody sung.
- Covering the whole mix does the same when everything besides the drums is an instrument track. With any recorded audio in the mix, Runo works out the tempo and key by listening too.
- A cover of a track lands where the original starts. **Mute Original** mutes the old one when the cover can be heard, and **Original Length** asks for the same length.
- Every version gets its own track, and only the first one plays. Press **Use** in **Results** to switch to another, or the X to stop one you do not want.

Everything you generate is saved to your library too. The copy Runo makes of a track so it can cover it is not.

## Changing the voice in Studio

Right click a vocal track or a clip and pick **Convert Voice** to have it sung by one of your voices. It lands on a new track above with the same effects. See [Voice conversion](VOICES.md).

## Taking reverb and echo off in Studio

Right click a vocal track or a clip and pick **Remove Reverb and Echo**. Choose what goes: the reverb, the echo, both, or all effects. It works on the recording itself and puts a clean copy on a new track above, with the same effects.

- Turn on **Keep the reverb on its own track** to get what was taken off as a second track, so you can turn it up a little later.
- On a track it does every clip. On a clip it does that one, or all the ones you selected.
- The original gets muted when the clean one is in. Turn off **Mute the original track** to hear both.
- What you added in Effects stays. Turn that off in Effects.

It is made for vocals, and a recording can be up to 10 minutes long.

## Exporting from Studio

**Export** downloads the mix or the stems. Pick the file type at the top, Studio remembers it:

| Type | What you get |
|---|---|
| WAV | Full quality and big files, best for more editing |
| MP3 | 320 kbps, plays everywhere |
| M4A | 256 kbps AAC, good for Apple devices |

A single track or clip has **Export as** in its menu.

## Studio project files

A `.runo` file is a whole Studio project in one file. Keep it as a backup, or send it to someone with their own Runo.

- To save one, click **Export** in the project and pick **Project file**. It is also in the menu of each project on the Studio page.
- All the audio is in it with its takes, plus notes, drum patterns, SoundFonts, effects, tuning, automation, folders, the master, tempo, key and lyrics. One file holds up to 4 GB.
- To open one, click **Import project** on the Studio page or in an empty project, or drop the file there. It takes `.runo` and `.bandlab` files. An empty project is filled, otherwise you get a new one in the folder you are in.
- VST plugins are not in the file, only their settings. The other computer needs the same plugins.
- In a project someone invited you to, you need permission to both export and copy it.

On the Windows computer that runs Runo, `.runo` files get their own icon and open in Studio with a double click. `run.bat` sets that up for your Windows account when it starts. To undo it, run `scripts\file-type.bat remove`; the next start with `run.bat` sets it up again.

Inside, a `.runo` file is a normal zip: `project.json` with the project, `audio` with the sounds and `soundfonts` with the SoundFonts.

## Opening a BandLab project in Studio

Studio opens the `.bandlab` project files the BandKit browser extension saves. Click **Import project** on the Studio page, or drop the file on it. An empty project is filled, otherwise it becomes a new one.

- You get the tracks, groups, clips, takes, fades, volumes, automation, tuning, effects and their blend, drum patterns, tempo, key and master.
- Its effect presets are added to **My Presets**, unless you already have one with that name.
- The effects are Runo's own, set to match. EQs, compressors, gates, reverb, delays and the usual vocal effects come out very close. Amps, pedals and other special ones are swapped for the nearest thing Studio has.
- A project you opened before keeps the effects it got back then. Open the file again to get the newer matching.
- Instruments play the closest MuseScore sound and drums play Runo's kits. Hand drawn pitch edits do not come along.
- Anything that needs a look is listed under **Lyrics and Notes** in the project.

## The player and the queue

<p align="center"><img src="images/queue.webp" width="900" alt="The Library with the queue open on the right, showing what is playing and what comes next"></p>

The player bar runs along the bottom of every page. Left is the song, the middle has shuffle, previous, play, next, repeat and the progress bar, and the right has the queue, like, dislike, the song menu, volume and the details panel button.

Clicking a song in the Library plays it and queues up the rest of the list after it. **Play Next** in the song menu puts a song right after the current one, **Add to Queue** puts it at the end. The queue button (or the Q key) shows the queue, where you can jump to a song or remove it.

Keyboard shortcuts, anywhere outside a text box:

| Keys | What it does |
|---|---|
| Space | Play or pause |
| Right, Left | Skip ahead or back 5 seconds |
| Shift + Right, Shift + Left | Next or previous song |
| M | Mute |
| Q | Show or hide the queue |

## Downloads

The song menu has **Download** with:

- **MP3**, the file the player uses.
- **WAV**, lossless, made from the saved engine audio when you ask for it. It takes a moment the first time.
- **Synced Lyrics (SRT)** for video editors and **Synced Lyrics (LRC)** for music players. If the song was never synced, it gets synced first.

The download button on a row or in the details panel gets the MP3.

## Sharing

**Share** in the song menu has **Copy Link**, **Copy Link at Current Time** (starts the song where you are while it plays) and **Share Settings**. Anyone with the link can listen to that one song.

Posted on Discord, the song plays right in the chat, with who shared it, length, tempo, key and model under it and buttons to listen on the site and download. Runo turns the song into a small video with the cover for that, which takes a few seconds the first time. If it is not done when Discord looks, the preview shows the cover instead. The full style and lyrics (folded up) are there too, drawn as pictures so Discord doesn't cut them off. Turning off styles and lyrics or downloads in **Share Settings** takes them out of the preview as well. Discord keeps a preview for a while, so changes can take some time to show.

If you want friends to use your Runo, staff can set up Discord sign in and invites under Settings, **Access**.
