import test from 'node:test'
import assert from 'node:assert/strict'
import { IDENTITY } from '../src/content/identity'
import { gameOverReadMs, stoppedByLabel } from '../src/scenes/game/gameOverLogic'
import { titleCancel, titlePlayTime, titleRows } from '../src/ui/title/titleMenu'

const input = { started: true, wardensCleared: 3, wardenTerm: 'WARDENS', playTimeMs: 3_900_000 }

test('Title: one list, with CONTINUE first only once a campaign has started', () => {
  assert.deepEqual(titleRows('menu', { ...input, started: false }).map((row) => row.label), ['NEW GAME', 'OPTIONS', 'CONTROLS'])
  const rows = titleRows('menu', input)
  assert.deepEqual(rows.map((row) => row.label), ['CONTINUE', 'NEW GAME', 'OPTIONS', 'CONTROLS'])
  assert.equal(rows[0].detail, 'WARDENS 3/8  1H 05M')
  assert.equal(titlePlayTime(-5), '0H 00M')
})

test('Title: cancel never drops a mission, it asks, and KEEP IT is the answer under the cursor', () => {
  assert.equal(titleCancel('menu', true), 'abandon')
  assert.equal(titleCancel('menu', false), 'menu')
  assert.equal(titleCancel('abandon', true), 'menu')
  assert.deepEqual(titleRows('abandon', input).map((row) => row.id), ['keep_run', 'abandon_run'])
})

test('Game Over: the countdown waits for the line, and starts at once without one', () => {
  assert.equal(gameOverReadMs(null), 0)
  assert.ok(gameOverReadMs('Get up.') >= 1000)
  assert.ok(gameOverReadMs('x'.repeat(80)) > gameOverReadMs('x'.repeat(20)))
})

test('Game Over: STOPPED BY names a warden or a fall, and stays quiet about ids with no public name', () => {
  assert.equal(stoppedByLabel(null), null)
  assert.equal(stoppedByLabel({ cause: 'pit', killedBy: 'stage_kill_plane' }), 'STOPPED BY A FALL')
  const [id, name] = Object.entries(IDENTITY.WARDEN_NAMES)[0]
  assert.equal(stoppedByLabel({ cause: 'damage', killedBy: id }), `STOPPED BY ${name.toUpperCase()}`)
  assert.equal(stoppedByLabel({ cause: 'damage', killedBy: `${id}:slam` }), `STOPPED BY ${name.toUpperCase()}`)
  assert.equal(stoppedByLabel({ cause: 'damage', killedBy: 'pyro_gunner_3' }), null)
  assert.equal(stoppedByLabel({ cause: 'damage', killedBy: 'toString' }), null)
})
