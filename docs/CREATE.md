# Making a song

Everything on the Create page, from a one line idea to a finished song.

- [The Create page](#the-create-page)
- [Pick a model](#pick-a-model)
- [Simple: describe the song](#simple-describe-the-song)
- [Advanced: your own lyrics and styles](#advanced-your-own-lyrics-and-styles)
- [The score](#the-score)
- [More Options](#more-options)
- [Press Create](#press-create)
- [After it is done](#after-it-is-done)

## The Create page

<p align="center"><img src="images/create-page.webp" width="900" alt="The Create page in Advanced mode with lyrics and styles filled in, the song list next to it and the details panel on the right"></p>

<p align="center"><b>The Create page.</b> The form is on the left, the songs in the current workspace are next to it, the details of the song you picked are on the right and the player runs along the bottom.</p>

From top to bottom the form has:

- **Simple** and **Advanced** tabs, and the model picker.
- **+ Audio**, to start from a song you already have. That is covered in [Covers, remixes and more](COVERS.md).
- The text cards: Song Description in Simple, or Lyrics and Styles in Advanced.
- **Score**, Flash only.
- **More Options**, the sliders and switches.
- Song title, the workspace it saves to, and the **Create** button.

Every card folds up with the arrow next to its name, so you can hide what you don't use.

## Pick a model

<p align="center"><img src="images/model-picker.webp" width="420" alt="The model picker open with ACE Music Flash ticked and the ACE-Step and YuE2 models below it"></p>

The button in the top right of the form picks the model for this song. Only installed models can be picked. The form changes with the model: Flash gets the Score card and streaming, YuE2 gets its own rows, and controls a model does not use are hidden.

Staff can rename what the picker shows, hide models from it and set which one is the default under Settings, **Models**, **Model picker**.

## Simple: describe the song

<p align="center"><img src="images/create-simple.webp" width="900" alt="The Simple tab with a song description typed in"></p>

1. Open **Create** and stay on **Simple**.
2. Type what you want in **Song Description**, for example *a dreamy synthpop song about driving through the city at night, warm analog bass, breathy female vocals*. The dice button rolls a random idea if you are stuck.
3. Leave **Instrumental** off if you want singing. The model writes the lyrics for you.
4. Press **Create**.

Two versions get made by default. Change how many under More Options, **Songs**.

## Advanced: your own lyrics and styles

Switch to **Advanced** when you know what you want. You get two boxes:

- **Lyrics** is exactly what gets sung. Put section tags like `[Verse]`, `[Chorus]` and `[Bridge]` on their own lines and leave a blank line between sections. Leave it empty and the model writes the words.
- **Styles** is the sound: genre, instruments, voice, mood, era, production. For example *dreamy synthpop, warm analog bass, gated drums, breathy female vocals, night drive*.

Some helpers live on these cards:

| Button | What it does |
|---|---|
| The wand in the Lyrics box | Writes lyrics from a short request like *a country song about my truck breaking down in the rain*. An undo arrow brings your old text back |
| The expand arrows on the Lyrics card | A full screen lyrics editor |
| **Instrumental** | No vocals at all |
| The sparkle under Styles (**Enhance**) | Turns a few style words into a full description of the sound, keeping everything you asked for |
| The chips under Styles | Add a genre with one click, the refresh button rolls new ones |
| The library icon on the Styles card | Saved styles, plus the style prompts from your Notes. Keep a style under a name and load it back later |

Who writes for the wand and Enhance is picked under Settings, **AI**, **Writing helpers**. See [Settings](SETTINGS.md#imports-and-writing-helpers).

A few things that help with styles:

- Specific beats vague. *sad piano ballad, breathy female vocal, sparse strings, lo-fi warmth* gets you a lot closer than *a sad song*.
- Styles and Lyrics should tell the same story. A `[Guitar Solo]` tag wants a guitar in Styles.
- Change one thing between runs, so you can tell what made the difference.

## The score

Flash writes a lead sheet (melody and chords) before it makes the music. The **Score** card lets you get at that:

- **Write score** has Flash write the score now, so you can read it and change the melody or chords before you press Create. It follows your Duration, BPM and Key.
- The upload button opens an ABC file, or you can paste an ABC score straight into the box.

Leave the card empty and Flash writes the score itself while it makes the song. A song's score also shows in its details panel, where **Use in Create** loads it back into this card.

## More Options

<p align="center"><img src="images/more-options.webp" width="440" alt="More Options in the Advanced view with Weirdness, Style Influence, Duration, BPM, Key, Time Signature, Vocal Gender, Streaming, Score, Rewrite Style, Songs, Seed and LoRA"></p>

More Options has a **Simple** and an **Advanced** view, the switch is in the card header. Simple shows the rows most people touch, Advanced shows all of them. The reset arrow puts everything back to the defaults. Hover the little info icon on any row for a description.

These are the rows for a new Flash song:

| Row | What it does |
|---|---|
| Exclude styles | Styles to keep out of the song, like vocal reverb or trap drums |
| Weirdness | How freely Flash writes the music on top of its score. The middle is the model's own setting |
| Style Influence | How hard Flash leans on your styles. The middle is off, higher plays more of what you asked for |
| Duration | How long the song is. Auto lets Flash plan it from your style and lyrics |
| BPM, Key, Time Signature | Fix the tempo, key or meter. Auto lets the model pick |
| Vocal Gender | Adds male or female vocals to the style |
| Streaming | Start listening while the rest is still being made |
| Score | On writes the lead sheet first. Off goes straight from the plan to the music |
| Rewrite Style | On lets Flash restate your style in its own words. Off uses your text word for word |
| Hiss Filter | Cleans hiss off the high end of the finished song. Only shows when the filter is installed and Flash renders the song itself |
| Songs | How many versions one click makes |
| Seed | Type a number to make the same song again with the same settings. Empty is random |
| LoRA | Pick a LoRA, see [LoRAs](LORAS.md) |

Double click the value on the right of a slider to type an exact number. A small reset arrow shows up next to any row you changed.

## Press Create

<p align="center"><img src="images/generating.webp" width="900" alt="Two songs being made, one showing Streaming with 32 seconds ready to play"></p>

The songs show up in the list right away with a progress ring. The line under the title says what is happening and how much music is ready. The sidebar badge turns into a progress card too.

With **Streaming** on, a song gets a **Streaming** tag and you can press play before it is done. The first 20 seconds play once Flash has written about 30 seconds of music, new audio follows as it goes, and the finished song takes over at the end. The x button cancels a song.

The first song after starting Runo takes a bit longer because the model has to load.

## After it is done

- Click the cover art to play, click the row to open it in the details panel on the right.
- Like the ones you want to keep. Thumbs down hides a song from the list without deleting it.
- Use the three dot menu for everything else: covers, edits, downloads and sharing. See [Covers, remixes and more](COVERS.md), [Editing and mastering](EDITING.md) and [Library and player](LIBRARY.md).
- **Reuse Prompt** in the Remix menu loads a song's text and settings back into the form, so you can change one thing and make it again.
