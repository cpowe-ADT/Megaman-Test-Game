# Score v2 measurements

Measured from the shipped Ogg files by `scripts/audio/measure-music.mjs`; loops only, without intro and tail (a one-shot without its last ring). **Nobody has listened to these tracks: numbers say the files are clean and balanced, not that they are good.** Band columns are shares of total power in dB (targets -8.5, -5.5, -4, -7.5, -14, -19); `>2k` and `>6k` are the share above 2 and 6 kHz. Phase two distance is the mean difference between the two phases' spectra, in dB over bands of 0.3 octave; both play at the same loudness.

Every track is inside every automatic rule.

Strong beats checked against the chord (lead, harmony, doubles and answers): 1382, clashes 0. The loudest step any loop jump adds to the decoded waveform is -22.0 dBFS (-120 means the two points decode identically). Across 50 written phrases: 4% repeated notes (the old random walk: 34%), 22% leaps of a 4th or more (old: 3%).

| Track | Loop s | LUFS | dBTP | Range 3 s dB | >2k dB | >6k dB | Seam dB | Phase two dB | kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stage_tutorial_sentinel | 68.6 | -16.0 | -3.6 | 6.4 | -8.7 | -15.9 | -71.7 | - | 467 |
| stage_pyro_maw | 62.3 | -16.0 | -2.7 | 6.2 | -8.9 | -16.0 | -72.5 | - | 469 |
| stage_tide_reaver | 61.9 | -15.9 | -2.1 | 4.9 | -11.0 | -16.4 | -63.4 | - | 450 |
| stage_volt_hopper | 67.8 | -16.0 | -3.2 | 5.1 | -9.3 | -15.8 | -64.2 | - | 453 |
| stage_basalt_titan | 68.6 | -16.0 | -3.0 | 6.2 | -9.4 | -16.9 | -75.0 | - | 450 |
| stage_ferro_blade | 64.0 | -16.0 | -4.4 | 7.6 | -8.9 | -15.5 | -73.6 | - | 485 |
| stage_mire_wraith | 73.8 | -16.0 | -1.7 | 3.5 | -11.1 | -17.1 | -66.6 | - | 473 |
| stage_gale_vixen | 71.1 | -16.0 | -4.6 | 6.0 | -9.2 | -15.8 | -66.9 | - | 493 |
| stage_glacier_ronin | 64.0 | -16.1 | -2.7 | 4.8 | -9.2 | -17.4 | -65.2 | - | 453 |
| stage_omega_fortress | 66.7 | -16.0 | -3.5 | 7.1 | -9.0 | -15.9 | -74.9 | - | 467 |
| boss_sentinel_rook | 25.6 | -15.9 | -3.6 | 8.7 | -10.0 | -17.4 | -69.1 / -72.7 | 3.28 | 408 |
| boss_pyro_maw | 23.4 | -16.0 | -4.0 | 4.5 | -9.9 | -17.6 | -65.8 / -70.6 | 3.24 | 369 |
| boss_tide_reaver | 24.6 | -16.0 | -3.4 | 5.5 | -12.6 | -18.3 | -66.8 / -68.4 | 3.53 | 395 |
| boss_volt_hopper | 21.8 | -16.1 | -4.5 | 3.7 | -10.4 | -17.4 | -70.3 / -73.6 | 3.36 | 330 |
| boss_basalt_titan | 27.4 | -15.9 | -3.2 | 9.6 | -10.0 | -18.0 | -66.3 / -71.0 | 3.31 | 400 |
| boss_ferro_blade | 22.9 | -16.0 | -4.0 | 6.0 | -10.7 | -17.5 | -70.3 / -75.8 | 3.36 | 357 |
| boss_mire_wraith | 26.3 | -15.9 | -3.1 | 5.6 | -10.9 | -17.3 | -62.8 / -68.1 | 3.23 | 407 |
| boss_gale_vixen | 22.3 | -16.0 | -4.2 | 2.5 | -10.4 | -17.3 | -68.9 / -71.6 | 3.17 | 339 |
| boss_glacier_ronin | 25.3 | -16.0 | -4.1 | 3.3 | -11.0 | -17.9 | -72.6 / -76.3 | 3.63 | 402 |
| boss_omega_core | 24.0 | -16.0 | -2.7 | 9.3 | -10.7 | -17.4 | -71.1 / -75.4 | 3.57 | 376 |
| title | 43.6 | -16.0 | -3.0 | 6.4 | -8.7 | -15.6 | -65.3 | - | 307 |
| stage_select | 48.8 | -16.0 | -1.5 | 2.3 | -8.4 | -14.8 | -79.5 | - | 378 |
| prologue | 45.7 | -16.0 | -4.4 | 1.5 | -11.5 | -24.8 | -66.7 | - | 256 |
| game_over | 21.8 | -16.0 | -4.9 | 1.2 | -13.4 | -34.3 | -68.9 | - | 138 |
| victory | 6.4 | -16.0 | -4.9 | 0.1 | -9.1 | -16.1 | - | - | 47 |
| results | 16.3 | -16.1 | -1.7 | 0.7 | -12.4 | -17.5 | -75.6 | - | 144 |
| ending | 40.0 | -16.0 | -1.5 | 2.9 | -11.4 | -17.4 | -68.4 | - | 292 |
| credits | 68.6 | -16.0 | -4.5 | 2.9 | -9.2 | -16.0 | -75.9 | - | 460 |
| CC0 boss track (reference) | 152.0 | - | - | 7.8 | -16.1 | -26.7 | - | - | - |

The full table (every band, DC, stereo, every phrase) is written to `output/audio-review/v2-report.md` by the same command, with `listen.html` beside it.
