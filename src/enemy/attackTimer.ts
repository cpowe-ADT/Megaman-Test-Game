import { resolveAttackPhase, type EnemyAttackPhase } from './attackHitbox'
import type { EnemyAttackConfig } from './types'

/** One enemy's attack clock: windup, active, recovery, cooldown. Pure; times are enemy time (`enemyClock.ts`). */
export class AttackTimer {
  private startedAt = -1
  private readyAt = -1

  constructor(private readonly attack: EnemyAttackConfig) {}

  get running(): boolean {
    return this.startedAt >= 0
  }

  canAttack(now: number): boolean {
    return now >= this.readyAt
  }

  begin(now: number): void {
    const { windupMs, activeMs, recoveryMs, cooldownMs } = this.attack
    this.startedAt = now
    this.readyAt = now + windupMs + activeMs + recoveryMs + Math.max(0, cooldownMs - recoveryMs)
  }

  phase(now: number): EnemyAttackPhase {
    return this.startedAt < 0 ? 'none' : resolveAttackPhase(this.attack, now - this.startedAt)
  }

  activeElapsedMs(now: number): number {
    return now - (this.startedAt + this.attack.windupMs)
  }

  finish(): void {
    this.startedAt = -1
  }

  /** A stun during the windup drops the attack; the next one starts over with its full warning. */
  cancelWindup(now: number, stunMs: number): boolean {
    if (this.phase(now) !== 'windup') {
      return false
    }
    this.startedAt = -1
    this.readyAt = now + stunMs
    return true
  }
}
