import Phaser from 'phaser'
import { GAME_HEIGHT, GAME_WIDTH } from '../config/renderPolicy'
import { getCampaignStage } from '../content/campaign'
import { EnemyEntity } from './EnemyEntity'
import { EnemyCatalog } from './EnemyCatalog'
import { EnemyDebugOverlay } from './EnemyDebugOverlay'
import { EnemyClock } from './enemyClock'
import { DamageEvent, EnemyDefinition, EnemyLevelMarker, EnemyRuntimeContext, EnemySpawnWave } from './types'
import { getGeneratedEnemyDefinition, getPilotEnemyConfigById } from '../content/enemies'
import { applyPilotEnemyOverride } from './EnemyDefinitionAdapters'
import { minibossDefeatDrop } from './minibossCatalog'
import { cameraEdgeDistance, createMarkerStreamState, nextMarkerStreamState, type MarkerStreamState } from './markerStreaming'
import { scaleEnemyDamage } from '../progression/difficulty'
import { Save } from '../systems/Save'

export type EnemySpawnerOptions = {
  enableAI: boolean
  enableProjectiles: boolean
  enableDebug: boolean
  maxActiveEnemies: number
}

export class EnemySpawner {
  private readonly context: EnemyRuntimeContext
  private readonly options: EnemySpawnerOptions
  private readonly enemies = new Map<string, EnemyEntity>()
  private readonly waves: EnemySpawnWave[] = []
  private readonly levelMarkers = new Map<string, EnemyLevelMarker>()
  private readonly activeMarkerIds = new Set<string>()
  private readonly retiredMarkerIds = new Set<string>()
  /** Camera-relative spawn/respawn phase per level marker (13h.3a, `EVAL-P6-006`); pure decisions in `markerStreaming.ts`. */
  private readonly streamStates = new Map<string, MarkerStreamState>()
  /** Mini-boss and `room_lock` wave marker ids (this stage's `roomLocks`): cleared for good, never respawn. */
  private readonly noRespawnMarkerIds: Set<string>
  private readonly debugOverlay?: EnemyDebugOverlay
  private readonly clock = new EnemyClock()
  private readonly startedAt: number
  private idSeed = 1

  constructor(context: Omit<EnemyRuntimeContext, 'now'>, options: EnemySpawnerOptions) {
    this.context = { ...context, now: () => this.clock.read(context.scene.time.now) }
    this.options = options
    this.startedAt = this.context.now()
    this.noRespawnMarkerIds = EnemySpawner.collectNoRespawnMarkerIds(context.stageId)

    if (options.enableDebug) {
      this.debugOverlay = new EnemyDebugOverlay(context.scene)
    }
  }

  /** Every marker id named by this stage's `roomLocks`: a defeat lock's markers, or any of its later waves. */
  private static collectNoRespawnMarkerIds(stageId: string): Set<string> {
    const roomLocks = getCampaignStage(stageId).arena.roomLocks ?? []
    const ids = new Set<string>()
    roomLocks.forEach((lock) => {
      for (const id of lock.defeatMarkers ?? []) {
        ids.add(id)
      }
      for (const wave of lock.waves ?? []) {
        for (const marker of wave) {
          ids.add(marker.id)
        }
      }
    })
    return ids
  }

  spawn(
    typeKey: string,
    x: number,
    y: number,
    options?: {
      explicitId?: string
      patrolMinX?: number
      patrolMaxX?: number
      variant?: string
    }
  ): EnemyEntity | null {
    const resolvedDefinition = this.resolveDefinition(typeKey)
    if (!resolvedDefinition) {
      console.warn(`[EnemySpawner] Unknown enemy type '${typeKey}'`)
      return null
    }
    if (this.enemies.size >= this.options.maxActiveEnemies) {
      return null
    }

    const id = options?.explicitId ?? `enemy_${this.idSeed++}`
    const hasPatrolBounds =
      typeof options?.patrolMinX === 'number' && typeof options?.patrolMaxX === 'number'
    const entity = new EnemyEntity(this.context, typeKey, {
      id,
      x,
      y,
      enableAI: this.options.enableAI,
      enableProjectiles: this.options.enableProjectiles,
      definitionOverride: resolvedDefinition,
      variant: options?.variant,
      patrolBounds: hasPatrolBounds
        ? {
            minX: Math.min(options?.patrolMinX as number, options?.patrolMaxX as number),
            maxX: Math.max(options?.patrolMinX as number, options?.patrolMaxX as number)
          }
        : undefined
    })
    this.enemies.set(id, entity)

    return entity
  }

  spawnFromLevelMarkers(markers: EnemyLevelMarker[]): void {
    markers.forEach((marker) => {
      this.levelMarkers.set(marker.id, { ...marker })
    })
  }

