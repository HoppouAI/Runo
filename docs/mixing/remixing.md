# Remixing

A remix keeps what people recognize, usually the vocal or hook, and changes the rest. Get clean parts, match tempo and key, build a new arrangement, then mix.

Remind the person that releasing a remix or mashup of other people's music needs permission.

## Get the parts

- Original stems are best. Ask for them.
- Otherwise `studio_split_stems`: split `everything`, `one` or `parts`.
- Targets: vocals, lead_vocal, backing_vocals, instrumental, drums, bass, guitar, piano, other.
- Models: `uvr`, `stem_fission_small`, `stem_fission_large`. Stem Fission has no guitar or piano.
- `dry` removes reverb and echo from vocals.
- Use `wait_for` with the job.

## Stem artifacts

Separated stems are estimates. Expect some of these:

| Artifact | What it is | What helps |
|---|---|---|
| Bleed | Other parts leaking in | gate between phrases, lower that stem, cover with new parts |
| Watery warble | Damaged highs or sustained notes | Another model, eq3 high -2, keep a new layer over it |
| Soft drum hits | Smeared transients | shaper attack 20 to 40, or replace drums |
| Missing low or top | Energy went to another stem | Keep the matching stem quietly underneath |

- No single quality score reliably matches what listeners think. So try two models and ask the person which is cleaner.
- Artifacts that are obvious alone often hide in a full mix. Do not over process a soloed stem.
- Bass and drum splits are worth replacing with programmed parts when they sound weak.

## Tempo

- Find the source tempo with `studio_listen`.
- Change clips with `studio_edit_clips` `speed` (keeps pitch), or set the project `bpm` with `stretch_audio`.
- Half and double time count as matches: 70 fits 140.

| Change in tempo | Expectation (common practice) |
|---|---|
| Up to 5 percent | Usually clean |
| 5 to 10 percent | Check vocals and drums |
| Over 10 percent | Audible on many sources |

- Alternative for big gaps: slice the vocal into phrases and place them on the new grid without stretching.
- Check where the first downbeat falls and `move` the clip so bar 1 lines up.
- Sung S sounds begin a bit before the beat. Do not cut them off at the grid.

## Key

- Use the key from `studio_listen` or `studio_read_notes`. Detection can be wrong, so check the bass notes.
- Shift with clip `pitch` in semitones. Shift instrumentals or vocals, whichever survives better.
- Within 1 or 2 semitones is usually safe. Past 3 or 4, voices start to sound unnatural (common practice).
- Do not pitch drums along with the music.
- `formant` in `studio_edit_vocals` shapes the voice character separately from pitch.

Compatible keys:

| From A minor | Why |
|---|---|
| C major | Same notes (relative major) |
| E minor | A fifth up, one note differs |
| D minor | A fifth down, one note differs |

DJ software shows these as Camelot codes. Same number with the other letter, or one number up or down, are the usual safe moves. They are a shortlist, not a guarantee.

## Arrangement

A common shape, in bars of 4 beats:

| Section | Bars |
|---|---|
| Intro | 8 to 16 |
| Verse | 16 |
| Build | 4 to 8 |
| Drop or chorus | 8 to 16 |
| Break | 8 |
| Second chorus | 16 |
| Outro | 8 to 16 |

- Keep the key element present.
- Change one or two big things: genre, chords, drums, energy.
- Fewer parts that work beat every stem at once.
- Use `studio_edit_time` to insert, delete or repeat bars.

## Vocal chops

Chops are short slices of a vocal played as an instrument.

1. `slice` the vocal at note starts from `studio_read_notes`.
2. Pick 3 to 6 slices with clear vowels.
3. Place them in a rhythm, with `copy` and `move`.
4. Use `pitch` to build a melody in key.
5. Add `fade_in` and `fade_out` of about 0.02 to 0.1 beats to avoid clicks.
6. `reverse` one slice as a lead in.

The `sampler` track type can also play a slice from notes.

## Mashups

- A mashup puts one song's vocal on another's music.
- `mashup_songs` generates one from 2 to 8 library songs. Doing it by hand gives control.
- By hand: match tempo and key, high-pass the vocal around 100 Hz, cut 2 to 3 dB at 2 to 3 kHz in the instrumental.
- Match the groove. Parts with different swing sound out of sync.
- Change sections at phrase lines, every 8 or 16 bars.

## Transitions

| Device | How in Studio |
|---|---|
| Filter sweep | filter Low Pass, automate cutoff from 300 to 18000 |
| Riser | automate volume or filter on a noisy or sustained part |
| Drop out | mute drums or bass for the last bar with volume automation |
| Echo out | delay with `from` on the last word, feedback 50 |
| Tape stop | tapestop with `from` where it starts to slow down and `until` where the sound comes back, often the last 1 or 2 beats before a drop |
| Drum fill | extra hits in the last bar with `studio_edit_drums` or a copy |
| Reverse swell | reverse a copy of the next section's first sound |

## Ask the person

- "What must still be recognizable?"
- "What tempo and mood do you want?"
- "Does the vocal still sound like the singer?"
- "Do any notes clash, and at what time?"

## Sources

- [How to remix a song, EDMProd](https://www.edmprod.com/how-to-remix-a-song/)
- [Modern mash up tips, MusicRadar](https://www.musicradar.com/how-to/12-quick-and-easy-modern-mash-up-tips)
- [How to use the Camelot Wheel, Mixed In Key](https://mixedinkey.com/workflows/how-to-use-the-camelot-wheel/)
- [Audio pitch and tempo manipulation in Digital Performer, Sound on Sound](https://www.soundonsound.com/techniques/digital-performer-audio-pitch-tempo-manipulation)
- [Jaffe and Burgoyne, Musical source separation bake off, arXiv](https://arxiv.org/html/2507.06917v3)
