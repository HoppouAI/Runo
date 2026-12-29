# EQ

EQ changes how loud each frequency range is. Cut to fix, boost gently to shape, and always compare at the same loudness.

## Terms

- Frequency: how fast a sound vibrates, in Hz. 1 kHz is 1000 Hz.
- Q: how narrow a band is. Higher Q is narrower.
- Bell: boosts or cuts around one frequency.
- Shelf: boosts or cuts everything above or below a frequency.
- High-pass filter: removes what is below its frequency. Low-pass removes what is above.

## Ranges

| Range | Often called | Too much | Too little |
|---|---|---|---|
| 20 to 60 Hz | Sub | Rumble, uses up headroom | No weight on big speakers |
| 60 to 200 Hz | Bass | Boom | Thin |
| 200 to 500 Hz | Low mids | Mud, boxiness | Hollow |
| 500 Hz to 2 kHz | Mids | Honk, nasal | Distant |
| 2 to 6 kHz | Presence | Harsh, tiring | Dull words |
| 6 to 16 kHz | Air | Hiss, sharp S | Closed, muffled |

Headroom is the room left before the maximum level.

## Studio EQ tools

| Effect | Use it for | Knobs |
|---|---|---|
| eq3 | Most shaping | low, mid, high, sweep, cut, width, under, over |
| filter | One precise move or a sweep | mode, cutoff, resonance, gain, slope |
| graphic | Broad tone curve | b60 to b12000, level |
| pedaleq | Guitar tone | b100 to b6400, level |
| air | Top lift | amount |
| weight | Low lift with a small low mid cut | amount |

- `eq3` `width` is the Q of the mid band. `cut` is the high-pass frequency.
- For a second or third bell, add `filter` with mode Bell. `resonance` is its Q.
- The master has its own three band EQ: low at 140 Hz, a wide mid at 1.2 kHz, high at 5.2 kHz.

## Method

1. Measure bands_db for the track, the mix and the reference.
2. Find the band that differs most.
3. Decide which track causes it, using `tracks: true`.
4. Cut 2 to 3 dB on that track.
5. Measure again. Look at a band you did not touch to see the real change.

## Rules

- If a band is high, prefer a cut there over boosts everywhere else.
- Use wide boosts (Q 0.5 to 1) and narrower cuts (Q 1 to 4).
- Boost more than 4 dB only for a clear effect.
- High-pass parts that do not need lows: vocals 80 to 120 Hz, guitars and keys 80 to 150 Hz, hats and cymbals 300 Hz or more (common practice).
- Do not high-pass kick or bass above about 30 Hz without a reason.
- A high-pass can remove punch before it changes the tone much. Ask.

## Order with compression

- Cut problems before the compressor, so they do not trigger it.
- Shape tone after it. A boost after compression is not pushed back down.

## Finding a harsh or ringing spot

You have no analyzer fine enough to see one ringing tone.

1. Ask the person when it happens.
2. Read the note at that time with `studio_read_notes`.
3. Try a `filter` Bell cut, resonance 4, gain -4, at a likely spot: 300 for boxy, 800 for honk, 3000 for harsh.
4. Export two or three versions with different cutoff values and let the person choose.

## Masking between two tracks

- Choose which track matters more.
- Cut 2 to 3 dB on the other where the first one lives.
- Example: lead over keys, `filter` Bell on keys at 3000, resonance 1, gain -2.

## Master EQ

- Keep moves to 1 to 2 dB, with 3 as a practical limit.
- If the mix needs more than 3 or 4 dB, or narrow cuts, fix the tracks.
- Do not copy a reference curve band for band. Songs differ in key and arrangement.

## Pink noise as a sanity check

Pink noise has equal energy per octave. Some engineers use it as a rough balance guide. In the six Studio bands it would read between about -7 and -9 in every band. That figure is calculated, not measured. Finished songs often carry more bass than this. Prefer a real reference.

## Warning signs

- All bands boosted: you only made it louder.
- air_6k_16k very low compared with the rest: possibly a lossy or generated source. Boosting it can raise noise.
- sub_20_60 high with no kick or 808: rumble. High-pass it.

## Ask the person

- "Is it muddy, boomy, harsh or dull? Which word fits best?"
- "Which instrument seems to cause it?"

## Sources

- [Principles of equalization, iZotope](https://izotope.com/community/blog/principles-of-equalization)
- [Should you EQ before or after compression, iZotope](https://izotope.com/community/blog/eq-before-or-after-compression)
- [Vocal EQ cheat sheet, iZotope](https://izotope.com/community/blog/vocal-cheet-sheet)
- [Mix Mistakes, Sound on Sound](https://www.soundonsound.com/techniques/mix-mistakes)
- [Mixing with a pink noise reference, Sound on Sound](https://www.soundonsound.com/techniques/mixing-pink-noise-reference)
