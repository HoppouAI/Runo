# Working method for an AI that cannot hear

Measure first, back up, change one thing, measure again, and ask the person to listen. This page explains what each measurement means and where it can mislead you.

## The loop

1. Read the project with `studio_get`. Note tracks, effects, automation, key and tempo.
2. Back up with `studio_duplicate_project` before any sound work.
3. Ask what the person wants and which song they want it to sound like.
4. Measure with `studio_check_mix` and `tracks: true`. Write the numbers down.
5. Name one problem, using a number and what the person said.
6. Change one thing by a small amount.
7. Measure the same range again with `from` and `until`.
8. Keep the change if the target number moved and nothing else got worse. Otherwise use `studio_undo`.
9. After a few changes, export and ask the person to listen.

## What the measurements are

| Value | From | Meaning | Limits |
|---|---|---|---|
| loudness_lufs | studio_check_mix | Integrated loudness over the range | One number for the whole range. It hides loud and quiet parts |
| peak_db | studio_check_mix | True peak of the render | Includes the limiter on the output |
| stereo_correlation | studio_check_mix | 1 is mono, 0 is very wide, below 0 cancels in mono | One average over all frequencies |
| bands_db | studio_check_mix | Share of total power in six bands | Relative, computed on the mono sum |
| level_per_bar_db | studio_check_mix | Average level (RMS) of each bar | Full mix only |
| peak_db, loudness_db | studio_listen | Sample peak and RMS of a source recording | Not LUFS and not true peak |
| note names with cents | studio_read_notes | What was sung and how far off | Works on one voice or one instrument |

RMS is a plain average signal level. A cent is one hundredth of a semitone.

## The six bands

| Name | Range |
|---|---|
| sub_20_60 | 20 to 60 Hz |
| bass_60_200 | 60 to 200 Hz |
| low_mids_200_500 | 200 to 500 Hz |
| mids_500_2k | 500 Hz to 2 kHz |
| presence_2k_6k | 2 to 6 kHz |
| air_6k_16k | 6 to 16 kHz |

- Each value is that band's share of the whole, in dB, so every value is 0 or lower.
- Cutting one band makes the other values rise, even though they did not change.
- To know how much a band really moved, compare it with a band you did not touch.
- Six bands cannot show a narrow ringing tone or an exact sibilance frequency.
- A change of under about 1 dB in one band is usually not worth acting on (common practice).

## Track numbers

- A track's numbers include its volume, effects, pan, its reverb send and its group volume.
- They do not include the master look, master EQ or master volume.
- Muted tracks, and tracks left out by solo, are not measured.
- To judge one effect, set it to `on: false` with `studio_edit_effects`, measure, then turn it on.

## Compare at matched loudness

Louder usually seems better to people, so a change that only adds level can look like an improvement.

- After an EQ boost or compressor makeup, compare loudness_lufs before and after.
- Bring the new version within about 0.5 LUFS of the old one with track volume or the effect's gain knob.
- Only then compare bands, or ask the person which one they like.
- For two exports, tell the person their loudness numbers so they can match volume.

## References

A reference is a released song the person wants to sound like. It is the best target you have.

1. Ask the person to add their reference file.
2. Put it in its own project with no master look.
3. Run `studio_check_mix` on its loudest section and on a quiet section.
4. Run it on the same kinds of section in your mix.
5. Compare bands and correlation. Compare loudness only as a guide.

Aim near the reference, not exactly at it. Different songs have different keys and instruments.

## Small steps

| Control | One step |
|---|---|
| Track volume | 1 to 2 dB |
| EQ gain | 1 to 3 dB |
| Compressor threshold | 3 to 4 dB |
| Reverb or delay mix | 5 points |
| Master volume | 0.5 to 1 dB |

## When to stop

- The problem you named is gone in the numbers.
- The last two changes moved nothing by more than about 1 dB.
- You are undoing your own earlier changes.
- You want a change only because a number is not tidy.
- The fix needs a new recording, a new take or a different arrangement. Say so.

## What to ask the person

- "Which released song should this feel like?"
- "Where will people hear it: phone, car, club, headphones?"
- "Can you understand every word on a phone speaker?"
- "Is anything harsh, muddy, boomy or too quiet? At what time in the song?"
- "Which of these two exports do you like more, after matching volume?"
- "Is this roughness part of the style, or should I remove it?"

## Report honestly

- Say what you changed, in plain words, and what the numbers did.
- Say that you have not heard the result.
- Do not claim it sounds better. Say what to listen for.

## Sources

- [Mix Mistakes, Sound on Sound](https://www.soundonsound.com/techniques/mix-mistakes)
- [How loud should I master my music, Production Advice](https://productionadvice.co.uk/how-loud/)
- [10 tips for mastering if you are not a mastering engineer, iZotope](https://www.izotope.com/en/learn/10-tips-for-mastering-if-you-are-not-a-mastering-engineer)
