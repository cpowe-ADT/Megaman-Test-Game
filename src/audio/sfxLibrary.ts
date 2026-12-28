import { SFX_VOLUMES } from './sfxVolumes'

/** Rendered by scripts/audio/sfx-synth.mjs from assets/audio/sfx/generated/sfx-params.json (part 12h, V11-13). */
const GENERATED = 'assets/audio/sfx/generated'

type SfxSource = {
  path: string
  /** A held loop's seamless region in seconds; the file has a little padding on both sides of it. */
  loop?: { start: number; end: number }
  /** Other takes of the same sound; `playSfx` picks one of them at random each time. */
  variants?: readonly SfxAssetKey[]
  /** Heard often: each play is detuned by up to 4%. */
  varies?: boolean
  /** Pushes the music down for 200 ms. */
  ducksMusic?: boolean
}

const SOURCES: Record<SfxAssetKey, SfxSource> = {
  ui_confirm: { path: 'assets/audio/sfx/ui_confirm.ogg' },
  ui_cancel: { path: 'assets/audio/sfx/ui_cancel.ogg' },
  ui_move: { path: 'assets/audio/sfx/ui_move.ogg' },
  pickup_health: { path: 'assets/audio/sfx/pickup_health.ogg' },
  pickup_ammo: { path: 'assets/audio/sfx/pickup_ammo.ogg' },
  pickup_bonus: { path: 'assets/audio/sfx/pickup_bonus.ogg' },
  pause_open: { path: 'assets/audio/sfx/pause_open.ogg' },
  pause_resume: { path: 'assets/audio/sfx/pause_resume.ogg' },
  jump: { path: 'assets/audio/sfx/jump.wav', varies: true },
  land: { path: 'assets/audio/sfx/land.wav', varies: true },
  dash: { path: 'assets/audio/sfx/dash.wav', varies: true },
  sword_swing: { path: 'assets/audio/sfx/sword_swing.wav', varies: true },
  sword_hit: { path: 'assets/audio/sfx/sword_hit.wav', varies: true },
  charge_start: { path: 'assets/audio/sfx/charge_start.wav' },
  charge_hold: { path: `${GENERATED}/charge_hold.wav`, loop: { start: 0.05, end: 0.55 } },
  low_hp: { path: `${GENERATED}/low_hp.ogg` },
  weapon_empty: { path: `${GENERATED}/weapon_empty.ogg` },
  shot_basic: { path: `${GENERATED}/shot_basic.ogg`, variants: ['shot_basic_2', 'shot_basic_3'], varies: true },
  shot_charge_lv1: { path: `${GENERATED}/shot_charge_lv1.ogg`, varies: true },
  shot_charge_lv2: { path: `${GENERATED}/shot_charge_lv2.ogg`, varies: true },
  shot_charge_lv3: { path: `${GENERATED}/shot_charge_lv3.ogg` },
  shot_charge_lv4: { path: `${GENERATED}/shot_charge_lv4.ogg` },
  player_hit: { path: 'assets/audio/sfx/player_hit.ogg', ducksMusic: true },
  player_death: { path: `${GENERATED}/player_death.ogg`, ducksMusic: true },
  enemy_hit: { path: `${GENERATED}/enemy_hit.ogg`, variants: ['enemy_hit_2', 'enemy_hit_3'], varies: true },
  boss_hit: { path: 'assets/audio/sfx/boss_hit.ogg', varies: true },
  boss_hit_weak: { path: `${GENERATED}/boss_hit_weak.ogg`, ducksMusic: true },
  boss_activate: { path: 'assets/audio/sfx/boss_activate.ogg' },
  boss_warning: { path: `${GENERATED}/boss_warning.ogg`, ducksMusic: true },
  boss_intro_sting: { path: `${GENERATED}/boss_intro_sting.ogg` },
  stage_clear: { path: 'assets/audio/sfx/stage_clear.ogg', ducksMusic: true },
  saber_combo_1: { path: `${GENERATED}/saber_combo_1.ogg`, varies: true },
  saber_combo_2: { path: `${GENERATED}/saber_combo_2.ogg`, varies: true },
  saber_combo_3: { path: `${GENERATED}/saber_combo_3.ogg`, varies: true },
  saber_air_spin: { path: `${GENERATED}/saber_air_spin.ogg` },
  saber_reflect: { path: `${GENERATED}/saber_reflect.ogg` },
  vent_arm: { path: `${GENERATED}/vent_arm.ogg` },
  vent_fire: { path: `${GENERATED}/vent_fire.ogg` },
  slag_rise: { path: `${GENERATED}/slag_rise.ogg` },
  wall_crack: { path: `${GENERATED}/wall_crack.ogg` },
  wall_break: { path: `${GENERATED}/wall_break.ogg` },
  crumble_shake: { path: `${GENERATED}/crumble_shake.ogg` },
  crumble_fall: { path: `${GENERATED}/crumble_fall.ogg` },
  gate_open: { path: `${GENERATED}/gate_open.ogg` },
  gate_close: { path: `${GENERATED}/gate_close.ogg` },
  rail_arc: { path: `${GENERATED}/rail_arc.ogg` },
  rockfall: { path: `${GENERATED}/rockfall.ogg` },
  icicle_shatter: { path: `${GENERATED}/icicle_shatter.ogg` },
  wind_gust: { path: `${GENERATED}/wind_gust.ogg` },
  miniboss_stomp: { path: `${GENERATED}/miniboss_stomp.ogg` },
  miniboss_shockwave: { path: `${GENERATED}/miniboss_shockwave.ogg` },
  weapon_get: { path: `${GENERATED}/weapon_get.ogg`, ducksMusic: true },
  shot_basic_2: { path: `${GENERATED}/shot_basic_2.ogg` },
  shot_basic_3: { path: `${GENERATED}/shot_basic_3.ogg` },
  weapon_flame: { path: `${GENERATED}/weapon_flame.ogg`, varies: true },
  weapon_hydro: { path: `${GENERATED}/weapon_hydro.ogg`, varies: true },
  weapon_thunder: { path: `${GENERATED}/weapon_thunder.ogg`, varies: true },
  weapon_quake: { path: `${GENERATED}/weapon_quake.ogg`, varies: true },
  weapon_disc: { path: `${GENERATED}/weapon_disc.ogg`, varies: true },
  weapon_acid: { path: `${GENERATED}/weapon_acid.ogg`, varies: true },
  weapon_aero: { path: `${GENERATED}/weapon_aero.ogg`, varies: true },
  weapon_frost: { path: `${GENERATED}/weapon_frost.ogg`, varies: true },
  weapon_switch: { path: `${GENERATED}/weapon_switch.ogg` },
  charge_full: { path: `${GENERATED}/charge_full.ogg` },
  explosion_small: { path: `${GENERATED}/explosion_small.ogg`, variants: ['explosion_small_2', 'explosion_small_3'], varies: true },
  explosion_small_2: { path: `${GENERATED}/explosion_small_2.ogg` },
  explosion_small_3: { path: `${GENERATED}/explosion_small_3.ogg` },
  explosion_large: { path: `${GENERATED}/explosion_large.ogg`, ducksMusic: true },
  boss_burst: { path: `${GENERATED}/boss_burst.ogg`, varies: true, ducksMusic: true },
  boss_explode_final: { path: `${GENERATED}/boss_explode_final.ogg`, ducksMusic: true },
  shot_enemy: { path: `${GENERATED}/shot_enemy.ogg`, varies: true },
  enemy_lob: { path: `${GENERATED}/enemy_lob.ogg`, varies: true },
  enemy_melee: { path: `${GENERATED}/enemy_melee.ogg`, varies: true },
  shield_clang: { path: `${GENERATED}/shield_clang.ogg`, varies: true },
  wall_jump: { path: `${GENERATED}/wall_jump.ogg`, varies: true },
  wall_slide: { path: `${GENERATED}/wall_slide.ogg`, varies: true },
  land_heavy: { path: `${GENERATED}/land_heavy.ogg`, varies: true },
  footstep: { path: `${GENERATED}/footstep.ogg`, variants: ['footstep_2'], varies: true },
  footstep_2: { path: `${GENERATED}/footstep_2.ogg` },
  death_burst: { path: `${GENERATED}/death_burst.ogg` },
  beam_in: { path: `${GENERATED}/beam_in.ogg` },
  desperation_alarm: { path: `${GENERATED}/desperation_alarm.ogg`, ducksMusic: true },
  phase_riser: { path: `${GENERATED}/phase_riser.ogg` },
  ready_sting: { path: `${GENERATED}/ready_sting.ogg` },
  extra_life: { path: `${GENERATED}/extra_life.ogg` },
  checkpoint: { path: `${GENERATED}/checkpoint.ogg` },
  dialogue_blip: { path: `${GENERATED}/dialogue_blip.ogg` },
  bar_fill: { path: `${GENERATED}/bar_fill.ogg` },
  tell_shot: { path: `${GENERATED}/tell_shot.ogg` },
  tell_dash: { path: `${GENERATED}/tell_dash.ogg` },
  tell_lob: { path: `${GENERATED}/tell_lob.ogg` },
  tell_slam: { path: `${GENERATED}/tell_slam.ogg` },
  tell_area: { path: `${GENERATED}/tell_area.ogg` },
  enemy_hit_2: { path: `${GENERATED}/enemy_hit_2.ogg` },
  enemy_hit_3: { path: `${GENERATED}/enemy_hit_3.ogg` }
}

