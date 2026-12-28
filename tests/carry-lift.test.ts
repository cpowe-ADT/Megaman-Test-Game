import { describe, expect, it } from 'vitest'
import { carryLiftAt, carryLiftProgress, ceilingAbove, isRidingLift, liftCarry, type CarryLiftDefinition } from '../src/mechanics/carryLift'

const lift: CarryLiftDefinition = { id: 'l', x: 100, y: 200, width: 48, height: 8, toY: 100, duration: 2000, dwellMs: 500 }

describe('carry lift motion', () => {
  it('rests at both ends, then travels the full distance', () => {
    expect(carryLiftAt(lift, 0)).toEqual({ x: 100, y: 200 })
    expect(carryLiftAt(lift, 400).y).toBe(200)
    expect(carryLiftAt(lift, 2500).y).toBeCloseTo(100, 6)
    expect(carryLiftAt(lift, 3000).y).toBeCloseTo(100, 6)
    expect(carryLiftAt(lift, 5000).y).toBeCloseTo(200, 6)
    expect(carryLiftAt(lift, 1500).y).toBeCloseTo(150, 6)
  })
  it('moves both axes together', () => {
    const both = { ...lift, toX: 180 }
    const mid = carryLiftAt(both, 1500)
    expect(mid.x).toBeCloseTo(140, 6)
    expect(mid.y).toBeCloseTo(150, 6)
  })
  it('depends on the clock alone: summed steps at 30, 60 and 120 Hz end at the same place', () => {
    for (const hz of [30, 60, 120]) {
      const step = 1000 / hz
      let y = carryLiftAt(lift, 0).y
      let total = 0
      for (let t = step; t <= 9000 + 1e-6; t += step) {
        const next = carryLiftAt(lift, t).y
        total += next - y
        y = next
      }
      expect(y).toBeCloseTo(carryLiftAt(lift, 9000).y, 4)
      expect(Math.abs(total - (y - 200))).toBeLessThan(1e-6)
    }
  })
  it('keeps the per-frame step small enough to ride at 30 Hz', () => {
    let worst = 0
    for (let t = 0; t < 8000; t += 1000 / 30) worst = Math.max(worst, Math.abs(carryLiftAt(lift, t + 1000 / 30).y - carryLiftAt(lift, t).y))
    expect(worst).toBeLessThan(5)
    expect(carryLiftProgress(lift, -100)).toBeGreaterThanOrEqual(0)
  })
})

describe('riding and ceilings', () => {
  const platform = { left: 76, right: 124, top: 196, bottom: 204 }
  it('a grounded hero with feet on the top rides; one in the air or beside it does not', () => {
    expect(isRidingLift({ left: 90, right: 110, top: 170, bottom: 196 }, platform, true)).toBe(true)
    expect(isRidingLift({ left: 90, right: 110, top: 150, bottom: 176 }, platform, true)).toBe(false)
    expect(isRidingLift({ left: 90, right: 110, top: 170, bottom: 196 }, platform, false)).toBe(false)
    expect(isRidingLift({ left: 130, right: 150, top: 170, bottom: 196 }, platform, true)).toBe(false)
  })
  it('finds the nearest ceiling over the hero only', () => {
    const hero = { left: 90, right: 110, top: 100, bottom: 126 }
    const solids = [
      { left: 0, right: 448, top: 0, bottom: 40 },
      { left: 80, right: 120, top: 60, bottom: 90 },
      { left: 200, right: 260, top: 60, bottom: 98 }
    ]
    expect(ceilingAbove(hero, solids)).toBe(90)
    expect(ceilingAbove(hero, [])).toBeNull()
  })
  it('never carries the hero into a ceiling', () => {
    expect(liftCarry(0, -3, 100, 90)).toEqual({ dx: 0, dy: -3, released: false })
    expect(liftCarry(0, -3, 92, 90)).toEqual({ dx: 0, dy: -2, released: true })
    expect(liftCarry(0, -3, 90, 90)).toEqual({ dx: 0, dy: -0, released: true })
    expect(liftCarry(1, 4, 92, 90)).toEqual({ dx: 1, dy: 4, released: false })
    expect(liftCarry(0, -3, 100, null).released).toBe(false)
  })
})
