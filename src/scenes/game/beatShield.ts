/**
 * The hero cannot be hit while a blocking story beat plays inside a fight, nor for a moment after it closes
 * (V11-16: WREN's refusal at the Core's phase break). Pure clock logic; `HitWires` asks it before it accepts
 * damage and `StoryDirector` opens and closes it around the overlay.
 */
export const BEAT_SHIELD_TAIL_MS = 1200

export class BeatShield {
  private open = false
  private untilMs = 0

  begin(): void {
    this.open = true
  }

  end(nowMs: number): void {
    this.open = false
    this.untilMs = nowMs + BEAT_SHIELD_TAIL_MS
  }

  active(nowMs: number): boolean {
    return this.open || nowMs < this.untilMs
  }
}
