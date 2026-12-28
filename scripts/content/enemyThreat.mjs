/**
 * Which enemies can fire at a hero standing at a given spot, straight from the stage data (V11-06): from
 * anywhere on its patrol, with the reach and height limits the runtime uses (`EnemyBehaviorProfiles.ts`,
 * `enemyMotion.resolvePatrolRange`, `enemyBeam.resolveBeamLane`). Room-lock fights are left out: their gate
 * is shut and they never come back. Pure; `tests/enemy-placement.test.ts` holds every stage to it.
 */
import { EnemyCatalog } from '../../src/enemy/EnemyCatalog.ts'
import { resolveEnemyBehaviorProfile } from '../../src/enemy/EnemyBehaviorProfiles.ts'
import { resolvePatrolRange } from '../../src/enemy/enemyMotion.ts'
import { beamLaneCovers, resolveBeamLane } from '../../src/enemy/enemyBeam.ts'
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

/** The stage's open-route placements with their profile, patrol and resting height. */
export function routeThreats(stage) {
  const locked = new Set((stage.arena.roomLocks ?? []).flatMap((lock) => lock.defeatMarkers ?? []))
  const surfaces = surfacesOf(stage)
  const solids = solidRects(stage)
  return stage.enemyMarkers
    .filter((marker) => !locked.has(marker.id))
    .map((marker) => {
      const definition = EnemyCatalog[marker.typeKey]
      const flies = definition.movementType === 'flyer' || definition.movementType === 'drone'
      const bounds = marker.patrolMinX === undefined ? undefined : { minX: marker.patrolMinX, maxX: marker.patrolMaxX }
      const settles = !flies && definition.movementType !== 'turret'
      const under = surfaces.filter((surface) => marker.x >= surface.left && marker.x <= surface.right && surface.top >= marker.y + HERO_OVER_FLOOR)
      return {
        id: marker.id,
        x: marker.x,
        y: settles ? Math.min(...under.map((surface) => surface.top)) - HERO_OVER_FLOOR : marker.y,
        flies,
        definition,
        solids,
        shooter: SHOOTER_ATTACKS.has(definition.attack.type),
        profile: resolveEnemyBehaviorProfile(definition),
        range: resolvePatrolRange(definition.movementType, marker.x, bounds)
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

/** True when `threat` can start an attack on a hero standing at `heroX` on `floorTop`, and hit. */
export function canFireAt(threat, heroX, floorTop) {
  const { profile, range, definition } = threat
  const heroY = floorTop - HERO_OVER_FLOOR
  const nearestX = Math.max(range.minX, Math.min(range.maxX, heroX))
  const farthest = Math.max(Math.abs(range.minX - heroX), Math.abs(range.maxX - heroX))
  const dx = Math.abs(heroX - nearestX)
  const dy = Math.abs(heroY - threat.y)
  // A flier that sees the hero comes to its height and range, so its sight decides; the others fire from where they stand.
  if (threat.flies) return dy <= profile.verticalAggroTolerance && Math.hypot(dx, dy) <= definition.ai.sightRange
  if (dx > profile.preferredMaxRange || farthest < Math.round(profile.preferredMinRange * 0.55)) return false
  if (dy > profile.verticalAttackTolerance) return false
  if (definition.attack.type === 'projectile' || definition.attack.type === 'burst') return !shotBlocked(threat.solids, nearestX, threat.y - 4, heroX, heroY)
  if (definition.attack.type !== 'beam') return true
  const lane = resolveBeamLane(threat.x, threat.y, heroX >= threat.x ? 1 : -1, definition.hitboxes.beam, threat.solids)
  return beamLaneCovers(lane, { x: heroX - 8, y: heroY, width: 16, height: HERO_OVER_FLOOR })
}

/** Placements that can attack a hero on a respawn point: `[{ checkpoint, x, enemy }]`. */
export function respawnThreats(stage) {
  const surfaces = surfacesOf(stage)
  const threats = routeThreats(stage)
  return stage.arena.checkpoints.flatMap((checkpoint) => {
    const tops = surfaces.filter((surface) => checkpoint.x >= surface.left && checkpoint.x <= surface.right && surface.top >= checkpoint.y).map((surface) => surface.top)
    const floorTop = Math.min(...tops)
    return threats
      .filter((threat) => canFireAt(threat, checkpoint.x, floorTop))
      .map((threat) => ({ checkpoint: checkpoint.id, x: checkpoint.x, enemy: threat.id }))
  })
}

/** Every stretch where more than `limit` shooters can fire at once at a hero standing there. */
export function crowdedStands(stage, limit = 2, stepPx = 8) {
  const threats = routeThreats(stage).filter((threat) => threat.shooter)
  const crowded = new Map()
  for (const surface of surfacesOf(stage)) {
    for (let x = Math.max(0, surface.left); x <= Math.min(surface.right, stage.arena.bossRoom.x); x += stepPx) {
      const firing = threats.filter((threat) => canFireAt(threat, x, surface.top)).map((threat) => threat.id)
      if (firing.length <= limit) continue
      const key = `${surface.top}:${firing.join('+')}`
      const entry = crowded.get(key) ?? { top: surface.top, from: x, to: x, enemies: firing }
      entry.to = x
      crowded.set(key, entry)
    }
  }
  return [...crowded.values()]
}
