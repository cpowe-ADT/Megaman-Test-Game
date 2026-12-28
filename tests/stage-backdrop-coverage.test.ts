import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGN_STAGES } from '../src/content/campaign.ts'
import {
  backdropCoverageTop,
  backdropHorizonY,
  backdropLayerSpans,
  blendOpaqueColor,
  cameraScrollRange,
  skyBands,
  stageVerticalTop,
  STOREY_FADE_IN_PX,
  tintColor,
  upperStoreyAlpha
} from '../src/stage/stageGeometry.ts'
import { initialCameraFollowState, snapScrollToGamePixel, stepCameraFollow } from '../src/scenes/game/cameraFollow.ts'
import { verticalSegmentRoom } from '../src/mechanics/roomLock.ts'
import { GAME_HEIGHT, GAME_WIDTH } from '../src/config/renderPolicy.ts'

// 13b.2 (EVAL-P13-003): "graphics disappear at the top of the stage" was a gap between a parallax layer's
// copies. For every campaign stage, the farthest (opaque) layer must cover every row from the skyline up to
// the highest the camera can scroll, and every nearer layer must stand on each storey's floor.
test('every stage backdrop covers the camera\'s full vertical bounds, storey by storey', () => {
  for (const [stageId, stage] of Object.entries(CAMPAIGN_STAGES)) {
    const top = stageVerticalTop(stage.arena, GAME_HEIGHT)
    const layers = stage.arena.background?.layers ?? []
    const horizonY = backdropHorizonY(layers)
    const period = GAME_HEIGHT - horizonY
    const far = backdropLayerSpans(horizonY, top, GAME_HEIGHT, horizonY)
    for (let row = Math.min(top, horizonY); row < GAME_HEIGHT; row += 1) {
      assert.equal(far.filter((span) => row >= span.y && row < span.y + span.height).length, 1, `${stageId}: row ${row} has exactly one copy of the far layer`)
    }
    if (top < 0) assert.equal(backdropCoverageTop(far), top, `${stageId}: the far layer reaches the camera's highest row`)
    for (const layer of layers) {
      for (const span of backdropLayerSpans(layer.y, top, GAME_HEIGHT, horizonY)) {
        assert.equal(span.y + span.height, GAME_HEIGHT - span.storey * period, `${stageId} layer '${layer.key}': storey ${span.storey} stands on its floor`)
        assert.equal(span.y - span.tileY, layer.y - span.storey * period, `${stageId} layer '${layer.key}': storey ${span.storey} keeps the art's phase`)
      }
    }
  }
})

// V11-10: with the HUD band gone, the rows over the skyline are on screen at rest.
test('at rest the rows over the skyline are sky in the art\'s own colour, never the feet of the next storey', () => {
  const sky = 0x0d192e
  const bands = skyBands(60, sky)
  assert.deepEqual(bands.map((band) => band.y), [0, 12, 24, 36, 48])
  assert.equal(bands.reduce((sum, band) => sum + band.height, 0), 60)
  assert.equal(bands[bands.length - 1].color, sky, 'the lowest band meets the art without a line')
  assert.ok(bands[0].color < sky, 'and the frame\'s top is darker')
  assert.deepEqual(skyBands(0, sky), [])
  assert.equal(upperStoreyAlpha(0), 0)
  assert.equal(upperStoreyAlpha(-STOREY_FADE_IN_PX / 2), 0.5)
  assert.equal(upperStoreyAlpha(-252), 1)
  assert.equal(tintColor(0xff8040, 0xffffff), 0xff8040)
  assert.equal(tintColor(0xff8040, 0x808080), 0x804020)
})

test('the tutorial wall-kick shaft is wired into stageVerticalTop', () => {
  const top = stageVerticalTop(CAMPAIGN_STAGES.tutorial_sentinel.arena, GAME_HEIGHT)
  assert.equal(top, -252, 'the tutorial shaft is a 2-screen verticalSegments room, so the world top is -252')
})

// EVAL-P13-003 fix: a pre-blended opaque fill renders the same bytes on every renderer (40-hd-render).
test('blendOpaqueColor composites like a live alpha fill, opaquely', () => {
  assert.equal(blendOpaqueColor(0x000000, 0xffffff, 0), 0x000000, 'alpha 0 is pure base')
  assert.equal(blendOpaqueColor(0x000000, 0xffffff, 1), 0xffffff, 'alpha 1 is pure overlay')
  assert.equal(blendOpaqueColor(0x102030, 0x4a8cff, 0.1), 0x162b45, '10% overlay rounds per channel')
})

// Final fixes (2026-10-01), "the screen disappears when jumping": the reachable camera range must show only
// backdrop the stage drew. (The strip under the HUD that caused it left with the HUD band, V11-10.)
test('the camera follow never leaves the covered range through a jump, a dash-jump arc or a full climb', () => {
  const FRAME_MS = 1000 / 60
  for (const [stageId, stage] of Object.entries(CAMPAIGN_STAGES)) {
    const top = stageVerticalTop(stage.arena, GAME_HEIGHT)
    const range = cameraScrollRange(top)
    const rooms = [
      ...(stage.arena.verticalSegments ?? []).map((segment) => verticalSegmentRoom(segment, GAME_HEIGHT)),
      ...(stage.arena.roomLocks ?? []).map((lock) => lock.room)
    ].filter((room) => room.height > GAME_HEIGHT)
    for (const room of rooms) {
      // RoomLockAdapter.syncBounds: the camera holds the room at its full height.
      const bounds = { x: room.x, y: room.y, width: room.width, height: room.height }
      // Hero paths in the room, game px: a plain jump (floor to about 100 up and down), then a climb to the
      // raised ceiling (room top + 8 for the body) and back, the extremes of any dash-jump or wall kick.
      const floorY = GAME_HEIGHT - 38
      const paths = [
        (t: number) => floorY - 100 * Math.sin(Math.PI * Math.min(1, t / 40)),
        (t: number) => floorY - (floorY - (room.y + 8)) * Math.sin(Math.PI * Math.min(1, t / 240))
      ]
      for (const heroY of paths) {
        let state = initialCameraFollowState(room.x + room.width / 2, floorY, 1, room.x, 0, bounds)
        for (let frame = 0; frame <= 260; frame += 1) {
          state = stepCameraFollow(state, { heroX: room.x + room.width / 2, heroY: heroY(frame), facing: 1, dtMs: FRAME_MS, viewWidth: GAME_WIDTH, viewHeight: GAME_HEIGHT, bounds })
          const scrollY = snapScrollToGamePixel(state.scrollY, bounds.y, bounds.height, GAME_HEIGHT)
          assert.ok(scrollY >= range.min && scrollY <= range.max, `${stageId} room at ${room.x}: scroll ${scrollY} outside the covered range [${range.min}, ${range.max}] at frame ${frame}`)
        }
      }
    }
  }
})
