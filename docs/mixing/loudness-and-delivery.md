# Loudness, true peak and delivery

Streaming services turn songs up or down to a common level, so you do not have to master to any one number. Choose loudness for the music, then keep peaks safe.

Platform facts were checked on December 29, 2026. Verify them again before relying on them.

## Terms

- Integrated LUFS: average loudness over a whole song. Very quiet parts are ignored by the meter.
- Short term loudness: loudness over 3 seconds. Studio does not report it.
- Normalization: the player changing volume so songs match.
- True peak: peak level of the rebuilt waveform, in dBTP.

The measuring method is ITU-R BS.1770. Its current version listed by the ITU is BS.1770-6. EBU R 128, with its -23 LUFS target, is for broadcast and not for music streaming.

## The -14 myth

-14 LUFS is a playback level used by some services. It is not a delivery rule.

- Spotify's advice does mention aiming near -14.
- iZotope and mastering engineer Ian Shepherd say you do not have to master to it.
- A service that turns a louder song down does not damage it further.
- Measurements of released music show most songs are much louder than -14.

## Services

| Service | Level | Notes | How sure |
|---|---|---|---|
| Spotify | -14 LUFS default | Users can pick -11 or -19. Turns up quiet songs only as far as peaks allow. The web player and other devices such as TVs and speakers do not normalize | Spotify's own page |
| Apple Music | about -16 | Turns up only as peaks allow | Third party |
| YouTube | -14 | Turns down only | Third party |
| Tidal | -14 | Album based, turns down only | Third party |
| Amazon Music | -14 | Turns down only | Third party |
| Deezer | -15 | Turns down only | Third party |
| SoundCloud | none | No normalization | Third party |

- Spotify keeps an album's own level differences when the album is played as an album.
- The Audio Engineering Society advises services to prefer album normalization. That advice is for distributors, not a mastering target.

## Choosing a loudness

| Style intent | Integrated LUFS to try |
|---|---|
| Dynamic, acoustic, jazz, ambient | -16 to -13 |
| Pop, R&B, country, singer songwriter | -12 to -9 |
| Rap, rock, dance, metal | -10 to -8 |

- These follow measured releases, rounded. See the genre page.
- Louder than about -8 usually costs punch. `studio_check_mix` flags this as very loud.
- Shepherd's guideline is that the loudest moments stay at or below -10 LUFS short term. You can approximate by measuring only the loudest chorus with `from` and `until`. That is not the same measure.
- A Sound on Sound answer suggests about -14 integrated with short term no higher than -9.

## True peak

Lossy formats such as MP3 and AAC can push peaks higher than the original.

| Advice | Source |
|---|---|
| Below -1 dBTP, and below -2 if louder than -14 LUFS | Spotify |
| At least 1 dB of headroom | Apple |
| -1, with a case for -3 for lossy | Sound on Sound |
| Lossless can go to -0.3 | iZotope |
| Many releases sit near 0 | One studio's measurement of streamed songs |

Use -1 dBTP as the default. Use -2 if the person follows Spotify strictly. Meters can differ by some tenths of a dB.

## Measuring and fixing in Studio

1. `studio_check_mix` on the whole song: loudness_lufs and peak_db.
2. peak_db above -1: lower master `volume_db` and measure again.
3. Too quiet: raise master `volume_db` 1 dB, measure, repeat.
4. Too loud: lower master `volume_db` or `strength`.
5. If peaks limit loudness, control them on drum tracks first.

## Export

- `studio_export` with `mix` gives a 24 bit, 48 kHz WAV. `stems` and `track` are also available. Links last 1 hour.
- Deliver WAV to distributors. Make MP3 only for sharing.
- Apple asks for 24 bit at the native sample rate, without upsampling.
- Do not normalize an exported master again unless wanted. `edit_song_audio` normalize targets -14 LUFS and -1 dBTP and would change a loud master.
- Dither is tiny noise added when lowering bit depth. A 24 bit delivery needs no extra step from you. If someone needs 16 bit, they should convert with dither.
- Leave a short tail at the end. A Studio mix export trims the silent tail.

## Warning signs

- peak_db above 0: will distort on some players.
- Loudness above -8 with a flat level_per_bar_db: over limited.
- Loudness below -20: quiet note from the tool. Fine only for very dynamic music.

## Ask the person

- "Where will you release it?"
- "Do you want it as loud as your reference, or more dynamic?"

## Sources

- [Loudness normalization on Spotify](https://support.spotify.com/us/artists/article/loudness-normalization/)
- [Apple Digital Masters](https://www.apple.com/apple-music/apple-digital-masters/docs/apple-digital-masters.pdf)
- [Mastering for streaming platforms, iZotope](https://izotope.com/community/blog/mastering-for-streaming-platforms)
- [How loud should master tracks for streaming be, Sound on Sound](https://www.soundonsound.com/sound-advice/q-how-loud-should-master-tracks-intended-streaming)
- [How loud should I master my music, Production Advice](https://productionadvice.co.uk/how-loud/)
- [TD1008, Production Advice](https://productionadvice.co.uk/td1008/)
- [Streaming audio loudness guidelines explained, Radio World](https://www.radioworld.com/tech-and-gear/tech-tips/streaming-audio-loudness-guidelines-explained)
- [Recommendation BS.1770, ITU](https://www.itu.int/rec/R-REC-BS.1770)
- [R 128, EBU](https://tech.ebu.ch/publications/r128)
- [True peak by genre, Freshly Baked Studios](https://freshlybakedstudios.com/blog/true-peak-by-genre)
- [Average LUFS by genre, Freshly Baked Studios](https://freshlybakedstudios.com/blog/average-lufs-by-genre)
