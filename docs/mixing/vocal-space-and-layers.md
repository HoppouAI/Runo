# Vocal space, doubles, harmonies, ad libs and automation

Keep the lead close and clear. Put width and distance on the parts around it.

## Reverb and delay

Reverb is the wash of many reflections in a room. Delay is distinct repeats. Pre-delay is the short gap before reverb starts.

- A pre-delay keeps the voice in front. iZotope suggests 20 to 80 ms for vocals.
- Delay gives space with less wash than reverb.
- Cut lows from reverb. In Studio, `reverb` and the shared reverb already have a high-pass filter.
- The track `reverb` knob sends to one shared reverb of about 1.9 s with no pre-delay. For control, use the `plate` or `reverb` effect instead.

| Goal | Effect and starting settings (untested) |
|---|---|
| Dry and close | plate decay 0.8, pre 20, mix 8 |
| Modern pop | plate decay 1.4, pre 35, mix 14, plus delay time 1/4, feedback 20, tone 4000, mix 10 |
| Rap | slap amount 10 to 20, or delay time 1/8, mix 8 |
| R&B ballad | plate decay 2.2, pre 50, mix 20 |
| Rock | slap amount 25, plus roomy amount 15 |
| Dreamy | reverb size 60, pre 40, mix 28, plus pingpong feedback 35, mix 20 |

For `reverb`, size 20 is about 0.9 s, 40 about 1.9 s, 60 about 3.3 s.

## Throws

A throw is a delay or reverb that is turned on for one word only.

- Add the delay with `studio_edit_effects` using `from` and `until` around the last word of a line.
- Or add it with mix 0 and raise `mix` with `studio_automate` (what: effect).
- Feedback 35 to 50 gives several repeats. Lower the tone to keep repeats behind the voice.
- Find word positions with `studio_read_notes`.

## Doubles

A double is a second performance of the same line.

- A real second take sounds bigger than a copy. Ask for one.
- `studio_edit_vocals` with `double` makes a generated copy. `doubler` is an effect version.
- One double: put it center, 6 to 12 dB under the lead, for thickness.
- Two doubles: pan -0.7 and 0.7 at equal level, for width.
- Hard panned doubles lose up to about 3 dB in mono. Check the mix after panning.
- Tighten timing. Loose consonants make words blurry.
- A loose, equally loud double sounds like two singers. A tight, quiet one sounds like one thicker singer.
- Exposed, emotional verses are often better with no double. Save doubles for hooks.

## Harmonies

- Prefer `studio_edit_vocals` `double` with `semitones` or `harmonies`, checked against the key.
- The `harmony` effect adds fixed intervals and does not follow the key. A third can sound wrong on some chords. Fifths, fourths and octaves are safer.
- Start each harmony 4 to 8 dB under the lead.
- Cut more lows than on the lead: eq3 cut 150 to 200.
- Cut a little top: eq3 high -2, so the lead stays brightest.
- De-ess harder than the lead. Many S sounds together add up.
- Spread them: -0.5, 0.5, or -0.8, 0.8.
- The `Big Chorus`, `Wide Stack`, `Behind the Lead` and `High Harmony` presets are starting points.

## Ad libs

Ad libs are short shouts and answers around the main line.

- Make them sound different from the lead: thinner, more effected, or off to one side.
- `filter` mode Band Pass, cutoff 1500, resonance 0.8 gives a phone tone. `Phone Adlibs` does this too.
- Level 6 to 12 dB under the lead. Pan 0.3 to 0.7, alternating sides.
- Use delay or `Adlib Throw` more freely than on the lead.
- Keep them out of the gaps where a key word of the lead lands.

## Grouping

- Put backing vocals in one group with `studio_edit_tracks`, then balance the group volume against the lead.
- Studio groups have volume only. Effects must be added on each track.

## Automation

Automation is a setting that changes over time.

1. Measure each section with `studio_check_mix`, lead soloed.
2. Ride `volume` so phrases sit at a similar level. Steps of 1 to 2 dB are typical.
3. Raise the lead 0.5 to 1.5 dB in the chorus if the backing gets much louder.
4. Raise reverb or delay mix in choruses and breaks, lower it in fast verses.
5. Use mode `replace_range` so you do not erase other sections.

Check `level_per_bar_db` afterward with the lead soloed.

## Warning signs

- Words blur: lower reverb mix, shorten decay, raise pre-delay.
- The voice sounds far away: too much reverb, or pre-delay near zero.
- Correlation of a vocal stack near or below 0: reduce `width` or `doubler`.
- Delay repeats crowd fast lines: use a throw or a shorter time.

## Ask the person

- "Should the singer feel near or far?"
- "Do the backing parts fight the lead anywhere?"
- "Are any harmony notes sour?"

## Sources

- [Using reverb and delay, Sound on Sound](https://www.soundonsound.com/techniques/using-reverb-delay)
- [Reverb pre-delay, iZotope](https://izotope.com/community/blog/reverb-pre-delay)
- [How should you pan vocals when double-tracking, Sound on Sound](https://www.soundonsound.com/sound-advice/q-how-should-you-pan-vocals-when-double-tracking)
- [Crafting perfect pop backing vocals, Sound on Sound](https://www.soundonsound.com/techniques/crafting-perfect-pop-backing-vocals)
- [Tips for mixing vocal harmonies, iZotope](https://www.izotope.com/en/learn/tips-for-mixing-vocal-harmonies.html)
