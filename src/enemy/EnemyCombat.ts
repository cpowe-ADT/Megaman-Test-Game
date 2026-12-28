import Phaser from 'phaser'
import AudioService from '../audio'
import { enemyAttackSfx } from '../audio/combatSfx'
import { EnemyAttackConfig, EnemyDefinition, EnemyRuntimeContext, DamageEvent } from './types'
import { EnemyProjectileCatalog, spawnEnemyProjectile } from './EnemyProjectiles'
import { EnemyMotor } from './EnemyMotor'
import { resolveHeavyPush } from './enemyDamage'
import { computeHitboxRect, resolveHitboxKey, type EnemyAttackPhase, type HitboxRect } from './attackHitbox'
import { AttackTimer } from './attackTimer'
import { beamLaneCovers, resolveBeamLane } from './enemyBeam'
import { EnemyBeamView } from './EnemyBeamView'
import { rectHurtboxOverlap } from '../combat/Hitbox'

export type { EnemyAttackPhase }

export class EnemyCombat {
  private readonly sprite: Phaser.Physics.Arcade.Sprite
  private readonly definition: EnemyDefinition
  private readonly context: EnemyRuntimeContext
  private readonly motor: EnemyMotor
  private hp: number
  private maxHp: number
  /** This swing already made its sound: a melee attack is active for several frames. */
  private attackSounded = false
  private invulnerableUntil = 0
  private stunnedUntil = 0
  private readonly timer: AttackTimer
  /** The lane of the running beam attack, fixed at its windup so the warning line is the hit. */
  private beamLane: HitboxRect | null = null
  private readonly beamView?: EnemyBeamView
  private attackHitApplied = false
  private projectileBurstsFired = 0
  private readonly touchedPlayers = new Set<string>()
  private readonly enableProjectiles: boolean
  private defeatFinished = false

  constructor(
    sprite: Phaser.Physics.Arcade.Sprite,
    definition: EnemyDefinition,
    context: EnemyRuntimeContext,
    motor: EnemyMotor,
    enableProjectiles: boolean
  ) {
    this.sprite = sprite
    this.definition = definition
    this.context = context
    this.motor = motor
    this.enableProjectiles = enableProjectiles
    this.hp = definition.stats.hp
    this.maxHp = definition.stats.hp
    this.timer = new AttackTimer(definition.attack)
    this.beamView = definition.attack.type === 'beam' ? new EnemyBeamView(context.scene) : undefined
    this.sprite.setDataEnabled()
    this.sprite.data?.set('hp', this.hp)
    this.sprite.data?.set('maxHp', this.maxHp)
  }

  get currentHp(): number {
    return this.hp
  }

  get isDead(): boolean {
    return this.hp <= 0
  }

  get isStunned(): boolean {
    return this.context.now() < this.stunnedUntil
  }

  canAttack(now: number): boolean {
    return !this.isDead && this.timer.canAttack(now)
  }

  beginAttack(now: number, facing: 1 | -1): void {
    this.timer.begin(now)
    this.beamLane = this.definition.attack.type === 'beam' ? this.resolveLane(facing) : null
    this.attackHitApplied = false
    this.attackSounded = false
    this.projectileBurstsFired = 0
    this.touchedPlayers.clear()
  }

  getAttackPhase(now: number): EnemyAttackPhase {
    return this.timer.phase(now)
  }

  /** A beam enemy fires only when the hero stands in its lane; every other attack has no lane to clear. */
  hasClearShot(facing: 1 | -1): boolean {
    return this.definition.attack.type !== 'beam' || beamLaneCovers(this.resolveLane(facing), this.playerBodyRect())
  }

  private resolveLane(facing: 1 | -1): HitboxRect {
    const { hitboxes, attack } = this.definition
    const box = hitboxes[resolveHitboxKey(attack.type, hitboxes)] ?? hitboxes.melee
    return resolveBeamLane(this.sprite.x, this.sprite.y, facing, box, this.motor.readLiveSolids())
  }

  /** The hero's own body, not the sprite frame, so a dash or a crouch really ducks under a beam. */
  private playerBodyRect(): HitboxRect {
    const { x, y, width, height } = this.context.player.body as Phaser.Physics.Arcade.Body
    return { x, y, width, height }
  }

  update(now: number, facing: 1 | -1): void {
    if (this.isDead || !this.timer.running) {
      return
    }

    const phase = this.getAttackPhase(now)
    const attack = this.definition.attack

    if (phase === 'active') {
      if (attack.type === 'projectile' || attack.type === 'lobbed' || attack.type === 'burst') {
        if (!this.enableProjectiles) {
          this.attackHitApplied = true
          return
        }
        this.fireProjectilePattern(now, facing, attack)
      } else {
        if (!this.attackSounded) {
          this.attackSounded = true
          AudioService.playSfx(enemyAttackSfx(attack.type), { x: this.sprite.x })
        }
        this.applyMeleeHitIfNeeded(attack, facing)
      }
    }

    if (phase === 'none') {
      this.timer.finish()
    }
    this.beamView?.draw(this.beamLane, phase, 1 + this.timer.activeElapsedMs(now) / Math.max(1, attack.windupMs))
  }

