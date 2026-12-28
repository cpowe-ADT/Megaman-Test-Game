/** Enemy types: the config shapes for movement, stats, AI, attacks and death that enemy definitions and the runtime share. */
import type { ConveyorDefinition } from '../mechanics/conveyor'
import Phaser from 'phaser'
import type { ProjectileSystem } from '../projectiles'
import type { PlayerDamageRequest, PlayerDamageResult } from '../player/types'

export type EnemyMovementType = 'walker' | 'hopper' | 'flyer' | 'turret' | 'drone' | 'crawler'

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'alert'
  | 'chase'
  | 'attack_windup'
  | 'attack_active'
  | 'attack_recover'
  | 'retreat'
  | 'stunned'
  | 'dead'

export type EnemyAttackType = 'melee' | 'projectile' | 'burst' | 'lobbed' | 'charge' | 'beam'

export type EnemyDeathBehavior = 'explode' | 'fall' | 'fade'

export interface EnemyColliderConfig {
  width: number
  height: number
  offsetX: number
  offsetY: number
}

export interface EnemyBoxConfig {
  width: number
  height: number
  offsetX: number
  offsetY: number
}

export interface EnemyStatsConfig {
  hp: number
  damage: number
  speed: number
  gravityScale: number
  knockbackResist: number
  contactDamage?: number
  hitstunLightMs: number
  hitstunHeavyMs: number
  invulnerabilityMs?: number
  /** Super armour (mini-bosses): no hitstun, and only hits of `pushMinDamage` or more push it. */
  heavy?: EnemyHeavyConfig
}

export interface EnemyHeavyConfig {
  pushMinDamage: number
  pushSpeed: number
  pushMs: number
}

export interface EnemyAIConfig {
  sightRange: number
  aggroRange: number
  leashRange: number
  reactionTime: number
}

export interface EnemyAttackConfig {
  type: EnemyAttackType
  cooldownMs: number
  windupMs: number
  activeMs: number
  recoveryMs: number
  range?: number
  projectileKey?: string
  burstCount?: number
  burstSpacingMs?: number
  chargeSpeed?: number
}

export interface EnemyDropTable {
  healthChance: number
  ammoChance: number
  scoreChance: number
  scoreValue?: number
}

export interface EnemyAnimationKeys {
  idle: string
  move: string
  attackWindup: string
  attackActive: string
  hurt: string
  death: string
  /** Shown during `attack_recover`; the attack's active pose when absent. */
  attackRecover?: string
  spawn?: string
  turn?: string
  stunned?: string
  explode?: string
}

export interface EnemyDefinition {
  typeKey: string
  movementType: EnemyMovementType
  collider: EnemyColliderConfig
  hurtbox: EnemyBoxConfig
  hitboxes: Record<string, EnemyBoxConfig>
  stats: EnemyStatsConfig
  ai: EnemyAIConfig
  attack: EnemyAttackConfig
  drops?: EnemyDropTable
  deathBehavior: EnemyDeathBehavior
  animations: EnemyAnimationKeys
  /** When set, a kill plays the death frames for this long before the defeat (explosion, drop) lands. */
  deathSequenceMs?: number
  /** A dedicated behaviour in place of the generic `EnemyAI` (see `enemyBrains.ts`). */
  brain?: EnemyBrainKey
  /** A mini-boss (12c): its defeat forces a health drop (`minibossCatalog.ts`). */
  role?: 'miniboss'
  /** A static front-facing shield arc (12c, `shieldArc.ts`): blocks a shot from the side it faces unless
   * the shot is charged (damage 2 or more, the buster clash rule's threshold) or arrives from behind. */
  shieldArc?: boolean
}

export type EnemyBrainKey = 'custodian_walker' | 'relay_turret_nest' | 'sentry_twins' | 'drill_serpent'

/** A per-family behaviour the entity runs instead of `EnemyAI`; it owns the entity's state and facing. */
export interface EnemyBrain {
  update(now: number, deltaMs: number): void
  onHurt(now: number): void
  onDefeated(now: number): void
  destroy(): void
  /** True while nothing can hurt it (the drill serpent under the floor); the entity asks before any damage. */
  isInvulnerable?(): boolean
  /** An animation key that replaces the one its state maps to (frames the family's set does not name). */
  animationKey?(): string | undefined
  /** A rotating shield's open side right now (12c, the Tide nest variant), or `null` while it carries none. */
  shieldGapSide?(): 1 | -1 | null
}

export interface DamageEvent {
  amount: number
  type: 'bullet' | 'melee' | 'contact' | 'explosive' | 'beam'
  knockback?: Phaser.Math.Vector2
  hitstunMs?: number
  sourceId?: string
}

export interface EnemyRuntimeContext {
  scene: Phaser.Scene
  /** Enemy time (`enemyClock.ts`): scene time that stands still while the game is paused or in dialogue. */
  now: () => number
  player: Phaser.Physics.Arcade.Sprite
  stageId: string
  enemyGroup: Phaser.Physics.Arcade.Group
  projectileGroup: Phaser.Physics.Arcade.Group
  projectileSystem: ProjectileSystem
  worldPlatforms?: Phaser.Physics.Arcade.StaticGroup
  /** One-way ledges: floor for whoever stands on one, never a wall. */
  oneWayPlatforms?: Phaser.Physics.Arcade.StaticGroup
  /** The stage's conveyors: a walker keeps off one it could not walk back over. */
  belts?: readonly ConveyorDefinition[]
  applyDamageToPlayer: (request: PlayerDamageRequest) => PlayerDamageResult
  onEnemyDefeated: (sprite: Phaser.Physics.Arcade.Sprite) => void
  playAnimationSafe: (
    target: Phaser.GameObjects.Sprite | Phaser.Physics.Arcade.Sprite | undefined,
    key: string,
    ignoreIfPlaying?: boolean
  ) => void
}

export interface EnemyLevelMarker {
  id: string
  typeKey: string
  x: number
  y: number
  patrolMinX?: number
  patrolMaxX?: number
  /** `false` opts this marker out of the camera-relative respawn (13h.3a): once retired it stays gone, the
   * way a mini-boss or `room_lock` wave marker always does. Unset (the default) respawns. */
  persistent?: boolean
  /** The stage brief's named behaviour for this placement (12c), e.g. a mini-boss skin's `shieldArc`
   * gap-rotation ('tide_shield') or its extra ice momentum ('glacier_slide'); a brain reads `entity.variant`. */
  variant?: string
}

export interface EnemyPatrolBounds {
  minX: number
  maxX: number
}

export interface EnemySpawnWave {
  id: string
  typeKey: string
  x: number
  y: number
  trigger: 'time' | 'distance' | 'camera'
  triggerValue: number
  consumed?: boolean
}

export interface EnemyProjectileDefinition {
  key: string
  speed: number
  gravity: number
  lifetimeMs: number
  damage: number
  hitFxKey?: string
  arc?: number
}

export interface EnemyFrameEventMarker {
  frame: number
  event: 'enable_hitbox' | 'disable_hitbox' | 'spawn_projectile' | 'footstep' | 'play_sfx' | 'spawn_vfx'
  payload?: Record<string, string | number | boolean>
}

export interface EnemyAnimationEntry {
  key: string
  frameRate: number
  repeat: number
  frameStart: number
  frameEnd: number
  events: EnemyFrameEventMarker[]
}
