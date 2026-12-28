# Audio Credits

Every `.ogg` and `.wav` under `assets/audio` is listed here with its source, author and licence: `npm run audio:check` (`scripts/audio/check-credits.mjs`) and `tests/audio-cue-map.test.ts` fail on a file missing from this page or a path on this page missing from disk. Runtime music is normalized to one loudness target (ffmpeg loudnorm: -16 LUFS integrated, within 1 LU, true peak at most -1 dBTP) and the level may not step at a loop point; the latest numbers are in `output/audio/check-credits.md`.

## Music: generated (original work)

- Track: `OMEGA Relay soundtrack, second generation` (v1.1, V11-13)
  - Author: `the composer scripts written for this project`
  - License: `original-generated`
  - Generator: `scripts/audio/compose.mjs` renders the hooks, chords and grooves in `scripts/audio/composer/` with its own synthesized instruments; no samples, no AI model, no download. Seeds drive noise and humanising only, never a melody, so re-running rebuilds the same files. Design: `docs/audio/score-v2.md`. Loop points, loudness, true peak and size per file: `assets/audio/music/generated/music-manifest.json`.
  - Runtime usage: `src/audio/musicLibrary.ts`; loop points in `src/audio/musicLoops.ts`

| File | Plays for | Seed | BPM | Mood |
| --- | --- | ---: | ---: | --- |
| `assets/audio/music/generated/stage_tutorial_sentinel.ogg` | stage `tutorial_sentinel` | 2101 | 140 | drill hangar, bright rock that leaps up a fourth |
| `assets/audio/music/generated/stage_pyro_maw.ogg` | stage `pyro_maw` | 2102 | 154 | smelter, metal gallop on the flat second |
| `assets/audio/music/generated/stage_tide_reaver.ogg` | stage `tide_reaver` | 2103 | 124 | reservoir, half-time with long falling sighs |
| `assets/audio/music/generated/stage_volt_hopper.ogg` | stage `volt_hopper` | 2104 | 170 | capacitor rooftops, stutter and jump over four on the floor |
| `assets/audio/music/generated/stage_basalt_titan.ogg` | stage `basalt_titan` | 2105 | 112 | quarry, heavy half-time that climbs from the root |
| `assets/audio/music/generated/stage_ferro_blade.ogg` | stage `ferro_blade` | 2106 | 150 | foundry duel, a falling sequence in threes |
| `assets/audio/music/generated/stage_mire_wraith.ogg` | stage `mire_wraith` | 2107 | 104 | biohazard lab, sparse swing and a tritone slide |
| `assets/audio/music/generated/stage_gale_vixen.ogg` | stage `gale_vixen` | 2108 | 162 | skybridge, soaring sixths over driving eighths |
| `assets/audio/music/generated/stage_glacier_ronin.ogg` | stage `glacier_ronin` | 2109 | 120 | frozen archive, bells and space |
| `assets/audio/music/generated/stage_omega_fortress.ogg` | stage `omega_fortress` | 2110 | 144 | central core, a march on the leitmotif upside down |
| `assets/audio/music/generated/boss_sentinel_rook.ogg` | boss `sentinel_rook`, both phases | 2201 | 150 | gatekeeper duel |
| `assets/audio/music/generated/boss_pyro_maw.ogg` | boss `pyro_maw`, both phases | 2211 | 164 | infernal engine |
| `assets/audio/music/generated/boss_tide_reaver.ogg` | boss `tide_reaver`, both phases | 2221 | 156 | abyssal hunter |
| `assets/audio/music/generated/boss_volt_hopper.ogg` | boss `volt_hopper`, both phases | 2231 | 176 | kinetic capacitor |
| `assets/audio/music/generated/boss_basalt_titan.ogg` | boss `basalt_titan`, both phases | 2241 | 140 | seismic warden |
| `assets/audio/music/generated/boss_ferro_blade.ogg` | boss `ferro_blade`, both phases | 2251 | 168 | vector duelist |
| `assets/audio/music/generated/boss_mire_wraith.ogg` | boss `mire_wraith`, both phases | 2261 | 146 | nebulous corruptor |
| `assets/audio/music/generated/boss_gale_vixen.ogg` | boss `gale_vixen`, both phases | 2271 | 172 | sonic saboteur |
| `assets/audio/music/generated/boss_glacier_ronin.ogg` | boss `glacier_ronin`, both phases | 2281 | 152 | cryo swordmaster |
| `assets/audio/music/generated/boss_omega_core.ogg` | boss `omega_core`, both phases | 2291 | 160 | central directive: the leitmotif as a riff |
| `assets/audio/music/generated/title.ogg` | Title | 2301 | 132 | anthem: the leitmotif in full |
| `assets/audio/music/generated/stage_select.ogg` | Stage Select | 2302 | 118 | route console funk, led by the bass |
| `assets/audio/music/generated/prologue.ogg` | the prologue | 2303 | 84 | the leitmotif, slow, without drums |
| `assets/audio/music/generated/game_over.ogg` | Game Over | 2304 | 88 | a fall to the root, and one step back up |
| `assets/audio/music/generated/victory.ogg` | after a boss falls, once | 2305 | 150 | fanfare that borrows the flat sixth and seventh |
| `assets/audio/music/generated/results.ogg` | the weapon and result cards | 2306 | 118 | a quiet bed for the result cards |
| `assets/audio/music/generated/ending.ogg` | the ending | 2307 | 96 | the leitmotif in major |
| `assets/audio/music/generated/credits.ogg` | the credits and the last title card | 2308 | 140 | every Warden's hook between two statements of the leitmotif |

