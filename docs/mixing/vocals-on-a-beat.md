# Sitting a vocal on a finished stereo beat

The beat is already mixed and often mastered loud. Turn it down first, then make a small space for the voice and match the voice's tone and space to the beat.

## Setup

1. Put the beat on one audio track and each vocal part on its own track.
2. Set the project tempo to the beat so delays and grids line up.
3. Run `studio_listen` on the beat for key, tempo, peak and level.
4. Turn the beat down by 6 to 10 dB before anything else. A loud beat leaves no room.
5. Back up with `studio_duplicate_project`.

## Get the level

1. Pick the busiest chorus. Use `from` and `until`.
2. Run `studio_check_mix` with `tracks: true`.
3. Compare the lead vocal loudness_lufs with the beat loudness_lufs.

Starting difference, vocal minus beat (derived, untested):

| Style | Difference |
|---|---|
| Pop, rap, country style | 0 to +2 dB |
| R&B, lo-fi | -1 to +1 dB |
| Rock | -2 to +1 dB |
| Metal | -4 to -1 dB |

A study of chart songs found the average lead sat about 1 dB above the accompaniment since 1975. It found country highest, then rap and pop, rock near zero and metal below. It measured separated stems with its own method, so treat the table as a rough guide.

## Make space in the beat

Words are read mostly between about 1.5 and 5 kHz.

- On the beat track: `filter` mode Bell, cutoff 2500, resonance 0.8, gain -2.
- Stronger if needed: gain -3. Do not go past about -4 without the person agreeing.
- Automate the cut so it applies only while someone sings. Use `from` and `until` on the effect.
- If the voice is muddy against the beat, try the same move at cutoff 300, gain -2.

Studio has no sidechain EQ or mid and side EQ, so the beat cut affects the whole stereo width.

## If the beat is very loud and flat

A squashed beat has drums that no longer stand out.

- `shaper` on the beat: attack 20 to 40, sustain 0, gain -3.
- Turn the beat down more, then raise the master later.
- Do not add more compression to the beat.

## Match the vocal to the beat

| What the beat measures | What to do on the vocal |
|---|---|
| Very bright (air_6k_16k high) | A little `air`, amount 20 to 35, with `deess` |
| Dark or lo-fi | No `air`. Lower the top with eq3 high -2 or `warmth` |
| Very steady level | Compress the vocal more, for example ratio 4 to 6 |
| Dynamic and open | Ratio 2 to 3 |
| Wet, roomy | plate mix 15 to 25 |
| Dry and tight | plate mix 6 to 10 or slap amount 10 |

## Use stems if the space will not open

If the beat has its own melody or vocal samples in the voice range:

1. `studio_split_stems` on the beat with split `everything`.
2. Lower or EQ only the clashing part, often `other`.
3. Check that the stems added together still sound right. Splitting adds artifacts, which are faint warbles and leftovers of other parts.
4. If they are audible, go back to the whole beat.

## The master

- With a loud beat, the output limiter may pump when the voice is added.
- Compare the beat alone with its original tone: if bass_60_200 drops when the vocal enters, the limiter is working too hard.
- Turn both tracks down together. Raise loudness at the master step.
- If the beat was already mastered, use a gentle master look or none.

## Checklist by ear for the person

- "Can you understand every line?"
- "Does the voice feel like it is inside the beat, or pasted on top?"
- "Is the beat still exciting, or did it get too quiet?"
- "Do the drums still hit when you sing?"

## Warning signs

- Vocal more than about 4 dB above the beat: it will feel pasted on.
- Vocal more than about 3 dB under: words get lost.
- Mix peak_db at the limit with no master look: beat or vocal too loud.

## Sources

- [Tips for mixing vocals to a two track instrumental, The Pro Audio Files](https://theproaudiofiles.com/tips-for-mixing-vocals-to-a-two-track-instrumental/)
- [Mixing vocals to a two track beat, Newfangled Audio](https://www.newfangledaudio.com/post/how-to-mix-vocals-to-a-2-track-beat-so-they-sit-perfectly-every-time)
- [Lead vocal tracks in popular music go quiet, AIP Publishing](https://publishing.aip.org/publications/latest-content/lead-vocal-tracks-in-popular-music-go-quiet/)
- [How to mix rap vocals, iZotope](https://www.izotope.com/en/learn/how-to-mix-rap-vocals)