  receiveDamage(event: DamageEvent, now: number): number {
    if (this.isDead || now < this.invulnerableUntil) {
      return this.hp
    }

    const nextHp = Math.max(0, this.hp - Math.max(0, event.amount))
    const didHeavy = event.amount >= 2
    const hitstun = event.hitstunMs ?? (didHeavy ? this.definition.stats.hitstunHeavyMs : this.definition.stats.hitstunLightMs)
    const heavy = this.definition.stats.heavy
    if (!heavy) {
      this.stunnedUntil = Math.max(this.stunnedUntil, now + hitstun)
      if (this.timer.cancelWindup(now, hitstun)) {
        this.beamView?.draw(null, 'none', 0)
      }
    }

    if (event.knockback && heavy) {
      const push = resolveHeavyPush(event.amount, event.knockback.x, heavy)
      if (push) {
        this.motor.applyKnockback(new Phaser.Math.Vector2(push.vx, 0), push.ms, now)
      }
    } else if (event.knockback) {
      const scale = 1 - Phaser.Math.Clamp(this.definition.stats.knockbackResist, 0, 1)
      this.motor.applyKnockback(event.knockback.clone().scale(scale), hitstun, now)
    }

    this.hp = nextHp
    this.sprite.data?.set('hp', this.hp)
    if (this.definition.stats.invulnerabilityMs) {
      this.invulnerableUntil = now + this.definition.stats.invulnerabilityMs
    }

    if (this.hp <= 0) {
      if ((this.definition.deathSequenceMs ?? 0) > 0) {
        // The death frames play first (the entity's brain calls finishDefeat); nothing can touch it meanwhile.
        const body = this.sprite.body as Phaser.Physics.Arcade.Body | undefined
        if (body) {
          body.stop()
          body.enable = false
        }
      } else {
        this.finishDefeat()
      }
    }

    return this.hp
  }

  /** Hides the sprite and hands it to the scene's defeat (explosion, drop); runs once. */
  finishDefeat(): void {
    if (this.defeatFinished) {
      return
    }
    this.defeatFinished = true
    this.destroyViews()
    const anySprite = this.sprite as any
    if (typeof anySprite.disableBody === 'function') {
      anySprite.disableBody(true, true)
    } else {
      this.sprite.setActive(false).setVisible(false)
    }
    this.context.onEnemyDefeated(this.sprite)
  }

  destroyViews(): void {
    this.beamView?.destroy()
  }

  getActiveHitboxRect(facing: 1 | -1): Phaser.Geom.Rectangle | null {
    const phase = this.getAttackPhase(this.context.now())
    if (phase !== 'active') {
      return null
    }
    const rect = this.beamLane ?? computeHitboxRect(this.sprite.x, this.sprite.y, facing, this.definition.hitboxes.melee)
    return new Phaser.Geom.Rectangle(rect.x, rect.y, rect.width, rect.height)
  }

  private applyMeleeHitIfNeeded(_attack: EnemyAttackConfig, facing: 1 | -1): void {
    const hitRect = this.getActiveHitboxRect(facing)
    if (!hitRect) {
      return
    }

    // The hit contract (prompt 06 phase 6.0, `EVAL-P6-015`): the exact box `EnemyDebugOverlay` draws in
    // red is the box that decides the hit, through the same `resolveHurtbox` the sword and player shots use.
    const playerBounds = this.beamLane ? this.playerBodyRect() : this.context.player.getBounds()
    if (!rectHurtboxOverlap(hitRect, playerBounds)) {
      return
    }

    if (this.attackHitApplied) {
      return
    }

    this.attackHitApplied = true
    this.context.applyDamageToPlayer({
      amount: this.definition.stats.damage,
      tier: this.definition.stats.damage >= 2 ? 'heavy' : 'light',
      sourceType: 'enemy_melee',
      sourceId: String(this.sprite.data?.get?.('enemyFrameworkId') ?? this.definition.typeKey),
      direction: this.context.player.x >= this.sprite.x ? 1 : -1
    })
  }

  private fireProjectilePattern(now: number, facing: 1 | -1, attack: EnemyAttackConfig): void {
    if (!attack.projectileKey) {
      return
    }
    const projectile = EnemyProjectileCatalog[attack.projectileKey]
    if (!projectile) {
      return
    }

    if (attack.type === 'burst') {
      const burstCount = Math.max(1, attack.burstCount ?? 1)
      const spacing = Math.max(40, attack.burstSpacingMs ?? 90)
      const elapsedActive = this.timer.activeElapsedMs(now)
      const expectedBursts = Math.min(burstCount, Math.floor(elapsedActive / spacing) + 1)
      while (this.projectileBurstsFired < expectedBursts) {
        this.spawnProjectile(facing, projectile)
        this.projectileBurstsFired += 1
      }
      return
    }

    if (this.attackHitApplied) {
      return
    }
    this.attackHitApplied = true
    this.spawnProjectile(facing, projectile)
  }

  private spawnProjectile(facing: 1 | -1, projectile: (typeof EnemyProjectileCatalog)[string]): void {
    AudioService.playSfx(enemyAttackSfx(this.definition.attack.type), { x: this.sprite.x })
    const origin = new Phaser.Math.Vector2(this.sprite.x + facing * 10, this.sprite.y - 4)
    const aim = new Phaser.Math.Vector2(this.context.player.x, this.context.player.y)
    spawnEnemyProjectile(
      this.context.scene,
      this.context.projectileGroup,
      this.context.projectileSystem,
      projectile,
      origin,
      facing,
      aim,
      {
        sourceType: 'enemy_projectile',
        sourceId: String(this.sprite.data?.get?.('enemyFrameworkId') ?? this.definition.typeKey),
        attackId: this.definition.attack.projectileKey ?? projectile.key
      }
    )
  }
}
