import Phaser from 'phaser'
import { ENEMY_GLOBAL_TUNING } from './config'
import {
  resolveEnemyBehaviorProfile,
  resolveHorizontalBandIntent,
  shouldEnemyAttackNow
} from './EnemyBehaviorProfiles'
import { resolveChargeVelocityX } from './chargeAttack'
import { EnemyCombat } from './EnemyCombat'
import { beatRound, fitBeat, intentInsideRange, nextPatrolDirection, PATROL_SPEED_SHARE, resolveChaseRange } from './enemyMotion'
import { EnemyMotor } from './EnemyMotor'
import { EnemyDefinition, EnemyPatrolBounds, EnemyState } from './types'
import type { EnemyEntity } from './EnemyEntity'

/** A ground enemy that has not seen the hero for this long goes back to its beat. */
const LOSE_HERO_MS = 2500
/** No headway for this long (a belt, a wall in the way): turn round, or give up on the way home. */
const STALL_MS = 1200
const STALL_PX = 4

export class EnemyAI {
  private readonly entity: EnemyEntity
  private readonly definition: EnemyDefinition
  private readonly motor: EnemyMotor
  private readonly combat: EnemyCombat
  private readonly enabled: boolean
  private readonly profile: ReturnType<typeof resolveEnemyBehaviorProfile>
  private readonly grounded: boolean
  /** Where it wanders now: its own beat, or the one it took up where a chase left it. */
  private beat: EnemyPatrolBounds
  private chaseRange: EnemyPatrolBounds

  private stateEnteredAt = 0
  private lastScanAt = 0
  private patrolDirection: 1 | -1 = 1
  private lastSeenAt = 0
  private footingY: number
  private beatChecked = false
  private headway = { at: 0, best: -Infinity }

  constructor(
    entity: EnemyEntity,
    definition: EnemyDefinition,
    motor: EnemyMotor,
    combat: EnemyCombat,
    enabled: boolean
  ) {
    this.entity = entity
    this.definition = definition
    this.motor = motor
    this.combat = combat
    this.enabled = enabled
    this.profile = resolveEnemyBehaviorProfile(definition)
    this.grounded = definition.movementType === 'walker' || definition.movementType === 'crawler' || definition.movementType === 'hopper'
    this.beat = entity.patrolRange
    this.chaseRange = resolveChaseRange(definition, entity.spawnPosition.x, entity.patrolBounds)
    this.footingY = entity.sprite.y
  }

  update(now: number, _deltaMs: number): void {
    if (!this.enabled || this.entity.state === 'dead') {
      return
    }

    if (this.combat.isStunned) {
      this.motor.setIntent(0, 0)
      this.transition('stunned', now)
      return
    }
    if (this.entity.state === 'stunned') {
      this.transition('alert', now)
    }

    const state = this.entity.state
    const player = this.entity.context.player
    const sprite = this.entity.sprite
    const distance = this.motor.distanceToPlayer()
    const deltaX = player.x - sprite.x
    const deltaY = player.y - sprite.y
    if (this.definition.movementType !== 'hopper' || this.motor.isGrounded()) {
      this.footingY = sprite.y
    }
    // A hopper looks from the floor it left: seen only from the top of its hop, a hero on the ledge above kept it freezing mid-beat.
    const seesPlayer = this.canSeePlayer(distance, deltaX, player.y - this.footingY, now)
    if (seesPlayer) {
      this.lastSeenAt = now
    }

    // A charge and a beam commit to their facing at the windup: the hero ducking past mid-charge must not
    // turn it around under itself, and a beam goes where its warning line showed.
    const attackType = this.definition.attack.type
    const committed =
      (attackType === 'charge' || attackType === 'beam') && (state === 'attack_windup' || state === 'attack_active')
    if (!committed) {
      this.updateFacing()
    }

    switch (state) {
      case 'idle':
        this.motor.setIntent(0, 0)
        if (seesPlayer) {
          this.transition('alert', now)
          return
        }
        if (this.stateElapsed(now) > this.definition.ai.reactionTime) {
          this.transition('patrol', now)
        }
        break
      case 'patrol':
        this.applyPatrolMovement(now)
        if (seesPlayer) {
          this.transition('alert', now)
        }
        break
      case 'alert':
        this.motor.setIntent(0, 0)
        if (this.stateElapsed(now) > Math.max(80, this.definition.ai.reactionTime * 0.6)) {
          this.transition('chase', now)
        }
        break
      case 'chase':
        this.applyChaseMovement(deltaX, deltaY, now)
        if (this.combat.canAttack(now) && this.shouldStartAttack(deltaX, deltaY)) {
          this.combat.beginAttack(now, this.entity.facing)
          this.transition('attack_windup', now)
          return
        }
        if (this.grounded) {
          // Its chase range already holds it near its beat, so it needs no leash, only to notice the hero is gone.
          if (now - this.lastSeenAt > LOSE_HERO_MS) {
            this.transition('patrol', now)
          }
          return
        }
        if (this.distanceFromSpawn() > this.definition.ai.leashRange) {
          this.transition('retreat', now)
          return
        }
        break
      case 'attack_windup':
      case 'attack_active':
      case 'attack_recover':
        this.syncAttackPhase(now)
        break
      case 'retreat':
        this.applyRetreatMovement()
        if (this.distanceFromSpawn() < 18) {
          this.transition('idle', now)
        } else if (this.stalled(now, -this.distanceFromSpawn())) {
          this.transition('patrol', now)
        }
        break
      default:
        this.transition('idle', now)
        break
    }
  }

