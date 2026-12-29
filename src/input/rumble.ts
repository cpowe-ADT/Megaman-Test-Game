/** Gamepad rumble (V11-04): a pure mapping from hit, shake, hurt and boss-death events to motor strengths, and the player that sends it to the pads. */
import { AUTOMATION } from '../config/automation'
import { FEEL_FRAME_MS } from '../player/config'
import { SHAKE_INTENSITY_CAP } from '../player/hitFeel'
import { Settings } from '../systems/Settings'

export type RumbleEvent =
  /** A contact's hit-stop, in 60 Hz frames (`CONTACT_HIT_FEEL`). */
  | { type: 'hitstop'; frames: number }
  /** A camera shake that started (already capped). */
  | { type: 'shake'; intensity: number; duration: number }
  | { type: 'hurt'; heavy: boolean }
  | { type: 'boss_death' }

/** Motor strengths 0 to 1: `strong` is the low, heavy motor, `weak` the high, light one. */
export type RumbleEffect = { strong: number; weak: number; durationMs: number }

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const MIN_PULSE_MS = 40
const MAX_SHAKE_PULSE_MS = 300

/** The effect for one event, or null when it should not be felt. */
export function resolveRumble(event: RumbleEvent): RumbleEffect | null {
  switch (event.type) {
    case 'hitstop':
      if (event.frames <= 0) return null
      return { strong: clamp01(event.frames * 0.04), weak: clamp01(0.15 + event.frames * 0.05), durationMs: Math.max(MIN_PULSE_MS, Math.round(event.frames * FEEL_FRAME_MS)) }
    case 'shake': {
      const share = clamp01(event.intensity / SHAKE_INTENSITY_CAP)
      if (share <= 0 || event.duration <= 0) return null
      return { strong: share * 0.7, weak: share * 0.4, durationMs: Math.min(MAX_SHAKE_PULSE_MS, Math.max(MIN_PULSE_MS, event.duration)) }
    }
    case 'hurt':
      return event.heavy ? { strong: 0.8, weak: 0.6, durationMs: 260 } : { strong: 0.5, weak: 0.4, durationMs: 160 }
    case 'boss_death':
      return { strong: 1, weak: 1, durationMs: 600 }
  }
}

/** The part of a `Gamepad` rumble uses; Firefox and older browsers have no actuator or no `playEffect`. */
export type RumblePad = {
  connected?: boolean
  vibrationActuator?: { playEffect?: (type: 'dual-rumble', params: { duration: number; startDelay: number; strongMagnitude: number; weakMagnitude: number }) => Promise<unknown> | void } | null
}
export type RumbleDevice = 'keyboard' | 'pad' | 'touch'

export class RumblePlayer {
  private device: RumbleDevice = 'keyboard'
  private active = { strength: 0, untilMs: 0 }

  constructor(
    private readonly deps: { allowed: () => boolean; pads: () => ReadonlyArray<RumblePad | null>; now: () => number }
  ) {}

  /** Only the device the player last used is felt: a pad lying on the desk stays still while the keyboard plays. */
  noteDevice(device: RumbleDevice): void {
    this.device = device
  }

  /** Plays an event's effect. Like the shakes, effects never stack: a weaker one during a running one is dropped. */
  play(event: RumbleEvent): void {
    if (this.device !== 'pad' || !this.deps.allowed()) return
    const effect = resolveRumble(event)
    if (!effect) return
    const now = this.deps.now()
    const strength = effect.strong + effect.weak
    if (now < this.active.untilMs && strength <= this.active.strength) return
    this.active = { strength, untilMs: now + effect.durationMs }
    try {
      for (const pad of this.deps.pads()) {
        if (!pad?.connected) continue
        const params = { duration: effect.durationMs, startDelay: 0, strongMagnitude: effect.strong, weakMagnitude: effect.weak }
        void Promise.resolve(pad.vibrationActuator?.playEffect?.('dual-rumble', params)).catch(() => { /* The pad went away. */ })
      }
    } catch { /* No pads, or a permissions policy blocks them. */ }
  }
}

function connectedPads(): ReadonlyArray<RumblePad | null> {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return []
  return Array.from(navigator.getGamepads()) as unknown as ReadonlyArray<RumblePad | null>
}

/** The game's one rumble output: silent under automation and while the Screen Shake setting is off. */
export const Rumble = new RumblePlayer({
  allowed: () => !AUTOMATION.enabled && Settings.get().screenShake,
  pads: connectedPads,
  now: () => performance.now()
})
