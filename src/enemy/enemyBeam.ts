import { computeHitboxRect, type HitboxRect } from './attackHitbox'
import type { SolidRect } from './floorProbe'
import type { EnemyBoxConfig } from './types'

/**
 * A beam's lane (V11-05): the box from the shooter to its full reach, cut short at the first solid it
 * meets. The warning line, the drawn beam and the hitbox all read this one rectangle.
 */
export function resolveBeamLane(
  originX: number,
  originY: number,
  facing: 1 | -1,
  box: EnemyBoxConfig,
  solids: readonly SolidRect[]
): HitboxRect {
  const lane = computeHitboxRect(originX, originY, facing, box)
  const muzzle = facing > 0 ? lane.x : lane.x + lane.width
  let reach = lane.width
  for (const rect of solids) {
    if (rect.top >= lane.y + lane.height || rect.bottom <= lane.y) {
      continue
    }
    const farSide = facing > 0 ? rect.right - muzzle : muzzle - rect.left
    if (farSide <= 0) {
      continue
    }
    reach = Math.min(reach, Math.max(0, facing > 0 ? rect.left - muzzle : muzzle - rect.right))
  }
  return { ...lane, x: facing > 0 ? muzzle : muzzle - reach, width: reach }
}

/** True when `target` stands in the lane, solids included: a beam enemy fires only at what it can hit. */
export function beamLaneCovers(lane: HitboxRect, target: HitboxRect): boolean {
  return (
    lane.width > 0 &&
    lane.x < target.x + target.width &&
    lane.x + lane.width > target.x &&
    lane.y < target.y + target.height &&
    lane.y + lane.height > target.y
  )
}
