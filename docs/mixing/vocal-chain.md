# Lead vocal chain

Work in this order: edit, tune, clean, EQ, compress, de-ess, add color. Add space last. Use as few effects as the problem needs.

## Before effects

1. Run `studio_listen` on the take. Note peak_db. A take touching 0 is probably clipped, and no effect repairs that well. Ask for a new take.
2. Run `studio_read_notes` for pitch and cents off.
3. Trim noise between phrases with `studio_edit_clips`, or lower loud breaths with clip `gain_db` on a sliced piece.
4. Even out phrases that are much quieter with clip `gain_db` before the compressor.
5. If the vocal came from a stem split, try the `dry` option of `studio_split_stems` to remove room sound.

## Pitch and timing

Cents are hundredths of a semitone.

- Natural singing: `studio_edit_vocals` with `correct_pitch`, strength 0.4 to 0.7, and keep vibrato.
- Modern pop: strength 0.7 to 0.9.
- Hard tuned effect: track `pitch_correction` with strength near 1.
- Gentle live tuning: track `pitch_correction` with strength near 0.3.
- Set the key to the project key or name it. A wrong key makes wrong notes.
- Do not use both note edits and heavy live correction at once without a reason.
- Long notes sound frozen: raise `humanize` in `pitch_correction`, try 0.3.
- Slides and bends get flattened: raise `flex`, try 0.3.
- A wide vibrato jumps to the next note: turn on `ignore_vibrato`.
- The song is a bit sharp or flat of 440 Hz: set `detune_cents` to match it.
- `throat` changes how deep or small the voice sounds and keeps the notes.
- `studio_automate` can move most of these over time, for example more strength only in the hook.
- Fix late or early words with `correct_timing`, strength 0.5 to 0.8, then ask the person to listen.

## Effect order and starting chain

All values are starting points and untested by ear.

| Order | Effect | Settings | Job |
|---|---|---|---|
| 1 | gate | threshold -50, attack 3, release 150 | Silence noise between phrases |
| 2 | eq3 | cut 90, low -1.5, mid -2, sweep 350, width 1 | Remove rumble and mud |
| 3 | compressor | ratio 3, attack 8, release 100, knee 6 | Even out levels |
| 4 | deess | amount 60, frequency 5800, threshold -34 | Tame harsh S sounds |
| 5 | eq3 | cut 20, high 2, over 8000 | Brightness |
| 6 | plate | decay 1.4, pre 35, mix 14 | Space |

The `Clear Lead` effect preset is a close version of this chain. Applying a preset and then adjusting it is a good start.

## Gate

- The threshold must sit above the noise and below the quietest sung word.
- Find the noise level by measuring a range with no singing.
- If word ends get cut, lower the threshold 3 to 5 dB or raise release to 250.
- Skip the gate on a clean recording.

## Low cut and mud

- The `cut` knob of `eq3` is a high-pass filter. It removes everything below it, gently.
- Start at 80 Hz for low voices and 100 to 120 Hz for higher voices.
- Mud or boxiness is often at 200 to 500 Hz. Cut 2 to 3 dB if low_mids_200_500 is well above the reference.
- A nasal tone is often between 500 Hz and 1.2 kHz.

## Compression

Ratio is how strongly the compressor holds back level over the threshold.

Setting the threshold:
1. Turn the compressor off and measure the track's peak_db.
2. Subtract the track volume_db from it to estimate the input peak.
3. Set threshold about 10 to 14 dB below that estimate.
4. Turn it on and compare loudness. Add makeup until it matches.

Serial compression means two gentle compressors instead of one hard one.

| Stage | ratio | attack | release | threshold against input peak |
|---|---|---|---|---|
| Peak catcher | 6 | 2 | 60 | about 6 dB below |
| Leveler | 2.5 | 20 | 200 | about 14 dB below |

- Fast first and slow second is a common order. Slow first then fast also works.
- `even` is a one knob slow leveler. Try amount 40 to 60.
- `press` is an automatic compressor with auto makeup.
- Ask the person if the voice now sounds small or choked. If so, raise threshold or attack.

## Parallel compression

Parallel compression blends a heavily compressed copy with the dry signal. Quiet details come up and peaks stay alive.

- On one compressor use `mix`: ratio 10, attack 3, release 80, threshold 20 dB below input peak, mix 30.
- Or set the track `effects_blend` to 0.5. That blends the whole chain, so use it only if the chain is built for it.

## De-essing

Sibilance is the sharp energy of S, T and SH sounds, mostly between 3 and 10 kHz.

- `deess` lowers only the highs. Use it for the lead.
- `hush` turns the whole voice down when it hears sibilance.
- Start frequency at 5000 to 6500 for lower voices and 6500 to 8000 for higher ones.
- Lower the threshold in 3 dB steps. Compare air_6k_16k and presence_2k_6k on the soloed track.
- Too much gives a lisp. You cannot hear that, so ask.
- Compression and high boosts make sibilance worse. Check again after them.

## Saturation

Saturation is mild distortion that adds harmonics, which are higher tones related to the note.

- `warmth` amount 20 to 35 for body. It also lowers the extreme top.
- `tape` drive 2 to 4 for gentle thickness.
- `drive` with mix 15 to 30 for grit.
- Match loudness afterward and listen for harshness on loud notes.

## Brightness

- `air` amount 20 to 50 adds a high shelf. At 50 it adds about 6 dB, so go lightly.
- If presence_2k_6k is already above the reference, do not boost.

## Warning signs

- The vocal loudness changes a lot between bars: ride volume with `studio_automate`.
- peak_db near the limit after the chain: lower makeup.
- Presence rises and the person says harsh: reduce the boost, add `deess`.

## Ask the person

- "Can you hear clicks, breaths or room echo that bother you?"
- "Do the S sounds hurt or sound like a lisp?"
- "Should the tuning be invisible or obvious?"

## Sources

- [How to mix vocals from start to finish, iZotope](https://izotope.com/community/blog/how-to-mix-vocals-from-start-to-finish)
- [Vocal EQ cheat sheet, iZotope](https://izotope.com/community/blog/vocal-cheet-sheet)
- [Serial compression on vocals, iZotope](https://izotope.com/community/blog/serial-compression-vocals)
- [Multi stage compression, Sound on Sound](https://www.soundonsound.com/techniques/multi-stage-compression)
- [Techniques for vocal de-essing, Sound on Sound](https://www.soundonsound.com/techniques/techniques-vocal-de-essing)
- [Managing sibilance, Sound on Sound](https://www.soundonsound.com/techniques/managing-sibilance)
- [Parallel compression, Sound on Sound](https://www.soundonsound.com/techniques/parallel-compression)
