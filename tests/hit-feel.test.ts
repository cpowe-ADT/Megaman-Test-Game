import test from 'node:test'
import assert from 'node:assert/strict'
import { CONTACT_HIT_FEEL, SHAKES, shotContactKind, swordContactKind } from '../src/player/hitFeel'

/** V11-01: what each contact does to the screen. */

test('V11-01 saber hits shake lightly; only combo hit 3 shakes at medium', () => {
  for (const hit of [{ grounded: true, move: 'combo1' }, { grounded: true, move: 'combo2' }, { grounded: false, move: 'air_spin' }]) {
    assert.deepEqual(CONTACT_HIT_FEEL[swordContactKind(hit)].shake, SHAKES.light, hit.move)
  }
  assert.equal(swordContactKind({ grounded: true, move: 'combo3' }), 'sword_finisher')
  assert.deepEqual(CONTACT_HIT_FEEL.sword_finisher.shake, SHAKES.medium)
})

test('V11-01 a pellet and a light charge never freeze the game; charge levels 3 and 4 do for 3 frames', () => {
  assert.deepEqual(
    [undefined, 0, 1, 2, 3, 4].map((level) => CONTACT_HIT_FEEL[shotContactKind(level)].hitstopFrames),
    [0, 0, 0, 0, 3, 3]
  )
})
