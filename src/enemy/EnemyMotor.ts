import Phaser from 'phaser'
import { GAME_WIDTH } from '../config/renderPolicy'
import { WORLD_GRAVITY_Y } from '../player/config'
import { conveyorBox, conveyorSpeed } from '../mechanics/conveyor'
import { easeShare, HOP_CHASE_DROP, HOP_RISE_MARGIN, PATROL_SPEED_SHARE, planHopVelocityX } from './enemyMotion'
import { beltCarriesOff, isWalkBlocked, walkableSpan, type BeltRect, type SolidRect } from './floorProbe'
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
  private belts?: BeltRect[]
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

  /**
   * Hops toward `direction` as far as the ground and `range` allow; false when only a hop on the spot fits.
   * Only a `chasing` hop may leave a block it cannot hop back onto.
   */
  hop(direction: 1 | -1, impulseY: number, range: EnemyPatrolBounds, chasing = false): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    if (!body) {
      return false
    }
    const gravityY = body.gravity.y + this.context.scene.physics.world.gravity.y
    const rise = gravityY > 0 ? (impulseY * impulseY) / (2 * gravityY) : 0
    this.hopVelocityX = planHopVelocityX({
      solids: this.withLedgeUnderfoot(this.readLiveSolids(), body),
      x: body.center.x,
      halfWidth: body.halfWidth,
      floorTop: body.bottom,
      direction,
      speed: Math.max(this.definition.stats.speed, 60),
      airMs: gravityY > 0 ? (2000 * Math.abs(impulseY)) / gravityY : 0,
      rise,
      maxDrop: chasing ? HOP_CHASE_DROP : Math.max(0, rise - HOP_RISE_MARGIN),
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
    if (this.isGrounded() && body.velocity.x !== 0 && this.blockedOnGround(body.velocity.x)) {
      // Nor does it roll off after its intent ends.
      body.setVelocityX(0)
    }
    if (this.currentIntentX !== 0 && this.isGrounded() && this.blockedOnGround(this.currentIntentX)) {
      // A chase, a retreat or a charge stops at the edge of its floor: nobody walks off a crate or into a pit.
      body.setVelocityX(0)
      return
    }
    body.setVelocityX(Phaser.Math.Linear(body.velocity.x, this.currentIntentX, easeShare(0.25, deltaMs)))
  }

  private blockedOnGround(intentX: number): boolean {
    const facing = intentX > 0 ? 1 : -1
    return this.readGround().length > 0 && (this.atLedge(facing) || this.atOutrunningBelt(facing))
  }

  /** `facing` steps onto a belt it could never walk back over: as good as a ledge. */
  atOutrunningBelt(facing: 1 | -1): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    if (!body || !this.context.belts?.length) {
      return false
    }
    this.belts ??= this.context.belts.map((belt) => ({ ...conveyorBox(belt), speed: conveyorSpeed(belt) }))
    const walkSpeed = this.definition.stats.speed * PATROL_SPEED_SHARE
    return beltCarriesOff(this.belts, { x: body.center.x, halfWidth: body.halfWidth, floorTop: body.bottom, facing, walkSpeed })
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

  /** A wall ahead; one at its back (a belt can press it there) is no reason to turn round. */
  hitWall(facing: 1 | -1): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    return Boolean(facing > 0 ? body?.blocked.right : body?.blocked.left)
  }

  /** One more step in `facing` would leave the floor or meet a wall (`floorProbe.isWalkBlocked`), so
   * walkers live on platforms and beside pits instead of only turning at the world's edge. A scene with
   * no `worldPlatforms` wired (a unit test, a bare lab) falls back to the world edge. */
  atLedge(facing: 1 | -1): boolean {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    const solids = this.readGround()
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

  /** Where the body's centre may walk on the floor it stands on, or `null` in the air or with no floor wired. */
  floorRoom(): EnemyPatrolBounds | null {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    const span = body && this.isGrounded() ? walkableSpan(this.readGround(), body.center.x, body.bottom, body.height) : null
    if (!body || !span) {
      return null
    }
    const minX = Math.min(body.center.x, span.minX + body.halfWidth)
    return { minX, maxX: Math.max(body.center.x, span.maxX - body.halfWidth) }
  }

  /** The solids as they stand this frame (a wall broken since the last read is gone). */
  readLiveSolids(): SolidRect[] {
    return readSolidRects(this.context.worldPlatforms)
  }

  private readGround(): SolidRect[] {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
    return body ? this.withLedgeUnderfoot(this.readSolids(), body) : this.readSolids()
  }

  /** `solids` plus the one-way ledge it stands on, read live: a ledge elsewhere (a ferry) is never a way across a pit. */
  private withLedgeUnderfoot(solids: SolidRect[], body: Phaser.Physics.Arcade.Body): SolidRect[] {
    const { center: { x }, halfWidth } = body
    let ground = solids
    for (const child of this.context.oneWayPlatforms?.getChildren() ?? []) {
      const ledge = (child as Phaser.GameObjects.GameObject & { body?: Phaser.Physics.Arcade.StaticBody }).body
      if (!ledge || ledge.enable === false || Math.abs(ledge.y - body.bottom) > 2) continue
      if (x + halfWidth <= ledge.x || x - halfWidth >= ledge.x + ledge.width) continue
      ground = [...ground, { left: ledge.x, right: ledge.x + ledge.width, top: ledge.y, bottom: ledge.y + ledge.height, oneWay: true }]
    }
    return ground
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
