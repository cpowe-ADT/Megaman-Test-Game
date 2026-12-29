import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGN_STAGES, type CampaignStageDefinition } from '../src/content/campaign.ts'
import { EnemyCatalog } from '../src/enemy/EnemyCatalog.ts'
import { resolveEnemyBehaviorProfile } from '../src/enemy/EnemyBehaviorProfiles.ts'
import { routeThreats } from '../scripts/content/enemyThreat.mjs'
import { HERO_AWAY, floorUnder, placeEnemy, stageWorld, type BenchWorld } from './helpers/enemyBench.ts'

// Every ground enemy the stages place, run by its real AI and motor on its own floor: it must never end up
// standing still for good, and never ignore a hero in front of it.
const GROUND_FAMILIES = new Set(['walker', 'crawler', 'hopper'])
const STAGES = Object.values(CAMPAIGN_STAGES)
const placementsOf = (stage: CampaignStageDefinition) =>
  // Mini-bosses run brains of their own.
  stage.enemyMarkers.filter((marker) => marker.typeKey.startsWith('enemy_') && GROUND_FAMILIES.has(EnemyCatalog[marker.typeKey].movementType))

function place(stage: CampaignStageDefinition, id: string, hz = 60) {
  const marker = stage.enemyMarkers.find((entry) => entry.id === id)
  assert.ok(marker, id)
  const world = stageWorld(stage, marker.x)
  const floorTop = floorUnder(world, marker.x, marker.y)
  const patrolBounds = marker.patrolMinX === undefined ? undefined : { minX: marker.patrolMinX, maxX: marker.patrolMaxX as number }
  return { world, floorTop, enemy: placeEnemy(world, { typeKey: marker.typeKey, x: marker.x, floorTop, patrolBounds, hz }) }
}
type Placed = ReturnType<typeof placeEnemy>

/** The unbroken floor under the enemy, less the room its body and its turn need. */
function roomToPace(world: BenchWorld, enemy: Placed): { minX: number; maxX: number } {
  const { bottom, halfWidth, height } = enemy.body
  const level = [...world.solids, ...(world.oneWays ?? [])].filter((rect) => Math.abs(rect.top - bottom) <= 2)
  let left = enemy.x
  let right = enemy.x
  for (let pass = 0; pass < 6; pass += 1) {
    for (const rect of level) if (rect.left <= right + halfWidth && rect.right >= left - halfWidth) { left = Math.min(left, rect.left); right = Math.max(right, rect.right) }
  }
  for (const wall of world.solids) {
    if (wall.top >= bottom - 1 || wall.bottom <= bottom - height) continue
    if (wall.left >= enemy.x) right = Math.min(right, wall.left)
    if (wall.right <= enemy.x) left = Math.max(left, wall.right)
  }
  return { minX: left + halfWidth, maxX: right - halfWidth }
}

/** Runs `ms` and returns how far apart its furthest positions were in the last 20 s. */
function spanOver(enemy: Placed, ms: number): number {
  let low = Infinity
  let high = -Infinity
  enemy.run(ms, (at) => { if (at >= ms - 20000) { low = Math.min(low, enemy.x); high = Math.max(high, enemy.x) } })
  return high - low
}

/** The least pacing that counts as walking a beat: over half of what is left once it turns 8px short of each end. */
function leastSpan(world: BenchWorld, enemy: Placed): number {
  const room = roomToPace(world, enemy)
  const { minX, maxX } = enemy.entity.patrolRange
  const shared = Math.min(room.maxX, maxX) - Math.max(room.minX, minX)
  const width = shared > 0 && enemy.x >= minX - 8 && enemy.x <= maxX + 8 ? shared : Math.min(room.maxX - room.minX, maxX - minX)
  return Math.max(4, (width - 16) * 0.55)
}

const failures = (hz: number, stage: CampaignStageDefinition): string[] => placementsOf(stage).flatMap((marker) => {
  const { world, floorTop, enemy } = place(stage, marker.id, hz)
  const found: string[] = []
  let stoodOn = floorTop
  let low = Infinity
  let high = -Infinity
  const paces = (when: string, ms: number) => {
    const span = spanOver(enemy, ms)
    const least = leastSpan(world, enemy)
    if (span < least) found.push(`${marker.id} at ${hz} Hz ${when}: moved ${span.toFixed(1)}px of ${least.toFixed(1)} at x ${enemy.x.toFixed(0)}, floor ${enemy.body.bottom.toFixed(0)} (placed ${floorTop}), ${enemy.entity.state}`)
  }
  paces('with no hero', 60000)
  enemy.run(1000, () => { if (enemy.body.blocked.down) stoodOn = enemy.body.bottom })
  if (stoodOn !== floorTop) found.push(`${marker.id} at ${hz} Hz left its floor with no hero`)
  const reach = resolveEnemyBehaviorProfile(enemy.definition).preferredMaxRange * 0.75
  for (const side of [1, -1]) {
    // The hero draws it as far as it will come to this side, runs, and comes back.
    enemy.player.y = enemy.body.bottom - 22
    enemy.run(12000, () => {
      enemy.player.x = enemy.x + side * reach
      low = Math.min(low, enemy.x)
      high = Math.max(high, enemy.x)
    })
    enemy.player.x = HERO_AWAY
    paces(`after the hero left (${side})`, 40000)
    const before = enemy.bench.attacks
    enemy.player.y = enemy.body.bottom - 22
    enemy.player.x = enemy.x + side * reach
    enemy.run(20000)
    if (enemy.bench.attacks === before) found.push(`${marker.id} at ${hz} Hz never attacked a hero ${(side * reach).toFixed(0)}px away, ${enemy.entity.state} at x ${enemy.x.toFixed(0)}`)
  }
  // `enemyThreat.mjs` judges placements by this reach, so the real enemy may not come further.
  const threat = routeThreats(stage).find((entry: { id: string }) => entry.id === marker.id)
  if (threat && enemy.body.bottom === floorTop && (low < threat.reach.minX - 1.5 || high > threat.reach.maxX + 1.5)) {
    found.push(`${marker.id} at ${hz} Hz went to ${low.toFixed(1)}..${high.toFixed(1)}, modelled ${threat.reach.minX}..${threat.reach.maxX}`)
  }
  return found
})