The first generation (one procedural loop per stage and boss, 12h) and the three CC0 tracks mastered for the menus were replaced; git keeps them.

## Music: CC0 originals (never shipped)

Kept as the reference the new songs are measured against; the build skips `source` folders and nothing plays them.

- `assets/audio/music/source/stage_select.ogg`: `8bit Action Stage Select` by `MintoDog`, `CC0`, <https://opengameart.org/content/8bit-action-stage-select>
- `assets/audio/music/source/stage_loop.ogg`: `On the Offensive (CC0 Chiptune)` by `bart`, `CC0`, <https://opengameart.org/content/offensive-cc0-chiptune>
- `assets/audio/music/source/boss_loop.ogg`: `Chiptune Battle Music` by `Juhani Junkala`, `CC0`, <https://opengameart.org/content/chiptune-battle-music>
- `assets/audio/music/source/title_menu.ogg`: 11.1s stereo, never referenced by the game. Provenance unrecorded: it arrived in 34bde56 ("stabilize megaman runtime and asset pipeline") with no track, author or licence, and neither history nor this page ever named its source. Moved out of the build in 12h; it stays unused until it is credited or deleted.

## SFX: CC0 packs

- Source pack: `UI Audio`
  - Author: `Kenney`
  - License: `CC0`
  - Source: <https://kenney.nl/assets/ui-audio>
  - Runtime files:
    - `assets/audio/sfx/ui_move.ogg`
    - `assets/audio/sfx/pause_open.ogg`
    - `assets/audio/sfx/pause_resume.ogg`

- Source pack: `Digital Audio`
  - Author: `Kenney`
  - License: `CC0`
  - Source: <https://kenney.nl/assets/digital-audio>
  - Runtime files:
    - `assets/audio/sfx/ui_confirm.ogg`
    - `assets/audio/sfx/ui_cancel.ogg`
    - `assets/audio/sfx/pickup_health.ogg`
    - `assets/audio/sfx/pickup_ammo.ogg`
    - `assets/audio/sfx/pickup_bonus.ogg`
    - `assets/audio/sfx/boss_activate.ogg`
    - `assets/audio/sfx/stage_clear.ogg`

- Source pack: `Impact Sounds`
  - Author: `Kenney`
  - License: `CC0`
  - Source: <https://kenney.nl/assets/impact-sounds>
  - Runtime files:
    - `assets/audio/sfx/player_hit.ogg`
    - `assets/audio/sfx/boss_hit.ogg`

## SFX: generated (original work)

- Track: `Procedural sound effects (sfxr-style)`
  - Author: `generated in this repository by scripts/audio/sfx-synth.mjs`
  - License: `original-generated`
  - Generator: `scripts/audio/sfx-synth.mjs` renders each sound from its parameter set and seed in `assets/audio/sfx/generated/sfx-params.json` (voices, slides, envelopes, filters, FM, drive; the seed drives the noise); volumes come from the measured level of each file (`scripts/audio/sfx-levels.mjs`). No samples, no AI model, no download; `node scripts/audio/sfx-synth.mjs [names]` rebuilds the same files.

