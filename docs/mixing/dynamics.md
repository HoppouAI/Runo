# Dynamics

Dynamics tools control how level changes over time. Decide what you want first: steadier level, tamer peaks, more punch or less noise.

## Terms

- Transient: the short, sharp start of a sound, such as a drum hit.
- Threshold: the level where a compressor starts to act.
- Ratio: at 4 to 1, a signal 4 dB over the threshold comes out 1 dB over.
- Attack: how fast it turns down. Release: how fast it lets go.
- Knee: how gently it starts. Makeup: gain added afterward.
- Gain reduction: how much it is turning down. Studio does not report this.

## Choose a tool

| Problem | Tool |
|---|---|
| Level jumps between phrases | Clip gain_db or volume automation first, then `even` |
| A few loud peaks | `compressor` with high threshold, or `limiter` |
| Uneven notes | `compressor` or `press` |
| Noise between phrases | `gate` |
| Drums need more or less snap | `shaper` or `snap` |
| One range jumps out | `multiband` |

## Attack and release

- Slow attack lets the hit through, so it keeps punch.
- Fast attack catches the hit and softens it.
- Fast release makes things fuller and can distort bass.
- Long release is smoother but can stay turned down into the next note.
- A good release often lets the gain return before the next hit. One beat lasts 60000 divided by BPM, in ms.

## Starting points

Threshold is given relative to the input peak. All untested.

| Source | ratio | attack | release | below peak |
|---|---|---|---|---|
| Lead vocal | 3 | 8 | 100 | 10 to 14 dB |
| Rap vocal | 4 to 6 | 3 | 80 | 12 to 16 dB |
| Bass | 4 | 15 | 150 | 8 to 12 dB |
| Kick | 4 | 20 | 80 | 6 to 8 dB |
| Snare | 4 | 10 | 120 | 6 to 8 dB |
| Drum group, each drum track | 2 | 25 | 150 | 6 dB |
| Acoustic guitar | 3 | 15 | 150 | 8 to 10 dB |

## Setting a threshold without a meter

1. Turn the compressor off. Measure the track's peak_db with `tracks: true`.
2. Subtract the track volume_db (and group volume) to estimate the input peak.
3. Set the threshold from the table.
4. Measure again. Loudness falling 2 to 4 dB before makeup suggests moderate compression.
5. Add makeup until loudness matches.

The `compressor` default makeup is 3 dB. Remember it when you compare.

## Check the result

Crest factor here means peak_db minus loudness_lufs. It is a rough measure of how much the peaks stick out.

- It drops when you compress.
- A drop of 2 to 4 dB on one track is moderate.
- A drop of more than 6 dB is heavy. Ask the person if it sounds flat.

## Parallel and serial

- Parallel: heavy compression blended with dry, using `mix`. Keeps transients, raises quiet detail.
- Serial: two mild compressors. Often more natural than one strong one.

## Gate

- threshold: above the noise, below the quietest wanted sound.
- attack 0.5 to 3 ms. release 100 to 250 ms.
- Gates can chop reverb tails and soft word endings. Ask.

## Transient shaper

- `shaper` attack 20 to 50 adds snap. A negative value softens.
- `shaper` sustain below 0 dries out a boomy hit.
- Lower `gain` if peaks climb.

## Multiband

A multiband compressor works on lows, mids and highs separately. Studio splits at 180 Hz and 3.2 kHz.

- Start low, mid and high at 15 to 30. The defaults of 35 to 40 are strong.
- Use it when one range changes a lot over time. Use EQ when a range is always high.

## Limiter

- `drive` pushes the signal up into the `ceiling`.
- It looks ahead 3 ms and measures sample peaks, not true peaks.
- On a track, 2 to 4 dB of drive controls stray peaks.

## Ducking

Studio has no sidechain compressor, which is a compressor triggered by another track. Use `pumper` or volume automation. See the drums and bass page.

## Over compression signs

- Verse and chorus level_per_bar_db nearly equal.
- Crest factor very low and the person says it feels tiring.
- Breaths and noise became loud.

## Ask the person

- "Do the hits still punch?"
- "Can you hear it pumping or breathing?"
- "Does the singer still sound like they get louder when they push?"

## Sources

- [Basic compressor controls, FabFilter](https://fabfilter.com/learn/compression/basic-compressor-controls)
- [Compression made easy, Sound on Sound](https://www.soundonsound.com/techniques/compression-made-easy)
- [Parallel compression, Sound on Sound](https://www.soundonsound.com/techniques/parallel-compression)
- [Serial compression on vocals, iZotope](https://izotope.com/community/blog/serial-compression-vocals)
