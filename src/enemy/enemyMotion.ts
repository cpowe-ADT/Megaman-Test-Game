import type { SolidRect } from './floorProbe'
import type { EnemyAttackType, EnemyDefinition, EnemyMovementType, EnemyPatrolBounds } from './types'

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

/** How far past its beat a walker or crawler follows the hero: a shooter a step or two, a close fighter further. */
const CHASE_REACH_SHOOTER = 24
const CHASE_REACH_CLOSE = 96
const CLOSE_ATTACKS: ReadonlySet<EnemyAttackType> = new Set<EnemyAttackType>(['melee', 'charge'])

/**
 * Where a ground enemy may go once it has noticed the hero. Walkers and crawlers keep near their beat;
 * a hopper keeps to an authored patrol, else to its leash. `scripts/content/enemyThreat.mjs` reads the same.
 */
export function resolveChaseRange(
  definition: Pick<EnemyDefinition, 'movementType' | 'attack' | 'ai'>,
  spawnX: number,
  bounds?: EnemyPatrolBounds
): EnemyPatrolBounds {
  const { movementType, attack, ai } = definition
  if (movementType === 'hopper') {
    return bounds ?? { minX: spawnX - ai.leashRange, maxX: spawnX + ai.leashRange }
  }
  const beat = resolvePatrolRange(movementType, spawnX, bounds)
  if (movementType === 'turret') {
    return beat
  }
  const reach = CLOSE_ATTACKS.has(attack.type) ? CHASE_REACH_CLOSE : CHASE_REACH_SHOOTER
  return { minX: beat.minX - reach, maxX: beat.maxX + reach }
}

/** Share of its speed a walker patrols at. */
export const PATROL_SPEED_SHARE = 0.8

/** How far it can still roll once its limit cuts the intent, px: 0.08 s of its top speed, measured down to 30 Hz. */
export function chaseCoastPx(definition: EnemyDefinition): number {
  return Math.max(definition.stats.speed, definition.attack.chargeSpeed ?? 0) * 0.08
}

/** A leftover of its beat narrower than this is not worth pacing: the enemy takes a new one where it stands. */
const MIN_BEAT = 32

/** A beat as wide as `beat` round `x`, inside the floor `room` (limits for the body's centre). */
export function beatRound(x: number, beat: EnemyPatrolBounds, room: EnemyPatrolBounds): EnemyPatrolBounds {
  const width = Math.min(beat.maxX - beat.minX, Math.max(0, room.maxX - room.minX))
  const minX = Math.max(room.minX, Math.min(room.maxX - width, x - width / 2))
  return { minX, maxX: minX + width }
}

/**
 * The beat for an enemy that starts to patrol at `x` with the floor `room` round it: its own when enough of
 * it is on that floor, else a new one here (it followed the hero off a block and cannot climb back).
 */
export function fitBeat(x: number, beat: EnemyPatrolBounds, room: EnemyPatrolBounds): EnemyPatrolBounds {
  const shared = Math.min(beat.maxX, room.maxX) - Math.max(beat.minX, room.minX)
  const enough = Math.min(MIN_BEAT, beat.maxX - beat.minX, room.maxX - room.minX)
  return shared >= enough ? beat : beatRound(x, beat, room)
}

/** `intentX`, or 0 once it would carry an enemy at `x` further out of `range`. */
export function intentInsideRange(x: number, intentX: number, range: EnemyPatrolBounds): number {
  return (intentX > 0 && x >= range.maxX) || (intentX < 0 && x <= range.minX) ? 0 : intentX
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
  /** How high the hop carries its feet: a top above that is a wall, not a landing. */
  rise: number
  /** How far below its take-off it may land: off a block in a chase, no further than it can hop back up on patrol. */
  maxDrop: number
  range: EnemyPatrolBounds
}

/** A chase hop may come down this far below its take-off (off a block), never into a pit. */
export const HOP_CHASE_DROP = 48
/** Extra ground wanted past the landing when it is lower: the fall lasts longer than the planned arc. */
const HOP_DROP_SLACK = 16
const HOP_MIN_TRAVEL = 6
export const HOP_RISE_MARGIN = 2
const HOP_STEP = 4

/** The highest top under `x` from a hop off `floorTop`, or `null` over a pit and at a wall it cannot rise over. */
function landingTopAt(solids: readonly SolidRect[], x: number, floorTop: number, rise: number, maxDrop: number): number | null {
  let best: number | null = null
  for (const rect of solids) {
    if (x < rect.left || x > rect.right || rect.bottom <= floorTop - 2 || rect.top > floorTop + maxDrop) {
      continue
    }
    if (rect.oneWay && rect.top < floorTop - rise + HOP_RISE_MARGIN) {
      continue
    }
    best = best === null ? rect.top : Math.min(best, rect.top)
  }
  return best !== null && best < floorTop - rise + HOP_RISE_MARGIN ? null : best
}

/**
 * The horizontal speed a hop takes off with and keeps in the air: full speed when the whole arc has ground
 * under it inside `range`, less when the ground or the range ends sooner, 0 (a hop on the spot) when there
 * is no room at all. Signed by direction.
 */
export function planHopVelocityX(plan: HopPlan): number {
  const { solids, x, halfWidth, floorTop, direction, speed, airMs, rise, maxDrop, range } = plan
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
      const top = landingTopAt(solids, lead, floorTop, rise, maxDrop)
      if (top === null) {
        break
      }
      if (top > floorTop + 2 && landingTopAt(solids, lead + direction * HOP_DROP_SLACK, floorTop, rise, maxDrop) === null) {
        break
      }
      travel = step
    }
  }
  return travel < HOP_MIN_TRAVEL ? 0 : (direction * travel) / airSeconds
}
