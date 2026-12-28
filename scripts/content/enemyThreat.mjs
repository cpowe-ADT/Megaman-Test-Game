/**
 * Which enemies can fire at a hero standing at a given spot, straight from the stage data (V11-06): from
 * anywhere its beat or its chase can take it, with the reach and height limits the runtime uses
 * (`EnemyBehaviorProfiles.ts`, `enemyMotion.resolvePatrolRange` and `resolveChaseRange`,
 * `enemyBeam.resolveBeamLane`). An enemy that has noticed the hero anywhere on the route may still be
 * chasing, so every spot in its chase range counts, up to the edge of its own floor. Room-lock fights are left out: their gate
 * is shut and they never come back. Pure; `tests/enemy-placement.test.ts` holds every stage to it.
 */
import { EnemyCatalog } from '../../src/enemy/EnemyCatalog.ts'
import { resolveEnemyBehaviorProfile } from '../../src/enemy/EnemyBehaviorProfiles.ts'
import { resolveChaseRange, resolvePatrolRange } from '../../src/enemy/enemyMotion.ts'
import { beamLaneCovers, resolveBeamLane } from '../../src/enemy/enemyBeam.ts'
import { mainGroundPlatforms } from '../../src/stage/stageGeometry.ts'
import { collectStandableSurfaces } from './stageChecks.mjs'

/** A standing hero's sprite is 22px over its floor; its body is the 16x22 box under that point. */
const HERO_OVER_FLOOR = 22
const SHOOTER_ATTACKS = new Set(['projectile', 'burst', 'lobbed', 'beam'])

const surfacesOf = (stage) => collectStandableSurfaces(stage.id, stage.arena, stage.arena.bossRoom.x)

function solidRects(stage) {
  return stage.arena.midPlatforms
    .filter((platform) => platform.type !== 'oneWay' && platform.type !== 'passThrough')
    .map(({ x, y, width, height = 16 }) => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 }))
}

const rectOf = ({ x, y, width, height = 16 }) => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 })

/** `range` cut to the unbroken solid floor under `x`, as the ledge and wall stop does (`EnemyMotor.atLedge`). */
function onItsFloor(floors, range, x, floorTop, halfWidth) {
  const level = floors.filter((rect) => Math.abs(rect.top - floorTop) <= 2).sort((a, b) => a.left - b.left)
  const start = level.find((rect) => x >= rect.left && x <= rect.right)
  if (!start) return { minX: x, maxX: x }
  let { left, right } = start
  for (const rect of level) if (rect.left <= right + 1 && rect.right > right) right = rect.right
  for (const rect of [...level].reverse()) if (rect.right >= left - 1 && rect.left < left) left = rect.left
  for (const wall of floors.filter((rect) => rect.top < floorTop - 2 && rect.bottom > floorTop - 16)) {
    if (wall.left >= x) right = Math.min(right, wall.left)
    if (wall.right <= x) left = Math.max(left, wall.right)
  }
  return { minX: Math.min(x, Math.max(range.minX, left + halfWidth)), maxX: Math.max(x, Math.min(range.maxX, right - halfWidth)) }
}

/** The stage's open-route placements with their profile, patrol and resting height. */
export function routeThreats(stage) {
  const locked = new Set((stage.arena.roomLocks ?? []).flatMap((lock) => lock.defeatMarkers ?? []))
  const surfaces = surfacesOf(stage)
  const solids = solidRects(stage)
  const floors = [...mainGroundPlatforms(stage.id, stage.arena.bossRoom.x, 252, stage.arena.floorGaps ?? []).map(rectOf), ...solids]
  return stage.enemyMarkers
    .filter((marker) => !locked.has(marker.id))
    .map((marker) => {
      const definition = EnemyCatalog[marker.typeKey]
      const flies = definition.movementType === 'flyer' || definition.movementType === 'drone'
      const bounds = marker.patrolMinX === undefined ? undefined : { minX: marker.patrolMinX, maxX: marker.patrolMaxX }
      const settles = !flies && definition.movementType !== 'turret'
      const under = surfaces.filter((surface) => marker.x >= surface.left && marker.x <= surface.right && surface.top >= marker.y + HERO_OVER_FLOOR)
      const range = resolvePatrolRange(definition.movementType, marker.x, bounds)
      const floorTop = Math.min(...under.map((surface) => surface.top))
      const chase = resolveChaseRange(definition, marker.x, bounds)
      return {
        id: marker.id,
        x: marker.x,
        y: settles ? floorTop - HERO_OVER_FLOOR : marker.y,
        flies,
        definition,
        solids,
        shooter: SHOOTER_ATTACKS.has(definition.attack.type),
        profile: resolveEnemyBehaviorProfile(definition),
        range,
        reach: settles && Number.isFinite(floorTop) ? onItsFloor(floors, chase, marker.x, floorTop, definition.collider.width / 2) : range
      }
    })
}