| File | Key | Seed |
| --- | --- | ---: |
| `assets/audio/sfx/jump.wav` | `jump` | 12001 |
| `assets/audio/sfx/land.wav` | `land` | 12002 |
| `assets/audio/sfx/dash.wav` | `dash` | 12003 |
| `assets/audio/sfx/sword_swing.wav` | `sword_swing` | 12004 |
| `assets/audio/sfx/sword_hit.wav` | `sword_hit` | 12005 |
| `assets/audio/sfx/charge_start.wav` | `charge_start` | 12006 |
| `assets/audio/sfx/generated/player_death.ogg` | `player_death` | 12008 |
| `assets/audio/sfx/generated/saber_combo_1.ogg` | `saber_combo_1` | 12101 |
| `assets/audio/sfx/generated/saber_combo_2.ogg` | `saber_combo_2` | 12102 |
| `assets/audio/sfx/generated/saber_combo_3.ogg` | `saber_combo_3` | 12103 |
| `assets/audio/sfx/generated/saber_air_spin.ogg` | `saber_air_spin` | 12104 |
| `assets/audio/sfx/generated/saber_reflect.ogg` | `saber_reflect` | 12105 |
| `assets/audio/sfx/generated/vent_arm.ogg` | `vent_arm` | 12201 |
| `assets/audio/sfx/generated/vent_fire.ogg` | `vent_fire` | 12202 |
| `assets/audio/sfx/generated/slag_rise.ogg` | `slag_rise` | 12203 |
| `assets/audio/sfx/generated/wall_crack.ogg` | `wall_crack` | 12204 |
| `assets/audio/sfx/generated/wall_break.ogg` | `wall_break` | 12205 |
| `assets/audio/sfx/generated/crumble_shake.ogg` | `crumble_shake` | 12206 |
| `assets/audio/sfx/generated/crumble_fall.ogg` | `crumble_fall` | 12207 |
| `assets/audio/sfx/generated/gate_open.ogg` | `gate_open` | 12208 |
| `assets/audio/sfx/generated/gate_close.ogg` | `gate_close` | 12209 |
| `assets/audio/sfx/generated/rail_arc.ogg` | `rail_arc` | 12210 |
| `assets/audio/sfx/generated/rockfall.ogg` | `rockfall` | 12211 |
| `assets/audio/sfx/generated/icicle_shatter.ogg` | `icicle_shatter` | 12212 |
| `assets/audio/sfx/generated/wind_gust.ogg` | `wind_gust` | 12213 |
| `assets/audio/sfx/generated/miniboss_stomp.ogg` | `miniboss_stomp` | 12301 |
| `assets/audio/sfx/generated/miniboss_shockwave.ogg` | `miniboss_shockwave` | 12302 |
| `assets/audio/sfx/generated/boss_hit_weak.ogg` | `boss_hit_weak` | 12303 |
| `assets/audio/sfx/generated/boss_warning.ogg` | `boss_warning` | 12304 |
| `assets/audio/sfx/generated/boss_intro_sting.ogg` | `boss_intro_sting` | 13077 |
| `assets/audio/sfx/generated/weapon_get.ogg` | `weapon_get` | 12305 |
| `assets/audio/sfx/generated/charge_hold.wav` | `charge_hold` | 13101 |
| `assets/audio/sfx/generated/low_hp.ogg` | `low_hp` | 13102 |
| `assets/audio/sfx/generated/weapon_empty.ogg` | `weapon_empty` | 13103 |
| `assets/audio/sfx/generated/shot_basic.ogg` | `shot_basic` | 13201 |
| `assets/audio/sfx/generated/shot_basic_2.ogg` | `shot_basic_2` | 13202 |
| `assets/audio/sfx/generated/shot_basic_3.ogg` | `shot_basic_3` | 13203 |
| `assets/audio/sfx/generated/shot_charge_lv1.ogg` | `shot_charge_lv1` | 13204 |
| `assets/audio/sfx/generated/shot_charge_lv2.ogg` | `shot_charge_lv2` | 13205 |
| `assets/audio/sfx/generated/shot_charge_lv3.ogg` | `shot_charge_lv3` | 13206 |
| `assets/audio/sfx/generated/shot_charge_lv4.ogg` | `shot_charge_lv4` | 13207 |
| `assets/audio/sfx/generated/weapon_flame.ogg` | `weapon_flame` | 13208 |
| `assets/audio/sfx/generated/weapon_hydro.ogg` | `weapon_hydro` | 13209 |
| `assets/audio/sfx/generated/weapon_thunder.ogg` | `weapon_thunder` | 13210 |
| `assets/audio/sfx/generated/weapon_quake.ogg` | `weapon_quake` | 13211 |
| `assets/audio/sfx/generated/weapon_disc.ogg` | `weapon_disc` | 13212 |
| `assets/audio/sfx/generated/weapon_acid.ogg` | `weapon_acid` | 13213 |
| `assets/audio/sfx/generated/weapon_aero.ogg` | `weapon_aero` | 13214 |
| `assets/audio/sfx/generated/weapon_frost.ogg` | `weapon_frost` | 13215 |
| `assets/audio/sfx/generated/weapon_switch.ogg` | `weapon_switch` | 13216 |
| `assets/audio/sfx/generated/charge_full.ogg` | `charge_full` | 13217 |
| `assets/audio/sfx/generated/explosion_small.ogg` | `explosion_small` | 13218 |
| `assets/audio/sfx/generated/explosion_small_2.ogg` | `explosion_small_2` | 13219 |
| `assets/audio/sfx/generated/explosion_small_3.ogg` | `explosion_small_3` | 13220 |
| `assets/audio/sfx/generated/explosion_large.ogg` | `explosion_large` | 13221 |
| `assets/audio/sfx/generated/boss_burst.ogg` | `boss_burst` | 13222 |
| `assets/audio/sfx/generated/boss_explode_final.ogg` | `boss_explode_final` | 13223 |
| `assets/audio/sfx/generated/shot_enemy.ogg` | `shot_enemy` | 13224 |
| `assets/audio/sfx/generated/enemy_lob.ogg` | `enemy_lob` | 13225 |
| `assets/audio/sfx/generated/enemy_melee.ogg` | `enemy_melee` | 13226 |
| `assets/audio/sfx/generated/shield_clang.ogg` | `shield_clang` | 13227 |
| `assets/audio/sfx/generated/wall_jump.ogg` | `wall_jump` | 13228 |
| `assets/audio/sfx/generated/wall_slide.ogg` | `wall_slide` | 13229 |
| `assets/audio/sfx/generated/land_heavy.ogg` | `land_heavy` | 13230 |
| `assets/audio/sfx/generated/footstep.ogg` | `footstep` | 13231 |
| `assets/audio/sfx/generated/footstep_2.ogg` | `footstep_2` | 13232 |
| `assets/audio/sfx/generated/death_burst.ogg` | `death_burst` | 13233 |
| `assets/audio/sfx/generated/beam_in.ogg` | `beam_in` | 13234 |
| `assets/audio/sfx/generated/desperation_alarm.ogg` | `desperation_alarm` | 13235 |
| `assets/audio/sfx/generated/phase_riser.ogg` | `phase_riser` | 13236 |
| `assets/audio/sfx/generated/ready_sting.ogg` | `ready_sting` | 13237 |
| `assets/audio/sfx/generated/extra_life.ogg` | `extra_life` | 13238 |
| `assets/audio/sfx/generated/checkpoint.ogg` | `checkpoint` | 13239 |
| `assets/audio/sfx/generated/dialogue_blip.ogg` | `dialogue_blip` | 13240 |
| `assets/audio/sfx/generated/bar_fill.ogg` | `bar_fill` | 13241 |
| `assets/audio/sfx/generated/tell_shot.ogg` | `tell_shot` | 13242 |
| `assets/audio/sfx/generated/tell_dash.ogg` | `tell_dash` | 13243 |
| `assets/audio/sfx/generated/tell_lob.ogg` | `tell_lob` | 13244 |
| `assets/audio/sfx/generated/tell_slam.ogg` | `tell_slam` | 13245 |
| `assets/audio/sfx/generated/tell_area.ogg` | `tell_area` | 13246 |
| `assets/audio/sfx/generated/enemy_hit.ogg` | `enemy_hit` | 13247 |
| `assets/audio/sfx/generated/enemy_hit_2.ogg` | `enemy_hit_2` | 13248 |
| `assets/audio/sfx/generated/enemy_hit_3.ogg` | `enemy_hit_3` | 13249 |

The six player `.wav` files (`jump` to `charge_start`) keep their paths (32 kHz 16-bit mono since V11-13) but were re-rendered in 12h. The originals arrived in 34bde56 with no source, author or licence, and no generator survives. Because they could not be credited, the seeded renders replaced them.

Notes:

- SFX are loaded in `src/scenes/Preload.ts`. Music is fetched and decoded when its cue is first asked for and evicted when nothing plays it (`src/audio/MusicTrackLoader.ts`, `src/audio/musicResidency.ts`); a boss song holds both of its phases.
- `AudioService` plays these files through the game's sound manager; there is no synthesized fallback, so a missing file is silent. An SFX key with no entry in `src/audio/sfxLibrary.ts` throws in development builds.
