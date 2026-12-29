import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { attackIdFromName } from '../src/boss/phaseKit'
import { resolveBossAttackFrame, signatureRow } from '../src/bosses/bossAttackFrames'
import { BOSS_ROSTER } from '../src/bosses/roster'
import { isSignature } from '../src/boss/hazards/signatureSpawners'

for (const [boss, names] of Object.entries({
  sentinel_rook: ['Giga Hop', 'Guard Shot', 'Stomp Shock', 'Rook Barrage'],
  ferro_blade: ['Vector Slice', 'Mag Disc', 'Polar Snare', 'Disc Storm'],
  pyro_maw: ['Serpent Stream', 'Ignition Dash', 'Blaze Lob', 'Magma Geyser', 'Signature'],
  tide_reaver: ['Jet Levitate', 'Lance Volley', 'Riptide Crash', 'Maelstrom'],
  volt_hopper: ['Capacitor Charge', 'Rail Shot', 'Impulse Dash', 'Storm Grid'],
  basalt_titan: ['Fault Punch', 'Basalt Barrage', 'Crustquake', 'Tectonic Rift', 'Signature'],
  mire_wraith: ['Toxic Slide', 'Glob Lob', 'Toxic Bloom', 'Miasma Flood', 'Signature'],
  gale_vixen: ['Turbine Slice', 'Aero Volley', 'Cyclone Lift', 'Tempest'],
  glacier_ronin: ['Glacier Slide', 'Frost Draw', 'Shard Rain', 'Absolute Zero'],
  omega_core: ['Directive Volley', 'Lockdown Pulse', 'Core Ram', 'Override Cascade', 'Final Directive', 'Signature']
})) {
  test(`${boss} resolves every attack stage to its atlas frame`, () => {
    const atlas = JSON.parse(readFileSync(`assets/sprites/bosses/${boss}_attacks.json`, 'utf8'))
    for (const name of names) {
      const id = attackIdFromName(name)
      for (const [stage, progress, suffix] of [
        ['windup', 0.599, '000'],
        ['windup', 0.6, '001'],
        ['windup', 1, '001'],
        ['active', 0, '002'],
        ['recovery', 0, '003'],
        ['landing', 1, '003']
      ] as const) {
        const frame = `${boss}_attacks/${id}/${suffix}`
        assert.equal(resolveBossAttackFrame(boss, id, stage, progress), frame)
        assert.ok(atlas.frames[frame], frame)
      }
    }
  })
}

test('undrawn bosses, attacks and stages fall back to the base atlas', () => {
  assert.equal(resolveBossAttackFrame('pyro_maw', 'guard_shot', 'active', 0), null)
  assert.equal(resolveBossAttackFrame('ferro_blade', 'guard_shot', 'active', 0), null)
  assert.equal(resolveBossAttackFrame('sentinel_rook', 'guard_shot', 'idle', 0), null)
})

test('every authored attack of every boss has a drawn row, signatures included', () => {
  for (const boss of Object.values(BOSS_ROSTER)) {
    for (const attack of [...boss.attacks, boss.desperation?.attack]) {
      if (!attack) continue
      const id = attackIdFromName(attack.name)
      const row = isSignature(attack.spawns?.[0]) ? signatureRow(boss.id, id) : id
      assert.ok(resolveBossAttackFrame(boss.id, row, 'active', 0), `${boss.id}: ${attack.name}`)
    }
  }
})