/** A straight shot meets a solid on its way (`shotPlatformProcess` recycles it there). */
function shotBlocked(solids, fromX, fromY, toX, toY) {
  const steps = Math.ceil(Math.hypot(toX - fromX, toY - fromY) / 4)
  for (let step = 1; step < steps; step += 1) {
    const x = fromX + ((toX - fromX) * step) / steps
    const y = fromY + ((toY - fromY) * step) / steps
    if (solids.some((rect) => x > rect.left && x < rect.right && y > rect.top && y < rect.bottom)) return true
  }
  return false
}

const REACH_STEP = 4

/** True when `threat` notices a hero there from its beat: between scans it reacts at `aggroRange` (`EnemyAI.canSeePlayer`). */
export function noticesAt(threat, heroX, floorTop) {
  const { profile, range, definition } = threat
  const dx = Math.abs(heroX - Math.max(range.minX, Math.min(range.maxX, heroX)))
  const dy = Math.abs(floorTop - HERO_OVER_FLOOR - threat.y)
  return dy <= profile.verticalAggroTolerance && Math.hypot(dx, dy) <= Math.max(definition.ai.sightRange, definition.ai.aggroRange)
}

/** True when `threat` can start an attack on a hero standing at `heroX` on `floorTop`, and hit. */
export function canFireAt(threat, heroX, floorTop) {
  // A flier that sees the hero comes to its height and range, so its sight decides; the others fire from their floor.
  if (threat.flies) return noticesAt(threat, heroX, floorTop)
  const { minX, maxX } = threat.reach
  for (let x = minX; x < maxX; x += REACH_STEP) if (firesFrom(threat, x, heroX, floorTop)) return true
  return firesFrom(threat, maxX, heroX, floorTop)
}

function firesFrom(threat, fromX, heroX, floorTop) {
  const { profile, definition } = threat
  const heroY = floorTop - HERO_OVER_FLOOR
  const dx = Math.abs(heroX - fromX)
  if (dx > profile.preferredMaxRange || dx < Math.round(profile.preferredMinRange * 0.55)) return false
  if (Math.abs(heroY - threat.y) > profile.verticalAttackTolerance) return false
  if (definition.attack.type === 'projectile' || definition.attack.type === 'burst') return !shotBlocked(threat.solids, fromX, threat.y - 4, heroX, heroY)
  if (definition.attack.type !== 'beam') return true
  const lane = resolveBeamLane(fromX, threat.y, heroX >= fromX ? 1 : -1, definition.hitboxes.beam, threat.solids)
  return beamLaneCovers(lane, { x: heroX - 8, y: heroY, width: 16, height: HERO_OVER_FLOOR })
}

/** Placements that notice a hero on a respawn point (a death puts every enemy back on its beat) and can then attack: `[{ checkpoint, x, enemy }]`. */
export function respawnThreats(stage) {
  const surfaces = surfacesOf(stage)
  const threats = routeThreats(stage)
  return stage.arena.checkpoints.flatMap((checkpoint) => {
    const tops = surfaces.filter((surface) => checkpoint.x >= surface.left && checkpoint.x <= surface.right && surface.top >= checkpoint.y).map((surface) => surface.top)
    const floorTop = Math.min(...tops)
    return threats
      .filter((threat) => noticesAt(threat, checkpoint.x, floorTop) && canFireAt(threat, checkpoint.x, floorTop))
      .map((threat) => ({ checkpoint: checkpoint.id, x: checkpoint.x, enemy: threat.id }))
  })
}

/**
 * Every stretch where more than `limit` shooters can fire at once at a hero standing there. A gate that
 * waits for an input (a tutorial lock) is shut and solid until the hero is at it, so what stands past it
 * does not count for the floor before it. Fliers that noticed the hero earlier and follow are not modelled.
 */
export function crowdedStands(stage, limit = 2, stepPx = 8) {
  const threats = routeThreats(stage).filter((threat) => threat.shooter)
  const gates = (stage.arena.roomLocks ?? []).filter((lock) => lock.requiredInput).map((lock) => lock.gateX)
  const crowded = new Map()
  for (const surface of surfacesOf(stage)) {
    for (let x = Math.max(0, surface.left); x <= Math.min(surface.right, stage.arena.bossRoom.x); x += stepPx) {
      const firing = threats.filter((threat) => !gates.some((gate) => x < gate && threat.x > gate) && canFireAt(threat, x, surface.top)).map((threat) => threat.id)
      if (firing.length <= limit) continue
      const key = `${surface.top}:${firing.join('+')}`
      const entry = crowded.get(key) ?? { top: surface.top, from: x, to: x, enemies: firing }
      entry.to = x
      crowded.set(key, entry)
    }
  }
  return [...crowded.values()]
}
