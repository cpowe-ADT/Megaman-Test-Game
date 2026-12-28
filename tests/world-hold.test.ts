import test from 'node:test'
import assert from 'node:assert/strict'
import { holdWorld } from '../src/scenes/game/worldHold.ts'

test('the pause menu holds physics, timers and tweens together, and lets all three go', () => {
  const calls: string[] = []
  const scene = { physics: { world: { pause: () => calls.push('pause'), resume: () => calls.push('resume') } }, time: { paused: false }, tweens: { paused: false } }
  holdWorld(scene, true)
  assert.deepEqual([calls, scene.time.paused, scene.tweens.paused], [['pause'], true, true])
  holdWorld(scene, false)
  assert.deepEqual([calls, scene.time.paused, scene.tweens.paused], [['pause', 'resume'], false, false])
})

test('a mission that shuts down while paused lets its clock go although its world is gone', () => {
  const scene = { physics: { world: null }, time: { paused: true }, tweens: null }
  holdWorld(scene, false)
  assert.equal(scene.time.paused, false)
})
