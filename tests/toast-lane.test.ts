import test from 'node:test'
import assert from 'node:assert/strict'
import { ToastLane } from '../src/ui/ToastLane.ts'
import { LANE_MAX_WIDTH, LANE_MAX_WIDTH_TOUCH, PILL_MAX_WIDTH, toastBox, toastMotion, toastWrapWidth, TOAST_IN_MS, TOAST_OUT_MS } from '../src/ui/toastLayout.ts'
import { getHudLayout } from '../src/ui/hudLayout.ts'
import { touchButtonsFor } from '../src/input/touch/touchButtonSets.ts'

/** A chainable stand-in for the scene's display factory: every call returns the stub, sizes read 0. */
function fakeScene(): any {
  const stub: any = new Proxy(function () {}, {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'y' ? 240 : ['x', 'width', 'height'].includes(String(key)) ? 0 : stub),
    apply: () => stub
  })
  return stub
}

const toast = (text: string) => ({ kind: 'toast' as const, text, durationMs: 900 })
const radio = (text: string) => ({ kind: 'radio' as const, speaker: 'Iona', text, durationMs: 4500 })
const hint = (text: string) => ({ kind: 'hint' as const, text, durationMs: 2400 })

function play(lane: ToastLane, steps: number): string[] {
  const shown: string[] = []
  for (let step = 0; step < steps; step += 1) {
    const text = lane.getDebugState().text
    if (text && shown[shown.length - 1] !== text) shown.push(text)
    lane.update(100)
  }
  return shown
}

test('toast lane supersede: a playing coach item ends now and the new coach plays next, ahead of queued radio', () => {
  const lane = new ToastLane(fakeScene())
  lane.supersede('coach', [hint('JUMP: SPACE'), radio('Step one.')])
  lane.enqueue(toast('Checkpoint 2'))
  lane.enqueue(radio('Iona line'))
  assert.equal(lane.getDebugState().text, 'JUMP: SPACE')
  lane.supersede('coach', [hint('DASH: Z'), radio('Step two.')])
  assert.equal(lane.getDebugState().text, 'DASH: Z', 'the stale coach item ends at once')
  assert.deepEqual(play(lane, 200), ['DASH: Z', 'Step two.', 'Checkpoint 2', 'Iona line'], 'stale coach dropped, nothing else lost')
})

test('toast lane supersede: never drops or interrupts a non-coach item', () => {
  const lane = new ToastLane(fakeScene())
  lane.enqueue(radio('Iona line'))
  lane.supersede('coach', [hint('DASH: Z')])
  lane.enqueue(toast('Checkpoint 3'))
  lane.supersede('coach', [hint('SABER: C'), radio('Step five.')])
  assert.equal(lane.getDebugState().text, 'Iona line', 'a playing radio line finishes')
  assert.deepEqual(play(lane, 200), ['Iona line', 'SABER: C', 'Step five.', 'Checkpoint 3'])
})

test('toast lane: an item tall enough to reach the floor row is refused (5.8 review: the guard used the frame bottom)', () => {
  // A stand-in whose text measures 120px tall: 40 + 10 + 10 + 120 = 180, past the floor line at 160 but inside the frame.
  const tall: any = new Proxy(function () {}, {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'height' ? 120 : key === 'y' ? 100 : ['x', 'width'].includes(String(key)) ? 0 : tall),
    apply: () => tall
  })
  const lane = new ToastLane(tall)
  assert.throws(() => lane.enqueue(radio('A radio line long enough to wrap past the floor row')), /too long for the playfield/)
})

test('a short toast is a pill centred between the name plates; a long, spoken or hint item hangs under them, boxed to its text', () => {
  const pill = toastBox({ kind: 'toast', textWidth: 60, textHeight: 9, speakerWidth: 0 })
  assert.deepEqual([pill.pill, pill.width, pill.x, pill.y], [true, 76, 186, 9])
  assert.ok(pill.width <= PILL_MAX_WIDTH)
  for (const item of [
    { kind: 'toast' as const, textWidth: 200, textHeight: 9, speakerWidth: 0 },
    { kind: 'hint' as const, textWidth: 60, textHeight: 9, speakerWidth: 0 },
    { kind: 'radio' as const, textWidth: 60, textHeight: 9, speakerWidth: 90 }
  ]) {
    const box = toastBox(item)
    assert.equal(box.pill, false)
    assert.equal(box.y, 40)
    assert.equal(box.width, Math.max(item.textWidth, item.speakerWidth) + 16, 'as wide as its longest line')
    assert.ok(box.bodyY + item.textHeight <= box.y + box.height)
  }
})

test('the widest lane clears the HUD rails, and with touch controls the L and R buttons', () => {
  const hud = getHudLayout(448, 24)
  const left = (448 - LANE_MAX_WIDTH) / 2
  assert.ok(left > hud.energy.frame.x + hud.energy.frame.width && left + LANE_MAX_WIDTH < hud.boss.frame.x)
  const touchLeft = (448 - LANE_MAX_WIDTH_TOUCH) / 2
  const shoulder = (id: string) => touchButtonsFor('play').find((button) => button.id === id)!
  assert.ok(touchLeft >= shoulder('shoulderL').x + shoulder('shoulderL').width / 2 - 2)
  assert.ok(touchLeft + LANE_MAX_WIDTH_TOUCH <= shoulder('shoulderR').x - shoulder('shoulderR').width / 2)
  assert.ok(toastWrapWidth(true) < toastWrapWidth(false))
})

test('a toast slides in, rests and slides out in whole pixels', () => {
  assert.deepEqual(toastMotion(0, 900), { alpha: 0, offsetY: -8 })
  assert.deepEqual(toastMotion(TOAST_IN_MS, 500), { alpha: 1, offsetY: 0 })
  assert.deepEqual(toastMotion(800, 0), { alpha: 0, offsetY: -8 })
  const leaving = toastMotion(800, TOAST_OUT_MS / 2)
  assert.ok(leaving.alpha > 0 && leaving.alpha < 1 && Number.isInteger(leaving.offsetY))
})

test('toast lane: held under a dialogue panel it is out of sight, and it comes back where it was', () => {
  const seen: boolean[] = []
  const scene: any = new Proxy(function () {}, {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => 0 : ['x', 'y', 'width', 'height'].includes(String(key)) ? 0 : key === 'setVisible' ? (value: boolean) => { seen.push(value); return scene } : scene),
    apply: () => scene
  })
  const lane = new ToastLane(scene)
  lane.enqueue(radio('Iona line'))
  lane.update(500)
  assert.equal(seen.at(-1), true)
  lane.hold()
  assert.equal(seen.at(-1), false)
  assert.equal(lane.getDebugState().text, 'Iona line', 'the line is kept')
  lane.update(16)
  assert.equal(seen.at(-1), true)
})
