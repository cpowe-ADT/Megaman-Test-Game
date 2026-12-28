import test from 'node:test'
import assert from 'node:assert/strict'
import { carryLiftAt, carryLiftProgress, ceilingAbove, isRidingLift, liftCarry, type CarryLiftDefinition } from '../src/mechanics/carryLift.ts'

const lift: CarryLiftDefinition = { id: 'l', x: 100, y: 200, width: 48, height: 8, toY: 100, duration: 2000, dwellMs: 500 }


test('rests at both ends, then travels the full distance', () => {
    assert.deepEqual(carryLiftAt(lift, 0), { x: 100, y: 200 })
    assert.equal(carryLiftAt(lift, 400).y, 200)
    assert.ok(Math.abs((carryLiftAt(lift, 2500).y) - (100)) < 10 ** -6)
    assert.ok(Math.abs((carryLiftAt(lift, 3000).y) - (100)) < 10 ** -6)
    assert.ok(Math.abs((carryLiftAt(lift, 5000).y) - (200)) < 10 ** -6)
    assert.ok(Math.abs((carryLiftAt(lift, 1500).y) - (150)) < 10 ** -6)
  })
test('moves both axes together', () => {
    const both = { ...lift, toX: 180 }
    const mid = carryLiftAt(both, 1500)
    assert.ok(Math.abs((mid.x) - (140)) < 10 ** -6)
    assert.ok(Math.abs((mid.y) - (150)) < 10 ** -6)
  })
test('depends on the clock alone: summed steps at 30, 60 and 120 Hz end at the same place', () => {
    for (const hz of [30, 60, 120]) {
      const step = 1000 / hz
      let y = carryLiftAt(lift, 0).y
      let total = 0
      for (let t = step; t <= 9000 + 1e-6; t += step) {
        const next = carryLiftAt(lift, t).y
        total += next - y
        y = next
      }
      assert.ok(Math.abs(y - carryLiftAt(lift, 9000).y) < 1e-4)
      assert.ok(Math.abs(total - (y - 200)) < 1e-6)
    }
  })
test('keeps the per-frame step small enough to ride at 30 Hz', () => {
    let worst = 0
    for (let t = 0; t < 8000; t += 1000 / 30) worst = Math.max(worst, Math.abs(carryLiftAt(lift, t + 1000 / 30).y - carryLiftAt(lift, t).y))
    assert.ok(worst < 5)
    assert.ok(carryLiftProgress(lift, -100) >= 0)
  })
})

  const platform = { left: 76, right: 124, top: 196, bottom: 204 }
test('a grounded hero with feet on the top rides; one in the air or beside it does not', () => {
    assert.equal(isRidingLift({ left: 90, right: 110, top: 170, bottom: 196 }, platform, true), true)
    assert.equal(isRidingLift({ left: 90, right: 110, top: 150, bottom: 176 }, platform, true), false)
    assert.equal(isRidingLift({ left: 90, right: 110, top: 170, bottom: 196 }, platform, false), false)
    assert.equal(isRidingLift({ left: 130, right: 150, top: 170, bottom: 196 }, platform, true), false)
  })
test('finds the nearest ceiling over the hero only', () => {
    const hero = { left: 90, right: 110, top: 100, bottom: 126 }
    const solids = [
      { left: 0, right: 448, top: 0, bottom: 40 },
      { left: 80, right: 120, top: 60, bottom: 90 },
      { left: 200, right: 260, top: 60, bottom: 98 }
    ]
    assert.equal(ceilingAbove(hero, solids), 90)
    assert.equal(ceilingAbove(hero, []), null)
  })
test('never carries the hero into a ceiling', () => {
    assert.deepEqual(liftCarry(0, -3, 100, 90), { dx: 0, dy: -3, released: false })
    assert.deepEqual(liftCarry(0, -3, 92, 90), { dx: 0, dy: -2, released: true })
    assert.deepEqual(liftCarry(0, -3, 90, 90), { dx: 0, dy: 0, released: true })
    assert.deepEqual(liftCarry(1, 4, 92, 90), { dx: 1, dy: 4, released: false })
    assert.equal(liftCarry(0, -3, 100, null).released, false)
  })

test('every carry lift in the campaign has a clear column: no solid across its path or the hero standing on it', async () => {
  const { getCampaignStage, CAMPAIGN_STAGES } = await import('../src/content/campaign.ts')
  const HERO_HEIGHT = 34
  let lifts = 0
  for (const stage of Object.values(CAMPAIGN_STAGES)) {
    const arena = getCampaignStage(stage.id).arena
    const solids = arena.midPlatforms.filter((p) => p.type === 'solid' || p.type === 'wall')
    for (const lift of arena.midPlatforms.filter((p) => typeof p.motion?.toY === 'number')) {
      lifts += 1
      const toX = lift.motion?.toX ?? lift.x
      const left = Math.min(lift.x, toX) - lift.width / 2
      const right = Math.max(lift.x, toX) + lift.width / 2
      const topA = lift.y - (lift.height ?? 8) / 2
      const topB = (lift.motion!.toY as number) - (lift.height ?? 8) / 2
      const bandTop = Math.min(topA, topB) - HERO_HEIGHT
      const bandBottom = Math.max(topA, topB) + (lift.height ?? 8)
      for (const solid of solids) {
        const h = solid.height ?? 8
        const across = solid.x + solid.width / 2 > left && solid.x - solid.width / 2 < right
        const inBand = solid.y + h / 2 > bandTop && solid.y - h / 2 < bandBottom
        assert.ok(!(across && inBand), `${stage.id}: ${solid.id} stands in the path of ${lift.id}`)
      }
    }
  }
  assert.ok(lifts >= 1, 'the campaign uses a carry lift')
})
