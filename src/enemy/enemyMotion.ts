import type { SolidRect } from './floorProbe'
import type { EnemyMovementType, EnemyPatrolBounds } from './types'

/** Movement rules the generic enemies share (V11-05). Pure: `EnemyMotor` and `EnemyAI` are the adapter edge. */

const FRAME_MS_60 = 1000 / 60

/**
 * A per-frame easing share tuned at 60 Hz, corrected for the real frame time: the same distance is closed
 * per second at any refresh rate, and a 1/60 s frame gives back `share60` itself.
 */
export function easeShare(share60: number, deltaMs: number): number {
  return 1 - Math.pow(1 - share60, Math.max(0, deltaMs) / FRAME_MS_60)
}

/** How far each family wanders from its placement when the marker names no patrol of its own. */
export const DEFAULT_PATROL_HALF_RANGE: Record<EnemyMovementType, number> = {
  walker: 64,
  crawler: 48,
  hopper: 48,
  flyer: 56,
  drone: 56,
  turret: 0
}

export function resolvePatrolRange(
  movementType: EnemyMovementType,
  spawnX: number,
  bounds?: EnemyPatrolBounds
): EnemyPatrolBounds {
  if (movementType === 'turret') {
    return { minX: spawnX, maxX: spawnX }
  }
  if (bounds) {
    return bounds
  }
  const half = DEFAULT_PATROL_HALF_RANGE[movementType]
  return { minX: spawnX - half, maxX: spawnX + half }
}

/**
 * The patrol heading for the next step: back inside once a limit is reached (from outside it always heads
 * in, so an enemy knocked past a limit walks home instead of flipping every frame), round at an obstacle.
 */
export function nextPatrolDirection(
  x: number,
  direction: 1 | -1,
  range: EnemyPatrolBounds,
  blocked: boolean,
  lookAhead = 8
): 1 | -1 {
  if (direction > 0 && x + lookAhead >= range.maxX) {
    return -1
  }
  if (direction < 0 && x - lookAhead <= range.minX) {
    return 1
  }
  return blocked ? (direction > 0 ? -1 : 1) : direction
}

export interface HopPlan {
  solids: readonly SolidRect[]
  /** Body centre, half width and the floor it stands on at take-off. */
  x: number
  halfWidth: number
  floorTop: number
  direction: 1 | -1
  speed: number
  airMs: number
  range: EnemyPatrolBounds
}

/** A hop may come down this far below its take-off (off a block), never into a pit. */
const HOP_MAX_DROP = 48
/** Extra ground wanted past the landing when it is lower: the fall lasts longer than the planned arc. */
const HOP_DROP_SLACK = 16
const HOP_MIN_TRAVEL = 6
const HOP_STEP = 4

/** The highest walkable top under `x` from a hop off `floorTop`, or `null` over a pit. */
function landingTopAt(solids: readonly SolidRect[], x: number, floorTop: number): number | null {
  let best: number | null = null
  for (const rect of solids) {
    if (x < rect.left || x > rect.right || rect.bottom <= floorTop - 2 || rect.top > floorTop + HOP_MAX_DROP) {
      continue
    }
    best = best === null ? rect.top : Math.min(best, rect.top)
  }
  return best
}

/**
 * The horizontal speed a hop takes off with and keeps in the air: full speed when the whole arc has ground
 * under it inside `range`, less when the ground or the range ends sooner, 0 (a hop on the spot) when there
 * is no room at all. Signed by direction.
 */
export function planHopVelocityX(plan: HopPlan): number {
  const { solids, x, halfWidth, floorTop, direction, speed, airMs, range } = plan
  const airSeconds = airMs / 1000
  if (airSeconds <= 0) {
    return 0
  }
  const room = Math.max(0, direction > 0 ? range.maxX - x : x - range.minX)
  const wanted = Math.min(speed * airSeconds, room)
  let travel = wanted
  if (solids.length > 0) {
    travel = 0
    for (let step = Math.min(HOP_STEP, wanted); step > 0; step = step >= wanted ? 0 : Math.min(wanted, step + HOP_STEP)) {
      const lead = x + direction * (step + halfWidth)
      const top = landingTopAt(solids, lead, floorTop)
      if (top === null) {
        break
      }
      if (top > floorTop + 2 && landingTopAt(solids, lead + direction * HOP_DROP_SLACK, floorTop) === null) {
        break
      }
      travel = step
    }
  }
  return travel < HOP_MIN_TRAVEL ? 0 : (direction * travel) / airSeconds
}
