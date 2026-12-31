# Editing and mastering

Quick audio edits, mastering and stems. All of them live in a song's three dot menu under **Edit**.

- [The Edit menu](#the-edit-menu)
- [Crop](#crop)
- [Reverse, speed, fades and volume](#reverse-speed-fades-and-volume)
- [Master](#master)
- [Match a Song](#match-a-song)
- [Remove Hiss](#remove-hiss)
- [Extract Stems](#extract-stems)
- [Remove Reverb and Echo](#remove-reverb-and-echo)
- [Add Stem and Add Instrumental](#add-stem-and-add-instrumental)

## The Edit menu

<p align="center"><img src="images/menu-edit.webp" width="460" alt="The song menu with the Edit submenu open"></p>

The menu has three groups:

- **Extend, Add Intro, Join With a Song, Replace Section, Remaster** attach the song on the Create page in that mode. They are covered in [Covers, remixes and more](COVERS.md).
- **Crop, Reverse, Adjust Speed, Fade In, Fade Out, Normalize Volume, Master, Remove Hiss** are plain audio edits. No model runs, they take a few seconds.
- **Extract Stems, Add Stem, Add Instrumental** work with the parts of a song. On a stem, **Remove Reverb and Echo** takes the place of Extract Stems.

Every edit makes a new copy with an **Edit** badge and leaves the original alone. The copy is a normal song, so you can cover, extend or edit it again.

## Crop

<p align="center"><img src="images/crop.webp" width="600" alt="The Crop dialog with handles on both ends of the waveform and the trim times below"></p>

Drag the handles or type the start and end times to keep only that part. It has to be at least 1 second long. The play button only plays what is selected. The ends are cut clean, so trim at a quiet spot or add a Fade Out after.

## Reverse, speed, fades and volume

- **Reverse** plays the whole song backwards. It runs right away, there is no dialog.
- **Adjust Speed** goes from 0.5x to 2x. With **Keep pitch** on only the tempo changes. Off gives the tape effect where faster is higher.
- **Fade In** and **Fade Out** fade from or to silence over 0.5 to 30 seconds.
- **Normalize Volume** brings the song to a normal streaming level with the peaks just under the top. It is one fixed volume change, no compression. If the song is already at a normal level, nothing gets made.

## Master

<p align="center"><img src="images/master.webp" width="560" alt="The Master dialog with the Balanced, Punchy, Bright and Warm presets, the intensity and a preview player"></p>

1. Pick a preset:

   | Preset | What it does |
   |---|---|
   | Balanced | Even tone with a bit more air, evens out the quiet and loud parts |
   | Punchy | Deep sub bass and a bright top, the tightest and fullest |
   | Bright | Crisp highs and clear vocals, keeps the most dynamics |
   | Warm | Thicker mids, softer harsh frequencies and silky highs |

2. Pick the **Intensity**: Light, Normal or Heavy.
3. Press play. The preview is the loudest 30 seconds of the song, and **Original** and **Mastered** switch between the two while it plays so you can compare.
4. Press **Master**. You get a mastered copy, the original stays as it is.

## Match a Song

<p align="center"><img src="images/master-match.webp" width="560" alt="The Match a Song tab of the Master dialog asking for a song to match"></p>

The second tab in the Master dialog. Pick any finished song in your library, imports included, and your song takes on its tone, loudness and stereo width. Handy when you want a batch of songs to sound like they belong together, or to match a song you like the mix of.

Match a Song uses the small Python environment setup makes, so it needs setup to have finished.

## Remove Hiss

Takes the crunchy hiss off the high end of a finished song, like raspy vocals and crackly reverb tails. It only shows up in the menu when the hiss filter is installed. Flash songs can also get it while they are made, with the **Hiss Filter** row in More Options.

## Extract Stems

<p align="center"><img src="images/stems.webp" width="560" alt="The Extract Stems dialog with the split choices"></p>

Splits a song into parts like vocals, drums and bass.

- **Auto split** pulls out a list of instruments in one go and skips the ones that come out silent.
- **Split from mix** takes one part, like Lead Vocal or Drums, and gives you that part plus everything but it. Lead Vocal plus everything else is a karaoke track.
- **Advanced split** lets you tick exactly the parts you want.

**Separate with** picks what does the splitting:

- **Stem Fission** is Meta's model for vocals, drums, bass and other, and the default. If you have its dereverb model, the **Remove reverb** switch in Advanced split uses that one.
- **UVR models** know the most parts, with lead and backing vocals, guitar and piano.
- **Studio model** plays each part again instead of pulling it out of the audio, and needs an ACE-Step Studio model.

A vocal stem you already have saves time. When you split Lead Vocal, Backing Vocals or Dry Vocals from a song that has one, Runo starts from that stem instead of splitting the song again. It has to come from the same splitter and size. You can also split the vocal stem itself.

Which one it starts on, Stem Fission **Small** or **Large**, the quality, and **Fast splitting** are under Settings, **Models**, **Stem splitting**, see [Settings](SETTINGS.md#stem-splitting).

In Studio the stems play while they are still being split. The original track mutes itself once the stems are ahead of the playhead, so the song keeps going. Staff can turn on the same thing for Create and the Library.

Setup downloads Stem Fission Small unless you untick it. You can get the others any time with the download buttons under Settings, **Models**, **Stem splitting**. Stem Fission needs engine v0.3.0 or newer, run setup again to update it.

Short on video memory? [HoppouAI/Runo-Models](https://huggingface.co/HoppouAI/Runo-Models/tree/main) has smaller Stem Fission files too. Get Q8_0, or Q4_0 if that still does not fit, put it in the models folder in place of the F16 one and restart Runo.

Stems show up in the Library as their own rows with a **Stem** badge, and the source song gets a Stems list on its page with a **Download all** button.

## Remove Reverb and Echo

On a stem, the Edit menu has **Remove Reverb and Echo** where Extract Stems would be. Pick what goes:

| Choice | What it takes off |
|---|---|
| **Remove Reverb** | The room around the voice |
| **Remove Echo** | Delays and repeats. The room stays |
| **Remove Reverb and Echo** | Both, the room first |
| **Remove All Effects** | Reverb, echo, widening and other effects in one go. It can thin out doubled parts |

You get a clean copy, plus what was taken off as a second stem. Both show up next to the other stems of the same song, the one you started from stays as it is. The models are made for vocals, so expect less from them on drums and instruments.

Staff can download them under Settings, **Models**, **Stem splitting**, and pick there which reverb remover to use, the UVR one or the Stem Fission one. Removing echo and effects needs an engine newer than v0.6.0, run setup again to update it. The model behind Remove All Effects is for non commercial use.

## Add Stem and Add Instrumental

<p align="center"><img src="images/add-instrumental.webp" width="560" alt="The Add Instrumental dialog with instruments to tick, a style box, the model and Max Mode"></p>

These two go the other way and add something to a song. Both need an ACE-Step Studio model.

- **Add Stem** plays one new part along to the song. Pick the track, describe it (*funky wah guitar riff, plays in the chorus*) and press Add. You get the whole song back with the new part on top.
- **Add Instrumental** keeps the singing and plays a new band around it. Tick the instruments, describe the sound or leave the box empty to keep the song's own style, and press **Add instrumental**. The vocals get pulled out first, then the band is built around them at the same tempo, key and length.
