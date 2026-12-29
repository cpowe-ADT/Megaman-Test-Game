/**
 * The real EnemyAI, EnemyMotor and AttackTimer, off screen: `phaser` is swapped for the few maths helpers
 * they use, and a flat box stands in for the Arcade body (gravity, solid and one-way floors, solid sides,
 * belts that carry whatever stands on them).
 */
import { register } from 'node:module'
import type { CampaignStageDefinition } from '../../src/content/campaign.ts'
import { EnemyCatalog } from '../../src/enemy/EnemyCatalog.ts'
import { AttackTimer } from '../../src/enemy/attackTimer.ts'
import { resolvePatrolRange } from '../../src/enemy/enemyMotion.ts'
import type { SolidRect } from '../../src/enemy/floorProbe.ts'
import type { EnemyPatrolBounds, EnemyState } from '../../src/enemy/types.ts'
import { conveyorBox, conveyorSpeed, type ConveyorDefinition } from '../../src/mechanics/conveyor.ts'
import { stageMechanicPlatforms } from '../../src/mechanics/stageMechanics.ts'
import { mainGroundPlatforms } from '../../src/stage/stageGeometry.ts'

const PHASER_STUB = `
class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y } copy(v) { this.x = v.x; this.y = v.y; return this } }
export default { Math: { Vector2, Linear: (a, b, t) => a + (b - a) * t, Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), Distance: { Between: (a, b, c, d) => Math.hypot(a - c, b - d) } } }
`
const stubUrl = `data:text/javascript,${encodeURIComponent(PHASER_STUB)}`
register(`data:text/javascript,${encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'phaser' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : next(name, context)`
)}`)
const { EnemyMotor } = await import('../../src/enemy/EnemyMotor.ts')
const { EnemyAI } = await import('../../src/enemy/EnemyAI.ts')

export interface BenchWorld { solids: SolidRect[]; oneWays?: SolidRect[]; belts?: ConveyorDefinition[] }
export interface BenchPlacement { typeKey: string; x: number; floorTop: number; patrolBounds?: EnemyPatrolBounds; hz?: number }

/** A hero nobody can see. */
export const HERO_AWAY = -1e6

export function placeEnemy(world: BenchWorld, { typeKey, x, floorTop, patrolBounds, hz = 60 }: BenchPlacement) {
  const definition = EnemyCatalog[typeKey]
  const { width, height } = definition.collider
  const asStatic = (rect: SolidRect) => ({
    body: { x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, enable: true }
  })
  const statics = world.solids.map(asStatic)
  const ledges = (world.oneWays ?? []).map(asStatic)
  const halfWidth = width / 2
  const belts = (world.belts ?? []).map((belt) => ({ ...conveyorBox(belt), speed: conveyorSpeed(belt) }))
  const body = {
    halfWidth, height, bottom: floorTop, center: { x }, offset: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, gravity: { y: 0 },
    allowGravity: true, blocked: { down: true, left: false, right: false },
    setSize() {}, setOffset() {}, setCollideWorldBounds() {}, setAllowGravity() {},
    setGravityY(value: number) { this.gravity.y = value },
    setVelocity(vx: number, vy: number) { this.velocity.x = vx; this.velocity.y = vy },
    setVelocityX(vx: number) { this.velocity.x = vx },
    onFloor() { return this.blocked.down }
  }
  const sprite = { x, y: floorTop - 22, width, height, body, data: { set() {} } }
  const player = { x: HERO_AWAY, y: floorTop - 22 }
  const context = {
    player,
    worldPlatforms: { getChildren: () => statics },
    oneWayPlatforms: { getChildren: () => ledges },
    belts: world.belts,
    scene: {
      physics: { world: { gravity: { y: 800 } } },
      cameras: { main: { worldView: { left: -1e7, right: 1e7, top: -1e7, bottom: 1e7 } } }
    }
  }
  const motor = new EnemyMotor(sprite as never, definition, context as never)
  const entity = {
    state: 'idle' as EnemyState, facing: 1, context, sprite, spawnPosition: { x, y: floorTop - 51 }, patrolBounds,
    patrolRange: resolvePatrolRange(definition.movementType, x, patrolBounds)
  }
  const timer = new AttackTimer(definition.attack)
  const bench = { attacks: 0 }
  const combat = {
    isStunned: false,
    canAttack: (now: number) => timer.canAttack(now),
    beginAttack: (now: number) => { bench.attacks += 1; timer.begin(now) },
    getAttackPhase: (now: number) => timer.phase(now),
    hasClearShot: () => true
  }
  const ai = new EnemyAI(entity as never, definition, motor, combat as never, true)
  const frameMs = 1000 / hz
  const seconds = frameMs / 1000
  let now = 0
  const step = () => {
    now += frameMs
    ai.update(now, frameMs)
    if (timer.running && timer.phase(now) === 'none') timer.finish()
    motor.update(now, frameMs)
    body.velocity.y += (body.gravity.y + 800) * seconds
    const before = body.bottom
    const wasDown = body.blocked.down
    let nextX = body.center.x + body.velocity.x * seconds
    if (wasDown) {
      const belt = belts.find((b) => Math.abs(b.top - before) <= 2 && nextX + halfWidth > b.left && nextX - halfWidth < b.right)
      if (belt) nextX += belt.speed * seconds
    }
    body.blocked.left = body.blocked.right = false
    for (const { body: b } of statics) {
      if (!b.enable || nextX + halfWidth <= b.x || nextX - halfWidth >= b.x + b.width || before <= b.y + 1 || before - height >= b.y + b.height) continue
      const fromLeft = nextX < b.x + b.width / 2
      nextX = fromLeft ? b.x - halfWidth : b.x + b.width + halfWidth
      body.blocked[fromLeft ? 'right' : 'left'] = true
    }
    let bottom = before + body.velocity.y * seconds
    let landing: number | null = null
    if (body.velocity.y >= 0) {
      for (const group of [statics, ledges]) {
        for (const { body: b } of group) {
          if (b.enable && nextX + halfWidth > b.x && nextX - halfWidth < b.x + b.width && b.y >= before - 0.01 && b.y <= bottom && (landing === null || b.y < landing)) landing = b.y
        }
      }
    }
    body.blocked.down = landing !== null
    if (landing !== null) { bottom = landing; body.velocity.y = 0 }
    body.bottom = bottom
    body.center.x = nextX
    sprite.x = nextX
    sprite.y = bottom - 22
  }
  return {
    bench, definition, entity, motor, body, player, statics,
    get x() { return body.center.x },
    run: (ms: number, each?: (elapsedMs: number) => void) => {
      const frames = Math.round(ms / frameMs)
      for (let i = 0; i < frames; i += 1) { step(); each?.(i * frameMs) }
    }
  }
}

const rectOf = ({ x, y, width, height = 8 }: { x: number; y: number; width: number; height?: number }): SolidRect => ({
  left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2
})

/** The stage's floors, ledges and belts near `x`, as `StageBuilder` lays them out. */
export function stageWorld(stage: CampaignStageDefinition, nearX: number, reach = 700): BenchWorld {
  const { arena } = stage
  const near = (rect: SolidRect) => rect.right > nearX - reach && rect.left < nearX + reach
  const platforms = [...arena.midPlatforms, ...stageMechanicPlatforms(arena)]
  const kind = (platform: { type?: string }) => platform.type ?? 'oneWay'
  return {
    solids: [
      ...mainGroundPlatforms(stage.id, 1e4, 252, arena.floorGaps ?? []),
      ...platforms.filter((platform) => kind(platform) === 'solid' || kind(platform) === 'wall')
    ].map(rectOf).filter(near),
    oneWays: platforms.filter((platform) => kind(platform) === 'oneWay' && !(platform as { motion?: unknown }).motion).map(rectOf).filter(near),
    belts: arena.conveyors ?? []
  }
}

/** The floor a placement drops onto: the highest top under its marker. */
export function floorUnder(world: BenchWorld, x: number, markerY: number): number {
  return Math.min(...[...world.solids, ...(world.oneWays ?? [])].filter((rect) => x >= rect.left && x <= rect.right && rect.top >= markerY).map((rect) => rect.top))
}
