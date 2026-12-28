import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldFadeIn } from '../src/scenes/sceneFades'

const base = { key: 'StageSelect', cosmetics: true, overAnotherScene: false, alreadyFading: false }

test('a full-screen scene fades in; loading screens, overlays, a running fade and automation do not', () => {
  assert.equal(shouldFadeIn(base), true)
  for (const key of ['Boot', 'Preload', 'SystemMenu']) assert.equal(shouldFadeIn({ ...base, key }), false)
  assert.equal(shouldFadeIn({ ...base, key: 'Options', overAnotherScene: true }), false, 'Options over a paused game must not black it out')
  assert.equal(shouldFadeIn({ ...base, key: 'Game', alreadyFading: true }), false)
  assert.equal(shouldFadeIn({ ...base, cosmetics: false }), false)
})
