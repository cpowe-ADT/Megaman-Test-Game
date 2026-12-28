# Score v2: the music and how it is made

The second-generation soundtrack (v1.1, ticket V11-13). Every song is original, written as data in `scripts/audio/composer/` and rendered by `scripts/audio/compose.mjs`: no samples, no AI model, no download. The same source gives the same files. Measurements: `docs/audio/score-v2-measurements.md`. **It was written and checked by programs; until a person has listened, treat the mix as unproven.**

| Command | Does |
| --- | --- |
| `node scripts/audio/compose.mjs [words]` | Renders every song (or those whose id contains a word), the manifest and `src/audio/musicLoops.ts` |
| `node scripts/audio/measure-music.mjs` | Measures the shipped files, writes the report and `output/audio-review/listen.html` |
| `node scripts/audio/sfx-synth.mjs [names]` | Renders sound effects from `assets/audio/sfx/generated/sfx-params.json` |
| `npm run audio:check` | Credits, loudness, true peak, loop points |

| Module (`scripts/audio/composer/`) | Holds |
| --- | --- |
| `scores.mjs` | Keys, tempos, chords and hooks: change a tune here |
| `grooves.mjs` | Who plays what in each section: change an arrangement here |
| `theory.mjs` | Scales, the phrase notation, the dissonance and interval checks |
| `arrange.mjs` | Forms, harmony lines, answers, bridges, fills; events out |
| `voices.mjs`, `dsp.mjs` | Instruments, oscillators, filters |
| `mix.mjs`, `render.mjs`, `measure.mjs` | Amps, delay, reverb, EQ, limiter; loop points; measurements |

## Cue map

| Cue | Plays | Where it starts |
| --- | --- | --- |
| `title` | `title`: the leitmotif as an anthem | `Title.ts` |
| `stage_select` | `stage_select`: bass-led funk | `StageSelect.ts` |
| `prologue` | `prologue`: the leitmotif, slow, no drums | `PrologueScene.ts` |
| `stage`, `final` | `stage_<id>`, one per stage | `Game.ts` |
| `boss` | `boss_<id>`, both phases in one file; first note after the WARNING | `BossBeats.ts` |
| `victory` | `victory`: a 6 s fanfare, once | `BossBeats.ts`, after the death chain |
| `results` | `results`: a quiet bed, after the fanfare ends | `StageClearCards.ts` |
| `game_over` | `game_over`: falls to the root | `GameOverScene.ts` |
| `ending`, `credits` | the leitmotif in major; then a medley of every Warden's hook | `EndingScene.ts` |

One song is decoded at a time (two for the moment the next one loads), at 32 kHz: 256 KB per second.

## Form

Bars are 4/4 and sections are 8 bars. A stage is `intro (once) | A A' B Bridge A''`: 40 bars, 48 with a second B', 32 with a shared B and bridge. Loops last 60 to 90 seconds.

| Section | Content |
| --- | --- |
| Intro | The riff, the drums or the arpeggio alone, then the band; a fill into A |
| A | The hook twice; the second pass changes its last bar |
| A' | The hook with a third or sixth below, then a line that answers in its rests |
| B | New chords that start off the tonic, longer notes, open guitars |
| Bridge | Four bars without the band, then a sixteenth run and a snare build |
| A'' | Everything: octave double, pads, sixteenth hats, a turnaround |

No two neighbouring sections share drums, bass, guitars and lead (`tests/composer-v2.test.ts`). A boss is `riff | X | Y | X`, four bars each, twice: phase two is two semitones up, double time, harmonised and mixed brighter, and must measure at least 3 dB away from phase one.

### Seamless loop

A file is `intro | loop | tail`, where the tail is the loop's first two bars again. `loopStart = intro + tail` and `loopEnd = intro + loop + tail`, so both points carry the same echoes. Three rules keep them identical: a sixteenth is a whole number of samples; every event's noise and phase come from its place in the loop, never from a running generator; no free-running LFO.

## Hooks

