import test from 'node:test'
import assert from 'node:assert/strict'
import { BEAT_SHIELD_TAIL_MS, BeatShield } from '../src/scenes/game/beatShield.ts'

test('V11-16 beat shield: idle until a beat begins, held for the whole beat, and for a tail of played time after it ends', () => {
  const shield = new BeatShield()
  assert.equal(shield.active(), false)
  shield.begin()
  shield.tick(5_000_000)
  assert.equal(shield.active(), true, 'a beat that lasts a long time never lets a hit through')
  shield.end()
  assert.equal(shield.active(), true, 'the closing frame is covered, and stays covered while no frame is played (a pause)')
  shield.tick(BEAT_SHIELD_TAIL_MS - 1)
  assert.equal(shield.active(), true)
  shield.tick(1)
  assert.equal(shield.active(), false)
})
