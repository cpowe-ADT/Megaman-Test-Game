import test from 'node:test'
import assert from 'node:assert/strict'
import type Phaser from 'phaser'
import { fadeToScene, isLeaving, shouldFadeIn } from '../src/scenes/sceneFades'

const base = { key: 'StageSelect', cosmetics: true, overAnotherScene: false, alreadyFading: false }

test('a full-screen scene fades in; loading screens, overlays, a running fade and automation do not', () => {
  assert.equal(shouldFadeIn(base), true)
  for (const key of ['Boot', 'Preload', 'SystemMenu']) assert.equal(shouldFadeIn({ ...base, key }), false)
  assert.equal(shouldFadeIn({ ...base, key: 'Options', overAnotherScene: true }), false, 'Options over a paused game must not black it out')
  assert.equal(shouldFadeIn({ ...base, key: 'Game', alreadyFading: true }), false)
  assert.equal(shouldFadeIn({ ...base, cosmetics: false }), false)
})

test('a second press during the fade starts nothing, and the next visit can leave again', () => {
  const started: string[] = []
  const heard = new Map<string, () => void>()
  const once = (event: string, run: () => void) => void heard.set(event, run)
  const scene = {
    cameras: { main: { once, fadeEffect: { start() {} } } },
    events: { once },
    scene: { isActive: () => true, start: (key: string) => void started.push(key) }
  } as unknown as Phaser.Scene
  fadeToScene(scene, 'Game')
  assert.equal(isLeaving(scene), true)
  fadeToScene(scene, 'StageSelect')
  heard.get('camerafadeoutcomplete')?.()
  assert.deepEqual(started, ['Game'])
  heard.get('shutdown')?.()
  assert.equal(isLeaving(scene), false)
})
