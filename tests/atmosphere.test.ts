import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAutomationConfig } from '../src/config/automation'
import { CAMPAIGN_STAGES } from '../src/content/campaign'
import { atmosphereFor, atmosphereParts, moteAt, MOTES_MAX } from '../src/scenes/game/atmosphere'

test('every district has its own weather, from a small pool', () => {
  const kinds = Object.keys(CAMPAIGN_STAGES).filter((id) => atmosphereFor(id)).map((id) => atmosphereFor(id)!)
  assert.equal(kinds.length, 10)
  kinds.forEach((profile) => assert.ok(profile.count > 0 && profile.count <= MOTES_MAX && profile.alphaMax <= 1))
  assert.ok(new Set(kinds.map((profile) => profile.kind)).size >= 8)
})

test('a mote stays in or just outside the frame at any time and scroll, on whole pixels, and is a function of time alone', () => {
  for (const id of ['pyro_maw', 'tide_reaver', 'gale_vixen', 'glacier_ronin']) {
    const profile = atmosphereFor(id)!
    for (const [time, scrollX, scrollY] of [[0, 0, 0], [12_345, 3_000, -252], [9_000_000, 5_824, 0]]) {
      for (let index = 0; index < profile.count; index += 1) {
        const mote = moteAt(profile, index, time, scrollX, scrollY)
        assert.ok(mote.x >= -10 && mote.x <= 458 && mote.y >= -10 && mote.y <= 262, `${id} ${index}: ${mote.x},${mote.y}`)
        assert.ok(Number.isInteger(mote.x) && Number.isInteger(mote.y))
        assert.ok(mote.alpha >= profile.alphaMin - 1e-9 && mote.alpha <= profile.alphaMax + 1e-9)
        assert.deepEqual(moteAt(profile, index, time, scrollX, scrollY), mote)
      }
    }
  }
})

test('cosmetics are on in play, off under automation, back with ?fx=on; reduced motion keeps the vignette only', () => {
  assert.equal(resolveAutomationConfig({}, '').cosmetics, true)
  assert.equal(resolveAutomationConfig({}, '?fx=off').cosmetics, false)
  assert.equal(resolveAutomationConfig({}, '?automation=1').cosmetics, false)
  assert.equal(resolveAutomationConfig({ VITE_SMOKE: '1' }, '').cosmetics, false)
  assert.equal(resolveAutomationConfig({}, '?automation=1&fx=on').cosmetics, true)
  assert.deepEqual(atmosphereParts({ cosmetics: true, reducedMotion: false }), { vignette: true, motes: true })
  assert.deepEqual(atmosphereParts({ cosmetics: true, reducedMotion: true }), { vignette: true, motes: false })
  assert.deepEqual(atmosphereParts({ cosmetics: false, reducedMotion: false }), { vignette: false, motes: false })
})
