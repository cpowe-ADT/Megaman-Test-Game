import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { attackIdFromName } from '../src/boss/phaseKit'
import { resolveBossAttackFrame } from '../src/bosses/bossAttackFrames'

for (const [boss, names] of Object.entries({
  sentinel_rook: ['Giga Hop', 'Guard Shot', 'Stomp Shock', 'Rook Barrage'],
  ferro_blade: ['Vector Slice', 'Mag Disc', 'Polar Snare', 'Disc Storm']
})) {
  test(`${boss} resolves every attack stage to its atlas frame`, () => {
    const atlas = JSON.parse(readFileSync(`assets/sprites/bosses/${boss}_attacks.json`, 'utf8'))
    for (const name of names) {
      const id = attackIdFromName(name)
      for (const [stage, progress, suffix] of [
        ['windup', 0.599, '000'],
        ['windup', 0.6, '001'],
        ['windup', 1, '001'],
        ['active', 0, '002'],
        ['recovery', 0, '003'],
        ['landing', 1, '003']
      ] as const) {
        const frame = `${boss}_attacks/${id}/${suffix}`
        assert.equal(resolveBossAttackFrame(boss, id, stage, progress), frame)
        assert.ok(atlas.frames[frame], frame)
      }
    }
  })
}

test('undrawn bosses, attacks and stages fall back to the base atlas', () => {
  assert.equal(resolveBossAttackFrame('pyro_maw', 'guard_shot', 'active', 0), null)
  assert.equal(resolveBossAttackFrame('ferro_blade', 'guard_shot', 'active', 0), null)
  assert.equal(resolveBossAttackFrame('sentinel_rook', 'guard_shot', 'idle', 0), null)
})