export type SfxAssetKey = keyof typeof SFX_VOLUMES
export type SfxAssetDefinition = SfxSource & { key: SfxAssetKey; volume: number }

/** Every sound with its volume, which scripts/audio/sfx-levels.mjs sets from the file's measured level. */
export const SFX_ASSETS = Object.fromEntries(
  (Object.keys(SOURCES) as SfxAssetKey[]).map((key) => [key, { key, volume: SFX_VOLUMES[key], ...SOURCES[key] }])
) as Record<SfxAssetKey, SfxAssetDefinition>

/**
 * Strings the game passes to `playSfx` that are not sound keys, each mapped to a key or to `null` (silent on
 * purpose). Boss attack telegraphs arrive as the attack's display name (`BossProjectileController.onBossAttack`
 * through `BossBeats.playAttackSfx`) as its wind-up starts; an attack plays the mechanic or saber sound that fits it (part 12h),
 * and the 22 that were silent play one of five tells by what they do: shot, dash, lob, slam, area (V11-13).
 * `tests/audio-cue-map.test.ts` fails when the boss roster names an attack (base or desperation) this table does not.
 */
export const SFX_ALIASES: Readonly<Record<string, SfxAssetKey | null>> = {
  // The ticks of charge levels 2 to 4: the held hum rises instead, and `charge_full` marks the top (V11-13).
  charge_loop: null,
  'Giga Hop': 'tell_slam',
  'Guard Shot': 'tell_shot',
  'Stomp Shock': 'miniboss_shockwave',
  'Serpent Stream': 'vent_fire',
  'Ignition Dash': 'vent_fire',
  'Blaze Lob': 'tell_lob',
  'Jet Levitate': 'tell_dash',
  'Lance Volley': 'tell_shot',
  'Riptide Crash': 'tell_slam',
  'Capacitor Charge': 'charge_start',
  'Rail Shot': 'rail_arc',
  'Impulse Dash': 'tell_dash',
  'Fault Punch': 'wall_crack',
  'Basalt Barrage': 'rockfall',
  Crustquake: 'crumble_shake',
  'Vector Slice': 'sword_swing',
  'Mag Disc': 'tell_shot',
  'Polar Snare': 'tell_area',
  'Toxic Slide': 'tell_dash',
  'Glob Lob': 'tell_lob',
  'Toxic Bloom': 'tell_area',
  'Turbine Slice': 'wind_gust',
  'Aero Volley': 'tell_shot',
  'Cyclone Lift': 'wind_gust',
  'Glacier Slide': 'tell_dash',
  'Frost Draw': 'sword_swing',
  'Shard Rain': 'icicle_shatter',
  'Directive Volley': 'tell_shot',
  'Lockdown Pulse': 'gate_close',
  'Core Ram': 'tell_dash',
  'Override Cascade': 'tell_area',
  // Desperation attacks (`blueprint.desperation.attack`, outside `attacks`).
  'Rook Barrage': 'tell_shot',
  'Magma Geyser': 'slag_rise',
  Maelstrom: 'tell_area',
  'Storm Grid': 'rail_arc',
  'Tectonic Rift': 'wall_break',
  'Disc Storm': 'tell_area',
  'Miasma Flood': 'tell_area',
  Tempest: 'wind_gust',
  'Absolute Zero': 'icicle_shatter',
  'Final Directive': 'tell_area'
}