  /**
   * A checkpoint death (13h.3a, `EVAL-P6-006`): every marker rearms for an immediate respawn once the
   * camera reaches it again, except one cleared for good (a mini-boss or `room_lock` wave). An entity
   * still alive and on screen is cleared too, so a death always gives a clean room back.
   */
  resetForRespawn(): void {
    this.streamStates.forEach((state, id) => {
      if (state.phase === 'cleared') {
        return
      }
      const entity = this.enemies.get(id)
      if (entity) {
        this.enemies.delete(id)
        this.onEntityRemoved(id)
        entity.destroy()
      }
      this.activeMarkerIds.delete(id)
      this.retiredMarkerIds.delete(id)
      this.streamStates.set(id, createMarkerStreamState())
    })
  }

  /**
   * A defeat lock's gate just closed (13h.3a fix, `EVAL-P6-006`): its markers get a fresh, ready-to-
   * spawn state. The camera's one-screen lookahead can spawn and then retire a marker on the walk up to
   * the room, and once that happens a no-respawn marker's `readyToSpawn` only clears once the camera
   * leaves it by a further screen first (06 §6.1) - a bound the now-locked room's own camera may never
   * cross again. Already-active or already-defeated markers are left alone.
   */
  armDefeatMarkers(markerIds: readonly string[]): void {
    markerIds.forEach((id) => {
      const state = this.streamStates.get(id)
      if (state && (state.phase === 'active' || state.phase === 'cleared')) {
        return
      }
      this.streamStates.set(id, createMarkerStreamState())
    })
  }

  registerWave(wave: EnemySpawnWave): void {
    this.waves.push({ ...wave })
  }

  /**
   * The game is not live (pause menu, dialogue, a card): enemy time and animations stop until the next
   * `update`, so attacks, cooldowns and stuns resume where they were (audit row B2). Idempotent.
   */
  hold(sceneNow: number): void {
    if (this.clock.hold(sceneNow)) {
      this.pauseAnimations()
    }
  }

  update(sceneNow: number, deltaMs: number): void {
    if (this.clock.release(sceneNow)) {
      this.resumeAnimations()
    }
    this.clock.tick(sceneNow)
    const now = this.clock.read(sceneNow)
    this.updateLevelMarkers()
    this.consumeTriggeredWaves(now)

    this.enemies.forEach((entity, id) => {
      entity.update(now, deltaMs)
      if (!entity.sprite.active) {
        // Defeated: nothing reads the sprite after the kill, so free it instead of leaving it hidden in the group.
        this.enemies.delete(id)
        this.onEntityRemoved(id)
        entity.destroy()
      }
    })

    this.debugOverlay?.update(this.getEntities())
  }

  pauseAnimations(): void {
    this.enemies.forEach((entity) => {
      entity.sprite.anims.pause()
    })
  }

  resumeAnimations(): void {
    this.enemies.forEach((entity) => {
      entity.sprite.anims.resume()
    })
  }

  applyDamageToSprite(sprite: Phaser.Physics.Arcade.Sprite, event: DamageEvent): boolean {
    const id = sprite.data?.get?.('enemyFrameworkId') as string | undefined
    if (!id) {
      return false
    }
    const entity = this.enemies.get(id)
    if (!entity) {
      return false
    }

    entity.applyDamage(event)
    return true
  }

  getEntityBySprite(sprite: Phaser.Physics.Arcade.Sprite): EnemyEntity | undefined {
    const id = sprite.data?.get?.('enemyFrameworkId') as string | undefined
    return id ? this.enemies.get(id) : undefined
  }

  /** The drop a defeat forces (a mini-boss's large health capsule), or undefined for the usual roll. */
  defeatDropFor(sprite: Phaser.Physics.Arcade.Sprite): 'health_large' | undefined {
    return minibossDefeatDrop(this.getEntityBySprite(sprite)?.definition)
  }

  /** Level markers gone for good this run (defeated, fallen out, or passed); a defeat room lock reads it. */
  getClearedMarkerIds(): ReadonlySet<string> {
    return this.retiredMarkerIds
  }

  getEntities(): EnemyEntity[] {
    return Array.from(this.enemies.values())
  }

  getStreamDebugSnapshot(): {
    totalMarkers: number
    pendingMarkers: number
    activeMarkers: number
    retiredMarkers: number
  } {
    return {
      totalMarkers: this.levelMarkers.size,
      pendingMarkers: Math.max(
        0,
        this.levelMarkers.size - this.activeMarkerIds.size - this.retiredMarkerIds.size
      ),
      activeMarkers: this.activeMarkerIds.size,
      retiredMarkers: this.retiredMarkerIds.size
    }
  }

  destroy(): void {
    this.enemies.forEach((entity) => {
      try {
        entity.destroy()
      } catch {
        // Enemy teardown should not block scene transitions.
      }
    })
    this.enemies.clear()
    this.debugOverlay?.destroy()
  }

