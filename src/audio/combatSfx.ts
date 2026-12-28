import type { ChargeLevel } from '../combat/heroCombatVisuals'
import type { PlayerRuntimeEvent } from '../player/types'
import type { SfxAssetKey } from './sfxLibrary'

/** Which sound a defeated enemy, an enemy attack or a hero event plays (V11-13). Pure rules, no scene. */

/** Mini-bosses have 16 HP or more; the toughest ordinary robot has 12. */
export const LARGE_EXPLOSION_MIN_HP = 16

export function defeatSfx(maxHp: number | undefined): SfxAssetKey {
  return (maxHp ?? 0) >= LARGE_EXPLOSION_MIN_HP ? 'explosion_large' : 'explosion_small'
}

export function enemyAttackSfx(type: string): SfxAssetKey {
  if (type === 'lobbed') return 'enemy_lob'
  return type === 'projectile' || type === 'burst' ? 'shot_enemy' : 'enemy_melee'
}

/** Sounds that belong to a drawn effect: the effect's key brings its sound with it. */
const VFX_SOUNDS: Readonly<Record<string, SfxAssetKey>> = {
  fx_wall_slide_dust: 'wall_slide',
  fx_death_orbs: 'death_burst',
  fx_beam_in: 'beam_in'
}

/**
 * The sounds one batch of hero events plays, in order. A landing that squashes the hero is a heavy one.
 */
export function heroSfxKeys(events: readonly PlayerRuntimeEvent[]): string[] {
  const heavy = events.some((event) => event.type === 'vfx' && event.key === 'fx_land_squash')
  return events.flatMap((event) => {
    if (event.type === 'vfx') return VFX_SOUNDS[event.key] ? [VFX_SOUNDS[event.key]] : []
    if (event.type !== 'sfx') return []
    return [event.key === 'land' && heavy ? 'land_heavy' : event.key]
  })
}

export function chargeFullSfx(before: ChargeLevel, level: ChargeLevel): SfxAssetKey | null {
  return level === 4 && before < 4 ? 'charge_full' : null
}

/** The speech blip's pitch per speaker, so a voice is known before its name is read. Others speak at 1. */
const SPEAKER_BLIP_RATES: Readonly<Record<string, number>> = {
  hero: 1.12,
  director_iona: 1.33,
  omega_core: 0.56,
  sentinel_rook: 0.75,
  pyro_maw: 0.7,
  tide_reaver: 0.84,
  volt_hopper: 1.5,
  basalt_titan: 0.6,
  ferro_blade: 0.94,
  mire_wraith: 0.79,
  gale_vixen: 1.41,
  glacier_ronin: 0.89
}

export function speakerBlipRate(speakerId: string | null): number {
  return (speakerId && SPEAKER_BLIP_RATES[speakerId]) || 1
}

/** The riser is this long; played at `phaseRiserRate` it ends on the bar line the music switches on. */
const PHASE_RISER_SECONDS = 0.8
export function phaseRiserRate(waitSeconds: number): number {
  return Math.min(1.6, Math.max(0.6, PHASE_RISER_SECONDS / Math.max(0.01, waitSeconds)))
}

/** The run cycle's two foot contacts: its first frame and the one half a cycle later (`index` counts from 1). */
export function isFootstepFrame(animationKey: string, index: number, frameCount: number): boolean {
  return animationKey === 'player_run' && (index === 1 || index === 1 + Math.floor(frameCount / 2))
}
