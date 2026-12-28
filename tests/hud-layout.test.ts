import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BOSS_CELLS, ENERGY_CELLS, getHudLayout, HEALTH_CELLS_MAX, healthCellCount, healthTone, HUD_FADED_ALPHA, litCells, nextHudAlpha,
  railCellOrigin, RailTrail, rectsOverlap, TRAIL_DRAIN_MS_PER_CELL, TRAIL_HOLD_MS, type HudRail, type HudRect
} from '../src/ui/hudLayout'
import { HUD_LABELS_BOTTOM } from '../src/config/gameplayLayout'

const VIEW: HudRect = { x: 0, y: 0, width: 448, height: 252 }
/** The hero stands with the feet on y 236 and is drawn from about y 190. */
const HERO_ON_FLOOR_TOP = 190

const inside = (inner: HudRect, outer: HudRect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height

test('one health cell is one hit point: 8 HP ends at y 57, 24 HP at y 121', () => {
  assert.equal(healthCellCount(8), 8)
  assert.equal(healthCellCount(24), 24)
  assert.equal(healthCellCount(40), HEALTH_CELLS_MAX)
  const bottom = (maxHp: number) => { const { frame } = getHudLayout(448, maxHp).health; return frame.y + frame.height }
  assert.equal(bottom(8), 57)
  assert.equal(bottom(24), 121)
})

test('every cell sits inside its rail frame and no two cells touch', () => {
  const layout = getHudLayout(448, 24)
  const rails: Array<[HudRail, number]> = [[layout.health, 24], [layout.energy, ENERGY_CELLS], [layout.boss, BOSS_CELLS]]
  for (const [rail, cells] of rails) {
    assert.equal(rail.cells, cells)
    const at = Array.from({ length: cells }, (_, index) => ({ ...railCellOrigin(rail, index), ...rail.cell }))
    at.forEach((cell) => assert.ok(inside(cell, { x: rail.frame.x + 1, y: rail.frame.y + 1, width: rail.frame.width - 2, height: rail.frame.height - 2 })))
    at.slice(1).forEach((cell, index) => assert.ok(cell.y + cell.height < at[index].y, 'cells stack upward with a gap'))
  }
})

test('the HUD keeps to the frame\'s edges, over a hero on the floor, and its parts never overlap', () => {
  const layout = getHudLayout(448, 24)
  const parts = [layout.emblem, layout.weaponIcon, layout.health.frame, layout.energy.frame, layout.bossPortrait, layout.boss.frame]
  parts.forEach((part, index) => {
    assert.ok(inside(part, VIEW))
    assert.ok(part.y + part.height < HERO_ON_FLOOR_TOP, 'clear of the floor row')
    assert.ok(part.x + part.width <= 36 || part.x >= 448 - 36, 'within 36 px of an edge')
    parts.slice(index + 1).forEach((other) => assert.ok(!rectsOverlap(part, other)))
  })
  // Two 8 px status lines and the gap between them.
  assert.ok(layout.statusLabel.y + 18 <= HUD_LABELS_BOTTOM + 1, 'the name rows end above the toast lane')
})

test('lit cells round up, so the last sliver still shows; the health colour turns at half and a quarter', () => {
  assert.deepEqual([0, 1, 3, 24].map((hp) => litCells(hp, 24, 24)), [0, 1, 3, 24])
  assert.equal(litCells(0.2, 100, 28), 1)
  assert.equal(litCells(28, 28, ENERGY_CELLS), 14)
  assert.equal(litCells(27, 28, ENERGY_CELLS), 14)
  assert.equal(litCells(26, 28, ENERGY_CELLS), 13)
  assert.equal(litCells(5, 0, 8), 0)
  assert.deepEqual([8, 5, 4, 3, 2, 0].map((hp) => healthTone(hp, 8)), ['good', 'good', 'warn', 'warn', 'danger', 'danger'])
})

test('a hit leaves its cells white, holds, then drains them one at a time; a heal catches up at once', () => {
  const trail = new RailTrail()
  assert.equal(trail.tick(16, 8), 8)
  assert.equal(trail.tick(16, 5), 8, 'the lost cells stay')
  assert.equal(trail.tick(TRAIL_HOLD_MS, 5), 8)
  assert.equal(trail.tick(TRAIL_DRAIN_MS_PER_CELL, 5), 7)
  assert.equal(trail.tick(TRAIL_DRAIN_MS_PER_CELL * 10, 5), 5, 'never under the lit cells')
  assert.equal(trail.tick(16, 8), 8)
})

test('a group fades while the hero is behind it and comes back after', () => {
  assert.ok(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 5, height: 5 }, 2))
  assert.ok(!rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 5, height: 5 }))
  let alpha = 1
  for (let frame = 0; frame < 12; frame += 1) alpha = nextHudAlpha(alpha, true, 16)
  assert.equal(alpha, HUD_FADED_ALPHA)
  for (let frame = 0; frame < 12; frame += 1) alpha = nextHudAlpha(alpha, false, 16)
  assert.equal(alpha, 1)
})
