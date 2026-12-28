import Phaser from 'phaser'
import AudioService from '../audio'
import { EnemyAnimator } from './EnemyAnimator'
import { EnemyCatalog } from './EnemyCatalog'
import { getGeneratedEnemyDefinition } from '../content/enemies'
import { EnemyCombat } from './EnemyCombat'
import { EnemyMotor } from './EnemyMotor'
import { EnemyAI } from './EnemyAI'
import { createEnemyBrain } from './enemyBrains'
import { resolvePatrolRange } from './enemyMotion'
import { frontShieldGapSide, shieldBlocksShot } from './shieldArc'
import { DamageEvent, EnemyBrain, EnemyDefinition, EnemyPatrolBounds, EnemyRuntimeContext, EnemyState } from './types'

function firstAvailableFrame(
  texture: Phaser.Textures.Texture,
  candidates: string[]
): string | undefined {
  for (const candidate of candidates) {
    if (texture.has(candidate)) {
      return candidate
    }
  }
  return undefined
}

function resolveEnemyTexture(
  scene: Phaser.Scene,
  typeKey: string
): { textureKey: string; frame?: string } {
  const atlasKey = `atlas_${typeKey}`
  if (!scene.textures.exists(atlasKey)) {
    throw new Error(`[EnemyEntity] Missing required atlas '${atlasKey}' for '${typeKey}'`)
  }

  const atlas = scene.textures.get(atlasKey)
  const frame = firstAvailableFrame(atlas, [
    `${typeKey}/idle/000`,
    `${typeKey}/idle/00`,
    `${typeKey}/idle/0`,
    `${typeKey}/idle`
  ])
  if (!frame) {
    throw new Error(`[EnemyEntity] Missing idle frame in atlas '${atlasKey}' for '${typeKey}'`)
  }

  return { textureKey: atlasKey, frame }
}

export type EnemyEntityOptions = {
  id: string
  x: number
  y: number
  enableAI: boolean
  enableProjectiles: boolean
  definitionOverride?: EnemyDefinition
  patrolBounds?: EnemyPatrolBounds
  /** The level marker's named behaviour (12c), e.g. `'tide_shield'`, `'glacier_slide'`. */
  variant?: string
}

export class EnemyEntity {
  readonly id: string
  readonly typeKey: string
  readonly definition: EnemyDefinition
  readonly context: EnemyRuntimeContext
  readonly sprite: Phaser.Physics.Arcade.Sprite
  readonly spawnPosition: Phaser.Math.Vector2
  readonly patrolBounds?: EnemyPatrolBounds
  /** Where it wanders while unaware: the authored patrol, or its family's short beat round the placement. */
  readonly patrolRange: EnemyPatrolBounds
  readonly variant?: string

  state: EnemyState = 'idle'
  facing: 1 | -1 = 1

  readonly motor: EnemyMotor
  readonly combat: EnemyCombat
  readonly animator: EnemyAnimator
  readonly ai: EnemyAI
  /** A family's own behaviour (a mini-boss); when present it runs instead of `ai`. */
  readonly brain?: EnemyBrain

  constructor(context: EnemyRuntimeContext, typeKey: string, options: EnemyEntityOptions) {
    const definition = options.definitionOverride ?? getGeneratedEnemyDefinition(typeKey) ?? EnemyCatalog[typeKey]
    if (!definition) {
      throw new Error(`Unknown enemy type '${typeKey}'`)
    }

    this.id = options.id
    this.typeKey = typeKey
    this.definition = definition
    this.context = context
    this.spawnPosition = new Phaser.Math.Vector2(options.x, options.y)
    this.patrolBounds = options.patrolBounds
    this.patrolRange = resolvePatrolRange(definition.movementType, options.x, options.patrolBounds)
    this.variant = options.variant

    const textureInfo = resolveEnemyTexture(context.scene, typeKey)
    const sprite = context.enemyGroup.create(
      options.x,
      options.y,
      textureInfo.textureKey,
      textureInfo.frame
    ) as Phaser.Physics.Arcade.Sprite
    sprite.setActive(true).setVisible(true)
    sprite.setDataEnabled()
    sprite.data?.set('enemyFrameworkId', this.id)
    sprite.data?.set('enemyTypeKey', this.typeKey)
    sprite.data?.set('enemyState', this.state)
    sprite.data?.set('enemyAtlasKey', textureInfo.textureKey)
    sprite.data?.set('enemyUsingPlaceholder', false)
    sprite.setDepth(2)

    this.sprite = sprite
    this.motor = new EnemyMotor(sprite, definition, context)
    this.combat = new EnemyCombat(sprite, definition, context, this.motor, options.enableProjectiles)
    this.animator = new EnemyAnimator(context.scene, sprite, definition)
    this.ai = new EnemyAI(this, definition, this.motor, this.combat, options.enableAI)
    this.brain = createEnemyBrain(this, options.enableAI)
  }

