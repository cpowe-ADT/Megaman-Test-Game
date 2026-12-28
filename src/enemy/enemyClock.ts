/**
 * The enemies' own clock (V11-05, audit row B2): scene time with every held stretch (the pause menu, a
 * dialogue, a card) taken out, so a windup, a cooldown or a stun resumes exactly where it stopped. The
 * scene's `time.now` keeps running while the game is paused, so nothing in `src/enemy` reads it directly.
 *
 * Pure: `EnemySpawner` holds it while the game is not live and releases it on its next live update. A
 * hit-stop does not hold it: those few frames always counted toward hitstun, and the shipped feel keeps them.
 */
/** The most enemy time one update may pass: a hitch (a tab switch, a long load) cannot skip a windup's warning. */
export const ENEMY_MAX_STEP_MS = 100

export class EnemyClock {
  private heldTotalMs = 0
  private heldAt: number | null = null
  /** Scene time of the last live update; `null` until the first. */
  private tickedAt: number | null = null

  get isHeld(): boolean {
    return this.heldAt !== null
  }

  /** Enemy time at `sceneNow`; while held it stands still. */
  read(sceneNow: number): number {
    return this.capped(this.heldAt ?? sceneNow) - this.heldTotalMs
  }

  /** Once per live update: takes the part of a long frame past the cap out of enemy time. */
  tick(sceneNow: number): void {
    this.heldTotalMs += sceneNow - this.capped(sceneNow)
    this.tickedAt = sceneNow
  }

  /** Stops the clock (idempotent). Returns true on the call that stopped it. */
  hold(sceneNow: number): boolean {
    if (this.heldAt !== null) {
      return false
    }
    if (this.tickedAt !== null) {
      this.tick(sceneNow)
    }
    this.heldAt = sceneNow
    return true
  }

  /** Runs the clock again (idempotent). Returns true on the call that released it. */
  release(sceneNow: number): boolean {
    if (this.heldAt === null) {
      return false
    }
    this.heldTotalMs += Math.max(0, sceneNow - this.heldAt)
    this.heldAt = null
    if (this.tickedAt !== null) {
      this.tickedAt = sceneNow
    }
    return true
  }

  private capped(sceneNow: number): number {
    return this.tickedAt === null ? sceneNow : Math.min(sceneNow, this.tickedAt + ENEMY_MAX_STEP_MS)
  }
}
