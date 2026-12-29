import test from 'node:test'
import assert from 'node:assert/strict'
import { tileSignaturePiece, type SignatureTile } from '../src/scenes/game/SignatureArt'
import type { HazardPiece } from '../src/boss/hazards/hazardSpawners'

const FLOOR = 236
const piece = (width: number, height: number): HazardPiece => ({
  x: 200, y: FLOOR, anchor: 'bottom', visible: true, frame: 0, alpha: 1, scale: 1, flipX: false,
  body: { width, height }, size: { width, height }
})

/** The rectangle of the art that really shows. */
function shown(tile: SignatureTile, art: { width: number; height: number }) {
  const crop = tile.crop ?? { x: 0, y: 0, width: art.width, height: art.height }
  const sx = tile.width / art.width
  const sy = tile.height / art.height
  const left = tile.x - tile.width / 2 + crop.x * sx
  const top = tile.y - tile.height + crop.y * sy
  return { left, top, right: left + crop.width * sx, bottom: top + crop.height * sy }
}

for (const [fill, art] of [
  ['row', { width: 32, height: 18 }],
  ['jet', { width: 42, height: 64 }],
  ['stack', { width: 40, height: 50 }]
] as const) {
  test(`${fill} art fills its hit box from edge to edge and never past it`, () => {
    for (const [w, h] of [[300, 160], [37, 90], [224, 20], [12, 5]]) {
      const boxes = tileSignaturePiece(piece(w, h), art, fill).map((tile) => shown(tile, art))
      const label = `${fill} ${w}x${h}`
      assert.ok(Math.abs(Math.min(...boxes.map((b) => b.left)) - (200 - w / 2)) < 1e-6, `${label} left`)
      assert.ok(Math.abs(Math.max(...boxes.map((b) => b.right)) - (200 + w / 2)) < 1e-6, `${label} right`)
      assert.ok(Math.abs(Math.min(...boxes.map((b) => b.top)) - (FLOOR - h)) < 1e-6, `${label} top`)
      assert.ok(Math.abs(Math.max(...boxes.map((b) => b.bottom)) - FLOOR) < 1e-6, `${label} floor`)
    }
  })
}

test('a single object keeps its proportions', () => {
  const [tile] = tileSignaturePiece(piece(36, 34), { width: 26, height: 12 }, 'fit')
  assert.ok(Math.abs(tile.width / tile.height - 26 / 12) < 1e-6)
  assert.ok(tile.width <= 36 && tile.height <= 34)
})
