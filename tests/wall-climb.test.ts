import test from 'node:test'
import assert from 'node:assert/strict'
import { PlayerMotor } from '../src/player/PlayerMotor'
import { FEEL_FRAME_MS, PLAYER_GAMEPLAY_CONFIG } from '../src/player/config'
import type { PlayerIntent } from '../src/player/types'
import { DASH_JUMP_DISTANCE_PX, RUN_JUMP_DISTANCE_PX, RUN_JUMP_RISE_PX } from '../scripts/content/stageChecks.mjs'

/**
 * V11-01: every shaft the game asks the hero to climb by wall kicks, with the real motor and a 60 Hz Arcade-like step.
 * The tutorial shaft is required; the 48 px chimneys of the Power and Water Districts hold a heart. A quick tap must
 * climb, both by kicking from wall to wall and by holding one way (the kick has to carry the hero across).
 */
const DT = FEEL_FRAME_MS / 1000
const BODY = { width: 16, height: 22 }
const MOVE = PLAYER_GAMEPLAY_CONFIG.movement

type Style = 'alternate' | 'hold-right' | 'neutral'
type Climb = { cleared: boolean; frames: number; kicks: number; walls: Set<string> }

function createIntent(overrides: Partial<PlayerIntent>): PlayerIntent {
  return { moveAxis: 0, jumpPressed: false, jumpHeld: false, jumpReleased: false, dashPressed: false, dashHeld: false, dashReleased: false, shootPressed: false, shootHeld: false, shootReleased: false, slashPressed: false, crouchHeld: false, aim: { x: 1, y: 0 }, ...overrides }
}

/** The motor on a stand-in body standing at y 0; `step` is one Arcade step without collisions. */
function createHero(x: number, movement = MOVE) {
  const velocity = { x: 0, y: 0 }
  const blocked = { up: false, down: true, left: false, right: false }
  const body = {
    x, y: 0, ...BODY, velocity, blocked,
    touching: { up: false, down: false, left: false, right: false },
    gravity: { x: 0, y: 0 }, allowGravity: true, onFloor: () => blocked.down,
    setVelocityX: (value: number) => { velocity.x = value }, setVelocityY: (value: number) => { velocity.y = value },
    setVelocity: (vx: number, vy: number) => { velocity.x = vx; velocity.y = vy },
    setAccelerationX: () => {}, setAcceleration: () => {}, setAllowDrag: () => {}, setDragX: () => {}, setGravityY: () => {},
    setAllowGravity: (value = true) => { body.allowGravity = value }
  }
  const step = () => {
    if (body.allowGravity) velocity.y += MOVE.gravity * DT
    body.x += velocity.x * DT
    body.y += velocity.y * DT
  }
  return { motor: new PlayerMotor({ body } as never, movement, PLAYER_GAMEPLAY_CONFIG.dash), body, step }
}

/** The longest and highest held jump off flat ground, after a run-up, back down to the same height. */
export function measureJump(dash: boolean): { rise: number; distance: number } {
  const { motor, body, step } = createHero(0)
  const run = (overrides: Partial<PlayerIntent>) => { motor.update(createIntent({ moveAxis: 1, ...overrides }), FEEL_FRAME_MS, false); step() }
  for (let frame = 0; frame < 30; frame += 1) { run({}); body.y = 0; body.velocity.y = 0 }
  if (dash) { run({ dashPressed: true, dashHeld: true }); body.y = 0; body.velocity.y = 0 }
  const from = body.x
  let rise = 0
  run({ jumpPressed: true, jumpHeld: true, dashHeld: dash })
  body.blocked.down = false
  while (body.y < 0) { rise = Math.max(rise, -body.y); run({ jumpHeld: true, dashHeld: dash }) }
  return { rise, distance: body.x - from }
}

/** How far one untouched kick carries the hero off a lone wall when the screen draws at its own pace: the motor runs every
 * drawn frame, while Arcade steps at a fixed 60 Hz and leaves `blocked` as it was on frames with no step. */
export function kickReach(frameMs: (frame: number) => number, startMs: number, movement = MOVE): number {
  const { motor, body, step } = createHero(0, movement)
  const { blocked, velocity } = body
  blocked.down = false
  blocked.left = true
  body.y = -100
  let bank = startMs
  let reach = 0
  for (let frame = 0; frame < 400 && body.y < 0; frame += 1) {
    const dt = frameMs(frame)
    motor.update(createIntent({ moveAxis: frame === 0 ? 0 : -1, jumpPressed: frame === 0, jumpHeld: true }), dt, false)
    for (bank += dt; bank >= FEEL_FRAME_MS - 0.001; bank -= FEEL_FRAME_MS) {
      step()
      blocked.left = body.x <= 0
      if (blocked.left) { body.x = 0; velocity.x = 0 }
      reach = Math.max(reach, body.x)
      if (blocked.left && frame > 0 && reach > 0) return reach
    }
  }
  return reach
}

