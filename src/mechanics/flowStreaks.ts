/**
 * Wind and water drawn as moving streaks (V11-11). Before v1.1 a zone was a TileSprite of one 32 px stamp, which read as
 * wallpaper: the same gust 15 times. Each streak here has its own lane, length, speed and phase, hashed from the zone's
 * id, so a zone looks like flow and the same clock always draws the same picture. Pure: `MotionMechanicsAdapter` draws
 * the rects this returns, in game pixels, already clipped to the zone.
 */

export interface FlowRect {
  x: number
  y: number
  width: number
  height: number
}

export type FlowStyle = 'wind' | 'water' | 'lift' | 'magnet'

export interface FlowDab extends FlowRect {
  color: number
  alpha: number
}

type StyleSpec = {
  /** One streak per this many square pixels. */
  area: number
  speed: number
  length: readonly [number, number]
  /** Tail to head. */
  colors: readonly [number, number, number]
  wash: { color: number; alpha: number }
  wobblePx: number
  /** Share of streaks drawn as a bubble instead. */
  bubbles: number
}

export const FLOW_STYLES: Record<FlowStyle, StyleSpec> = {
  wind: { area: 1150, speed: 330, length: [26, 78], colors: [0x7fa9c4, 0xb9dbec, 0xf2fbff], wash: { color: 0xcfeaff, alpha: 0.05 }, wobblePx: 2, bubbles: 0 },
  water: { area: 900, speed: 92, length: [12, 36], colors: [0x1f6f94, 0x49b4d6, 0xc4f3ff], wash: { color: 0x2aa3d8, alpha: 0.13 }, wobblePx: 3, bubbles: 0.34 },
  lift: { area: 950, speed: 210, length: [18, 52], colors: [0x7fa9c4, 0xb9dbec, 0xf2fbff], wash: { color: 0xcfeaff, alpha: 0.06 }, wobblePx: 2, bubbles: 0 },
  magnet: { area: 800, speed: 120, length: [10, 28], colors: [0x5a49b8, 0x9b8bff, 0xe6e0ff], wash: { color: 0x8f7dff, alpha: 0.09 }, wobblePx: 0, bubbles: 0.2 }
}

export const MAX_FLOW_STREAKS = 90

/** A repeatable number in [0, 1) for streak `index` of the zone hashed to `seed`. */
export function flowHash(seed: number, index: number, salt: number): number {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 0x100000000
}

export function flowSeed(id: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0
  return h
}

export function flowStreakCount(rect: FlowRect, style: FlowStyle): number {
  return Math.max(4, Math.min(MAX_FLOW_STREAKS, Math.round((rect.width * rect.height) / FLOW_STYLES[style].area)))
}

function clip(dab: FlowDab, rect: FlowRect): FlowDab | null {
  const x = Math.max(dab.x, rect.x)
  const y = Math.max(dab.y, rect.y)
  const right = Math.min(dab.x + dab.width, rect.x + rect.width)
  const bottom = Math.min(dab.y + dab.height, rect.y + rect.height)
  return right > x && bottom > y ? { ...dab, x, y, width: right - x, height: bottom - y } : null
}

const WASH_STEPS = 6
const WASH_STEP_PX = 6

/** The zone's tint, stepping up from its edges: a flat rectangle read as a pane of glass standing in the stage. */
export function washDabs(rect: FlowRect, color: number, alpha: number): FlowDab[] {
  const steps = Math.min(WASH_STEPS, Math.floor(Math.min(rect.width, rect.height) / (WASH_STEP_PX * 2)))
  const dabs: FlowDab[] = []
  for (let i = 0; i <= steps; i += 1) {
    const inset = i * WASH_STEP_PX
    dabs.push({
      x: rect.x + inset,
      y: rect.y + inset,
      width: rect.width - inset * 2,
      // The bottom stays on the floor: only the sides and the top fade.
      height: rect.height - inset,
      color,
      alpha: alpha / (steps + 1)
    })
  }
  return dabs.filter((dab) => dab.width > 0 && dab.height > 0)
}

/**
 * The dabs of one zone at `clockMs`: the stepped wash first, then three segments per streak (dim tail to bright head).
 * `direction` is +1 for right or down, -1 for left or up; lifts and magnets flow along y.
 */
export function flowDabs(rect: FlowRect, style: FlowStyle, direction: 1 | -1, clockMs: number, seed: number): FlowDab[] {
  const spec = FLOW_STYLES[style]
  const vertical = style === 'lift' || style === 'magnet'
  const along = vertical ? rect.height : rect.width
  const across = vertical ? rect.width : rect.height
  const dabs: FlowDab[] = washDabs(rect, spec.wash.color, spec.wash.alpha)
  const push = (a: number, c: number, length: number, thick: number, color: number, alpha: number) => {
    const dab = vertical
      ? { x: rect.x + c, y: rect.y + a, width: thick, height: length, color, alpha }
      : { x: rect.x + a, y: rect.y + c, width: length, height: thick, color, alpha }
    const inside = clip(dab, rect)
    if (inside) dabs.push(inside)
  }
  const count = flowStreakCount(rect, style)
  for (let i = 0; i < count; i += 1) {
    const depth = flowHash(seed, i, 0)
    const length = Math.round(spec.length[0] + (spec.length[1] - spec.length[0]) * flowHash(seed, i, 1))
    const span = along + length
    const speed = spec.speed * (0.65 + depth * 0.7)
    const travelled = (flowHash(seed, i, 2) * span + (Math.max(0, clockMs) * speed) / 1000) % span
    // Head position along the flow, measured from the upwind edge.
    const head = direction > 0 ? travelled : along - travelled
    const wobble = Math.round(Math.sin(travelled / 34 + i) * spec.wobblePx)
    // Lanes are spread evenly, then jittered, so streaks never bunch into one band.
    const lane = Math.min(across - 2, Math.max(1, Math.round(((i + 0.2 + flowHash(seed, i, 3) * 0.6) / count) * across) + wobble))
    const alpha = 0.3 + depth * 0.55
    if (flowHash(seed, i, 4) < spec.bubbles) {
      const size = depth > 0.6 ? 3 : 2
      push(Math.round(head), lane, size, size, spec.colors[1], alpha)
      push(Math.round(head), lane, 1, 1, spec.colors[2], Math.min(1, alpha + 0.3))
      continue
    }
    const third = Math.max(2, Math.round(length / 3))
    for (let part = 0; part < 3; part += 1) {
      // part 2 is the head. The tail trails upwind.
      const back = (2 - part) * third
      const start = direction > 0 ? head - back - third : head + back
      push(Math.round(start), lane, third, 1, spec.colors[part], alpha * (0.4 + part * 0.3))
    }
  }
  return dabs
}
