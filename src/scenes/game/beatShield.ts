/**
 * The hero cannot be hit while a blocking story beat plays inside a fight, nor for a moment after it closes
 * (V11-16: WREN's refusal at the Core's phase break). Pure; `HitWires` asks it before it accepts damage and
 * `StoryDirector` opens and closes it around the overlay. The tail counts played time: a pause does not spend it.
 */
export const BEAT_SHIELD_TAIL_MS = 1200

export class BeatShield {
  private open = false
  private tailMs = 0

  begin(): void {
    this.open = true
  }

  end(): void {
    this.open = false
    this.tailMs = BEAT_SHIELD_TAIL_MS
  }

  /** One frame of play. */
  tick(deltaMs: number): void {
    if (!this.open) this.tailMs = Math.max(0, this.tailMs - deltaMs)
  }

  active(): boolean {
    return this.open || this.tailMs > 0
  }
}