Hooks are written by hand; seeds only humanise. Notation: `degree.length`, 1 the tonic, 8 the octave, `r` a rest, `#` and `b` accidentals, length in sixteenths, `|` a bar. Chords are scale degrees, `+` raises the third.

Rules for a new phrase:

- Four bars: motif, answer, motif on the new chord, cadence. Repeat the motif's rhythm.
- MIDI 57 to 86; an A phrase spans 10 semitones or more, with at least one leap of a fourth.
- At most 20% repeated notes (30% for galloping riffs); about a quarter of the onsets off the beat.
- A note on beat 1 or 3 is a chord tone. No power chord on a diminished root.
- Four bars end in a rest or a held note: the answer goes there.

| Track | Key (tonic MIDI) | BPM | Chords A / B | Hook A | Hook B |
| --- | --- | ---: | --- | --- | --- |
| tutorial_sentinel | mixolydian (62) | 140 | 1 7 4 5+ / 4 1 7 5+ | `5.3 8.3 5.2 3.2 4.2 5.4 \| 4.3 7.3 4.2 2.4 r.2 1.2 \| 4.3 6.3 4.2 8.4 9.2 8.2 \| 9.6 #7.2 5.6 r.2` | `11.6 10.2 8.8 \| 10.6 8.2 5.8 \| 9.6 11.2 9.4 7.4 \| 9.12 r.4` |
| pyro_maw | phrygian (64) | 154 | 1 2 1 7 / 6 7 1 2 | `1.2 1.1 1.1 3.4 5.4 4.2 3.2 \| 2.2 2.1 2.1 4.4 6.6 5.2 \| 8.3 7.3 5.2 5.4 3.2 4.2 \| 4.3 2.3 4.2 2.6 r.2` | `8.6 10.2 8.4 6.4 \| 9.6 11.2 9.4 7.4 \| 10.4 9.2 8.2 5.8 \| 6.6 4.2 2.8` |
| tide_reaver | dorian (60) | 124 | 1 4 7 1 / 3 7 4 1 | `10.6 9.2 8.6 5.2 \| 6.6 8.2 11.4 10.2 9.2 \| 9.6 8.2 7.6 9.2 \| 8.4 5.2 8.2 10.8` | `12.8 10.4 7.4 \| 11.8 9.8 \| 8.4 11.4 10.2 8.2 6.4 \| 8.12 r.4` |
| volt_hopper | aeolian (66) | 170 | 1 6 3 7 / 4 7 3 5+ | `8.2 r.1 8.1 7.2 8.2 10.3 8.3 5.2 \| 6.2 r.1 6.1 8.2 10.2 12.3 10.3 8.2 \| 10.2 r.1 10.1 9.2 7.2 9.3 7.3 5.2 \| 9.3 11.3 9.2 7.4 r.4` | `8.4 11.4 10.4 8.4 \| 9.4 11.4 9.8 \| 10.4 12.4 10.6 9.2 \| 9.8 #7.6 r.2` |
| basalt_titan | aeolian (57) | 112 | 1 6 4 5+ / 6 7 1 5+ | `1.4 5.3 4.1 3.4 2.2 1.2 \| 6.6 5.2 3.4 1.4 \| 4.4 6.3 5.1 4.4 6.4 \| 5.6 #7.2 9.6 r.2` | `8.8 10.8 \| 9.8 11.4 9.4 \| 10.4 8.4 5.8 \| 5.4 #7.4 9.8` |
| ferro_blade | aeolian (61) | 150 | 1 7 6 5+ / 4 1 6 5+ | `5.3 8.3 7.2 8.3 5.3 3.2 \| 4.3 7.3 6.2 7.3 4.3 2.2 \| 3.3 6.3 5.2 6.3 3.3 1.2 \| 2.3 5.3 4.2 5.2 #7.2 9.4` | `8.3 6.3 8.2 11.6 10.2 \| 10.3 8.3 10.2 12.6 r.2 \| 10.3 8.3 10.2 13.6 12.2 \| 12.4 9.4 #7.4 r.4` |
| mire_wraith | phrygian (59) | 104 | 1 2 1 7 / 6 7 6 2 | `1.3 2.1 1.4 5.4 b5.2 4.2 \| 6.6 5.2 4.4 2.4 \| 1.3 2.1 3.4 8.4 7.2 5.2 \| 7.4 6.2 4.2 2.6 r.2` | `10.8 8.4 6.4 \| 9.8 7.8 \| 6.4 8.4 10.4 8.4 \| 6.6 4.2 2.8` |
| gale_vixen | lydian (65) | 162 | 1 2 6 5 / 6 3 5 2 | `5.6 8.2 10.6 9.2 \| 11.6 10.2 9.4 6.4 \| 10.6 8.2 6.4 8.4 \| 9.4 12.4 9.6 r.2` | `13.6 12.2 10.8 \| 12.6 10.2 7.8 \| 9.4 7.4 12.8 \| 11.8 9.6 r.2` |
| glacier_ronin | aeolian (62) | 120 | 1 7 6 7 / 6 7 1 5 | `8.2 9.2 10.8 5.4 \| 7.2 8.2 9.8 4.4 \| 6.2 7.2 8.6 10.6 \| 9.8 7.4 r.4` | `10.12 8.4 \| 9.12 7.4 \| 8.6 5.2 10.8 \| 9.12 r.4` |
| omega_fortress | aeolian (62) | 144 | 1 6 4 5+ / 6 7 1 5+ | `8.3 5.3 1.6 2.2 3.2 \| 6.3 3.3 1.6 3.2 6.2 \| 8.3 6.3 4.6 6.2 8.2 \| 9.6 #7.2 5.4 9.4` | `10.6 8.2 6.8 \| 11.6 9.2 7.8 \| 12.6 10.2 8.8 \| 9.4 #7.4 9.4 12.4` |
| title | aeolian (62) | 132 | 1 6 3 7 / 4 7 3 5+ | `1.3 5.3 8.6 7.2 5.2 \| 6.3 8.3 10.6 9.2 8.2 \| 10.3 9.3 7.6 5.2 7.2 \| 9.8 11.4 9.4` | `11.6 10.2 8.8 \| 9.6 8.2 7.8 \| 10.6 9.2 7.8 \| 9.8 #7.6 r.2` |
| stage_select | dorian (57) | 118 | 1 4 1 4 / 3 7 4 1 | `5.2 r.1 5.1 7.2 8.4 7.2 5.4 \| 6.2 r.1 6.1 8.2 9.4 8.2 6.4 \| 10.2 r.1 10.1 9.2 8.4 7.2 5.4 \| 6.6 4.2 r.8` | - |
| prologue | aeolian (62) | 84 | 1 6 3 5+ / 4 4 7 7 3 3 5+ 5+ | `1.6 5.6 8.4 \| 6.6 8.6 10.4 \| 9.6 7.6 5.4 \| 9.8 r.8` | `11.12 10.4 \| 8.16 \| 9.12 8.4 \| 7.16 \| 10.12 9.4 \| 7.16 \| 9.16 \| #7.12 r.4` |
| game_over | aeolian (57) | 88 | 1 4 6 5+ | `5.6 4.2 3.4 1.4 \| 4.6 3.2 1.4 6.4 \| 3.6 1.2 6.4 5.4 \| 5.4 #7.4 5.8` | - |
| victory | aeolian (62) | 150 | 1+ 6 7 1+ | `5.1 5.1 5.2 8.4 #10.4 9.2 8.2 \| 8.3 6.3 8.2 10.6 9.2 \| 9.3 7.3 9.2 11.6 12.2 \| 12.2 #10.2 8.12` | - |
| results | major (62) | 118 | 1 4 1 5 | `5.2 3.2 5.4 8.6 r.2 \| 6.2 4.2 6.4 8.6 r.2 \| 5.2 3.2 5.4 10.6 r.2 \| 9.4 7.4 5.6 r.2` | - |
| ending | major (62) | 96 | 1 5 6 4 / 4 5 3 6 | `1.3 5.3 8.6 7.2 5.2 \| 9.3 7.3 5.6 7.2 9.2 \| 10.3 8.3 6.6 8.2 10.2 \| 11.6 10.2 8.8` | `11.6 10.2 8.8 \| 9.6 8.2 7.8 \| 10.6 9.2 7.8 \| 8.8 6.6 r.2` |