/** `gap` is the space between the wall faces, `awayFrames` how long 'hold-right' steers away after a kick; the climb is done when the feet pass `rise` px over the start. */
export function climbShaft(options: { gap: number; rise: number; press: number; style: Style; every?: number; reaction?: number; awayFrames?: number; movement?: typeof MOVE; maxFrames?: number }): Climb {
  const { gap, rise, press, style, every, reaction = 2, awayFrames = 0, movement = MOVE, maxFrames = 900 } = options
  const { motor, body, step } = createHero(gap - BODY.width, movement)
  const { velocity, blocked } = body
  const walls = new Set<string>()
  let kicks = 0
  let side: 'left' | 'right' = 'right'
  let axis: -1 | 0 | 1 = 1
  let held = 0
  let away = 0
  let wait = reaction
  for (let frame = 0; frame < maxFrames; frame += 1) {
    const onWall = blocked.left || blocked.right
    let jumpPressed = false
    if (held > 0) held -= 1
    else if (every ? frame % every === 0 : (onWall || blocked.down) && --wait <= 0) {
      jumpPressed = true
      held = press
      wait = reaction
    }
    const moveAxis = style === 'hold-right' ? (away-- > 0 ? -1 : 1) : style === 'neutral' ? 0 : axis
    if (onWall) side = blocked.left ? 'left' : 'right'
    const intent = createIntent({ moveAxis, jumpPressed, jumpHeld: held > 0 })
    const snapshot = motor.update(intent, FEEL_FRAME_MS, false)
    if (snapshot.jumpSource === 'wall' && snapshot.justJumped) {
      kicks += 1
      walls.add(side)
      away = awayFrames
      // The alternating player steers across as the kick leaves, and into the wall until then.
      if (style === 'alternate') axis = side === 'left' ? 1 : -1
    }
    step()
    blocked.left = body.x <= 0
    blocked.right = body.x >= gap - BODY.width
    if (blocked.left || blocked.right) { body.x = blocked.left ? 0 : gap - BODY.width; velocity.x = 0 }
    blocked.down = body.y >= 0
    if (blocked.down) { body.y = 0; velocity.y = 0 }
    if (body.y < -rise) return { cleared: true, frames: frame + 1, kicks, walls }
  }
  return { cleared: false, frames: maxFrames, kicks, walls }
}

test('V11-01 held jumps go exactly as far as before, and the content lint never assumes more than that', () => {
  const run = measureJump(false)
  const dash = measureJump(true)
  // Measured on the 1700/2100/1050 accels too: the reach comes from the speeds and gravity, which did not change.
  assert.deepEqual([run.rise, run.distance, dash.distance].map(Math.round), [130, 260, 379])
  assert.ok(RUN_JUMP_RISE_PX <= run.rise && RUN_JUMP_DISTANCE_PX <= run.distance && DASH_JUMP_DISTANCE_PX <= dash.distance)
})

test('V11-01 a lone wall is exactly as hard to climb as with the old air accel, however the hero steers: no gate got easier', () => {
  for (const press of [6, 10, 16, 24]) {
    for (let awayFrames = 0; awayFrames <= 24; awayFrames += 2) {
      const clears = (movement: typeof MOVE) => climbShaft({ gap: 4000, rise: 260, press, style: 'hold-right', awayFrames, reaction: 1, movement }).cleared
      assert.equal(clears(MOVE), clears({ ...MOVE, airAccel: 1050, wallKickSteerAccel: 1050 }), `${press}-frame presses, ${awayFrames} frames away`)
    }
  }
})

test('V11-01 a wall kick carries as far on a fast or uneven screen as at 60 Hz', () => {
  const steady = kickReach(() => FEEL_FRAME_MS, 0)
  assert.ok(steady > 40, `a kick leaves the wall (${steady}px)`)
  const screens: Array<[string, (frame: number) => number]> = [
    ['90 Hz', () => 1000 / 90], ['120 Hz', () => 1000 / 120], ['144 Hz', () => 1000 / 144], ['240 Hz', () => 1000 / 240],
    ['uneven', (frame) => (frame % 2 ? 8 : 25)], ['jitter', (frame) => FEEL_FRAME_MS + (frame % 3 - 1) * 2]
  ]
  for (const [name, frameMs] of screens) {
    for (let start = 0; start < 16; start += 2) {
      const reach = kickReach(frameMs, start)
      assert.ok(Math.abs(reach - steady) <= 6, `${name}, starting ${start} ms into a step: ${reach.toFixed(1)}px against ${steady.toFixed(1)}px`)
    }
  }
})

const SHAFTS = [
  { name: 'tutorial shaft', gap: 64, rise: 350 },
  { name: 'district heart chimneys', gap: 48, rise: 176 }
]

for (const shaft of SHAFTS) {
  test(`V11-01 the ${shaft.name} (${shaft.gap}px) climbs with 4, 6, 10 and 16 frame presses, wall to wall`, () => {
    for (const press of [4, 6, 10, 16]) {
      // Steering across to the next wall, and not steering at all: the kick alone has to carry the hero over.
      for (const style of ['alternate', 'neutral'] as const) {
        const climb = climbShaft({ ...shaft, press, style })
        assert.ok(climb.cleared, `${press}-frame presses climb, ${style} (${climb.kicks} kicks)`)
        assert.equal(climb.walls.size, 2, 'off both walls')
      }
    }
  })

  test(`V11-01 quick taps climb the ${shaft.name} while one direction stays held`, () => {
    for (const press of [4, 6]) {
      const climb = climbShaft({ ...shaft, press, style: 'hold-right', every: 14 })
      assert.ok(climb.cleared, `${press}-frame taps every 14 frames climb (${climb.kicks} kicks)`)
    }
  })
}
