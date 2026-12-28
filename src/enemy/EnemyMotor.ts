import Phaser from 'phaser'
import { GAME_WIDTH } from '../config/renderPolicy'
import { WORLD_GRAVITY_Y } from '../player/config'
import { easeShare, planHopVelocityX } from './enemyMotion'
import { isWalkBlocked, type SolidRect } from './floorProbe'
import { readSolidRects } from './minibossAdapter'
import { EnemyDefinition, EnemyPatrolBounds, EnemyRuntimeContext } from './types'

export class EnemyMotor {
  private readonly sprite: Phaser.Physics.Arcade.Sprite
  private readonly definition: EnemyDefinition
  private readonly context: EnemyRuntimeContext
  private knockbackUntil = 0
  private knockback = new Phaser.Math.Vector2(0, 0)
  private currentIntentX = 0
  private currentIntentY = 0
  private solids: SolidRect[] | null = null
  /** The speed the current hop took off with, kept until it lands; `null` on the ground or once knocked. */
  private hopVelocityX: number | null = null

  constructor(sprite: Phaser.Physics.Arcade.Sprite, definition: EnemyDefinition, context: EnemyRuntimeContext) {
    this.sprite = sprite
    this.definition = definition
    this.context = context

    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    if (!body) {
      return
    }
    body.setSize(definition.collider.width, definition.collider.height)
    this.syncColliderToFrame(body)

    const usesGravity = definition.movementType !== 'flyer' && definition.movementType !== 'drone' && definition.movementType !== 'turret'
    body.allowGravity = usesGravity
    body.setGravityY(usesGravity ? WORLD_GRAVITY_Y * definition.stats.gravityScale : 0)
    body.setCollideWorldBounds(true)
  }

  setIntent(vx: number, vy: number): void {
    this.currentIntentX = vx
    this.currentIntentY = vy
  }

  applyKnockback(vector: Phaser.Math.Vector2, durationMs: number, now: number): void {
    this.hopVelocityX = null
    this.knockback.copy(vector)
    this.knockbackUntil = Math.max(this.knockbackUntil, now + durationMs)
  }

  /** Hops toward `direction` as far as the ground and `range` allow; false when only a hop on the spot fits. */
  hop(direction: 1 | -1, impulseY: number, range: EnemyPatrolBounds): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    if (!body) {
      return false
    }
    const gravityY = body.gravity.y + this.context.scene.physics.world.gravity.y
    this.hopVelocityX = planHopVelocityX({
      solids: this.readLiveSolids(),
      x: body.center.x,
      halfWidth: body.halfWidth,
      floorTop: body.bottom,
      direction,
      speed: Math.max(this.definition.stats.speed, 60),
      airMs: gravityY > 0 ? (2000 * Math.abs(impulseY)) / gravityY : 0,
      rise: gravityY > 0 ? (impulseY * impulseY) / (2 * gravityY) : 0,
      range
    })
    body.setVelocity(this.hopVelocityX, impulseY)
    return this.hopVelocityX !== 0
  }

  update(now: number, deltaMs: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    if (!body) {
      return
    }
    this.syncColliderToFrame(body)

    if (now < this.knockbackUntil) {
      const share = easeShare(0.35, deltaMs)
      body.setVelocity(
        Phaser.Math.Linear(body.velocity.x, this.knockback.x, share),
        Phaser.Math.Linear(body.velocity.y, this.knockback.y, share)
      )
      return
    }

    const movementType = this.definition.movementType
    if (movementType === 'turret') {
      body.setVelocity(0, 0)
      return
    }

    if (movementType === 'flyer' || movementType === 'drone') {
      body.setAllowGravity(false)
      const share = easeShare(0.18, deltaMs)
      body.setVelocity(
        Phaser.Math.Linear(body.velocity.x, this.currentIntentX, share),
        Phaser.Math.Linear(body.velocity.y, this.currentIntentY, share)
      )
      return
    }

    body.setAllowGravity(true)
    if (this.hopVelocityX !== null) {
      // The take-off tick still reads as grounded; only a body that is no longer rising has landed.
      if (!this.isGrounded() || body.velocity.y < 0) {
        body.setVelocityX(this.hopVelocityX)
        return
      }
      this.hopVelocityX = null
    }
    if (this.currentIntentX !== 0 && this.isGrounded() && this.blockedOnGround(this.currentIntentX)) {
      // A chase, a retreat or a charge stops at the edge of its floor: nobody walks off a crate or into a pit.
      body.setVelocityX(0)
      return
    }
    body.setVelocityX(Phaser.Math.Linear(body.velocity.x, this.currentIntentX, easeShare(0.25, deltaMs)))
  }

  private blockedOnGround(intentX: number): boolean {
    return this.readSolids().length > 0 && this.atLedge(intentX > 0 ? 1 : -1)
  }

  private syncColliderToFrame(body: Phaser.Physics.Arcade.Body): void {
    const collider = this.definition.collider
    const frameWidth = Math.round(this.sprite.frame?.width ?? this.sprite.width ?? collider.width)
    const frameHeight = Math.round(this.sprite.frame?.height ?? this.sprite.height ?? collider.height)
    const centeredOffsetX = Math.floor((frameWidth - collider.width) / 2)
    const targetOffsetX = Math.max(0, centeredOffsetX + collider.offsetX)
    const groundedOffsetY = frameHeight - collider.height
    const targetOffsetY = Math.max(0, groundedOffsetY + collider.offsetY)
    if (body.offset.x !== targetOffsetX || body.offset.y !== targetOffsetY) {
      body.setOffset(targetOffsetX, targetOffsetY)
    }
  }

  isGrounded(): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    return Boolean(body?.onFloor() || body?.blocked.down)
  }

  hitWall(): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    return Boolean(body?.blocked.left || body?.blocked.right)
  }

  /** One more step in `facing` would leave the floor or meet a wall (`floorProbe.isWalkBlocked`), so
   * walkers live on platforms and beside pits instead of only turning at the world's edge. A scene with
   * no `worldPlatforms` wired (a unit test, a bare lab) falls back to the world edge. */
  atLedge(facing: 1 | -1): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    const solids = this.readSolids()
    if (!body || solids.length === 0) {
      const worldWidth = GAME_WIDTH
      return facing > 0 ? this.sprite.x >= worldWidth - 10 : this.sprite.x <= 10
    }
    return isWalkBlocked(solids, {
      x: body.center.x,
      halfWidth: body.halfWidth,
      floorTop: body.bottom,
      bodyHeight: body.height,
      facing
    })
  }

  /** The solids as they stand this frame (a wall broken since the last read is gone). */
  readLiveSolids(): SolidRect[] {
    return readSolidRects(this.context.worldPlatforms)
  }

  private readSolids(): SolidRect[] {
    if (!this.solids) {
      const rects = readSolidRects(this.context.worldPlatforms)
      if (rects.length === 0) {
        return rects
      }
      this.solids = rects
    }
    return this.solids
  }

  distanceToPlayer(): number {
    return Phaser.Math.Distance.Between(
      this.sprite.x,
      this.sprite.y,
      this.context.player.x,
      this.context.player.y
    )
  }
}