### Bosses

Riffs are one bar; X and Y are built from the boss's own stage hook.

| Boss | Key (tonic MIDI) | BPM | Riff | X | Y |
| --- | --- | ---: | --- | --- | --- |
| sentinel_rook | aeolian (62) | 150 | `1.2 1.1 1.1 1.2 3.2 1.2 1.1 1.1 4.2 3.2` | `5.3 8.3 5.2 3.2 4.2 5.4 \| 5.3 8.3 9.2 10.2 8.2 5.4 \| 4.3 8.3 10.2 11.2 8.2 6.4 \| 9.6 8.2 #7.6 r.2` | `10.6 9.2 8.4 5.4 \| 8.4 10.4 12.6 10.2 \| 13.6 12.2 10.4 8.4 \| 11.6 9.2 7.6 r.2` |
| pyro_maw | phrygian (64) | 164 | `1.1 1.1 2.2 1.1 1.1 4.2 1.1 1.1 5.2 4.2 2.2` | `1.2 1.1 1.1 3.4 5.4 4.2 3.2 \| 1.2 1.1 1.1 3.4 8.4 7.2 5.2 \| 6.2 6.1 6.1 9.4 6.4 5.2 4.2 \| 4.4 2.4 7.6 r.2` | `8.6 10.2 8.4 5.4 \| 8.6 9.2 10.4 12.4 \| 13.6 12.2 10.4 8.4 \| 11.6 9.2 7.6 r.2` |
| tide_reaver | aeolian (60) | 156 | `1.3 1.3 3.2 1.3 1.3 #7.2` | `10.6 9.2 8.6 5.2 \| 10.6 11.2 12.4 8.4 \| 11.6 10.2 8.6 6.2 \| 9.6 8.2 #7.6 r.2` | `5.3 8.3 10.2 12.6 10.2 \| 8.3 10.3 12.2 15.4 12.4 \| 13.6 12.2 10.4 8.4 \| 11.6 9.2 7.6 r.2` |
| volt_hopper | aeolian (66) | 176 | `1.1 8.1 1.1 8.1 1.1 7.1 1.1 7.1 6.1 1.1 6.1 1.1 7.2 5.2` | `8.2 r.1 8.1 7.2 8.2 10.3 8.3 5.2 \| 8.2 r.1 8.1 7.2 8.2 12.3 10.3 8.2 \| 11.2 r.1 11.1 10.2 11.2 8.3 6.3 4.2 \| 9.3 8.3 9.2 #7.6 r.2` | `10.6 8.2 12.4 10.4 \| 8.4 5.4 10.6 8.2 \| 6.3 8.3 10.2 8.4 6.4 \| 7.3 9.3 11.2 9.6 r.2` |
| basalt_titan | phrygian (57) | 140 | `1.6 r.2 2.4 1.2 b5.2` | `1.4 5.3 4.1 3.4 2.2 1.2 \| 1.4 5.3 6.1 5.4 3.4 \| 6.4 4.3 5.1 6.4 2.4 \| 4.6 2.2 7.6 r.2` | `8.8 5.8 \| 10.6 9.2 8.8 \| 8.4 6.4 10.8 \| 9.6 11.2 7.6 r.2` |
| ferro_blade | aeolian (61) | 168 | `1.2 5.1 5.1 8.2 5.2 #7.2 5.1 5.1 4.2 3.2` | `5.3 8.3 7.2 8.3 5.3 3.2 \| 5.3 8.3 9.2 10.3 8.3 5.2 \| 6.3 8.3 10.2 11.3 8.3 6.2 \| 9.3 #7.3 5.2 9.6 r.2` | `10.3 8.3 10.2 12.6 10.2 \| 10.3 8.3 10.2 15.6 12.2 \| 13.3 10.3 12.2 13.6 10.2 \| 11.3 9.3 8.2 7.6 r.2` |
| mire_wraith | phrygian (59) | 146 | `1.4 b5.2 4.2 1.4 2.2 1.2` | `1.3 2.1 1.4 5.4 b5.2 4.2 \| 1.3 2.1 1.4 8.4 7.2 5.2 \| 6.3 7.1 6.4 9.4 8.2 6.2 \| 7.6 6.2 4.6 r.2` | `10.6 9.2 8.8 \| 8.4 b5.4 5.6 r.2 \| 10.6 8.2 6.8 \| 9.6 8.2 7.6 r.2` |
| gale_vixen | dorian (65) | 172 | `1.2 1.2 5.1 5.1 1.2 7.2 7.2 4.2 5.2` | `5.6 8.2 10.6 9.2 \| 8.6 10.2 12.6 10.2 \| 11.6 10.2 13.4 11.4 \| 12.6 11.2 9.6 r.2` | `10.6 12.2 8.8 \| 8.6 10.2 12.8 \| 12.6 10.2 7.8 \| 11.6 9.2 7.6 r.2` |
| glacier_ronin | aeolian (62) | 152 | `1.3 1.1 6.4 1.3 1.1 7.4` | `8.2 9.2 10.8 5.4 \| 8.2 9.2 12.8 10.4 \| 11.2 10.2 8.8 6.4 \| 9.6 8.2 #7.6 r.2` | `12.6 10.2 8.8 \| 10.6 12.2 15.8 \| 13.6 12.2 10.8 \| 11.6 9.2 7.6 r.2` |
| omega_core | aeolian (62) | 160 | `1.3 5.3 8.2 #7.2 5.2 b2.2 1.2` | `1.3 5.3 8.6 7.2 5.2 \| 1.3 5.3 10.6 9.2 8.2 \| 4.3 8.3 11.6 10.2 8.2 \| 9.6 8.2 #7.6 r.2` | `12.6 10.2 8.8 \| 12.6 13.2 12.4 10.4 \| 13.6 12.2 10.8 \| 11.6 12.2 9.6 r.2` |

