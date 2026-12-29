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
- Tick the checkbox that shows up on hover to select songs. Hold Shift and click another one to select everything in between. A bar shows up at the bottom to like, add to a playlist, move or trash all of them at once.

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

- **Redescribe** listens again and rewrites the styles.
- **Retranscribe** listens again and rewrites the lyrics.
- **Re-encode** encodes the audio again with the decoder you use now, so covers and edits start from the same one that turns them back into audio.

Check what came back, then **Save**.

## Effect presets, groups and takes in Studio

- Click the preset name in the **Effects** panel to pick a preset. There are presets for singing, rap, backing vocals, guitar, bass, keys, drums, rooms and whole mixes, and the list opens on the ones that fit the track.
- **Save** in the Effects panel keeps the effects on a track and their settings. Click the preset name to find them under **My Presets**, in every project. Saving under the same name replaces the old one.
- **Blend** sets how much of the effects you hear. At 100% it's only the sound with effects, lower mixes the plain sound back in. You can automate it, and the reverb too.
- **New Group from Track** in the track menu starts a group with its own volume, mute and solo. The arrow folds its tracks away.
- Drag a clip straight up or down to another track and it keeps its exact time. Dragging sideways snaps to the grid, the edges of other clips, the playhead and the loop, and a line shows what it caught on. Hold **Ctrl** to place it freely.
- **Record** plays the bar before the playhead with clicks on top, then starts recording at the playhead. The metronome menu sets the count in to two bars or off.
- Recording over an audio clip keeps the old one as a **take**. With the loop on, every pass is a take. Pick one from the **Take** button on the clip.

## Tuning, loops and SoundFonts in Studio

- Pausing takes the playhead back to where you pressed play.
- Drag on the strip above the bar numbers to draw a **loop**. Drag the middle to move it, the ends to resize it, and click it to turn it on or off. Right click for the selected regions or the whole song.
- **Pitch Correction** lights up the note you are pulled to while the song plays. **Detect Key** can set the key and tempo of the project too.
- The button in the corner of Pitch Correction has the finer settings: voice type, tracking, humanize, flex, vibrato, transpose, detune, throat, and tuning to the notes of an instrument track.
- Press **A** to automate them. The **Voice Shaper** effect adds drift, vibrato, formant and gain you can automate.
- **Load SoundFont** in the Instrument panel adds the sounds of an `.sf2` file, up to 500 MB. They stay in the list for every project. Compressed `.sf3` files do not work.

## Changing the voice in Studio

Right click a vocal track or a clip and pick **Convert Voice** to have it sung by one of your voices. It lands on a new track above with the same effects. See [Voice conversion](VOICES.md).

## Opening a BandLab project in Studio

Studio opens the `.bandlab` project files the BandKit browser extension saves. Click **Open project file** on the Studio page, or drop the file on it. It always becomes a new project.

- You get the tracks, groups, clips, takes, fades, volumes, automation, tuning, effects and their blend, drum patterns, tempo, key and master.
- Its effect presets are added to **My Presets**, unless you already have one with that name.
- The effects are Runo's own, set to match. EQs, compressors, gates, reverb, delays and the usual vocal effects come out very close. Amps, pedals and other special ones are swapped for the nearest thing Studio has.
- A project you opened before keeps the effects it got back then. Open the file again to get the newer matching.
- Instruments and drums play Runo's sounds, and hand drawn pitch edits do not come along.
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

Posted on Discord, the song plays right in the chat, with who shared it, length, tempo, key and model under it and buttons to listen on the site and download. Runo turns the song into a small video with the cover for that, which takes a few seconds the first time. If it is not done when Discord looks, the preview shows the cover instead. The style and the lyrics (folded up) are there too. Turning off styles and lyrics or downloads in **Share Settings** takes them out of the preview as well. Discord keeps a preview for a while, so changes can take some time to show.

If you want friends to use your Runo, staff can set up Discord sign in and invites under Settings, **Access**.
