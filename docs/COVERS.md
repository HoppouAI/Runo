# Covers, remixes and more

Making new songs out of songs you already have: covers, remixes, mashups, samples, extensions and fixing one part of a song. This page uses ACE Music Flash, the ACE-Step and YuE2 extras are at the end.

- [Bring a song in](#bring-a-song-in)
- [Start from a song](#start-from-a-song)
- [The modes](#the-modes)
- [Cover](#cover)
- [Remix](#remix)
- [Mashup](#mashup)
- [Sample](#sample)
- [Extend](#extend)
- [Replace Section](#replace-section)
- [ACE-Step and YuE2 extras](#ace-step-and-yue2-extras)

## Bring a song in

Any song in your library works, made in Runo or not. To bring in one from outside:

- **Upload**: the **+ Audio** button in the Library, or **+ Audio** on the Create page. MP3, WAV, FLAC, OGG, M4A, AAC and WebM all work.
- **YouTube**: the button next to **+ Audio** in the Library takes a video link and downloads the audio on your computer. Only use links you have the right to use.
- **Record**: from the **+ Audio** button on Create, for humming a melody or singing a hook.
- **Drag and drop**: drop audio files anywhere in the app. On Create the first one gets attached right away.

Imports get their lyrics, a style description, the tempo and the key written for them. Who does that listening is picked under Settings, **AI**, **Imported songs**, see [Settings](SETTINGS.md#imports-and-writing-helpers). If the words come out wrong, **Retranscribe** in Song Details redoes them.

## Start from a song

<p align="center"><img src="images/menu-remix.webp" width="460" alt="The song menu with the Remix submenu open: Cover, Cover V2, Cover V3, Composer Remix, Sample this song, New Render, Mashup, Reuse Prompt and Voice"></p>

Open a song's three dot menu (or right click the row) and pick something under **Remix** or **Edit**. Runo attaches the song on the Create page with the right mode picked. The **Remix/Edit** button in the details panel does the same with Cover.

If the form already has your own lyrics or styles in it, Runo asks what to do with them first:

<p align="center"><img src="images/overwrite.webp" width="560" alt="A dialog asking whether to overwrite the lyrics, the styles, both, or keep what is there"></p>

## The modes

<p align="center"><img src="images/audio-modes.webp" width="460" alt="The audio mode menu on the Create page with Cover, Sample, Mashup, Extend and Replace Section"></p>

Once a song is attached, the button at the top of the Audio card switches between what you can do with it. With Flash picked:

| Mode | What it does |
|---|---|
| Cover | Flash plays the song's melody and chords in your styles |
| Sample | A new song that opens with a slice of this one |
| Mashup | Two songs trade sections and become one new song |
| Extend | Keeps the song and lets Flash write on from it |
| Replace Section | Rewrites one stretch and leads it back into the rest |

The arrows next to the mode button swap the song for another one, the trash can removes it.

## Cover

<p align="center"><img src="images/cover-card.webp" width="440" alt="The Audio card in Cover mode with the song's waveform and its score"></p>

1. Attach the song and leave the mode on **Cover**.
2. Write the new sound in **Styles**. Describe the target, not the original: genre, instruments, voice, energy.
3. Leave **Lyrics** as they are to keep the words, or change them for a parody. Keep the same sections and about the same number of syllables per line so they land on the melody.
4. Press **Create**.

Before Flash can follow a song it needs its score. Songs Flash made already have one (the card says **Its own score**), other songs get one transcribed from the audio first. **View** on the Score row shows it.

<p align="center"><img src="images/cover-options.webp" width="440" alt="More Options for a Flash cover with Audio Influence, Use Score and Melody Only"></p>

The cover rows in More Options:

| Row | What it does |
|---|---|
| Audio Influence | How hard Flash leans on the sound of the original. It hears a clip of the song, usually 40 seconds from across it, so it picks up the singer, instruments, groove and mix. 42, the default, simply lets it hear the clip, higher pushes the cover toward it and 0 only follows the score. Composing is slower above or below 42 |
| Use Score | **On** follows the transcribed score note for note at the original tempo and key. **Remix** is described below. **Off** skips the score and Flash hears the whole original instead, then Audio Influence sets how closely it follows |
| Melody Only | On hands Flash just the melody without the chords, so the tune stays and the backing can change its harmony |
| Duration | On Auto every take gets its own length near the original's, adjusted when your lyrics are longer or shorter. Set a length for a much longer or shorter version |
| BPM | Starts at the original's tempo, read from its score. It says Original when Runo hasn't transcribed the song yet. All the way left is Auto, which leaves it up to Flash. With Use Score on, Auto keeps the original's tempo too |

Audio Influence and the **Off** choice only show up when the server has the parts they need.

For a stronger pull there's the **Reference Slot v2** LoRA by [mcnameface](https://huggingface.co/mcnameface/ACE-Music-V1-Flash-Reference-Slot-LoRA-v2) (it's in the **Recommended** tab under **Flash**, see [LoRAs](LORAS.md#get-a-lora)). It was trained to follow the clip Flash hears, so the cover lands closer to the original's voice and sound, but the original's words can come back over new lyrics. Pick it for one cover under **More Options**, or staff can turn on **Reference LoRA on covers** under **Hearing other songs** on the ACE Music Flash settings page. That adds it to every cover with Audio Influence above 0, except when you picked another LoRA or Use Score is off. If you only have our older **Reference Flash** LoRA, the setting uses that one. The song's details show it under LoRA.

Flash's renderer, the part that turns the written music into sound, hears the original too on covers with Audio Influence above 0. It gets the loudest 80 seconds by default, so more of the original's singer and production comes through. Rendering takes longer that way. Staff can pick a shorter clip or turn it off with **Renderer hears the original** under **Rendering** on the same page.

## Remix

Remix is a choice in **Use Score** on a Flash cover. Flash gets the original's score and lyrics as if it were a song it already wrote, then writes a new plan and score in your style. It picks its own key and arrangement and reworks the melody while keeping the hooks. The tempo stays the original's unless you change BPM.

- **Score Influence** sets how close the remix stays to the original melody. 0 leaves it to Flash, higher pushes it toward the original.
- **Original Lyrics** decides whether Flash sees the old words next to its score. Turn it off when you changed the lyrics, so it sings yours instead of drifting back to the old ones.
- **Write Score** off skips writing a new score and goes straight to the music. It starts much sooner, but the new song has no sheet music.
- **Keep Singer** is an experiment. On, Flash also hears the original's first verse and chorus, so the remix can carry the same singer into your new style. Some of the old band can come along with the voice. Only copy voices you have the okay to use.

## Mashup

<p align="center"><img src="images/mashup.webp" width="440" alt="The Audio card in Mashup mode with one song and a button to add another"></p>

1. Attach the first song and pick **Mashup**.
2. Press **Add another song to Mashup** and pick the second one.
3. Write the styles for the new song and press **Create**.

Flash reads both scores and writes one new song in your style that pulls from both. **Score Influence** in More Options sets how closely it sticks to the two melodies, and **Duration** sets the length.

## Sample

<p align="center"><img src="images/sample.webp" width="440" alt="The Audio card in Sample mode with a slice of the song selected"></p>

Pick **Sample**, then drag the handles around the part you want. The new song opens with that slice untouched and Flash keeps writing from it. Your lyrics start right after the slice, so try to end it between two sung lines. **Score Influence** sets how closely the rest sticks to the slice's melody.

## Extend

<p align="center"><img src="images/extend.webp" width="440" alt="The Audio card in Extend mode with a white marker where Flash picks up the song and a gold marker for how much to add"></p>

- Drag the **white marker** to where Flash picks the song up. Anything after it is dropped. Left at the end, Flash starts before a fade out on its own. You can also type the time under **Continue from**.
- Drag the **gold marker** to set how much to add.
- Put the words for the new part at the end of the lyrics.

The result is the whole song with the new part on the end.

## Replace Section

<p align="center"><img src="images/replace-section.webp" width="440" alt="The Audio card in Replace Section mode with markers around the part to redo"></p>

Drag the markers around the part to redo, 3 to 90 seconds. Everything outside it stays exactly as it was. To change the words there, edit just the lines for that part in Lyrics and leave the rest alone. Flash keeps the song's sound, so this changes the words and the music in that part more than the style.

This is also the way to fix one bad line in an otherwise good song.

## ACE-Step and YuE2 extras

Some menu items only work with ACE-Step picked in the model picker:

| Item | What it does |
|---|---|
| Cover V2 | Edits the original recording toward your styles, so the melody, vocal line and timing stay put |
| Cover V3 | Plays the whole original to the model and has it write a new take next to it |
| Composer Remix | The composer writes a new version of the song |
| New Render | Renders the same composition again with another model, seed, LoRA or styles |
| Add Intro | Writes a new opening before the song |
| Join With a Song | Runs the song into another one with a new bridge |
| Remaster | The same song rendered again, cleaner |

With **YuE2** picked, Cover becomes a re-performance that keeps the original tune, and the Audio card gets a **Continue Melody** mode that keeps the opening and has YuE2 write the rest.

The in-app Guide (**Covers and edits**) has every slider for these explained.