  private consumeTriggeredWaves(now: number): void {
    const cameraBounds = this.context.scene.cameras.main.worldView

    this.waves.forEach((wave) => {
      if (wave.consumed) {
        return
      }

      let triggered = false
      if (wave.trigger === 'time') {
        triggered = now - this.startedAt >= wave.triggerValue
      } else if (wave.trigger === 'distance') {
        triggered = Phaser.Math.Distance.Between(this.context.player.x, this.context.player.y, wave.x, wave.y) <= wave.triggerValue
      } else if (wave.trigger === 'camera') {
        triggered = cameraBounds.contains(wave.x, wave.y)
      }

      if (!triggered) {
        return
      }

      const spawned = this.spawn(wave.typeKey, wave.x, wave.y, { explicitId: wave.id })
      if (spawned) {
        wave.consumed = true
      }
    })
  }

  /**
   * Camera-relative spawn and respawn (13h.3a, `EVAL-P6-006`): the pure phase machine lives in
   * `markerStreaming.ts`; this is its only adapter edge (the camera read, the live entity, the spawn
   * call, and the exemptions a `persistent: false` marker or a `room_lock`/mini-boss wave gets).
   */
  private updateLevelMarkers(): void {
    if (!this.levelMarkers.size) {
      return
    }

    const camera = this.context.scene.cameras.main.worldView

    this.levelMarkers.forEach((marker, markerId) => {
      const state = this.streamStates.get(markerId) ?? createMarkerStreamState()
      const distance = cameraEdgeDistance(camera.x, camera.right, marker.x)
      const entity = this.enemies.get(markerId)
      const fellOutOfStage = Boolean(entity && entity.sprite.y >= GAME_HEIGHT + 96)
      const stillInPlay = Boolean(entity?.sprite.active) && !fellOutOfStage
      // A mini-boss or `room_lock` wave marker only loses respawn for good once it is truly gone (dead
      // this tick, fallen out, or already in `retiredMarkerIds` from an earlier tick): the camera's
      // one-screen lookahead can spawn it before its room locks and then leave it behind unfought, and
      // that walk-by must not count as a defeat (EVAL-P6-006 fix: a mini-boss room must not open for
      // free, and a wave the camera merely passed must still be there to fight when it comes back).
      const trulyGone = (entity ? !entity.sprite.active : false) || fellOutOfStage
      const defeatedForGood = this.retiredMarkerIds.has(markerId) || trulyGone
      const canRespawn = marker.persistent !== false && !(this.noRespawnMarkerIds.has(markerId) && defeatedForGood)
      const next = nextMarkerStreamState(state, distance, stillInPlay, canRespawn, GAME_WIDTH)

      if (next.phase === state.phase) {
        this.streamStates.set(markerId, next)
        return
      }

      if (next.phase === 'active') {
        const spawned = this.spawn(marker.typeKey, marker.x, marker.y, {
          explicitId: markerId,
          patrolMinX: marker.patrolMinX,
          patrolMaxX: marker.patrolMaxX,
          variant: marker.variant
        })
        if (!spawned) {
          // Stays pending and ready: tries again next tick (the global enemy cap is momentarily full).
          return
        }
        this.activeMarkerIds.add(markerId)
        this.retiredMarkerIds.delete(markerId)
        this.streamStates.set(markerId, next)
        return
      }

      // Left `active`: cleared for good, or resting for a respawn. A live sprite that did not die on its
      // own (the defeat loop below only catches `!sprite.active`) is retired quietly right here; it only
      // counts toward `getClearedMarkerIds` (a room lock's defeat check) when it fell out of the stage,
      // not when the camera merely carried it out of range unfought.
      if (entity?.sprite.active) {
        this.enemies.delete(markerId)
        this.onEntityRemoved(markerId, fellOutOfStage)
        entity.destroy()
      }
      this.streamStates.set(markerId, next)
    })
  }

  private onEntityRemoved(id: string, defeated = true): void {
    if (!this.levelMarkers.has(id)) {
      return
    }
    this.activeMarkerIds.delete(id)
    if (!defeated) {
      return
    }
    this.retiredMarkerIds.add(id)
  }

  private resolveDefinition(typeKey: string): EnemyDefinition | undefined {
    const pilot = getPilotEnemyConfigById(typeKey)
    if (pilot) {
      const pilotDefinition = applyPilotEnemyOverride(typeKey, pilot)
      if (pilotDefinition) {
        return this.applyDifficultyToDefinition(pilotDefinition)
      }
    }
    const base = getGeneratedEnemyDefinition(typeKey) ?? EnemyCatalog[typeKey]
    return base ? this.applyDifficultyToDefinition(base) : undefined
  }

  /** Part 13c (EVAL-P6-012): a regular enemy's damage stat, read at spawn (calls only; the table lives in `src/progression/difficulty.ts`). */
  private applyDifficultyToDefinition(definition: EnemyDefinition): EnemyDefinition {
    const scaled = scaleEnemyDamage(definition.stats.damage, Save.load().difficulty)
    return scaled === definition.stats.damage ? definition : { ...definition, stats: { ...definition.stats, damage: scaled } }
  }
}
