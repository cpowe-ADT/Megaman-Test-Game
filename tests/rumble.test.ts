import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveRumble, RumblePlayer, type RumbleEvent } from '../src/input/rumble'
import { CONTACT_HIT_FEEL, SHAKES } from '../src/player/hitFeel'

/** V11-04: the pure event mapping and the player's rules (device, permission, no stacking, missing actuators). */

const total = (event: RumbleEvent) => {
  const effect = resolveRumble(event)
  return effect ? effect.strong + effect.weak : 0
}

test('V11-04 rumble grows with the event: saber hit < hurt < heavy hurt < boss death; a pellet is not felt', () => {
  assert.equal(resolveRumble({ type: 'hitstop', frames: CONTACT_HIT_FEEL.pellet.hitstopFrames }), null)
  const order: RumbleEvent[] = [
    { type: 'hitstop', frames: CONTACT_HIT_FEEL.charge.hitstopFrames },
    { type: 'hitstop', frames: CONTACT_HIT_FEEL.sword_finisher.hitstopFrames },
    { type: 'hurt', heavy: false },
    { type: 'hurt', heavy: true },
    { type: 'boss_death' }
  ]
  order.slice(1).forEach((event, index) => assert.ok(total(event) > total(order[index]), JSON.stringify(event)))
  assert.ok(total({ type: 'shake', ...SHAKES.light }) < total({ type: 'shake', ...SHAKES.heavy }))
})

test('V11-04 every effect stays inside the motor range and under a second', () => {
  const events: RumbleEvent[] = [
    { type: 'hitstop', frames: 99 }, { type: 'shake', intensity: 5, duration: 9000 }, { type: 'hurt', heavy: true }, { type: 'boss_death' }
  ]
  for (const event of events.slice(1)) {
    const effect = resolveRumble(event)!
    assert.ok(effect.strong >= 0 && effect.strong <= 1 && effect.weak >= 0 && effect.weak <= 1)
    assert.ok(effect.durationMs >= 40 && effect.durationMs <= 1000)
  }
  assert.ok(resolveRumble(events[0])!.strong <= 1 && resolveRumble(events[0])!.weak <= 1)
  assert.equal(resolveRumble({ type: 'shake', intensity: 0, duration: 100 }), null)
})

function rig(options: { allowed?: boolean; actuator?: boolean } = {}) {
  const played: Array<{ duration: number; strongMagnitude: number }> = []
  const clock = { now: 0 }
  const pad = {
    connected: true,
    vibrationActuator: options.actuator === false ? null : { playEffect: (_type: string, params: { duration: number; strongMagnitude: number }) => { played.push(params) } }
  }
  const player = new RumblePlayer({ allowed: () => options.allowed ?? true, pads: () => [null, pad, { connected: true }], now: () => clock.now })
  return { played, clock, player }
}

test('V11-04 only the pad in use rumbles, and never when it is not allowed (automation, Screen Shake off)', () => {
  const keyboard = rig()
  keyboard.player.play({ type: 'boss_death' })
  assert.equal(keyboard.played.length, 0, 'the keyboard is the device until a pad is pressed')
  keyboard.player.noteDevice('pad')
  keyboard.player.play({ type: 'boss_death' })
  assert.equal(keyboard.played.length, 1)

  const off = rig({ allowed: false })
  off.player.noteDevice('pad')
  off.player.play({ type: 'boss_death' })
  assert.equal(off.played.length, 0)
})

test('V11-04 a weaker effect never cuts a stronger one short; a pad without an actuator is a no-op', () => {
  const { played, clock, player } = rig()
  player.noteDevice('pad')
  player.play({ type: 'hurt', heavy: true })
  player.play({ type: 'hitstop', frames: 4 })
  assert.equal(played.length, 1)
  clock.now = 261
  player.play({ type: 'hitstop', frames: 4 })
  assert.equal(played.length, 2)

  const none = rig({ actuator: false })
  none.player.noteDevice('pad')
  assert.doesNotThrow(() => none.player.play({ type: 'boss_death' }))
})