/** The tells are one set of sounds, pitched per boss: Rook lowest, Gale Vixen highest. Unlisted strings play as recorded. */
const SFX_ALIAS_RATES: Readonly<Record<string, number>> = {
  'Giga Hop': 1.06,
  'Guard Shot': 1.06,
  'Rook Barrage': 1.06,
  'Blaze Lob': 1.12,
  'Jet Levitate': 1.26,
  'Lance Volley': 1.26,
  'Riptide Crash': 1.26,
  Maelstrom: 1.26,
  'Impulse Dash': 1.41,
  'Mag Disc': 1.335,
  'Polar Snare': 1.335,
  'Disc Storm': 1.335,
  'Toxic Slide': 1.19,
  'Glob Lob': 1.19,
  'Toxic Bloom': 1.19,
  'Miasma Flood': 1.19,
  'Aero Volley': 1.59,
  'Glacier Slide': 1.5
}

export function sfxAliasRate(key: string): number {
  return Object.prototype.hasOwnProperty.call(SFX_ALIAS_RATES, key) ? SFX_ALIAS_RATES[key] : 1
}

export function isSfxAssetKey(key: string): key is SfxAssetKey {
  return Object.prototype.hasOwnProperty.call(SFX_ASSETS, key)
}

/**
 * The sound a `playSfx` string plays: a key, an alias's key, or `null` for a deliberate silence. An unknown
 * string throws when `strict` (development builds and smoke), so a typo or a new call site without its sound
 * fails loudly instead of playing nothing; production builds stay silent rather than crash.
 */
export function resolveSfxKey(key: string, strict: boolean): SfxAssetKey | null {
  if (isSfxAssetKey(key)) return key
  if (Object.prototype.hasOwnProperty.call(SFX_ALIASES, key)) return SFX_ALIASES[key] ?? null
  if (strict) {
    throw new Error(`[audio] unknown SFX key '${key}': add it to SFX_ASSETS (with a credited file) or SFX_ALIASES in src/audio/sfxLibrary.ts`)
  }
  return null
}

export function getSfxAssetEntries(): SfxAssetDefinition[] {
  return Object.values(SFX_ASSETS)
}