  private syncAttackPhase(now: number): void {
    const phase = this.combat.getAttackPhase(now)
    if (this.definition.attack.type === 'charge') {
      const chargeVelocityX = resolveChargeVelocityX(this.definition.attack, phase, this.entity.facing)
      if (chargeVelocityX !== null) {
        // A lunge stops where the chase does; without that a hero could lead it across the stage, lunge by lunge.
        this.motor.setIntent(intentInsideRange(this.entity.sprite.x, chargeVelocityX, this.chaseRange), 0)
      }
    }
    if (phase === 'windup') {
      this.transition('attack_windup', now)
      return
    }
    if (phase === 'active') {
      this.transition('attack_active', now)
      return
    }
    if (phase === 'recover') {
      this.transition('attack_recover', now)
      return
    }
    this.transition('chase', now)
  }

  private applyPatrolMovement(now: number): void {
    const speed = this.definition.stats.speed
    if (this.grounded) {
      this.keepToAWalkableBeat(now)
    }
    switch (this.definition.movementType) {
      case 'hopper':
        this.motor.setIntent(0, 0)
        if (this.motor.isGrounded() && this.stateElapsed(now) > this.definition.ai.reactionTime) {
          this.patrolDirection = nextPatrolDirection(this.entity.sprite.x, this.patrolDirection, this.beat, false)
          if (!this.motor.hop(this.patrolDirection, -220, this.beat)) {
            this.flipPatrolDirection()
          }
          this.stateEnteredAt = now
        }
        break
      case 'flyer':
      case 'drone': {
        const targetY = this.entity.spawnPosition.y + Math.sin(now / 260) * 18
        const targetDeltaY = targetY - this.entity.sprite.y
        const vy =
          Math.abs(targetDeltaY) <= this.profile.hoverDeadzoneY
            ? 0
            : Phaser.Math.Clamp(targetDeltaY * 1.2, -speed * 0.8, speed * 0.8)
        this.patrolDirection = nextPatrolDirection(
          this.entity.sprite.x,
          this.patrolDirection,
          this.beat,
          this.motor.hitWall(this.patrolDirection)
        )
        this.motor.setIntent(this.patrolDirection * speed * 0.65, vy)
        break
      }
      case 'turret':
        this.motor.setIntent(0, 0)
        break
      default:
        this.motor.setIntent(this.patrolDirection * speed * PATROL_SPEED_SHARE, 0)
        this.patrolDirection = nextPatrolDirection(
          this.entity.sprite.x,
          this.patrolDirection,
          this.beat,
          this.motor.hitWall(this.patrolDirection) || this.motor.atLedge(this.patrolDirection) || this.motor.atOutrunningBelt(this.patrolDirection)
        )
        break
    }
  }

  /** On taking up a patrol, and again whenever it gets nowhere: a beat this floor lets it walk. */
  private keepToAWalkableBeat(now: number): void {
    const { x } = this.entity.sprite
    const room = this.motor.floorRoom()
    if (!room) {
      return
    }
    if (!this.beatChecked) {
      this.beatChecked = true
      this.takeBeat(fitBeat(x, this.entity.patrolRange, room))
      return
    }
    if (this.stalled(now, this.patrolDirection * x)) {
      if (x < this.beat.minX || x > this.beat.maxX) {
        this.takeBeat(beatRound(x, this.beat, room))
      }
      this.flipPatrolDirection()
    }
  }

  private takeBeat(beat: EnemyPatrolBounds): void {
    this.beat = beat
    const own = beat === this.entity.patrolRange
    this.chaseRange = resolveChaseRange(
      this.definition,
      own ? this.entity.spawnPosition.x : (beat.minX + beat.maxX) / 2,
      own ? this.entity.patrolBounds : beat
    )
  }

