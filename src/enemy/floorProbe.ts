/**
 * Floor and wall probes over the stage's solid rectangles (ground segments, blocks, walls) and the one-way
 * ledge an enemy stands on (`oneWay`: a floor, never a wall). Pure: the adapter reads the rectangles once from the static group.
 */
/** How far ahead a belt is seen, px: over one 30 Hz step of the fastest lunge. */
const BELT_LEAD = 8

export interface SolidRect {
  left: number
  right: number
  top: number
  bottom: number
  oneWay?: boolean
}

export interface RectLike {
  left: number
  right: number
  top: number
  bottom: number
}

/** Solid ground under `x` whose walking surface is `floorTop` (within 2px). */
export function hasFloorAt(solids: readonly SolidRect[], x: number, floorTop: number): boolean {
  return solids.some((rect) => x >= rect.left && x <= rect.right && Math.abs(rect.top - floorTop) <= 2)
}

/** A solid rising through the band `height` px over `floorTop` at `x` (a block face, a wall). */
export function hasWallAt(solids: readonly SolidRect[], x: number, floorTop: number, height: number): boolean {
  return solids.some(
    (rect) => !rect.oneWay && x >= rect.left && x <= rect.right && rect.top < floorTop - 1 && rect.bottom > floorTop - height
  )
}

export interface WalkProbe {
  x: number
  halfWidth: number
  floorTop: number
  bodyHeight: number
  facing: 1 | -1
  bounds?: { minX: number; maxX: number }
}

/** True when one more step in `facing` would leave the floor, meet a wall or cross the patrol bounds. */
export function isWalkBlocked(solids: readonly SolidRect[], probe: WalkProbe): boolean {
  const { x, halfWidth, floorTop, bodyHeight, facing, bounds } = probe
  if (bounds && (facing > 0 ? x >= bounds.maxX : x <= bounds.minX)) {
    return true
  }
  const lead = x + facing * (halfWidth + 4)
  return !hasFloorAt(solids, lead, floorTop) || hasWallAt(solids, lead, floorTop, bodyHeight)
}

/** A belt's surface: `speed` px/s, positive to the right. */
export interface BeltRect extends SolidRect {
  speed: number
}

/** The next step in `facing` would take a body onto a belt running that way faster than it can walk back. */
export function beltCarriesOff(
  belts: readonly BeltRect[],
  step: { x: number; halfWidth: number; floorTop: number; facing: 1 | -1; walkSpeed: number }
): boolean {
  const { x, halfWidth, floorTop, facing, walkSpeed } = step
  const front = x + facing * (halfWidth + BELT_LEAD)
  return belts.some((belt) => Math.abs(belt.top - floorTop) <= 2 && belt.speed * facing >= walkSpeed &&
    front >= belt.left && front <= belt.right && (facing > 0 ? x + halfWidth <= belt.left : x - halfWidth >= belt.right))
}

/** The unbroken floor at `floorTop` under `x`, cut at the walls that stand on it; `null` with no floor there. */
export function walkableSpan(
  solids: readonly SolidRect[],
  x: number,
  floorTop: number,
  bodyHeight: number
): { minX: number; maxX: number } | null {
  const level = solids.filter((rect) => Math.abs(rect.top - floorTop) <= 2).sort((a, b) => a.left - b.left)
  const start = level.find((rect) => x >= rect.left && x <= rect.right)
  if (!start) {
    return null
  }
  let { left: minX, right: maxX } = start
  for (const rect of level) {
    if (rect.left <= maxX + 1 && rect.right > maxX) maxX = rect.right
  }
  for (const rect of [...level].reverse()) {
    if (rect.right >= minX - 1 && rect.left < minX) minX = rect.left
  }
  for (const rect of solids) {
    if (rect.oneWay || rect.top >= floorTop - 1 || rect.bottom <= floorTop - bodyHeight) continue
    if (rect.left >= x) maxX = Math.min(maxX, rect.left)
    if (rect.right <= x) minX = Math.max(minX, rect.right)
  }
  return { minX, maxX }
}

export function rectsOverlap(a: RectLike, b: RectLike): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}
