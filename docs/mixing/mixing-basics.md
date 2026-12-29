# Mixing basics

Set levels and panning before effects. Fix clashes by choosing what matters most, then make room for it.

## Order of work

1. Listen to the parts on paper: read `studio_get`, and find the loudest section of the song.
2. Clean: mute empty or noisy clips, trim silence, fix obvious timing and tuning.
3. Balance with volume only.
4. Pan.
5. Filter and EQ.
6. Compress where levels still jump.
7. Add reverb and delay.
8. Automate the parts that change between sections.
9. Check mono and compare with a reference.
10. Master last. See the mastering page.

Fix timing and tuning early. Sound on Sound lists them as the most common weakness in home mixes.

## Gain staging

Gain staging means keeping a sensible level at every step so nothing overloads.

- Studio tracks range from -60 to +6 dB of volume.
- The shared output has a limiter. If the mix is hot, you hear the limiter and not your balance.
- While mixing with no master look, keep the full mix peak_db below about -3 (common practice).
- If it is above that, lower all track or group volumes by the same amount. The balance stays the same.
- Compressors, drive and amp effects react to input level. Put a `gain` effect first if a source is very quiet or very hot.
- `studio_edit_clips` with `normalize` sets a clip's sample peak to -1 dBFS. That is a peak, not a loudness, so two normalized clips can still differ in volume.
- Use `gain_db` on a clip to even out a take that was recorded quieter than the rest.

## Balance

Pick an anchor and set everything against it. The anchor is the lead vocal in most songs, or the kick and bass in dance music.

A way to do this with numbers:

1. Set the anchor so the full mix peaks well under the limit.
2. Add one track at a time.
3. Use `studio_check_mix` with `tracks: true` and compare each track's loudness_lufs with the anchor.

| Track | Loudness against the lead vocal (starting point, untested) |
|---|---|
| Drum group | 0 to +3 dB |
| Bass | -2 to -6 dB |
| Main chord instrument | -4 to -10 dB |
| Pads and background layers | -8 to -16 dB |
| Backing vocals, each | -6 to -12 dB |

These vary a lot with style and arrangement. Always prefer a reference song.

## Panning

Pan places a track between left (-1) and right (1).

- Keep lead vocal, kick, snare and bass at 0.
- Move doubled or answering parts to opposite sides, for example -0.4 and 0.4.
- Give two instruments in the same pitch range different sides.
- Keep the two sides about equal in total level.
- In Studio a mono source panned fully to one side gets 3 dB louder in that channel.
- A stereo source is only balanced by pan. It is not moved as a block.

## Masking

Masking is when a louder sound hides a quieter one in the same frequency range.

Signs in measurements:
- Two tracks have their biggest bands in the same place.
- Muting one makes the other's range much clearer, meaning the full mix barely changed in that band.

Fixes, in this order:
1. Arrangement: play one part less, or in another octave. Use `studio_edit_notes`.
2. Level: turn the less important one down.
3. Time: move notes so they do not hit together.
4. Pan: put them on different sides.
5. EQ: cut a little from the less important one where the important one lives.

A little overlap helps parts sound like one song. Do not carve every track.

## Mono compatibility

Many phones and speakers play one channel. Parts that are out of step between left and right get quieter or hollow there.

- Read stereo_correlation on the mix and on each track.
- Below 0 is a warning. Find the track that causes it.
- Above about 0.5 is usually safe for a full mix (common practice).
- Keep low frequencies centered.
- Suspects: `doubler`, `chorus`, `width` above 130, `wideecho`, and layered bass parts.
- One number can hide a problem in one range. Ask the person to check on a phone speaker.

## Sections

- Measure verse and chorus separately with `from` and `until`.
- A chorus is often 1 to 3 dB louder than the verse (common practice).
- If it is not, try muting a part in the verse before turning the chorus up.
- level_per_bar_db shows jumps and holes bar by bar.

## Warning signs

- Every track has been boosted.
- More than three effects were added to fix one problem.
- Master EQ needs more than 3 or 4 dB. Fix the tracks instead.

## Ask the person

- "Which part should the ear follow in the verse, and which in the chorus?"
- "Does anything disappear when you play it on a phone?"

## Sources

- [Gain staging in your DAW software, Sound on Sound](https://www.soundonsound.com/techniques/gain-staging-your-daw-software)
- [Mix Mistakes, Sound on Sound](https://www.soundonsound.com/techniques/mix-mistakes)
- [Unmasking your mix with Neutron, iZotope](https://izotope.com/community/blog/unmasking-your-mix-with-neutron)
- [Mono vs. stereo in audio mixing, iZotope](https://www.izotope.com/en/learn/mono-vs-stereo.html)
- [Avoiding the collapse: from stereo to mono, sonible](https://www.sonible.com/blog/stereo-to-mono/)
