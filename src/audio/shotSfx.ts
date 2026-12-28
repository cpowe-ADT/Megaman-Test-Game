import type { SfxAssetKey } from './sfxLibrary'

/**
 * What the weapon runtime did with the last shot the player asked for (v1.1, V11-13). `PlayerCombat` queues
 * the shot's sound and muzzle flash before anyone knows whether the shot will spawn, so a refused shot (three
 * Buster shots on screen, or an empty weapon) used to sound and flash like a real one. The runtime notes the
 * outcome here and `VfxSfxRouter` asks before it plays either.
 */
export type ShotOutcome = { accepted: boolean; weaponId: string; chargeLevel: number; reason?: 'no_energy' | 'limit' }

/** Why a shot was refused: only the Buster has the three-on-screen limit, everything else runs out of energy. */
export function shotRefusalReason(weaponId: string): 'no_energy' | 'limit' {
  return weaponId === 'Buster' ? 'limit' : 'no_energy'
}

/** Each Warden weapon's own sound; they all used to sound like the Buster. */
const WEAPON_SHOT_SFX: Readonly<Record<string, SfxAssetKey>> = {
  FlameSerpent: 'weapon_flame',
  HydroLance: 'weapon_hydro',
  ThunderSpike: 'weapon_thunder',
  QuakeKnuckle: 'weapon_quake',
  MagcutDisc: 'weapon_disc',
  AcidGlob: 'weapon_acid',
  AeroDarts: 'weapon_aero',
  FrostShatter: 'weapon_frost'
}
/** A charged Warden weapon is the same sound, a fourth lower and longer. */
const CHARGED_WEAPON_RATE = 0.75

export type ShotSfx = { key: SfxAssetKey; rate: number }

/** The sound of an accepted shot; null for a weapon without its own (the Buster and the saber's Arc Slash). */
export function weaponShotSfx(weaponId: string, chargeLevel: number): ShotSfx | null {
  const key = WEAPON_SHOT_SFX[weaponId]
  return key ? { key, rate: chargeLevel > 0 ? CHARGED_WEAPON_RATE : 1 } : null
}

/** The sound for a queued shot key: the weapon's when accepted; refused, an empty weapon clicks and the limit is silent. */
export function resolveShotSfx(key: string, outcome: ShotOutcome | null): ShotSfx | null {
  const queued = { key: key as SfxAssetKey, rate: 1 }
  if (!outcome) return queued
  if (outcome.accepted) return weaponShotSfx(outcome.weaponId, outcome.chargeLevel) ?? queued
  return outcome.reason === 'no_energy' ? { key: 'weapon_empty', rate: 1 } : null
}

export class PlayerShotGate {
  private last: ShotOutcome | null = null

  note(outcome: ShotOutcome): void {
    this.last = outcome
  }

  /** True when the last shot asked for did not spawn: its muzzle flash must not show. */
  refused(): boolean {
    return this.last !== null && !this.last.accepted
  }

  resolve(key: string): ShotSfx | null {
    return resolveShotSfx(key, this.last)
  }

  reset(): void {
    this.last = null
  }
}

/** The one hero's gate: written by `WeaponRuntime.fire`, read by `VfxSfxRouter`. */
export const playerShotGate = new PlayerShotGate()
