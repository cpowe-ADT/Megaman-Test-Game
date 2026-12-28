import assert from 'node:assert/strict'
import test from 'node:test'
import { flowDabs, flowSeed, flowStreakCount, FLOW_STYLES, MAX_FLOW_STREAKS, type FlowStyle } from '../src/mechanics/flowStreaks'

const RECT = { x: 100, y: 60, width: 240, height: 176 }
const STYLES = Object.keys(FLOW_STYLES) as FlowStyle[]

test('every dab stays inside the zone, whatever the clock', () => {
  for (const style of STYLES) {
    for (const direction of [1, -1] as const) {
      for (const clock of [0, 333, 5_000, 987_654]) {
        for (const dab of flowDabs(RECT, style, direction, clock, 7)) {
          assert.ok(dab.x >= RECT.x && dab.y >= RECT.y, `${style} ${clock}`)
          assert.ok(dab.x + dab.width <= RECT.x + RECT.width && dab.y + dab.height <= RECT.y + RECT.height, `${style} ${clock}`)
          assert.ok(dab.alpha > 0 && dab.alpha <= 1)
        }
      }
    }
  }
})

test('the same zone at the same time draws the same picture, another zone does not', () => {
  const a = flowDabs(RECT, 'wind', 1, 1234, flowSeed('gale_gust_a'))
  assert.deepEqual(a, flowDabs(RECT, 'wind', 1, 1234, flowSeed('gale_gust_a')))
  assert.notDeepEqual(a, flowDabs(RECT, 'wind', 1, 1234, flowSeed('gale_gust_b')))
})

test('streaks travel with the flow', () => {
  // One wide zone, a short step: the brightest heads all move the way the wind blows.
  const wide = { x: 0, y: 0, width: 4000, height: 40 }
  const heads = (direction: 1 | -1, clock: number) =>
    flowDabs(wide, 'wind', direction, clock, 3).filter((dab) => dab.color === FLOW_STYLES.wind.colors[2]).map((dab) => dab.x)
  for (const direction of [1, -1] as const) {
    const before = heads(direction, 1000)
    const after = heads(direction, 1016)
    assert.equal(before.length, after.length)
    const moved = after.filter((x, i) => Math.sign(x - before[i]) === direction).length
    assert.ok(moved >= before.length - 2, `${moved} of ${before.length}`)
  }
})

test('a zone never asks for more than the cap', () => {
  assert.equal(flowStreakCount({ x: 0, y: 0, width: 5000, height: 252 }, 'water'), MAX_FLOW_STREAKS)
  assert.ok(flowStreakCount({ x: 0, y: 0, width: 32, height: 32 }, 'wind') >= 4)
})
