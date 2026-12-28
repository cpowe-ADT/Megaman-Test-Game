// SFX key resolution, the mechanics sound map and the generated-SFX parameter file (part 12h).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  areaAroundCentres,
  breakableWallHitSfx,
  crumblePhaseSfx,
  isAreaAudible,
  railPhaseSfx,
  risingLiquidPhaseSfx,
  roomLockPhaseSfx,
  ventPhaseSfx,
  windPhaseSfx
} from '../src/audio/mechanicsSfx'
import { SFX_ASSETS, isSfxAssetKey, resolveSfxKey, sfxAliasRate } from '../src/audio/sfxLibrary'

test('a known key plays itself, an alias its mapping, and an unknown key throws only when strict', () => {
  assert.equal(resolveSfxKey('wall_break', true), 'wall_break')
  assert.equal(resolveSfxKey('Stomp Shock', true), 'miniboss_shockwave')
  assert.equal(resolveSfxKey('Giga Hop', true), 'tell_slam')
  assert.equal(sfxAliasRate('Giga Hop'), 1.06)
  assert.equal(sfxAliasRate('Stomp Shock'), 1)
  assert.throws(() => resolveSfxKey('wal_break', true), /unknown SFX key 'wal_break'/)
  assert.equal(resolveSfxKey('wal_break', false), null)
  // The old substring guesses are gone: a near miss is an error in development, not a random sound.
  assert.throws(() => resolveSfxKey('enemy_big_hit', true))
})

test('mechanic state changes map to their sounds', () => {
  assert.equal(ventPhaseSfx('idle', 'arming'), 'vent_arm')
  assert.equal(ventPhaseSfx('arming', 'firing'), 'vent_fire')
  assert.equal(ventPhaseSfx('firing', 'idle'), null)
  assert.equal(ventPhaseSfx('firing', 'firing'), null)
  assert.equal(railPhaseSfx('arming', 'arcing'), 'rail_arc')
  assert.equal(railPhaseSfx('arcing', 'arcing'), null)
  assert.equal(windPhaseSfx('building', 'blowing'), 'wind_gust')
  assert.equal(windPhaseSfx('blowing', 'calm'), null)
  assert.equal(crumblePhaseSfx('solid', 'shaking'), 'crumble_shake')
  assert.equal(crumblePhaseSfx('shaking', 'fallen'), 'crumble_fall')
  assert.equal(crumblePhaseSfx('fallen', 'solid'), null)
  assert.equal(risingLiquidPhaseSfx('dormant', 'rising'), 'slag_rise')
  assert.equal(risingLiquidPhaseSfx('rising', 'full'), null)
  assert.equal(roomLockPhaseSfx('dormant', 'locked'), 'gate_close')
  assert.equal(roomLockPhaseSfx('locked', 'open'), 'gate_open')
  assert.equal(roomLockPhaseSfx('locked', 'locked'), null)
  assert.equal(breakableWallHitSfx(false), 'wall_crack')
  assert.equal(breakableWallHitSfx(true), 'wall_break')
})

test('off-screen mechanics are silent', () => {
  const view = { x: 100, y: 0, width: 448, height: 252 }
  const rail = areaAroundCentres([{ x: 700, y: 200, width: 56, height: 26 }])!
  assert.equal(isAreaAudible(rail, view), false)
  assert.equal(isAreaAudible({ ...rail, left: 560 }, view), true)
  assert.equal(isAreaAudible({ left: 40, right: 70, top: 10, bottom: 20 }, view), true, 'within the margin')
  assert.equal(areaAroundCentres([]), null)
})

test('every generated SFX has its seeded parameter set, and every parameter set a key', () => {
  const params = JSON.parse(readFileSync('assets/audio/sfx/generated/sfx-params.json', 'utf8')) as { sounds: Record<string, { file: string; seed: number }> }
  for (const [name, entry] of Object.entries(params.sounds)) {
    assert.ok(isSfxAssetKey(name), `sfx-params '${name}' is not an SFX key`)
    assert.equal(SFX_ASSETS[name as keyof typeof SFX_ASSETS].path, entry.file, `${name} renders to a different file than the library loads`)
    assert.ok(Number.isInteger(entry.seed), `${name} has no seed`)
  }
  for (const entry of Object.values(SFX_ASSETS)) {
    if (entry.path.includes('/generated/')) assert.ok(params.sounds[entry.key], `${entry.key} is generated but has no parameter set`)
  }
})
