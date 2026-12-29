# Drums, bass and low end

Decide whether the kick or the bass owns the lowest range. Then use tuning, timing, level, EQ and ducking to keep them apart.

## Who owns the sub

The sub is roughly 30 to 60 Hz.

- Trap and drill: the 808 usually owns the sub. The kick gives punch above it.
- House, boom bap, many band songs: the kick often owns the bottom and the bass sits higher.
- Two parts both pushing 40 Hz is a common cause of mud.

An 808 here means a long, pitched bass drum tone that plays the bass line.

## Choose sounds first

A better kick or bass sound beats a chain of fixes. Try another kit with `studio_edit_drums` or another instrument with `studio_edit_tracks` before processing.

## Tuning

- The 808 is a note, so it must fit the key. Check with `studio_edit_notes` or `studio_read_notes`.
- Typical 808 bass drum samples sit near 50 Hz (about G1), according to one study of classic samples.
- Transposing an 808 far down costs a lot of audible level on small speakers. That study estimated about 6 dB of speaker loss for a move from about 50 Hz to 37 Hz.
- If the 808 line goes very low and vanishes, try an octave up on the low notes, or add harmonics.
- Low notes by frequency: C1 33, E1 41, G1 49, A1 55, C2 65 Hz.

## Timing

- Use `studio_get` to see where kicks and bass notes start.
- Bass notes that start with the kick will stack. Shorten the earlier note so it does not overlap the next hit.

## Balance by measurement

1. Solo kick and bass. Run `studio_check_mix` with `tracks: true`.
2. Compare their sub_20_60 and bass_60_200 values. The owner should be clearly higher in its band.
3. On the full mix, compare the same two bands with a reference.

## EQ split (if the 808 owns the sub)

| Range | Kick | 808 or bass |
|---|---|---|
| Below 30 Hz | eq3 cut 30 | eq3 cut 28 |
| 30 to 60 Hz | 2 to 4 dB cut | Leave alone |
| 60 to 120 Hz | Small boost if needed | 1 to 3 dB cut at the kick's spot |
| 150 to 400 Hz | Cut if boxy | Cut if it clouds the vocal |
| 2 to 5 kHz | Boost 1 to 3 dB for click | Usually nothing |

If the kick owns the sub, swap the first two main rows.

## Ducking

Ducking lowers the bass for a moment when the kick hits. Studio has no sidechain compressor, so choose one of these.

Volume automation, follows your real kick pattern:
1. Find kick positions in the drum pattern. Step 1 of 16 is the start of a 4 beat bar.
2. With `studio_automate` (what: volume) on the bass, add for each kick at beat b:
   the normal level at b minus 0.03, the level 3 to 6 dB lower at b, the normal level at b plus 0.35.
3. Use `replace_range` for one section at a time.

`pumper`, for a steady four on the floor beat:
- time 1/4, depth 35 to 60.
- It ducks on every beat, whether or not the kick plays. Depth 70 or more sounds like an obvious pumping effect.

A release around 50 to 120 ms is typical with a real sidechain. Copy that length in your automation if the kick is short.

## Hearing bass on small speakers

Phones play little below 100 Hz. Listeners hear the harmonics, the higher tones above the bass note.

- `drive` on bass: drive 25, tone 3000, mix 25.
- `warmth` amount 30, or the `808 Grit` preset.
- Check that low_mids_200_500 rose a little and sub_20_60 stayed.
- Match loudness after.

## Mono

- Keep kick and bass centered and free of width effects.

## Compression

- Bass: ratio 4, attack 15, release 150. Very fast attack and release can distort low notes.
- Kick: attack 15 to 30 keeps the hit.
- Drum punch: `shaper` attack 30.
- If bass notes differ a lot in level, fix velocities with `studio_edit_notes` first.

## Drum parts

| Part | Common focus areas |
|---|---|
| Kick | Weight 50 to 100 Hz, boxy 250 to 400 Hz, click 2 to 5 kHz |
| Snare | Body 150 to 250 Hz, crack 2 to 5 kHz |
| Hats | High-pass around 300 to 500 Hz, watch 8 to 12 kHz |

These are common practice.

## Warning signs

- sub_20_60 higher than bass_60_200 by a lot with no 808: rumble.
- Full mix loudness is high but it sounds weak on phones: energy is all below 100 Hz.
- level_per_bar_db swings with certain bass notes: uneven notes.
- Master limiter pumps on each kick: low end too loud.

## Ask the person

- "Can you feel the kick and still hear which note the bass plays?"
- "Do some bass notes boom and others disappear?"
- "On a phone, is the bass line still there?"

## Sources

- [How to mix kick and 808, Mesh](https://shop.meshplugins.com/blogs/the-hidden-sauce/how-to-mix-kick-and-808)
- [How to mix kick and bass together, Waves](https://www.waves.com/how-to-mix-kick-bass-together-5-tips)
- [Deruty, Harmonic and transposition constraints of the TR 808 bass drum, arXiv](https://arxiv.org/pdf/2502.07524)
- [Bass compression part 2, iZotope](https://www.izotope.com/en/learn/bass-compression-part2.html)
- [How to sidechain bass and drums, MusicRadar](https://musicradar.com/how-to/sidechain-bass-and-drums)