  /** True once `progress` (px, growing) has not gained `STALL_PX` for `STALL_MS`; then the count starts again. */
  private stalled(now: number, progress: number): boolean {
    const { headway } = this
    if (progress >= headway.best + STALL_PX || progress < headway.best - 4 * STALL_PX) {
      headway.at = now
      headway.best = progress
      return false
    }
    if (now - headway.at < STALL_MS) {
      return false
    }
    headway.at = now
    headway.best = progress
    return true
  }

  private applyChaseMovement(deltaX: number, deltaY: number, now: number): void {
    const player = this.entity.context.player
    const sprite = this.entity.sprite
    const towardPlayer: 1 | -1 = player.x >= sprite.x ? 1 : -1
    const speed = this.definition.stats.speed
    const horizontalIntent = resolveHorizontalBandIntent(this.profile, deltaX)

    switch (this.definition.movementType) {
      case 'hopper':
        this.motor.setIntent(0, 0)
        if (
          this.motor.isGrounded() &&
          this.stateElapsed(now) > this.definition.ai.reactionTime * 0.9 &&
          Math.abs(deltaY) <= this.profile.verticalAggroTolerance
        ) {
          const hopDirection = horizontalIntent === 0 ? towardPlayer : (Math.sign(horizontalIntent) as 1 | -1)
          this.motor.hop(hopDirection, -250, this.chaseRange, true)
          this.stateEnteredAt = now
        }
        break
      case 'flyer':
      case 'drone': {
        const vx = horizontalIntent * speed
        const targetY = player.y + this.profile.hoverAnchorOffsetY
        const targetDeltaY = targetY - sprite.y
        const vy =
          Math.abs(targetDeltaY) <= this.profile.hoverDeadzoneY
            ? 0
            : Phaser.Math.Clamp(targetDeltaY * 1.35, -speed * 0.9, speed * 0.9)
        this.motor.setIntent(vx, vy)
        break
      }
      case 'turret':
        this.motor.setIntent(0, 0)
        break
      default:
        this.motor.setIntent(intentInsideRange(sprite.x, horizontalIntent * speed, this.chaseRange), 0)
        if (horizontalIntent === 0 && this.definition.attack.type === 'melee' && Math.abs(deltaX) < 24) {
          this.motor.setIntent(0, 0)
        }
        break
    }
  }

  /** Fliers fly home; ground enemies walk back to their beat on patrol instead. */
  private applyRetreatMovement(): void {
    const spawn = this.entity.spawnPosition
    const sprite = this.entity.sprite
    const towardSpawn: 1 | -1 = spawn.x >= sprite.x ? 1 : -1
    const speed = this.definition.stats.speed
    this.motor.setIntent(towardSpawn * speed * 0.7, Phaser.Math.Clamp((spawn.y - sprite.y) * 1.8, -speed, speed))
  }

  private canSeePlayer(distance: number, deltaX: number, deltaY: number, now: number): boolean {
    if (Math.abs(deltaY) > this.profile.verticalAggroTolerance) {
      return false
    }
    const scanInterval = 1000 / ENEMY_GLOBAL_TUNING.aggroScanHz
    if (now - this.lastScanAt < scanInterval) {
      return distance <= this.definition.ai.aggroRange && this.entity.state !== 'idle'
    }
    this.lastScanAt = now
    return distance <= this.definition.ai.sightRange
  }

  private updateFacing(): void {
    const sprite = this.entity.sprite
    const playerX = this.entity.context.player.x
    this.entity.facing = playerX >= sprite.x ? 1 : -1
  }

  private shouldStartAttack(deltaX: number, deltaY: number): boolean {
    const camera = this.entity.context.scene.cameras.main.worldView
    const margin = this.profile.offscreenAttackMargin
    const sprite = this.entity.sprite
    const isOnscreen =
      sprite.x >= camera.left - margin &&
      sprite.x <= camera.right + margin &&
      sprite.y >= camera.top - margin &&
      sprite.y <= camera.bottom + margin

    return shouldEnemyAttackNow(this.profile, deltaX, deltaY, isOnscreen) && this.combat.hasClearShot(this.entity.facing)
  }

  private flipPatrolDirection(): void {
    this.patrolDirection = this.patrolDirection === 1 ? -1 : 1
  }

  private distanceFromSpawn(): number {
    return Phaser.Math.Distance.Between(
      this.entity.sprite.x,
      this.entity.sprite.y,
      this.entity.spawnPosition.x,
      this.entity.spawnPosition.y
    )
  }

  private transition(next: EnemyState, now: number): void {
    if (this.entity.state === next) {
      return
    }
    this.entity.state = next
    this.beatChecked = false
    this.headway = { at: now, best: -Infinity }
    this.stateEnteredAt = now
    this.entity.sprite.data?.set('enemyState', next)
  }

  private stateElapsed(now: number): number {
    return now - this.stateEnteredAt
  }
}
