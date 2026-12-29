# Troubleshooting

Find the symptom, check the measurement, then try the smallest fix. Back up first and measure again after each change. All settings are untested starting points.

## How to isolate the cause

1. Measure the full mix at the bad moment with `from` and `until`.
2. Run with `tracks: true` and find the track with the biggest share of the problem.
3. Turn its effects off one at a time with `on: false`.
4. Check automation and clip gain at that time.

## Tone

| Symptom | Measurement | Likely cause | Fix |
|---|---|---|---|
| Muddy | low_mids_200_500 high | Many parts in 200 to 500 Hz, long reverb | eq3 mid -2.5 at sweep 300 on the worst track, less reverb |
| Boomy | bass_60_200 high | Bass or close mic buildup | eq3 cut 100 on non bass tracks, low -2 |
| Thin | bass_60_200 low | High-pass set too high | Lower `cut`, weight amount 25 |
| Harsh | presence_2k_6k high | Boosts, drive, stacked parts | filter Bell 3000, gain -2, lower drive |
| Dull | air_6k_16k low | Dark source, low-pass | air amount 25, eq3 high 2 |
| Boxy or honky | mids high | Room or instrument tone | filter Bell 500 to 900, resonance 1.5, gain -3 |
| Rumble | sub_20_60 high without kick | Noise or plosive thumps | eq3 cut 40 to 100 |

A plosive is the burst of air on P and B sounds.

## Vocals

| Symptom | Measurement | Likely cause | Fix |
|---|---|---|---|
| Words buried | Vocal loudness well under backing | Level or masking | Raise 1 to 2 dB, bell cut on backing at 2500 |
| Pasted on top | Vocal far above backing | Too loud, too dry | Lower it, add plate mix 10 |
| Level jumps | level_per_bar_db swings on solo | Uneven performance | Clip gain_db or volume automation, then compression |
| Sharp S | air high on vocal | Mic, boosts, compression | deess amount 60, lower threshold in 3 dB steps |
| Lisp | Person reports it | De-esser too strong | Raise deess threshold |
| Sour notes | cents far off in studio_read_notes | Pitch or wrong key setting | correct_pitch, check the key |
| Robotic | Person reports it | Correction too strong | Lower strength, restore vibrato |
| Far away | Much reverb | Wet balance | Lower mix, add pre 30 |

## Level and peaks

| Symptom | Measurement | Likely cause | Fix |
|---|---|---|---|
| Distorts | peak_db above -0.3 | Too hot | Lower volumes or master volume_db |
| Distorts with safe peaks | Source peak at 0 | Clipped recording or too much drive | Lower drive, replace the take |
| Too quiet | loudness below target | Level or single tall peaks | Tame peaks on drums, raise master volume_db |
| Flat and tiring | High loudness, little bar to bar change | Over compressed or limited | Lower strength, volume_db, ratios |
| Pumping | Level dips after kicks | Limiter driven by low end | Lower bass or master volume_db |

## Stereo

| Symptom | Measurement | Likely cause | Fix |
|---|---|---|---|
| Vanishes on phone | correlation below 0 on a track | Width or doubling effects, phase | Remove or reduce `width`, `doubler`, `chorus` |
| Hollow | correlation low, bands dip | Delayed copies mixing | One copy only, or align clips |
| Narrow | correlation above 0.95 on mix | All parts centered | Pan supporting parts, real doubles |
| Weak bass on speakers | correlation low on bass | Stereo bass | width 0 on bass |

A `gain` effect with phase set to Flipped inverts a track. Try it on one of two layered low sounds and keep the setting that reads more bass.

## Low end

| Symptom | Measurement | Likely cause | Fix |
|---|---|---|---|
| Kick disappears | Bass much louder in 60 to 200 Hz | Masking | Duck bass, bell cut on bass |
| Uneven bass notes | level_per_bar_db follows notes | Notes or resonance | Fix velocities, compress, octave change |
| No bass on phone | Energy nearly all below 100 Hz | No harmonics | drive mix 20 on bass |

## Noise and clicks

| Symptom | Check | Fix |
|---|---|---|
| Hiss in gaps | Measure a silent range | gate, or `edit_song_audio` dehiss on a library song |
| Clicks at edits | Person reports time | Short fade_in and fade_out on clips |
| Breaths too loud | After compression | Slice and lower clip gain_db |
| Room echo | Person reports it | `dry` option when splitting vocals |

## Timing

| Symptom | Check | Fix |
|---|---|---|
| Drifts from the beat | Compare tempo from studio_listen | Set bpm or clip speed |
| Loose words | studio_read_notes starts off grid | correct_timing, strength 0.6 |
| Blurry stacks | Doubles not aligned | Align each part to the lead |

## When nothing helps

- Undo back to the backup with `studio_undo` or open the copy.
- Say what you tried and what the numbers did.
- Ask for a new take, stems or a reference.

## Ask the person

- "At what time does it happen?"
- "Is it on every speaker or only one?"
- "Was it there before my changes?"

## Sources

- [Mix Mistakes, Sound on Sound](https://www.soundonsound.com/techniques/mix-mistakes)
- [Vocal EQ cheat sheet, iZotope](https://izotope.com/community/blog/vocal-cheet-sheet)
- [Techniques for vocal de-essing, Sound on Sound](https://www.soundonsound.com/techniques/techniques-vocal-de-essing)
- [Avoiding the collapse: from stereo to mono, sonible](https://www.sonible.com/blog/stereo-to-mono/)
