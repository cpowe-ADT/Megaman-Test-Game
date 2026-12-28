import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS, type PadBindings } from '../src/input/ActionState.ts'
import { InputDeviceTracker } from '../src/input/inputDevice.ts'
import { hintText } from '../src/input/inputHints.ts'
import { roomLockKeyHint } from '../src/mechanics/roomLock.ts'

const verbs = ['jump', 'dash', 'wall_jump', 'charge', 'saber'] as const

test('V11-16 hints: the keyboard text is exactly what the tutorial always showed', () => {
  for (const verb of verbs) assert.equal(hintText(verb, 'keyboard', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), roomLockKeyHint(verb, DEFAULT_BINDINGS))
})

test('V11-16 hints: gamepad shows the pad button and follows a remap; touch shows the button name', () => {
  assert.equal(hintText('jump', 'gamepad', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'JUMP: A')
  assert.equal(hintText('dash', 'gamepad', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'DASH: B')
  assert.equal(hintText('charge', 'gamepad', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'HOLD X TO CHARGE')
  const remapped: PadBindings = { ...DEFAULT_PAD_BINDINGS, dash: ['RB'], shoot: ['RT'] }
  assert.equal(hintText('dash', 'gamepad', DEFAULT_BINDINGS, remapped), 'DASH: RB')
  assert.equal(hintText('charge_wall', 'gamepad', DEFAULT_BINDINGS, remapped), 'CRACKED WALL: HOLD RT, LET GO TO BLAST IT')
  assert.equal(hintText('saber', 'touch', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'TAP SABER')
  assert.equal(hintText('charge', 'touch', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'HOLD SHOT TO CHARGE')
  assert.equal(hintText('wall_jump', 'touch', DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS), 'WALL: JUMP OFF THE WALL')
})

test('V11-16 hints: every hint fits the lane (56 characters at the 8px pixel font)', () => {
  for (const device of ['keyboard', 'gamepad', 'touch'] as const) {
    for (const verb of [...verbs, 'charge_wall'] as const) assert.ok(hintText(verb, device, DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS).length <= 56)
  }
})

test('V11-16 device tracker: the last real device wins and a touch button\'s synthetic key is not the keyboard', () => {
  const tracker = new InputDeviceTracker()
  assert.equal(tracker.current, 'keyboard')
  tracker.guess('touch')
  assert.equal(tracker.current, 'touch', 'a guess stands until real input')
  tracker.note('keyboard')
  tracker.guess('touch')
  assert.equal(tracker.current, 'keyboard', 'a guess never overrides real input')
  tracker.note('gamepad')
  assert.equal(tracker.current, 'gamepad')
  tracker.touchDispatch(() => { tracker.note('keyboard') })
  assert.equal(tracker.current, 'gamepad', 'the key a touch button synthesises is ignored')
  tracker.note('touch')
  assert.equal(tracker.current, 'touch')
  tracker.note('keyboard')
  assert.equal(tracker.current, 'keyboard')
})

test('V11-16 cracked wall tip: near within range and level, not far or on another floor', async () => {
  const { isNearBreakableWall } = await import('../src/mechanics/breakableWall.ts')
  const wall = { left: 400, right: 424, top: 100, bottom: 200 }
  assert.equal(isNearBreakableWall(330, { top: 150, bottom: 190 }, wall), true)
  assert.equal(isNearBreakableWall(200, { top: 150, bottom: 190 }, wall), false)
  assert.equal(isNearBreakableWall(330, { top: 400, bottom: 440 }, wall), false)
})
