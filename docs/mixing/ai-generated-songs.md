# AI generated songs

Songs from music generators can have harsh or dull highs, soft drum hits, odd stereo and blurry low mids. Research on treating these is thin, so measure each song and do not assume a flaw is there.

## What research supports

- One study showed that a kind of upsampling layer used in many generators leaves small, regular peaks in the spectrum. The authors found such peaks in outputs from commercial services and used them for detection.
- Those peaks come from the model design. The study is about detecting them, not about how audible they are or how to remove them.
- Studio cannot see or remove these peaks. Do not try to fix them with EQ.

## What is reported but not reviewed

- A self published analysis of one service's stereo WAV files found the side signal (the part that differs between left and right) much weaker than in normal productions, especially in the highs. Its method has not been independently checked.
- That report's large sample had a median correlation near 0.85, which means fairly narrow.
- A mixing tool company describes muddy lows, harsh 3 to 6 kHz vocals, unclear stereo placement and level jumps in that service's stems. It sells a fix, and it gives no measurements.

## Common practice, not proven

- Metallic or swirling highs, often on cymbals and long vocal notes.
- Smeared transients, so drums lack snap.
- Dull top compared with released songs.
- Lyrics that are unclear or wrong. No mixing fixes wrong words.

## First steps

1. Get the best source. Use a lossless file, not a re-encoded MP3.
2. `studio_open_song` or add the file, then `studio_check_mix` with no master look.
3. Compare bands, correlation and loudness with a reference.
4. Ask the person what bothers them and at what time.
5. If a section is broken, regenerating it (`rework_song` replace_section) is often better than processing.

## Treatments on the whole stereo song

All starting points are untested.

| Symptom | Measurement | Try |
|---|---|---|
| Harsh vocals | presence_2k_6k above reference | filter Bell 3500, resonance 1.2, gain -2 |
| Sharp S or sizzle | air high, person reports it | deess amount 40, frequency 6500, threshold -30 |
| Metallic highs | person reports it | filter High Shelf 9000, gain -2 |
| Dull | air below reference by 3 dB or more | air amount 20 to 35 |
| Muddy | low_mids above reference | filter Bell 300, resonance 1, gain -2.5 |
| Weak drums | low crest factor | shaper attack 25, gain -2 |
| Narrow | correlation above 0.9 | width 120 to 135 |

- Boosting a dull top can raise swirl and noise along with detail. Ask after boosting.
- `width` only helps when there is a side signal. A mono file stays mono.
- `edit_song_audio` has `dehiss` for hiss, and `master` for a finishing pass.

## Treatments on stems

Stems give more control but add separation artifacts on top of the generated ones.

1. Split with `studio_split_stems`.
2. Check that the stems together measure close to the original: bands within about 1 dB.
3. Vocal: eq3 cut 90, then deess, then gentle compression.
4. Drums: shaper, or replace with a Studio drum track.
5. Bass: high-pass at 30, pan 0, `width` 0 if stereo. Replace with a synth bass if it wobbles.
6. Other: cut 200 to 400 Hz if muddy, widen a little.

If the split sounds worse than the original, master the original.

## Rebuilding parts

The most effective fix for a weak part is often a new part.

- `studio_vocals_to_notes` can turn a melody into notes for an instrument.
- Layer a programmed kick under a soft one.
- Sing or generate a new double to cover a rough vocal line.

## Loudness

- Some generated songs arrive near -14 LUFS, quieter than many releases. Check yours.
- Raise level at the master step, watching true peak.
- Some arrive already dense. Do not compress those further.

## Honest limits

- You cannot hear swirl, smearing or a robotic voice. Only the person can.
- Six bands cannot locate narrow artifacts.
- Processing can hide a flaw slightly. It rarely removes it.

## Ask the person

- "Do the cymbals or long notes sound watery or metallic?"
- "Is the voice natural enough, or should we replace that section?"
- "Which version do you prefer at the same volume?"

## Sources

- [Afchar and others, A Fourier explanation of AI music artifacts, arXiv](https://arxiv.org/html/2506.19108v1)

The two reports under "What is reported but not reviewed" are not linked here, so treat them as unconfirmed.
