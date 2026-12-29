# Mastering

Mastering is the last step on a finished stereo mix: balance the tone, control dynamics, set loudness and make songs fit together. Small moves. A master cannot fix a bad mix.

## Goals

- Tone that holds up next to similar songs.
- Loudness that suits the style without crushing it.
- Peaks that stay safe after lossy encoding.
- Songs on one release that feel like one release.

## Fix it in the mix instead when

- The vocal is too loud or too quiet.
- One instrument is harsh or boomy while the rest is fine.
- Kick and bass clash.
- A part is clipped or noisy.
- Correlation is below 0.
- The master would need more than about 3 dB of EQ.

If you only have a stereo file, say what mastering cannot do. Stem splitting is an option, with artifacts.

## Order

1. Listen to the mix numbers with no master look and master volume 0.
2. Corrective EQ.
3. Gentle compression, only if needed.
4. Color and width, only if needed.
5. Limiting and level.
6. Check true peak, mono and the quiet parts.

The Studio master follows this order: master EQ, look tone, warmth, glue compressor, width, master volume, limiter. Glue compressor means a gentle one on the whole mix.

## Master looks

Set with `studio_project_settings` master: `look`, `strength` 0 to 1 (default 0.5), `eq` and `volume_db`.

| Look | Character | Note |
|---|---|---|
| gentle | Very light | Good for already loud or delicate mixes |
| balanced | Mild lift of lows and top | Safe first try |
| polished | Bright top, more drive | Ceiling -0.3, check true peak |
| loud | Low and high lift, most drive | Check punch |
| bright | More top, less mud | Not for harsh mixes |
| warm | More lows, softer top | Not for muddy mixes |
| wide | Wider | Check correlation |
| deep | Strong low lift | Check sub |
| tight | Less low mud, more presence | For muddy mixes |

Choose by the measurement you want to move. Then compare with the look off at matched loudness.

## Tonal balance

1. Measure your loudest section and the reference's loudest section.
2. Subtract band by band.
3. A difference under 1.5 dB: leave it.
4. 1.5 to 3 dB: master EQ by about half the difference, then measure again.
5. Over 3 dB: go back to the mix.

Balance is the aim, not an exact copy of the reference.

## Compression

- Mastering compression should be hard to notice.
- Low ratios and a few dB at most.
- If level_per_bar_db between verse and chorus shrinks by more than about 1 to 2 dB, lower `strength`.
- A mix that is already dense may need none. Use no look and set level only.

## Limiting and level

- Master `volume_db` sits before the limiter. Raising it pushes into the limiter and adds loudness.
- Raise 0.5 to 1 dB at a time and measure.
- When loudness rises much less than you added, the limiter is taking most of it. Stop near there.
- The ceiling is -1 dBFS with a look (polished -0.3) and -0.3 with no look. There is no ceiling knob.
- The limiter watches sample peaks, so true peak can still be higher. Read peak_db.
- If true peak is too high, lower master volume until it passes. A driven limiter may need more reduction than the excess.

## Library mastering

`edit_song_audio` with `master` works on a library song.

- master_style: balanced, punchy, bright, warm or match (with `match_song` as the reference).
- master_strength: light, normal or heavy.
- To measure the result, open it with `studio_open_song` and run `studio_check_mix` with no look.
- Do not stack library mastering on top of a Studio master look without measuring.

## Sequencing an EP

An EP is a short release of a few songs.

1. Order songs for flow: tempo, key, energy. Ask the person.
2. Master one song first and use it as the reference for the rest.
3. Match the loudest sections by loudness, roughly within 1 LUFS for songs of similar energy.
4. Keep quiet songs quieter. Do not force every song to the same number.
5. Keep bands close, within about 2 dB, unless a song is meant to differ.
6. Set gaps and fades. Use `fade_in` and `fade_out` on clips.

Albums often vary by 2 to 3 loudness units between songs.

## Warning signs

- Master is louder but drums feel smaller.
- Bass pumps the whole song.
- Distortion on the loudest chorus.
- Fade out jumps in level: check the tail.

## Ask the person

- "Compared at the same volume, is the master better than the mix?"
- "Did anything important get quieter?"
- "Does it fit next to your reference on a playlist?"

## Sources

- [What is an ideal mastering signal chain, iZotope](https://www.izotope.com/en/learn/what-is-an-ideal-mastering-signal-chain)
- [10 tips for mastering if you are not a mastering engineer, iZotope](https://www.izotope.com/en/learn/10-tips-for-mastering-if-you-are-not-a-mastering-engineer)
- [Mix Mistakes, Sound on Sound](https://www.soundonsound.com/techniques/mix-mistakes)
- [Streaming audio loudness guidelines explained, Radio World](https://www.radioworld.com/tech-and-gear/tech-tips/streaming-audio-loudness-guidelines-explained)
- [How loud should I master my music, Production Advice](https://productionadvice.co.uk/how-loud/)