## Mix

- Targets, as shares of total power: 20-80 Hz -8.5 dB, 80-250 Hz -5.5, 250 Hz-1 kHz -4, 1-4 kHz -7.5, 4-8 kHz -14, above -19. A bounded master EQ (at most 5 dB per band, 6 for bosses) pulls each song toward them.
- Every lead is set to the level of its own backing between 400 Hz and 5 kHz, so a bell and a distorted guitar carry the tune equally.
- The kick ducks bass, guitars, pads and arpeggios by up to 32%. Rhythm guitars are two takes, left and right, with 12% of each in the other side for mono speakers.
- -16 LUFS integrated, true peak under -1 dBTP in the encoded file, Ogg Vorbis at 32 kHz stereo, 48 kbit/s on average.
- In the game: dialogue pulls the music down 4 dB; pause 6 dB with a 900 Hz low-pass; hits, explosions and the WARNING 3 dB for 200 ms.

## Sound effects

`sfx-params.json` holds every generated sound as synth settings; Kenney's CC0 packs still provide the menu, pickup, hero-hit, boss-hit and stage-clear sounds. `src/audio/combatSfx.ts` and `shotSfx.ts` choose the sound for an event.

- Volume is never set by hand: a key has a level in `scripts/audio/sfx-levels.mjs` (loudest 50 ms: menu -26 dBFS, shots -23, hits -21, explosions -18, alarms and stings -17) and the script writes the volume that reaches it.
- `playSfx` plays at most 3 of one key and 16 in all, drops a repeat within 30 ms, detunes frequent sounds by up to 4%, picks one of up to three takes, and pans by up to 40% from the sound's place on screen.
- A boss attack without a sound of its own plays one of five tells (shot, dash, lob, slam, area) as the wind-up starts, pitched per boss.
