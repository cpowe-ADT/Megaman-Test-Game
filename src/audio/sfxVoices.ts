/**
 * How sound effects share the speakers (V11-13): which repeats are dropped, how a repeated sound varies, and
 * where it sits left to right. Pure; `PlaceholderAudioService.playSfx` applies it.
 */
export const SFX_MAX_PER_KEY = 3
export const SFX_MAX_TOTAL = 16
/** The same key again inside this time is one event heard twice (two bullets on one frame). */
export const SFX_REPEAT_MS = 30
export const SFX_PAN_MAX = 0.4
export const SFX_PITCH_SPREAD = 0.04

export class SfxVoices {
  private readonly voices: { key: string; startedAt: number; endsAt: number }[] = []

  /** True when the sound may play; it then counts until `seconds` have passed. */
  admit(key: string, nowMs: number, seconds: number): boolean {
    for (let index = this.voices.length - 1; index >= 0; index -= 1) {
      // A clock that went backwards is a new game: its old voices are gone.
      if (this.voices[index].endsAt <= nowMs || this.voices[index].startedAt > nowMs) this.voices.splice(index, 1)
    }
    const same = this.voices.filter((voice) => voice.key === key)
    if (this.voices.length >= SFX_MAX_TOTAL || same.length >= SFX_MAX_PER_KEY) return false
    if (same.some((voice) => nowMs - voice.startedAt < SFX_REPEAT_MS)) return false
    this.voices.push({ key, startedAt: nowMs, endsAt: nowMs + seconds * 1000 })
    return true
  }

  get active(): number {
    return this.voices.length
  }
}

/** Left to right by the sound's place on screen, at most `SFX_PAN_MAX`; off screen it stays at the edge. */
export function panForX(x: number, cameraCentreX: number, viewWidth: number): number {
  const place = (x - cameraCentreX) / (viewWidth / 2)
  return Math.max(-1, Math.min(1, place)) * SFX_PAN_MAX
}

/** A small random detune, so a sound heard ten times a minute is never the same sample twice. */
export function variedRate(random: number, rate = 1): number {
  return rate * (1 + (random * 2 - 1) * SFX_PITCH_SPREAD)
}
