import { SFX_VOLUMES } from './sfxVolumes'

export type SfxAssetKey = keyof typeof SFX_VOLUMES

export type SfxAssetDefinition = {
  key: SfxAssetKey
  path: string
  /** Set by scripts/audio/sfx-levels.mjs from the file's measured level. */
  volume: number
  /** A held loop's seamless region in seconds; the file has a little padding on both sides of it. */
  loop?: { start: number; end: number }
  /** This sound and its other takes (`<key>_2`, `<key>_3`); `playSfx` picks one at random each time. */
  takes: readonly SfxAssetKey[]
  /** Heard often: each play is detuned by up to 4%. */
  varies: boolean
  /** Pushes the music down for 200 ms. */
  ducksMusic: boolean
}

/**
 * The sounds outside `generated/`: Kenney's packs (CC0) and the hero's `.wav` files. Every other key is
 * `generated/<key>.ogg`, rendered by scripts/audio/sfx-synth.mjs from sfx-params.json (part 12h, V11-13).
 */
const FILES = `
  ui_confirm.ogg ui_cancel.ogg ui_move.ogg pickup_health.ogg pickup_ammo.ogg pickup_bonus.ogg pause_open.ogg pause_resume.ogg
  jump.wav land.wav dash.wav sword_swing.wav sword_hit.wav charge_start.wav player_hit.ogg boss_hit.ogg boss_activate.ogg
  stage_clear.ogg generated/charge_hold.wav
`
const VARIES = words(`
  jump land dash sword_swing sword_hit shot_basic shot_charge_lv1 shot_charge_lv2 enemy_hit boss_hit saber_combo_1 saber_combo_2
  saber_combo_3 weapon_flame weapon_hydro weapon_thunder weapon_quake weapon_disc weapon_acid weapon_aero weapon_frost
  explosion_small boss_burst shot_enemy enemy_lob enemy_melee shield_clang wall_jump wall_slide land_heavy footstep
`)
const DUCKS_MUSIC = words(`
  player_hit player_death boss_hit_weak boss_warning stage_clear weapon_get explosion_large boss_burst boss_explode_final
  desperation_alarm
`)

function words(text: string): ReadonlySet<string> {
  return new Set(text.trim().split(/\s+/))
}

const PATHS = new Map([...words(FILES)].map((file) => [file.replace(/^.*\/|\.\w+$/g, ''), file]))

export const SFX_ASSETS = Object.fromEntries(
  (Object.keys(SFX_VOLUMES) as SfxAssetKey[]).map((key): [SfxAssetKey, SfxAssetDefinition] => [key, {
    key,
    path: `assets/audio/sfx/${PATHS.get(key) ?? `generated/${key}.ogg`}`,
    volume: SFX_VOLUMES[key],
    loop: key === 'charge_hold' ? { start: 0.05, end: 0.55 } : undefined,
    takes: [key, `${key}_2`, `${key}_3`].filter((take): take is SfxAssetKey => take in SFX_VOLUMES),
    varies: VARIES.has(key),
    ducksMusic: DUCKS_MUSIC.has(key)
  }])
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
