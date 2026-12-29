import { resolveBossAttackLifecycle } from '../../bosses/bossCombatProfiles'
import { LANCE_VOLLEY, SERPENT_STREAM } from '../pilotAttacks'
import {
  AttackContext,
  AttackTickResult,
  AttackTimingOverride,
  BossAttackDefinition,
  IAttack
} from './types'

export type AttackLifecyclePhase = 'idle' | 'windup' | 'active' | 'recovery' | 'done'

export class TimedAttackModule implements IAttack {
  readonly id: string
  readonly baseDefinition: BossAttackDefinition
  private effective: BossAttackDefinition

  private phase: AttackLifecyclePhase = 'idle'
  private timing?: AttackTimingOverride
  private elapsed = 0

  constructor(definition: BossAttackDefinition) {
    this.baseDefinition = definition
    this.effective = definition
    this.id = definition.id
  }

  /** The snapshot for this use, unchanged by a phase transition. */
  get definition(): BossAttackDefinition {
    return this.effective
  }

  get Cooldown(): number {
    return this.effective.cooldown
  }

  get lifecycle(): AttackLifecyclePhase {
    return this.phase
  }

  /** A phase kit's retime (prompt 07 phase 7.2); undefined restores the authored timing. Takes effect on the next Enter. */
  setTiming(timing?: AttackTimingOverride): void {
    this.timing = timing
  }

  get elapsedMs(): number {
    return this.elapsed
  }

  Enter(ctx: AttackContext): void {
    const base = this.baseDefinition
    const speed = ctx.speedMultiplier > 0 ? ctx.speedMultiplier : 1
    this.effective = base.signature ? base : {
      ...base,
      windupTime: Math.max(180, (this.timing?.windupTime ?? base.windupTime) / speed),
      activeTime: base.activeTime / speed,
      recoveryTime: base.recoveryTime / speed,
      cooldown: this.timing?.cooldown ?? base.cooldown,
      shotTiming: {
        streamIntervalMs: SERPENT_STREAM.intervalMs / speed,
        volleyIntervalMs: LANCE_VOLLEY.intervalMs / speed
      }
    }
    this.phase = 'windup'
    this.elapsed = 0
  }

  Tick(dtMs: number, _ctx: AttackContext): AttackTickResult {
    if (this.phase === 'idle' || this.phase === 'done') return { phase: 'done' }

    // Carry fractional frames across boundaries just as motion does. Landing is visual only.
    this.elapsed += dtMs
    const next = resolveBossAttackLifecycle(this.elapsed, this.definition)
    const firstActive = this.phase === 'windup' && next === 'active'
    this.phase = next === 'landing' ? 'done' : next
    if (!firstActive) return { phase: this.phase }
    return {
      phase: 'active',
      spawnedHitbox: this.definition.type === 'melee' || this.definition.type === 'dash',
      spawnedProjectile: this.definition.type === 'projectile',
      spawnedHazard: this.definition.type === 'hazard' || this.definition.type === 'slam'
    }
  }

  Exit(_ctx: AttackContext): void {
    this.phase = 'idle'
    this.elapsed = 0
  }

  CanUse(ctx: AttackContext): boolean {
    const attack = this.definition
    if (attack.enabled === false) {
      return false
    }
    if (ctx.distanceToPlayer < attack.rangeMin || ctx.distanceToPlayer > attack.rangeMax) {
      return false
    }
    return true
  }
}
