/** District weather (V11-11): what drifts through each stage's air and where every mote is at a given moment. Pure maths, no Phaser. */
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/renderPolicy'

export type AtmosphereProfile = Readonly<{
  kind: 'sparks' | 'embers' | 'rain' | 'dust' | 'filings' | 'spores' | 'gusts' | 'snow' | 'motes'
  /** Pool size; `MOTES_MAX` at most. */
  count: number
  /** Drawn size, game px. */
  width: number
  height: number
  /** Drift, px per second; each mote runs at 0.7 to 1.3 of it. */
  vx: number
  vy: number
  /** Sideways swing, px, and how often. */
  sway: number
  swayHz: number
  alphaMin: number
  alphaMax: number
  twinkleHz: number
  /** Share of the camera's scroll a mote follows: between the far layers (0.08 to 0.28) and the play layer (1). */
  parallax: number
}>

export const MOTES_MAX = 30

const PROFILES: Readonly<Record<string, AtmosphereProfile>> = {
  tutorial_sentinel: { kind: 'sparks', count: 16, width: 1, height: 2, vx: 6, vy: 46, sway: 3, swayHz: 0.6, alphaMin: 0, alphaMax: 0.75, twinkleHz: 0.9, parallax: 0.5 },
  pyro_maw: { kind: 'embers', count: 24, width: 1, height: 1, vx: 10, vy: -24, sway: 7, swayHz: 0.35, alphaMin: 0.15, alphaMax: 0.95, twinkleHz: 0.7, parallax: 0.5 },
  tide_reaver: { kind: 'rain', count: 30, width: 1, height: 7, vx: -34, vy: 300, sway: 0, swayHz: 0, alphaMin: 0.14, alphaMax: 0.32, twinkleHz: 0.1, parallax: 0.6 },
  volt_hopper: { kind: 'sparks', count: 18, width: 1, height: 2, vx: 0, vy: 70, sway: 4, swayHz: 1.1, alphaMin: 0, alphaMax: 0.8, twinkleHz: 1.4, parallax: 0.5 },
  basalt_titan: { kind: 'dust', count: 22, width: 1, height: 1, vx: -9, vy: 7, sway: 6, swayHz: 0.15, alphaMin: 0.12, alphaMax: 0.5, twinkleHz: 0.2, parallax: 0.5 },
  ferro_blade: { kind: 'filings', count: 18, width: 2, height: 1, vx: 26, vy: 16, sway: 3, swayHz: 0.5, alphaMin: 0.05, alphaMax: 0.6, twinkleHz: 0.8, parallax: 0.5 },
  mire_wraith: { kind: 'spores', count: 22, width: 2, height: 2, vx: 4, vy: -9, sway: 10, swayHz: 0.12, alphaMin: 0.12, alphaMax: 0.6, twinkleHz: 0.25, parallax: 0.5 },
  gale_vixen: { kind: 'gusts', count: 18, width: 5, height: 1, vx: -170, vy: 10, sway: 5, swayHz: 0.4, alphaMin: 0.08, alphaMax: 0.3, twinkleHz: 0.4, parallax: 0.6 },
  glacier_ronin: { kind: 'snow', count: 28, width: 1, height: 1, vx: -8, vy: 20, sway: 8, swayHz: 0.2, alphaMin: 0.35, alphaMax: 0.85, twinkleHz: 0.1, parallax: 0.6 },
  omega_fortress: { kind: 'motes', count: 22, width: 1, height: 3, vx: 0, vy: -16, sway: 2, swayHz: 0.2, alphaMin: 0.1, alphaMax: 0.75, twinkleHz: 0.35, parallax: 0.4 }
}

/** The stage's weather, or null for a stage without one (the mechanics lab). */
export function atmosphereFor(stageId: string): AtmosphereProfile | null {
  return PROFILES[stageId] ?? null
}

/** A mote leaves and re-enters this far outside the frame, so neither shows. */
const MARGIN = 10

/** A steady value in [0, 1) for a mote's `channel`: position, speed, phase. */
function seeded(index: number, channel: number): number {
  const value = Math.sin((index + 1) * 127.1 + channel * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function wrap(value: number, span: number): number {
  return ((value % span) + span) % span
}

/** Where mote `index` is on screen and how bright. Every mote is a function of time and camera, so nothing is spawned or freed. */
export function moteAt(profile: AtmosphereProfile, index: number, timeMs: number, scrollX: number, scrollY: number): { x: number; y: number; alpha: number } {
  const seconds = timeMs / 1000
  const speed = 0.7 + seeded(index, 2) * 0.6
  const phase = seeded(index, 3) * Math.PI * 2
  const spanX = GAME_WIDTH + MARGIN * 2
  const spanY = GAME_HEIGHT + MARGIN * 2
  const swing = profile.sway * Math.sin(seconds * profile.swayHz * Math.PI * 2 + phase)
  const x = wrap(seeded(index, 0) * spanX + profile.vx * speed * seconds + swing - scrollX * profile.parallax, spanX) - MARGIN
  const y = wrap(seeded(index, 1) * spanY + profile.vy * speed * seconds - scrollY * profile.parallax, spanY) - MARGIN
  const twinkle = 0.5 + 0.5 * Math.sin(seconds * profile.twinkleHz * speed * Math.PI * 2 + phase * 2)
  return { x: Math.round(x), y: Math.round(y), alpha: profile.alphaMin + (profile.alphaMax - profile.alphaMin) * twinkle }
}

/** Cosmetics play for people and stay out of automation unless `?fx=on` asks; reduced motion keeps the still vignette only. */
export function atmosphereParts(input: { cosmetics: boolean; reducedMotion: boolean }): { vignette: boolean; motes: boolean } {
  return { vignette: input.cosmetics, motes: input.cosmetics && !input.reducedMotion }
}
