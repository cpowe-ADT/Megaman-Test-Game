import test from 'node:test'
import assert from 'node:assert/strict'
import { GAME_HEIGHT, GAME_WIDTH, resolveGameZoom } from '../src/config/renderPolicy'

/** Common desktop windows, then phones and a tablet in landscape. */
const WINDOWS = [
  [1280, 720], [1366, 768], [1440, 900], [1512, 860], [1536, 864], [1920, 1080], [1920, 969], [2560, 1440], [3440, 1440], [3840, 2160],
  [667, 375], [740, 360], [844, 390], [932, 430], [1180, 820]
]

test('the game fills the window on its limiting axis at common desktop and phone sizes, and never spills over', () => {
  for (const [width, height] of WINDOWS) {
    const zoom = resolveGameZoom(width, height, 'smooth')
    const fill = Math.max((GAME_WIDTH * zoom) / width, (GAME_HEIGHT * zoom) / height)
    assert.ok(fill >= 0.95 && fill <= 1.0001, `${width}x${height}: fills ${(fill * 100).toFixed(1)}%`)
  }
  assert.equal(resolveGameZoom(GAME_WIDTH, GAME_HEIGHT), 1)
  assert.equal(resolveGameZoom(224, 126), 0.5)
  assert.equal(resolveGameZoom(0, 0), 1)
})

test('the integer option keeps whole-number zoom and its letterbox', () => {
  for (const [width, height] of WINDOWS) assert.ok(Number.isInteger(resolveGameZoom(width, height, 'integer')))
  assert.equal(resolveGameZoom(1920, 1080, 'integer'), 4)
  assert.equal(resolveGameZoom(1280, 720, 'integer'), 2)
})
