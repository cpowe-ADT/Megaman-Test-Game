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

/** The sound for a queued shot key: the key when accepted; refused, an empty weapon clicks and the limit is silent. */
export function resolveShotSfx(key: string, outcome: ShotOutcome | null): string | null {
  if (!outcome || outcome.accepted) return key
  return outcome.reason === 'no_energy' ? 'weapon_empty' : null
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

  resolve(key: string): string | null {
    return resolveShotSfx(key, this.last)
  }

  reset(): void {
    this.last = null
  }
}

/** The one hero's gate: written by `WeaponRuntime.fire`, read by `VfxSfxRouter`. */
export const playerShotGate = new PlayerShotGate()
