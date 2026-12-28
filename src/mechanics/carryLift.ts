/**
 * Vertical carry lift (V11-15): a one-way platform that shuttles between its start and `toX` / `toY` on the
 * stage clock and carries a hero standing on it. Position is a function of the clock alone, so the ride is
 * the same at 30, 60 and 120 Hz; the hero is shifted by the platform's own displacement each frame, never
 * given a velocity. A rising lift stops carrying (releases) a hero whose head would meet a solid ceiling, so
 * nobody is crushed or pushed through it. Pure; the Phaser edge is `adapters/CarryLiftAdapter.ts`.
 */
import type { Box } from './crumbleGroup'

export type CarryLiftDefinition = {
  id: string
  /** Start centre x and y (the platform body's centre), world px. */
  x: number
  y: number
  width: number
  height: number
  toX?: number
  toY?: number
  /** One way, ms (a full there-and-back is twice this plus both pauses). */
  duration: number
  /** Pause at each end so a hero can step on and off, ms (default 400). */
  dwellMs?: number
}

export type CarryLiftPoint = { x: number; y: number }

export const CARRY_LIFT_DEFAULT_DWELL_MS = 400
/** How far under a platform's top a hero's feet may be and still count as riding it, px. */
export const CARRY_LIFT_RIDE_TOLERANCE = 3

export function carryLiftDwellMs(def: CarryLiftDefinition): number {
  return typeof def.dwellMs === 'number' && def.dwellMs >= 0 ? def.dwellMs : CARRY_LIFT_DEFAULT_DWELL_MS
}

/** 0 at the start, 1 at the far end and back, easing in and out of each pause. */
export function carryLiftProgress(def: CarryLiftDefinition, clockMs: number): number {
  const move = Math.max(1, def.duration)
  const dwell = carryLiftDwellMs(def)
  const period = 2 * (move + dwell)
  const t = ((clockMs % period) + period) % period
  if (t < dwell) return 0
  if (t < dwell + move) return ease((t - dwell) / move)
  if (t < 2 * dwell + move) return 1
  return 1 - ease((t - 2 * dwell - move) / move)
}

function ease(unit: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, unit)))
}

export function carryLiftAt(def: CarryLiftDefinition, clockMs: number): CarryLiftPoint {
  const p = carryLiftProgress(def, clockMs)
  return { x: def.x + ((def.toX ?? def.x) - def.x) * p, y: def.y + ((def.toY ?? def.y) - def.y) * p }
}

export function carryLiftBox(def: CarryLiftDefinition, at: CarryLiftPoint): Box {
  return { left: at.x - def.width / 2, right: at.x + def.width / 2, top: at.y - def.height / 2, bottom: at.y + def.height / 2 }
}

/** Is `hero` standing on a platform whose box is `platform` (feet at its top, overlapping its width)? */
export function isRidingLift(hero: Box, platform: Box, grounded: boolean): boolean {
  if (!grounded) return false
  const overlap = hero.right > platform.left + 1 && hero.left < platform.right - 1
  const gap = hero.bottom - platform.top
  return overlap && gap >= -CARRY_LIFT_RIDE_TOLERANCE && gap <= CARRY_LIFT_RIDE_TOLERANCE
}

/**
 * The lowest solid underside above the hero that overlaps its width (null for none): the ceiling a rising
 * lift must not push the hero's head through.
 */
export function ceilingAbove(hero: Box, solids: readonly Box[]): number | null {
  let ceiling: number | null = null
  for (const solid of solids) {
    if (solid.right <= hero.left + 1 || solid.left >= hero.right - 1) continue
    if (solid.bottom > hero.top + 1) continue
    if (ceiling === null || solid.bottom > ceiling) ceiling = solid.bottom
  }
  return ceiling
}

export type LiftCarry = { dx: number; dy: number; released: boolean }

/**
 * What to add to a riding hero for a lift that moved by (`dx`, `dy`). Rising into `ceilingBottom` is cut to
 * the free space and reported `released`: the platform then leaves the hero standing at the ceiling's edge
 * (never inside it), and he drops back to the floor of his own.
 */
export function liftCarry(dx: number, dy: number, heroTop: number, ceilingBottom: number | null): LiftCarry {
  if (dy < 0 && ceilingBottom !== null) {
    const room = Math.max(0, heroTop - ceilingBottom)
    if (-dy > room) return { dx, dy: -room || 0, released: true }
  }
  return { dx, dy, released: false }
}