for (const stage of STAGES) {
  test(`${stage.id}: every ground enemy keeps walking its beat and attacks a hero in front of it`, () => {
    assert.deepEqual([30, 60, 120].flatMap((hz) => failures(hz, stage)), [])
  })
}

test('tide_catwalk_hopper: led off its block and past its leash, it still attacks a hero 30px away', () => {
  const { enemy, floorTop } = place(CAMPAIGN_STAGES.tide_reaver, 'tide_catwalk_hopper')
  enemy.player.y = 214
  enemy.run(20000, () => { enemy.player.x = enemy.x + 70 })
  assert.ok(enemy.body.bottom > floorTop, 'it followed the hero off the block')
  const before = enemy.bench.attacks
  enemy.run(30000, () => { enemy.player.x = enemy.x + 30 })
  assert.ok(enemy.bench.attacks > before, `${enemy.entity.state} at x ${enemy.x.toFixed(0)}`)
})

test('omega_intro_hauler does not step onto the belt that outruns it, and attacks a hero standing there', () => {
  const { enemy } = place(CAMPAIGN_STAGES.omega_fortress, 'omega_intro_hauler')
  enemy.run(30000, () => { enemy.player.x = enemy.x + 80 })
  assert.ok(enemy.x < 464, `it stopped at x ${enemy.x.toFixed(0)}`)
  assert.ok(enemy.bench.attacks > 1)
})

test('an enemy the belt did carry off attacks where it ends up', () => {
  const world = { ...stageWorld(CAMPAIGN_STAGES.omega_fortress, 380), belts: [] }
  const enemy = placeEnemy(world, { typeKey: 'enemy_armored_bot', x: 380, floorTop: 236, patrolBounds: { minX: 350, maxX: 440 } })
  enemy.run(1000)
  enemy.body.center.x = 698
  enemy.run(30000, () => { enemy.player.x = 728 })
  assert.ok(enemy.bench.attacks > 0, `${enemy.entity.state} at x ${enemy.x.toFixed(0)}`)
})

test('basalt pad hoppers stay on their pad while nobody is there', () => {
  for (const id of ['basalt_pad_a_hopper_1', 'basalt_pad_a_hopper_2']) {
    const { enemy, floorTop } = place(CAMPAIGN_STAGES.basalt_titan, id)
    enemy.run(60000)
    assert.ok(enemy.body.bottom <= floorTop, `${id} left its pad for x ${enemy.x.toFixed(0)}`)
  }
})

test('pyro_climb_mine: a mine on a one-way ledge paces it and stays on it', () => {
  const { enemy, floorTop } = place(CAMPAIGN_STAGES.pyro_maw, 'pyro_climb_mine')
  assert.ok(spanOver(enemy, 60000) > 20)
  assert.equal(enemy.body.bottom, floorTop)
})

test('a walker goes back to its beat a few seconds after the hero is gone', () => {
  const { enemy } = place(CAMPAIGN_STAGES.tide_reaver, 'tide_pre_gunner')
  enemy.run(6000, () => { enemy.player.x = enemy.x + 160 })
  assert.equal(enemy.entity.state, 'chase')
  enemy.player.x = HERO_AWAY
  enemy.run(5000)
  assert.equal(enemy.entity.state, 'patrol')
})

test('a hopper does not keep noticing and losing a hero on the ledge above it', () => {
  for (const hz of [30, 60, 120]) {
    const { enemy } = place(CAMPAIGN_STAGES.basalt_titan, 'basalt_shaft_hopper', hz)
    enemy.run(1000)
    const above = enemy.entity.sprite.y - 68
    let alerts = 0
    let last = ''
    enemy.run(20000, () => {
      enemy.player.x = enemy.x + 30
      enemy.player.y = above
      if (enemy.entity.state === 'alert' && last !== 'alert') alerts += 1
      last = enemy.entity.state
    })
    assert.equal(alerts, 0, `${hz} Hz: out of its sight on the floor, out of its sight in the air`)
    enemy.run(3000, () => { enemy.player.x = enemy.x + 60; enemy.player.y = enemy.entity.sprite.y })
    assert.notEqual(enemy.entity.state, 'patrol', 'on its own floor it still notices the hero')
  }
})