  update(now: number, deltaMs: number): void {
    if (!this.sprite.active) {
      if (this.state !== 'dead') {
        this.state = 'dead'
      }
      return
    }

    if (this.brain) {
      this.brain.update(now, deltaMs)
    } else {
      this.ai.update(now, deltaMs)
    }
    this.combat.update(now, this.facing)
    this.motor.update(now, deltaMs)
    this.animator.update(this.state, this.facing, this.brain?.animationKey?.())
  }

  applyDamage(event: DamageEvent): number {
    if (this.state === 'dead') {
      return 0
    }
    if (this.brain?.isInvulnerable?.()) {
      return this.combat.currentHp
    }
    if (this.blockedByShield(event)) {
      return this.combat.currentHp
    }

    const remaining = this.combat.receiveDamage(event, this.context.now())
    if (remaining <= 0) {
      this.state = 'dead'
      this.brain?.onDefeated(this.context.now())
      return 0
    }

    if (this.brain) {
      this.brain.onHurt(this.context.now())
    } else {
      this.state = 'stunned'
    }
    this.sprite.setTintFill(0xffffff)
    this.context.scene.time.delayedCall(80, () => {
      if (this.sprite.active) {
        this.sprite.clearTint()
      }
    })

    return remaining
  }

  /**
   * A shield arc (12c): `shield_drone`'s fixed front shield, or a brain's rotating one (the Tide nest's
   * `shieldGapSide`). Only bullets carry a side and a tier worth checking; melee, contact and explosive
   * hits (and a punch-through shot, `shieldArc.ts`) are never stopped. A block rings (`shield_clang`) and
   * applies no damage, no hitstun, no knockback.
   */
  private blockedByShield(event: DamageEvent): boolean {
    if (event.type !== 'bullet') {
      return false
    }
    const gapSide = this.brain?.shieldGapSide?.() ?? (this.definition.shieldArc ? frontShieldGapSide(this.facing) : null)
    if (gapSide == null) {
      return false
    }
    // `knockback.x` carries the shot's own direction of travel (Game.ts: `facing * speed`); the side it
    // hits from is the opposite (a shot travelling right arrived at the target from the target's left).
    const side = event.knockback ? ((-Math.sign(event.knockback.x) || this.facing) as 1 | -1) : this.facing
    const blocked = shieldBlocksShot(gapSide, { side, amount: event.amount })
    if (blocked) {
      AudioService.playSfx('shield_clang', { x: this.sprite.x })
    }
    return blocked
  }

  destroy(): void {
    try {
      this.combat.destroyViews()
      this.brain?.destroy()
    } catch {
      // The brain's display objects may already be gone with the scene.
    }
    const sprite = this.sprite as Phaser.Physics.Arcade.Sprite & { body?: Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody }
    try {
      const body = sprite.body
      if (body && 'enable' in body) {
        ;(body as Phaser.Physics.Arcade.Body).enable = false
      }
      if (body && 'stop' in body && typeof (body as Phaser.Physics.Arcade.Body).stop === 'function') {
        ;(body as Phaser.Physics.Arcade.Body).stop()
      }
    } catch {
      // Sprite body may already be partially torn down during scene shutdown.
    }

    try {
      sprite.setActive(false).setVisible(false)
      sprite.destroy()
    } catch {
      // Sprite may already be destroyed by the scene lifecycle.
    }
  }
}
