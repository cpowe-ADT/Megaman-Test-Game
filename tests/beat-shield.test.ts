import test from 'node:test'
import assert from 'node:assert/strict'
import { BEAT_SHIELD_TAIL_MS, BeatShield } from '../src/scenes/game/beatShield.ts'

test('V11-16 beat shield: idle until a beat begins, held for the whole beat, and for a tail after it ends', () => {
  const shield = new BeatShield()
  assert.equal(shield.active(0), false)
  shield.begin()
  assert.equal(shield.active(5_000_000), true, 'a beat that lasts a long time never lets a hit through')
  shield.end(10_000)
  assert.equal(shield.active(10_000), true, 'the closing frame is covered')
  assert.equal(shield.active(10_000 + BEAT_SHIELD_TAIL_MS - 1), true)
  assert.equal(shield.active(10_000 + BEAT_SHIELD_TAIL_MS), false)
})
