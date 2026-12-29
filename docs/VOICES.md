# Voice conversion

Takes singing you already have and sings it again as someone else. The melody, timing and words stay, only the person changes. It works on whole songs, on plain vocals and on tracks in Studio.

- [What you need](#what-you-need)
- [Convert a song](#convert-a-song)
- [Pitch](#pitch)
- [Advanced settings](#advanced-settings)
- [In Studio](#in-studio)
- [Your voices](#your-voices)

## What you need

- A voice trained with [HSVC](https://github.com/IAHispano/HSVC). Runo takes the `.pth` it saves when training finishes. RVC voices do not work.
- The **voice converter**, one 211 MB file every voice uses. Staff can download it on the Voice Conversion page, or in `Settings`, `Voice conversion`.
- A stem model if you want to convert full songs. See [Editing and mastering](EDITING.md).
- About 1.2 GB of free video memory.

Only convert voices you have the okay to use.

## Convert a song

1. Open **Voice Conversion** in the sidebar.
2. Press **Upload** under **My Voices** and give it your `.pth`, or just drop the file on the page. You only do this once per voice.
3. Add the audio with **Browse**, **Upload**, **Record** or **YouTube**. **Convert Voice** in the Edit menu of any song does the same.
4. Pick what is in it. With **Full Song**, Runo pulls the vocals out, changes the voice and puts the music back under it. With **Just Vocals** it goes straight to the new voice.
5. Pick a pitch and press **Convert**.

The result shows up under **Conversions** and in your library, with a **Voice** label. The song you started from stays as it is.

## Pitch

This is the setting that matters most. A voice sounds wrong when it has to sing far outside the range it was trained on.

- **Octave Up** puts a low singer into a high voice.
- **Octave Down** does the other way around.
- **Same Key** is right when both sing in about the same range.

Whole octaves keep the key, so the music stays where it is. In Advanced you can go by semitones too. On a full song the music then moves along with the voice.

## Advanced settings

| Setting | What it does |
|---|---|
| **Index Rate** | How much of the index to use. It pulls the way words are said toward the recordings the voice was trained on. 0 is off, too high can blur words. HSVC keeps the index inside the `.pth`, so there is no extra file to upload |
| **Breath** | How loud the breathy part of the voice is. 100% is how it was trained |
| **Seed** | The same number gives the same result. Empty is a new one every time |
| **Keep the Music** | Off gives you only the new vocal |
| **Lead Vocal Only** | Leaves the backing vocals as they were |
| **Remove Reverb First** | Echo confuses the conversion. Turn it on when the result sounds blurry or doubled |

A voice trained with more than one singer in it also gets a **Singer** row.

**Reuse Voice Settings**, under Remix in the menu of a converted song, brings all of them back.

## In Studio

Right click a vocal track and pick **Convert Voice**. Pick a voice and a pitch, then press **Convert**.

- The new voice lands on its own track right above the old one, with the same effects, pitch correction, volume, pan and automation.
- On a track it converts every clip. On a clip it converts that one, or all the ones you selected.
- It converts the plain recording, before the effects, so you can keep changing them after.
- The original gets muted when the new one is in. Turn off **Mute the original track** to stack both.

## Your voices

Only you can see and use the voices you upload. They are under **My Voices**, where you can star, rename, add a note to or delete them. Deleting one does not touch the songs you made with it.
