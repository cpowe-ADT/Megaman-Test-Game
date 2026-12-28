import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGN_STAGES } from '../src/content/campaign.ts'
import { mainGroundPlatforms } from '../src/stage/stageGeometry.ts'
import { collectStandableSurfaces } from '../scripts/content/stageChecks.mjs'
import { canFireAt, crowdedStands, respawnThreats, routeThreats } from '../scripts/content/enemyThreat.mjs'

// V11-06. V11-05 woke enemies that could not notice the hero, so every placement is held to these rules.
const STAGES = Object.values(CAMPAIGN_STAGES)

test('the respawn rule can fail: the gunner that stood 92px from the tutorial spawn is reported', () => {
  const tutorial = CAMPAIGN_STAGES.tutorial_sentinel
  const enemyMarkers = tutorial.enemyMarkers.map((marker) =>
    marker.id === 'tutorial_gunner' ? { ...marker, x: 136, patrolMinX: 110, patrolMaxX: 176 } : marker
  )
  assert.deepEqual(respawnThreats({ ...tutorial, enemyMarkers }), [{ checkpoint: 'tutorial_start', x: 44, enemy: 'tutorial_gunner' }])
})

test('the respawn rule counts the chase: an enemy that has to step off its beat to fire is reported', () => {
  const tutorial = CAMPAIGN_STAGES.tutorial_sentinel
  const [checkpoint] = tutorial.arena.checkpoints
  // 164px away: too far to fire from the beat (148), near enough to notice the hero (200) and close in.
  const x = checkpoint.x + 184
  const enemyMarkers = tutorial.enemyMarkers.map((marker) =>
    marker.id === 'tutorial_gunner' ? { ...marker, x, patrolMinX: x - 20, patrolMaxX: x + 20 } : marker
  )
  assert.deepEqual(respawnThreats({ ...tutorial, enemyMarkers }).map((threat) => threat.enemy), ['tutorial_gunner'])
})

test('the respawn rule counts the coast past the chase limit: a gunner 190px away that attacks is reported', () => {
  const tutorial = CAMPAIGN_STAGES.tutorial_sentinel
  const [checkpoint] = tutorial.arena.checkpoints
  const x = checkpoint.x + 190
  const enemyMarkers = tutorial.enemyMarkers.map((marker) =>
    marker.id === 'tutorial_gunner' ? { ...marker, x, patrolMinX: x - 16, patrolMaxX: x + 16 } : marker
  )
  assert.deepEqual(respawnThreats({ ...tutorial, enemyMarkers }).map((threat) => threat.enemy), ['tutorial_gunner'])
})

for (const stage of STAGES) {
  test(`${stage.id}: no enemy can fire on a respawn point from its patrol`, () => {
    assert.deepEqual(respawnThreats(stage), [])
  })

  test(`${stage.id}: no stand asks for more than two shooters at once outside the locked fights`, () => {
    assert.deepEqual(crowdedStands(stage, 2), [])
  })

  test(`${stage.id}: every laser eye's lane crosses somewhere the hero stands`, () => {
    const stands = [
      ...collectStandableSurfaces(stage.id, stage.arena, stage.arena.bossRoom.x),
      ...(stage.arena.laneSwaps ?? []).flatMap((swap) =>
        swap.lanes.flatMap((lane) => swap.stations.map((x) => ({ left: x - 24, right: x + 24, top: lane.top, id: swap.id })))
      )
    ]
    for (const eye of routeThreats(stage).filter((threat) => threat.definition.attack.type === 'beam')) {
      const covered = stands.some((stand) => {
        for (let x = stand.left; x <= stand.right; x += 4) if (canFireAt(eye, x, stand.top)) return true
        return false
      })
      assert.ok(covered, `${eye.id} at ${eye.x}, ${eye.y} can hit nobody`)
    }
  })

  test(`${stage.id}: ground enemies spawn and patrol over ground, not over a pit`, () => {
    const surfaces = collectStandableSurfaces(stage.id, stage.arena, stage.arena.bossRoom.x)
    for (const threat of routeThreats(stage)) {
      if (threat.flies || threat.definition.movementType === 'turret') continue
      assert.ok(Number.isFinite(threat.y), `${threat.id} has a floor under it`)
      const marker = stage.enemyMarkers.find((entry) => entry.id === threat.id)
      if (marker?.patrolMinX === undefined) continue
      const floorTop = threat.y + 22
      const floors = surfaces.filter((surface) => surface.top === floorTop)
      for (const x of [threat.range.minX, threat.range.maxX]) {
        assert.ok(floors.some((floor) => x >= floor.left && x <= floor.right), `${threat.id} patrols to ${x} off its floor`)
      }
    }
  })
}

test('the tutorial keeps one arrival at a time: each enemy notices the hero after the one before', () => {
  const stage = CAMPAIGN_STAGES.tutorial_sentinel
  const ground = mainGroundPlatforms(stage.id, stage.arena.bossRoom.x, 252, stage.arena.floorGaps ?? [])
  assert.equal(ground.length, 1, 'the tutorial floor is whole')
  const arrivals = routeThreats(stage)
    .map((threat) => {
      const dy = Math.abs(214 - threat.y)
      return { id: threat.id, x: threat.range.minX - Math.sqrt(Math.max(0, Math.max(threat.definition.ai.sightRange, threat.definition.ai.aggroRange) ** 2 - dy ** 2)) }
    })
    .sort((a, b) => a.x - b.x)
  assert.equal(arrivals.length, 9)
  assert.ok(arrivals[0].x > stage.arena.spawn.x + 48, `the first second is safe (${arrivals[0].id} at ${arrivals[0].x})`)
  for (let index = 1; index < arrivals.length; index += 1) {
    const gap = arrivals[index].x - arrivals[index - 1].x
    assert.ok(gap >= 48, `${arrivals[index].id} arrives ${gap.toFixed(0)}px after ${arrivals[index - 1].id}`)
  }
})
