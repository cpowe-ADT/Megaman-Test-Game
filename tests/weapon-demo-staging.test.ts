import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_HIT_MS, heroDemoFrames, heroPoseAt, pickDemoTarget, targetDemoFrames, targetPoseAt } from '../src/ui/beats/weaponDemoStaging.ts'
import { WEAPON_DEMO_BEAT_MS } from '../src/ui/beats/weaponDemo.ts'

const gunner = ['enemy_gunner_bot/idle/000', 'enemy_gunner_bot/hurt/000', 'enemy_gunner_bot/death/001', 'enemy_gunner_bot/death/000']

test('V11-16 weapon demo: real frames are found by name, and a missing frame means the plain fallback', () => {
  assert.deepEqual(heroDemoFrames(['player_main/idle/000', 'player_main/shoot_ground/000']), { idle: 'player_main/idle/000', shoot: 'player_main/shoot_ground/000' })
  assert.equal(heroDemoFrames(['player_main/idle/000']), null)
  assert.deepEqual(targetDemoFrames('enemy_gunner_bot', gunner)?.death, ['enemy_gunner_bot/death/000', 'enemy_gunner_bot/death/001'])
  assert.equal(targetDemoFrames('enemy_gunner_bot', gunner.slice(0, 2)), null)
  const picked = pickDemoTarget([{ typeKey: 'enemy_missing' }, { typeKey: 'enemy_gunner_bot' }], (key) => (key === 'enemy_gunner_bot' ? gunner : null))
  assert.equal(picked?.atlas, 'atlas_enemy_gunner_bot')
  assert.equal(pickDemoTarget([], () => gunner), null)
})

test('V11-16 weapon demo: the hero shoots when a shot leaves and holds it while charging; the target reacts when each shot lands', () => {
  assert.equal(heroPoseAt(0), 'idle')
  assert.equal(heroPoseAt(WEAPON_DEMO_BEAT_MS.plain + 10), 'shoot')
  assert.equal(heroPoseAt(WEAPON_DEMO_BEAT_MS.plain + 600), 'idle')
  assert.equal(heroPoseAt(WEAPON_DEMO_BEAT_MS.charge + 400), 'shoot')
  assert.equal(heroPoseAt(WEAPON_DEMO_BEAT_MS.charged + 10), 'shoot')
  assert.equal(targetPoseAt(DEMO_HIT_MS.plain - 1, 3).frame, 'idle')
  assert.equal(targetPoseAt(DEMO_HIT_MS.plain + 10, 3).frame, 'hurt')
  assert.equal(targetPoseAt(DEMO_HIT_MS.plain + 400, 3).frame, 'idle')
  assert.equal(targetPoseAt(DEMO_HIT_MS.charged + 10, 3).frame, 0)
  assert.equal(targetPoseAt(DEMO_HIT_MS.charged + 5000, 3).frame, 2)
  assert.ok(targetPoseAt(DEMO_HIT_MS.charged + 5000, 3).alpha < 1)
})
