import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import type { SolidRect } from '../src/enemy/floorProbe.ts'
import type { EnemyPatrolBounds, EnemyState } from '../src/enemy/types.ts'
import { EnemyCatalog } from '../src/enemy/EnemyCatalog.ts'
import { resolvePatrolRange } from '../src/enemy/enemyMotion.ts'

// The real EnemyMotor and EnemyAI, off screen: `phaser` is swapped for the few maths helpers they use, and
// a flat box stands in for the Arcade body (gravity, floors under its feet, solid sides).
const PHASER_STUB = `
class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y } copy(v) { this.x = v.x; this.y = v.y; return this } }
export default { Math: { Vector2, Linear: (a, b, t) => a + (b - a) * t, Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), Distance: { Between: (a, b, c, d) => Math.hypot(a - c, b - d) } } }
`
const stubUrl = `data:text/javascript,${encodeURIComponent(PHASER_STUB)}`
register(`data:text/javascript,${encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'phaser' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : next(name, context)`
)}`)
const { EnemyMotor } = await import('../src/enemy/EnemyMotor.ts')
const { EnemyAI } = await import('../src/enemy/EnemyAI.ts')

const FRAME = 1000 / 60
const FLOOR = 236

function placeEnemy(typeKey: string, solids: SolidRect[], x: number, floorTop: number, patrolBounds?: EnemyPatrolBounds) {
  const definition = EnemyCatalog[typeKey]
  const { width, height } = definition.collider
  const statics = solids.map((rect) => ({
    body: { x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, enable: true }
  }))
  const body = {
    halfWidth: width / 2, height, bottom: floorTop, center: { x }, offset: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, gravity: { y: 0 },
    allowGravity: true, blocked: { down: true, left: false, right: false },
    setSize() {}, setOffset() {}, setCollideWorldBounds() {}, setAllowGravity() {},
    setGravityY(value: number) { this.gravity.y = value },
    setVelocity(vx: number, vy: number) { this.velocity.x = vx; this.velocity.y = vy },
    setVelocityX(vx: number) { this.velocity.x = vx },
    onFloor() { return this.blocked.down }
  }
  const sprite = { x, y: floorTop - 22, width, height, body, data: { set() {} } }
  const player = { x: 0, y: FLOOR - 22 }
  const view = { left: -1e5, right: 1e5, top: -1e5, bottom: 1e5 }
  const context = {
    player, worldPlatforms: { getChildren: () => statics },
    scene: { physics: { world: { gravity: { y: 800 } } }, cameras: { main: { worldView: view } } }
  }
  const motor = new EnemyMotor(sprite as never, definition, context as never)
  const entity = {
    state: 'idle' as EnemyState, facing: 1, context, sprite, spawnPosition: { x, y: floorTop - 51 }, patrolBounds,
    patrolRange: resolvePatrolRange(definition.movementType, x, patrolBounds)
  }
  const combat = {
    isStunned: false, canAttack: () => false, beginAttack() {}, getAttackPhase: () => 'none', hasClearShot: () => true
  }
  const ai = new EnemyAI(entity as never, definition, motor, combat as never, true)
  let now = 0
  const live = () => statics.filter((s) => s.body.enable).map(({ body: b }) => ({ left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height }))
  const step = () => {
    now += FRAME
    ai.update(now, FRAME)
    motor.update(now, FRAME)
    const seconds = FRAME / 1000
    body.velocity.y += (body.gravity.y + 800) * seconds
    const before = body.bottom
    let nextX = body.center.x + body.velocity.x * seconds
    const side = live().find((r) => nextX + body.halfWidth > r.left && nextX - body.halfWidth < r.right && before > r.top + 1 && before - height < r.bottom)
    if (side) nextX = body.velocity.x > 0 ? side.left - body.halfWidth : side.right + body.halfWidth
    body.blocked.left = Boolean(side) && body.velocity.x < 0
    body.blocked.right = Boolean(side) && body.velocity.x > 0
    body.center.x = nextX
    let bottom = before + body.velocity.y * seconds
    const floor = live().filter((r) => nextX + body.halfWidth > r.left && nextX - body.halfWidth < r.right && r.top >= before - 0.01 && r.top <= bottom)
      .sort((a, b) => a.top - b.top)[0]
    body.blocked.down = Boolean(floor) && body.velocity.y >= 0
    if (body.blocked.down) { bottom = floor.top; body.velocity.y = 0 }
    body.bottom = bottom
    sprite.x = nextX
    sprite.y = bottom - 22
  }
  return { entity, motor, body, player, statics, run: (frames: number, each?: () => void) => { for (let i = 0; i < frames; i += 1) { step(); each?.() } } }
}

const GROUND: SolidRect = { left: 704, right: 1472, top: FLOOR, bottom: 252 }
const CRATE: SolidRect = { left: 880, right: 976, top: 196, bottom: FLOOR }

test('a gunner on a crate that notices the hero stays on the crate (tide_teach_gunner)', () => {
  for (const heroX of [1138, 730]) {
    const gunner = placeEnemy('enemy_gunner_bot', [GROUND, CRATE], 940, 196, { minX: 916, maxX: 950 })
    gunner.player.x = heroX
    const states = new Set<string>()
    gunner.run(600, () => { states.add(gunner.entity.state) })
    assert.ok(states.has('chase'), `it noticed a hero at ${heroX}`)
    assert.equal(gunner.body.bottom, 196, `still on the crate with the hero at ${heroX} (x ${gunner.body.center.x})`)
  }
})

test('a walker beside a pit does not chase the hero into it', () => {
  const near: SolidRect = { left: 576, right: 760, top: FLOOR, bottom: 252 }
  const far: SolidRect = { left: 860, right: 1440, top: FLOOR, bottom: 252 }
  const slicer = placeEnemy('enemy_slicer_bot', [near, far], 720, FLOOR, { minX: 690, maxX: 740 })
  slicer.player.x = 870
  slicer.run(600)
  assert.equal(slicer.body.bottom, FLOOR, 'still on its own side')
  assert.ok(slicer.body.center.x < 760)
})

test('a chase keeps near the beat: a shooter a little past it, a close fighter further', () => {
  const open: SolidRect = { left: 0, right: 3000, top: FLOOR, bottom: 252 }
  const reach = (key: string) => {
    const enemy = placeEnemy(key, [open], 1000, FLOOR, { minX: 980, maxX: 1020 })
    let farthest = 1000
    enemy.run(900, () => { enemy.player.x = enemy.body.center.x + 160; farthest = Math.max(farthest, enemy.body.center.x) })
    return farthest - 1020
  }
  const gunner = reach('enemy_gunner_bot')
  assert.ok(gunner > 20 && gunner <= 30, `gunner ${gunner}`)
  const slicer = reach('enemy_slicer_bot')
  assert.ok(slicer > 80 && slicer <= 102, `slicer ${slicer}`)
})

test('a hopper turns back at a wall inside its beat instead of hopping at it for ever', () => {
  const floor: SolidRect = { left: 0, right: 1000, top: FLOOR, bottom: 252 }
  const wall: SolidRect = { left: 520, right: 536, top: 100, bottom: FLOOR }
  const hopper = placeEnemy('enemy_shock_hopper', [floor, wall], 500, FLOOR, { minX: 420, maxX: 600 })
  hopper.player.x = 5000
  let leftmost = 500
  hopper.run(1200, () => { leftmost = Math.min(leftmost, hopper.body.center.x) })
  assert.ok(leftmost < 460, `it came back across its beat (leftmost ${leftmost.toFixed(0)})`)
})

test('a hop reads the floor as it is now: ground that broke since the last hop is a pit', () => {
  const floor: SolidRect = { left: 0, right: 500, top: FLOOR, bottom: 252 }
  const breaks: SolidRect = { left: 500, right: 1000, top: FLOOR, bottom: 252 }
  const hopper = placeEnemy('enemy_shock_hopper', [floor, breaks], 480, FLOOR, { minX: 440, maxX: 600 })
  assert.equal(hopper.motor.hop(1, -220, { minX: 440, maxX: 600 }), true)
  hopper.statics[1].body.enable = false
  assert.equal(hopper.motor.hop(1, -220, { minX: 440, maxX: 600 }), true, 'room up to the new edge')
  assert.ok(480 + hopper.body.velocity.x * 0.275 + 6 <= 500.5, `lands before the break (${hopper.body.velocity.x})`)
})
