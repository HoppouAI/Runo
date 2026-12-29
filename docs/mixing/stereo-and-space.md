# Stereo and space

Width and depth make parts easier to tell apart. Keep the important and low parts in the center, and check that nothing vanishes in mono.

## Terms

- Mono: one channel. Stereo: left and right.
- Mid: what left and right share. Side: what differs between them.
- Correlation: how alike left and right are, from -1 to 1.
- Comb filtering: a hollow tone from mixing a sound with a slightly delayed copy.

## Reading stereo_correlation

| Value | Meaning | Action |
|---|---|---|
| 0.95 to 1 | Nearly mono | Fine for bass and lead. A whole mix may feel narrow |
| 0.5 to 0.95 | Moderate width | Usually safe |
| 0 to 0.5 | Very wide | Check mono |
| below 0 | Parts cancel in mono | Fix it |

These bands are common practice, not a standard.

## Width tools

| Tool | What it does | Care |
|---|---|---|
| pan | Places a track | Mono safe for a single source |
| two real takes, panned apart | Natural width | Best option |
| width | Scales the side signal, 0 to 200 percent | Does nothing to a mono source |
| doubler | Adds two delayed voices left and right | Can comb in mono |
| chorus | Moving copies | Blurs pitch and transients |
| wideecho, pingpong, autopan | Width through movement | Check clutter |
| master look wide | Widens the whole mix | Watch correlation |

- Start `width` at 110 to 130 on pads and backing parts.
- A wide master affects bass too. Studio has no control that keeps only the lows in mono.

## Low end

- Keep kick, bass and 808 at pan 0.
- Do not use `width`, `doubler` or `chorus` on bass. If a bass sound is stereo, set `width` to 0 to 50.
- Common advice is mono below about 100 to 150 Hz.
- If you want bass to sound wide, keep one clean mono bass track and widen a copy that is high-passed at 200 Hz.

## Depth

Depth is how near or far a part seems.

| Nearer | Farther |
|---|---|
| Louder | Quieter |
| Brighter | Darker |
| Little reverb | More reverb |
| Longer pre-delay | Little or no pre-delay |

Give only a few parts a long reverb. Keep most fairly dry.

## Choosing reverb

| Need | Effect | Start (untested) |
|---|---|---|
| Glue many parts | track `reverb` knob | 0.05 to 0.2 |
| Small room | roomy | amount 15 to 25 |
| Vocal shine | plate | decay 1.4, pre 35, mix 12 |
| Controlled hall | reverb | size 55, pre 30, tone 50, mix 20 |
| Huge ambient | hall or shimmer | mix 20 to 35 |

- Each effect `reverb` or `plate` keeps the dry signal full and adds wet on top, so level rises.
- The shared reverb has one sound for all tracks.

## Reverb length and tempo

- Fast songs need shorter reverb. A tail under about two beats stays out of the way (common practice).
- Beat length in seconds is 60 divided by BPM.

## Delay

- Use note values so repeats stay in time: 1/8, 1/4, 1/8D (dotted).
- Lower `tone` so repeats sit behind the source.
- `feedback` 20 to 35 for most uses.

## Clutter check

1. Measure low_mids_200_500 with effects on and off.
2. If it rises a lot with reverb on, high-pass the source or reduce mix.
3. Look at level_per_bar_db. If quiet bars fill in, tails are long.

## Mono check without ears

- Read correlation per track.
- For a suspect effect, measure loudness and bands with it on and off.
- bands_db is computed on the mono sum, so a range that drops when widening is added is a sign of cancellation.
- Loudness is measured in stereo, so it can stay level while mono content falls.

## Warning signs

- One side much busier than the other. Studio does not report left and right separately, so check pan values.
- Correlation low on the full mix but high on the lead: the backing effects cause it.

## Ask the person

- "On headphones, does anything feel lopsided or swimmy?"
- "On one phone speaker, does any part nearly vanish?"

## Sources

- [Mono vs. stereo in audio mixing, iZotope](https://www.izotope.com/en/learn/mono-vs-stereo.html)
- [Avoiding the collapse: from stereo to mono, sonible](https://www.sonible.com/blog/stereo-to-mono/)
- [Using reverb and delay, Sound on Sound](https://www.soundonsound.com/techniques/using-reverb-delay)
- [Reverb pre-delay, iZotope](https://izotope.com/community/blog/reverb-pre-delay)
- [How to mix kick and 808, Mesh](https://shop.meshplugins.com/blogs/the-hidden-sauce/how-to-mix-kick-and-808)
