# Voice conversion

Takes singing you already have and sings it again as someone else. The melody, timing and words stay, only the person changes. It works on whole songs, on plain vocals and on tracks in Studio.

- [What you need](#what-you-need)
- [HSVC and RVC voices](#hsvc-and-rvc-voices)
- [Convert a song](#convert-a-song)
- [Pitch](#pitch)
- [Advanced settings](#advanced-settings)
- [In Studio](#in-studio)
- [Train a voice](#train-a-voice)
- [Your voices](#your-voices)

## What you need

- A voice made with [HSVC](https://github.com/IAHispano/HSVC) or RVC, or you can [train one in Runo](#train-a-voice), those are HSVC ones. See [HSVC and RVC voices](#hsvc-and-rvc-voices).
- The **voice converter**, about 600 MB that every voice uses. Staff can download it on the Voice Conversion page, or in `Settings`, `Voice conversion`. If you got it before the RMVPE pitch model or RVC voices were added, the same two places offer the rest too.
- A stem model if you want to convert full songs. See [Editing and mastering](EDITING.md).
- About 1.2 GB of free video memory.

Only convert voices you have the okay to use.

## HSVC and RVC voices

Both kinds work the same way, on the Voice Conversion page and in Studio. Runo sees which one it is when you upload it, and shows it next to the voice.

- **HSVC**: the `.pth` it saves when training finishes. The index is already inside.
- **RVC**: the small `.pth` made for the voice, from RVC or Applio. Not the `G_` or `D_` files, those are for training. If the voice came with an `.index`, pick or drop both files at once. When there are two, use the one that starts with `added_`. A `.zip` with both in it works too.

RVC v1 and v2 voices work, with the contentvec or spin-v2 embedder. A voice made with another embedder gets turned down with a message that says so. To add an `.index` to a voice later, upload both files again and delete the first one.

## Convert a song

1. Open **Voice Conversion** in the sidebar.
2. Open the voice menu at the top and pick a voice. The first time, press **Upload a Voice** there and give it your `.pth`, plus the `.index` if there is one. You only do this once per voice.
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
| **Index Rate** | How much of the index to use. It pulls the way words are said toward the recordings the voice was trained on. 0 is off, too high can blur words. RVC voices start at 75% and HSVC voices at 0. An RVC voice needs its `.index` for this |
| **Protect** | RVC voices only. Keeps the index away from breaths and sounds like s and t, so they stay clear. 0 is off, 34% is the same as 0.33 in RVC, 100% is the same as 0 there |
| **Match Volume** | RVC voices only. Makes the new voice get louder and quieter where the original does. 0 keeps how the voice sings by itself |
| **Breath** | HSVC voices only. How loud the breathy part of the voice is. 100% is how it was trained |
| **Seed** | The same number gives the same result. Empty is a new one every time |
| **Keep the Music** | Off gives you only the new vocal |
| **Lead Vocal Only** | Leaves the backing vocals as they were |
| **Remove Reverb First** | Echo confuses the conversion. Turn it on when the result sounds blurry or doubled. Delays and repeats go too when the echo remover is installed. What it takes off does not come back in the result. This is the slow part, but Runo keeps the cleaned vocal for two weeks, so another voice or pitch on the same audio starts right away |

A voice trained with more than one singer in it also gets a **Singer** row.

**Reuse Voice Settings**, under Remix in the menu of a converted song, brings all of them back.

## In Studio

Right click a vocal track and pick **Convert Voice**. Pick a voice and a pitch, then press **Convert**.

- The new voice lands on its own track right above the old one, with the same effects, pitch correction, volume, pan and automation.
- On a track it converts every clip. On a clip it converts that one, or all the ones you selected.
- It converts the plain recording, before the effects, so you can keep changing them after.
- The original gets muted when the new one is in. Turn off **Mute the original track** to stack both.

## Train a voice

You can make a new voice in Runo from recordings of one person. This part is optional and has its own install, nothing else in Runo needs it.

### Install the trainer

Staff can do this in `Settings`, `Voice conversion`, under **Voice training**. It needs:

- Windows or Linux with an NVIDIA card that has 6 GB of memory or more. **Ignore minimum memory** lets smaller cards try.
- About 4 GB of disk space on Windows and 6 GB on Linux.

There are two trainers and both are ours. [HSVC Trainer](https://github.com/HoppouAI/hsvc-trainer) is based on the training code of HSVC, [RVC Trainer](https://github.com/HoppouAI/rvc-trainer) makes RVC v2 voices. They install together and share one Python and PyTorch in a separate folder, along with the models a new voice starts from. **Update** shows up there when a newer trainer is out. A training you stopped before an update may start over when you go on with it. **Remove** deletes all of that again, voices people trained keep working.

### Make a voice

1. Open the voice menu at the top of the Voice Conversion page, press **Train a New Voice** and name it.
2. Add recordings from your **Library**, **Upload** files or **Record** yourself. 5 to 10 minutes works well, 30 seconds is the least. Use one person and as little echo as you can.
3. Songs with music in them work too. Leave them on **Has Music** and Runo pulls the vocals out first.
4. Pick the **kind of voice**. RVC is the default, and those voices also open in RVC and Applio. HSVC voices can be trained further in Runo later.
5. Pick **Quick** (up to 1,500 steps), **Balanced** (3,000) or **Best** (6,000) and press **Start Training**. It ends sooner when the voice has not gotten better for a while, 600 steps on Quick, 1,200 on Balanced and 2,400 on Best.

You can close the page, it keeps going. The finished voice shows up under **My Voices** and only you can use it.

The **Training** tab shows how it is going. The graph is how far off the voice still is, measured every 50 steps (100 for RVC) on a little of your audio that was kept back, so lower is better. It marks where the voice leveled off, where it started to overtrain and which step your voice is from. While it runs you also see when it will likely stop. That is an estimate, it moves when the voice keeps getting better.

| Option | What it does |
|---|---|
| **Stop by Itself** | Keeps a little of your audio back and checks the voice on it. When that stops getting better, training ends and the best version is kept |
| **Most Steps** | How far it may go, instead of what the preset says |
| **Lead Vocal Only** | Drops the backing vocals before training |
| **Remove Reverb** | Takes echo off your recordings before training |
| **Sample Rate** | RVC only. How high the voice can sound. **Auto** listens to how high your recordings really go and picks 32k, 40k or 48k |
| **Clips per Step** | How many pieces of audio it learns from at once. **Auto** is 6 for HSVC and 8 for RVC. More needs more video memory |
| **Learning Speed** | How much each step changes the voice. 100% is the usual, too high can ruin it |
| **Seed** | Changes the order it goes through your audio |

**Stop** keeps the best version so far. **Resume Training** continues from there, on the voice under **My Voices** or in the **Training** tab. The progress is kept for two weeks. A restart of Runo does not lose it either.

### Pretrained models for RVC

An RVC voice does not start from nothing, it starts from a pretrained model that already knows how voices sound. When your server has more than one, you pick which one on the page. Staff choose what is there in `Settings`, `Voice conversion`, under **Pretrained models for RVC**. Nobody else sees the ones that are not installed.

| Model | Sample rates | About |
|---|---|---|
| **Original** | 32k, 40k, 48k | The one RVC itself comes with, MIT |
| **TITAN Medium** | 32k, 40k, 48k | By [blaise-tk](https://huggingface.co/blaise-tk/TITAN), trained further on 11 hours of clean speech, Apache 2.0. The speech it learned from is for non commercial use |
| **Ov2Super** | 32k, 40k | By [ORVC](https://huggingface.co/ORVC/Ov2Super), made for small sets of recordings, MIT |

The trainer brings Original along when there is none yet.

Not sure? Take Original. You can train the same recordings with another one and compare.

Got your own pretrained model? The [RVC Trainer](https://github.com/HoppouAI/rvc-trainer#pretrained-models) can turn its `G` and `D` files into a `.gguf`. Put that into the `rvc-pretrained` folder inside your models folder and it shows up next to the others.

### Train a voice further

A finished voice can go on learning. Pick **Train Further** in its menu under **My Voices**, or next to a finished training in the **Training** tab. It works with HSVC voices you uploaded too. RVC voices can't do this yet.

- It needs recordings again. Runo keeps the ones from your last training for two weeks and fills them in for you, after that you add them again. New recordings of the same person help more than the same ones.
- The old voice is checked first and the graph shows it as a line. You only get a new voice when it comes out better than that line, and it is saved next to the old one, so you can compare them.
- When it does not get better, nothing changes.
- With very little audio there is nothing left to compare them on. You get the new voice anyway, and Runo tells you.

The check is a measurement and not a pair of ears, so listen to both before you delete the old one.

To delete the recordings earlier, remove the training from the **Training** tab. The voice stays.

### Songs go first

Training waits until the queue is empty and pauses when a new song comes in. When your server has a second card, pick it for training and turn on **Train while songs are made**.

### On another computer

Conversions and trainings can run on [other computers](SETTINGS.md) too, and your main one then does not need the converter or the trainer. Both are switches under Settings, **Server**, **Servers**.

Only train a voice when the person it belongs to is okay with it. HSVC voices, and RVC voices that start from TITAN, are for non commercial use, because of what those models learned from.

## Your voices

Only you can see and use the voices you upload. They are under **My Voices**, where you can star, rename, add a note to or delete them. Deleting one does not touch the songs you made with it.
