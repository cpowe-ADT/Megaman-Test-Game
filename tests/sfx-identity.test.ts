// The second sound set (V11-13): how sounds share the speakers, and which sound each event plays.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chargeFullSfx, defeatSfx, enemyAttackSfx, heroSfxKeys, isFootstepFrame, phaseRiserRate, speakerBlipRate } from '../src/audio/combatSfx'
import { PlaceholderAudioService } from '../src/audio/PlaceholderAudioService'
import { SFX_ALIASES, SFX_ASSETS } from '../src/audio/sfxLibrary'
import { SFX_MAX_PER_KEY, SFX_MAX_TOTAL, SFX_PAN_MAX, SFX_PITCH_SPREAD, SfxVoices, panForX, variedRate } from '../src/audio/sfxVoices'
import { weaponShotSfx } from '../src/audio/shotSfx'
import { BOSS_ROSTER } from '../src/bosses/roster'
import { DIALOGUE_SPEAKER_IDS } from '../src/content/dialogue/types'
import { EnemyCatalog } from '../src/enemy/EnemyCatalog'
import { MINIBOSS_CATALOG } from '../src/enemy/minibossCatalog'
import { fakeGame } from './helpers/fakeAudio'

test('one key plays three at a time, sixteen sounds in all, and a repeat within 30 ms is dropped', () => {
  const voices = new SfxVoices()
  assert.equal(voices.admit('a', 0, 1), true)
  assert.equal(voices.admit('a', 29, 1), false, 'the same event heard twice')
  assert.equal(voices.admit('a', 30, 1), true)
  assert.equal(voices.admit('a', 60, 1), true)
  assert.equal(voices.admit('a', 90, 1), false, `more than ${SFX_MAX_PER_KEY} of one key`)
  for (let index = 3; index < SFX_MAX_TOTAL; index += 1) assert.equal(voices.admit(`k${index}`, 90, 1), true)
  assert.equal(voices.admit('one more', 90, 1), false)
  assert.equal(voices.admit('one more', 1200, 1), true, 'finished sounds free their voices')
  assert.equal(voices.active, 1)
  assert.equal(voices.admit('one more', 5, 1), true, 'a clock that restarted does not mute the new game')
})

test('pan follows the screen up to 40%, and pitch varies by at most 4%', () => {
  assert.equal(panForX(500, 500, 448), 0)
  assert.equal(panForX(500 + 224, 500, 448), SFX_PAN_MAX)
  assert.equal(panForX(-9000, 500, 448), -SFX_PAN_MAX)
  assert.ok(Math.abs(variedRate(0) - (1 - SFX_PITCH_SPREAD)) < 1e-9)
  assert.ok(Math.abs(variedRate(1, 2) - 2 * (1 + SFX_PITCH_SPREAD)) < 1e-9)
})

test('playing a sound picks a take, its measured volume and its place on screen, and an explosion pushes the music down', async () => {
  const h = fakeGame()
  try {
    const service = new PlaceholderAudioService()
    service.attachGame(h.game)
    service.unlock()
    service.applySettings({ musicVolume: 10, sfxVolume: 10 })
    for (const key of ['shot_basic', 'shot_basic_2', 'shot_basic_3', 'explosion_large']) h.cache.set(key, { duration: 0.1 })
    const scene = Object.assign(h.scene as object, { cameras: { main: { midPoint: { x: 1000 }, displayWidth: 448 } } }) as never
    service.playMusic(scene, 'stage', { stageId: 'pyro_maw' })
    await h.settle()
    const takes = new Set<string>()
    for (let index = 0; index < 60; index += 1) {
      h.context.currentTime = index
      service.playSfx('shot_basic', { x: 1224 })
      const { key, config } = h.played.at(-1)!
      takes.add(key)
      assert.equal(config.volume, SFX_ASSETS[key as 'shot_basic'].volume)
      assert.equal(config.pan, SFX_PAN_MAX)
      assert.ok(Math.abs(config.rate - 1) <= SFX_PITCH_SPREAD)
    }
    assert.equal(takes.size, 3)
    const sting = h.gains[1].gain.calls
    const before = sting.length
    service.playSfx('explosion_large')
    assert.ok(sting.length > before, 'the music did not duck')
  } finally {
    h.restore()
  }
})

test('each Warden weapon has its own sound, a fourth lower when charged; the Buster keeps its shots', () => {
  const weapons = ['FlameSerpent', 'HydroLance', 'ThunderSpike', 'QuakeKnuckle', 'MagcutDisc', 'AcidGlob', 'AeroDarts', 'FrostShatter']
  assert.equal(new Set(weapons.map((id) => weaponShotSfx(id, 0)!.key)).size, 8)
  assert.equal(weaponShotSfx('AcidGlob', 3)!.rate, 0.75)
  assert.equal(weaponShotSfx('Buster', 4), null)
})

test('every boss attack makes a sound', () => {
  for (const boss of Object.values(BOSS_ROSTER)) {
    const names = [...Object.values(boss.attacks), ...(boss.desperation ? [boss.desperation.attack] : [])].map((attack) => attack.name)
    for (const name of names) assert.ok(SFX_ALIASES[name], `${boss.id}: '${name}' is silent`)
  }
})

test('hero events bring their sounds: a hard landing, a death, a respawn, a full charge', () => {
  assert.deepEqual(heroSfxKeys([{ type: 'sfx', key: 'land' }]), ['land'])
  assert.deepEqual(heroSfxKeys([{ type: 'sfx', key: 'land' }, { type: 'vfx', key: 'fx_land_dust' }, { type: 'vfx', key: 'fx_land_squash' }]), ['land_heavy'])
  assert.deepEqual(heroSfxKeys([{ type: 'vfx', key: 'fx_death_orbs' }, { type: 'vfx', key: 'fx_shake_camera_heavy' }]), ['death_burst'])
  assert.deepEqual(heroSfxKeys([{ type: 'vfx', key: 'fx_beam_in' }]), ['beam_in'])
  assert.deepEqual(heroSfxKeys([{ type: 'sfx', key: 'dash' }, { type: 'vfx', key: 'fx_dash_afterimage' }]), ['dash'])
  assert.equal(chargeFullSfx(3, 4), 'charge_full')
  assert.equal(chargeFullSfx(4, 4), null)
  assert.deepEqual([1, 2, 3, 4, 5, 6].filter((index) => isFootstepFrame('player_run', index, 6)), [1, 4])
  assert.equal(isFootstepFrame('player_idle', 1, 6), false)
})

test('mini-bosses blow up big, ordinary robots small, and attacks sound by their kind', () => {
  for (const enemy of Object.values(EnemyCatalog)) {
    const expected = enemy.typeKey in MINIBOSS_CATALOG ? 'explosion_large' : 'explosion_small'
    assert.equal(defeatSfx(enemy.stats.hp), expected, `${enemy.typeKey} with ${enemy.stats.hp} HP`)
  }
  assert.equal(enemyAttackSfx('lobbed'), 'enemy_lob')
  assert.equal(enemyAttackSfx('burst'), 'shot_enemy')
  assert.equal(enemyAttackSfx('melee'), 'enemy_melee')
})

test('the phase riser fits the wait for the bar line, and speakers have their own pitch', () => {
  assert.equal(phaseRiserRate(0.8), 1)
  assert.equal(phaseRiserRate(0.05), 1.6)
  assert.equal(phaseRiserRate(9), 0.6)
  assert.equal(speakerBlipRate(null), 1)
  const rates = DIALOGUE_SPEAKER_IDS.map((id) => speakerBlipRate(id))
  assert.equal(new Set(rates).size, rates.length, 'two speakers share a pitch')
})
