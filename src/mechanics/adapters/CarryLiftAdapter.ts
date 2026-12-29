import Phaser from 'phaser'
import type { StagePlatformDefinition } from '../../content/campaign'
import {
  carryLiftAt,
  carryLiftBox,
  ceilingAbove,
  isRidingLift,
  liftCarry,
  type CarryLiftDefinition,
  type CarryLiftPoint
} from '../carryLift'
import type { Box } from '../crumbleGroup'

export type CarryLiftDeps = {
  player: () => Phaser.Physics.Arcade.Sprite | undefined
  platforms: () =>
    | { findPlatformVisual(id: string): Phaser.GameObjects.GameObject | undefined; getSolidGroup?(): Phaser.Physics.Arcade.StaticGroup | undefined }
    | undefined
}

type Movable = Phaser.GameObjects.GameObject & { x: number; y: number }
type LiftEntry = { def: CarryLiftDefinition; at: CarryLiftPoint; visual?: Movable; riding: boolean }

/** Platforms whose `motion` has a `toY` are driven here (on the stage clock) instead of by a tween. */
export function carryLiftDefinitions(platforms: readonly StagePlatformDefinition[]): CarryLiftDefinition[] {
  return platforms.flatMap((platform) =>
    platform.motion && typeof platform.motion.toY === 'number'
      ? [{
          id: platform.id,
          x: platform.x,
          y: platform.y,
          width: platform.width,
          height: platform.height ?? 8,
          toX: platform.motion.toX,
          toY: platform.motion.toY,
          duration: platform.motion.duration,
          dwellMs: platform.motion.dwellMs
        }]
      : []
  )
}

/**
 * Phaser edge of the vertical carry lift (`carryLift.ts`). Once per frame, after the physics step, it moves
 * each lift's drawn platform and static body to where the stage clock puts it and shifts a hero standing on
 * it by the same displacement. Owned by `MotionMechanicsAdapter`.
 */
export class CarryLiftAdapter {
  private readonly entries: LiftEntry[]

  constructor(private readonly deps: CarryLiftDeps, definitions: readonly CarryLiftDefinition[]) {
    this.entries = definitions.map((def) => ({
      def,
      at: { x: def.x, y: def.y },
      visual: deps.platforms()?.findPlatformVisual(def.id) as Movable | undefined,
      riding: false
    }))
  }

  get count(): number {
    return this.entries.length
  }

  update(clockMs: number, paused: boolean): void {
    const player = this.deps.player()
    const body = player?.active ? (player.body as Phaser.Physics.Arcade.Body | null) : null
    const grounded = Boolean(body && (body.blocked.down || body.touching.down))
    for (const entry of this.entries) {
      if (!entry.visual) continue
      const next = carryLiftAt(entry.def, clockMs)
      const dx = next.x - entry.at.x
      const dy = next.y - entry.at.y
      if (dx === 0 && dy === 0) {
        entry.riding = false
        continue
      }
      const before = carryLiftBox(entry.def, entry.at)
      entry.at = next
      entry.visual.x = next.x
      entry.visual.y = next.y
      const staticBody = (entry.visual as Phaser.Types.Physics.Arcade.GameObjectWithBody).body
      if (staticBody instanceof Phaser.Physics.Arcade.StaticBody) staticBody.updateFromGameObject()
      entry.riding = false
      if (paused || !player || !body) continue
      const hero: Box = { left: body.left, right: body.right, top: body.top, bottom: body.bottom }
      if (!isRidingLift(hero, before, grounded) || body.velocity.y < 0) continue
      const carry = liftCarry(dx, dy, hero.top, ceilingAbove(hero, this.solidBoxes()))
      entry.riding = !carry.released
      player.x += carry.dx
      player.y += carry.dy
      body.position.x += carry.dx
      body.position.y += carry.dy
      body.prev.x += carry.dx
      body.prev.y += carry.dy
    }
  }

  private solidBoxes(): Box[] {
    const group = this.deps.platforms()?.getSolidGroup?.()
    if (!group) return []
    const boxes: Box[] = []
    for (const child of group.getChildren()) {
      const solid = (child as Phaser.Types.Physics.Arcade.GameObjectWithBody).body
      if (solid instanceof Phaser.Physics.Arcade.StaticBody) boxes.push({ left: solid.left, right: solid.right, top: solid.top, bottom: solid.bottom })
    }
    return boxes
  }

  getDebugState() {
    return {
      carryLifts: this.entries.map(({ def, at, riding }) => ({ id: def.id, x: Math.round(at.x * 10) / 10, top: Math.round((at.y - def.height / 2) * 10) / 10, heroOn: riding }))
    }
  }
}
