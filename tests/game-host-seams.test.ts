import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { CameraDirector, type CameraDirectorHost } from '../src/scenes/game/CameraDirector'
import { DeathSequence, type DeathSequenceHost } from '../src/scenes/game/DeathSequence'
import { RunState, type RunStateHost } from '../src/scenes/game/RunState'
import { HitWires } from '../src/scenes/game/HitWires'
import { BossDamageRouter } from '../src/scenes/game/BossDamageRouter'
import { OmegaActs } from '../src/scenes/game/OmegaActs'
import { fadeOutThen } from '../src/scenes/sceneFades'
import { AUTOMATION } from '../src/config/automation'
import { DevUx, type DevUxHost } from '../src/scenes/game/DevUx'
import { SHAKES } from '../src/player/hitFeel'
import { Save } from '../src/systems/Save'
import { Settings } from '../src/systems/Settings'
import { getCampaignStage, TUTORIAL_STAGE_ID } from '../src/content/campaign'

/**
 * These fake-host tests prove the seams of the four modules extracted from `Game` in slice 5.0c:
 * every host is a plain object, so no scene, canvas or Phaser runtime is needed to exercise the
 * logic (EVAL-P5-010 follow-up 5.0d). See `docs/prompts/reviews/2026-09-23-5.0c-extraction/principal-engineer.md`.
 */

function storageFixture(t: TestContext) {
  const values = new Map<string, string>()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value)
      }
    }
  })
  t.after(() => (previous ? Object.defineProperty(globalThis, 'window', previous) : Reflect.deleteProperty(globalThis, 'window')))
  return values
}

// ----------------------------------------------------------------------------------
// CameraDirector: hit-stop pauses physics and resumes at the same real-time duration
// regardless of frame rate; a second hit-stop extends to the max, not the sum.
// ----------------------------------------------------------------------------------

function makeCameraHost() {
  const calls: string[] = []
  const host = {
    game: { loop: { delta: 0 } },
    physics: {
      world: {
        pause: () => calls.push('pause'),
        resume: () => calls.push('resume')
      }
    },
    cameras: {
      main: {
        shake: () => {},
        setBounds: () => {},
        stopFollow: () => {},
        getBounds: () => ({ x: 0, y: 0, width: 2000, height: 252 }),
        displayWidth: 448,
        displayHeight: 252,
        scrollX: 0,
        scrollY: 0,
        zoom: 1,
        width: 100
      }
    },
    hitstopRemainingFrames: 0,
    bossRoomCameraLocked: false,
    facing: 1
  } as unknown as CameraDirectorHost
  return { host, calls }
}

function tickUntilResolved(director: CameraDirector, host: CameraDirectorHost, deltaMs: number): number {
  ;(host.game as unknown as { loop: { delta: number } }).loop.delta = deltaMs
  let ticks = 0
  while (director.tickHitstop()) {
    ticks += 1
    if (ticks > 1000) throw new Error('hitstop never resolved')
  }
  return ticks
}

test('CameraDirector.tickHitstop pauses physics once and resumes after the same real-time duration at 30/60/144fps', () => {
  const cases: Array<{ fps: number; expectedTicks: number }> = [
    { fps: 30, expectedTicks: 5 },
    { fps: 60, expectedTicks: 10 },
    { fps: 144, expectedTicks: 24 }
  ]
  for (const { fps, expectedTicks } of cases) {
    const { host, calls } = makeCameraHost()
    const director = new CameraDirector(host)
    director.onHitstop(10)
    assert.equal(calls.filter((c) => c === 'pause').length, 1, `fps=${fps} pause`)
    const ticks = tickUntilResolved(director, host, 1000 / fps)
    assert.equal(ticks, expectedTicks, `fps=${fps} ticks`)
    assert.equal(calls.filter((c) => c === 'resume').length, 1, `fps=${fps} resume`)
    assert.equal(host.hitstopRemainingFrames, 0)
  }
})

test('V11-03 a hit-stop that ends behind a pause, dialogue or results does not restart the world, at 60, 120 and 144 Hz', () => {
  const states = [
    { name: 'play', input: true, resumesWorld: true, resumesSprites: true },
    { name: 'pause menu', input: false, paused: true, resumesWorld: false, resumesSprites: true },
    { name: 'boss defeat', input: false, victoryTriggered: true, resumesWorld: false, resumesSprites: true },
    { name: 'dialogue', input: false, resumesWorld: false, resumesSprites: false }
  ]
  for (const hz of [60, 120, 144]) {
    for (const state of states) {
      const { host, calls } = makeCameraHost()
      const sprites: string[] = []
      Object.assign(host, {
        isPlayInputActive: () => state.input,
        paused: state.paused ?? false,
        victoryTriggered: state.victoryTriggered ?? false,
        newPlayerRuntime: { pauseAnimations: () => sprites.push('pause'), resumeAnimations: () => sprites.push('resume') }
      })
      const director = new CameraDirector(host)
      director.onHitstop(4)
      tickUntilResolved(director, host, 1000 / hz)
      assert.equal(host.hitstopRemainingFrames, 0)
      assert.equal(calls.includes('resume'), state.resumesWorld, `${state.name} world at ${hz} Hz`)
      assert.equal(sprites.includes('resume'), state.resumesSprites, `${state.name} sprites at ${hz} Hz`)
    }
  }
})

test('CameraDirector.onHitstop extends an active hit-stop to the max, not the sum', () => {
  const { host, calls } = makeCameraHost()
  const director = new CameraDirector(host)
  director.onHitstop(5)
  director.onHitstop(8)
  assert.equal(host.hitstopRemainingFrames, 8)
  const ticks = tickUntilResolved(director, host, 1000 / 60)
  assert.equal(ticks, 8)
  assert.equal(calls.filter((c) => c === 'resume').length, 1)
})

// ----------------------------------------------------------------------------------
// DeathSequence: killPlayer's one-life-per-fall guard, the respawn checkpoint step
// order, and the game-over payload carrying the active stage id (the stageId fix).
// ----------------------------------------------------------------------------------

function makeDeathHost(overrides: Partial<DeathSequenceHost> = {}) {
  const log: string[] = []
  const player = {
    x: 200,
    active: true,
    data: { set: () => {}, get: () => undefined },
    setPosition: () => {},
    setVelocity: () => {},
    setAcceleration: () => {},
    clearTint: () => {},
    setActive: () => player,
    setVisible: () => player,
    setDataEnabled: () => {}
  }
  const host = {
    scene: {
      manager: { keys: { GameOver: {} } },
      start: (key: string, data: unknown) => log.push(`scene.start:${key}:${JSON.stringify(data)}`)
    },
    time: { delayedCall: () => log.push('time.delayedCall') },
    player,
    playerHp: 10,
    playerMaxHp: 10,
    playerLives: 2,
    fallingToDeath: false,
    gameOverTriggered: false,
    bossEncounterActive: false,
    activeStageId: TUTORIAL_STAGE_ID,
    currentCheckpointIndex: 0,
    currentCheckpointId: 'tutorial_start',
    progressionSave: Save.load(),
    sessionStats: { defeat: () => log.push('sessionStats.defeat'), respawn: () => log.push('sessionStats.respawn') },
    hud: { updatePlayerHp: () => {}, setLives: () => {} },
    requestPlayerDamage: () => ({ accepted: true }) as never,
    flushStatistics: () => log.push('flushStatistics'),
    autosaveActiveRun: () => (log.push('autosaveActiveRun'), true),
    disableProjectileGroups: () => log.push('disableProjectileGroups'),
    activateBossEncounter: () => log.push('activateBossEncounter'),
    showStageToast: () => log.push('showStageToast'),
    syncWeaponHud: () => log.push('syncWeaponHud'),
    gameOver: () => log.push('gameOver'),
    ...overrides
  } as unknown as DeathSequenceHost
  return { host, log }
}

test('DeathSequence.killPlayer guards re-entry: one life lost per fall', () => {
  const { host, log } = makeDeathHost({ playerLives: 2 })
  const death = new DeathSequence(host)

  death.killPlayer('pit')
  assert.equal(host.playerLives, 1)
  assert.equal(log.filter((l) => l === 'sessionStats.defeat').length, 1)
  assert.equal(host.fallingToDeath, true)

  // A second call before respawn resolves must not take a second life.
  death.killPlayer('pit')
  assert.equal(host.playerLives, 1)
  assert.equal(log.filter((l) => l === 'sessionStats.defeat').length, 1)
})

test('DeathSequence.updateRespawnCheckpoint runs steps in order: save, autosave, story hook, boss activation', (t) => {
  storageFixture(t)
  const stage = getCampaignStage(TUTORIAL_STAGE_ID)
  const lastIndex = stage.arena.checkpoints.length - 1
  const priorCheckpoint = stage.arena.checkpoints[lastIndex - 1]
  const lastCheckpoint = stage.arena.checkpoints[lastIndex]
  const { host, log } = makeDeathHost({
    currentCheckpointIndex: lastIndex - 1,
    currentCheckpointId: priorCheckpoint.id,
    storyDirector: { onCheckpoint: () => log.push('storyDirector.onCheckpoint') }
  })
  host.player.x = lastCheckpoint.triggerX + 10 // past the stage's last checkpoint trigger
  const death = new DeathSequence(host)

  death.updateRespawnCheckpoint()

  assert.equal(host.currentCheckpointIndex, lastIndex)
  assert.equal(host.currentCheckpointId, lastCheckpoint.id)
  assert.deepEqual(host.respawnPoint, { x: lastCheckpoint.x, y: lastCheckpoint.y })
  assert.deepEqual(log, ['flushStatistics', 'autosaveActiveRun', 'storyDirector.onCheckpoint', 'activateBossEncounter'])
})

test('V11-04 Game Over closes every screen opened over the last-life burst', () => {
  const status: Record<string, string> = { SystemMenu: 'paused', NewCampaign: 'active', Options: 'sleeping', Controls: 'none' }
  const { host, log } = makeDeathHost()
  Object.assign(host.scene, {
    isActive: (key: string) => status[key] === 'active',
    isPaused: (key: string) => status[key] === 'paused',
    isSleeping: (key: string) => status[key] === 'sleeping',
    stop: (key: string) => log.push(`stop:${key}`)
  })
  new DeathSequence(host).onPlayerGameOver()
  assert.deepEqual(log.filter((entry) => entry.startsWith('stop:')), ['stop:SystemMenu', 'stop:NewCampaign', 'stop:Options'])
})

test('V11-04 the last blow clears the run, and neither autosave nor Save Game writes it back during the burst', (t) => {
  storageFixture(t)
  const { host } = makeRunHost({ activeBossId: getCampaignStage(TUTORIAL_STAGE_ID).bossId } as Partial<RunStateHost>)
  const runState = new RunState(host)
  assert.equal(runState.autosaveActiveRun(), true)
  assert.ok(Save.loadActiveRun())
  const { host: deathHost } = makeDeathHost({ playerLives: 1, activeStageId: TUTORIAL_STAGE_ID })
  new DeathSequence(deathHost).killPlayer('damage')
  assert.equal(Save.loadActiveRun(), null, 'cleared at the blow')
  Object.assign(host, { playerLives: 0, fallingToDeath: true })
  assert.equal(runState.captureActiveRunSnapshot(), null, 'Save Game and the Omega checkpoints read this')
  assert.equal(runState.autosaveActiveRun(), false)
  assert.equal(Save.loadActiveRun(), null)
  Object.assign(host, { playerLives: 1, playerHp: 0, playerMaxHp: 28 })
  assert.equal(runState.captureActiveRunSnapshot()?.playerHp, 28, 'a death with a life left still saves, at the health the respawn gives')
})

test('V11-04 leaving during the last-life burst is not overtaken by Game Over, nor a death with lives left by the respawn', (t) => {
  const { cosmetics } = AUTOMATION
  Object.assign(AUTOMATION, { cosmetics: true })
  t.after(() => Object.assign(AUTOMATION, { cosmetics }))
  for (const playerLives of [1, 3]) {
    const timers: Array<() => void> = []
    const { host, log } = makeDeathHost({ playerLives, respawnPoint: { x: 1, y: 1 }, time: { now: 0, delayedCall: (_delay: number, callback: () => void) => timers.push(callback) } } as unknown as Partial<DeathSequenceHost>)
    Object.assign(host.scene, { isActive: () => true })
    Object.assign(host, { events: { emit: () => true, once: () => {} }, cameras: { main: { once: () => {}, fadeOut: () => {}, fadeEffect: { start: () => {} } } } })
    new DeathSequence(host).killPlayer('damage')
    fadeOutThen(host as never, () => {})
    timers.forEach((timer) => timer())
    assert.equal(log.includes('gameOver'), false)
    assert.equal(log.includes('sessionStats.respawn'), false)
  }
})

test('V11-04 the archive keeps its run at the last blow: the continue is written while a life is still counted', () => {
  let livesAtBlow = -1
  const acts = Object.create(OmegaActs.prototype) as OmegaActs
  Object.assign(acts, { keepRunAtGameOver: () => ((livesAtBlow = host.playerLives), true) })
  const { host } = makeDeathHost({ playerLives: 1 })
  Object.assign(host, { data: { get: () => acts } })
  new DeathSequence(host).killPlayer('damage')
  assert.equal(livesAtBlow, 1)
  assert.equal(host.playerLives, 0)
})

test('V11-03 a story card opened over a hit-stop resumes the world itself once it closes', () => {
  const { host, calls } = makeCameraHost()
  let card = true
  Object.assign(host, { isPlayInputActive: () => !card })
  const director = new CameraDirector(host)
  director.onHitstop(3)
  tickUntilResolved(director, host, 1000 / 60)
  assert.equal(calls.includes('resume'), false, 'the hit-stop leaves the world to the card')
  card = false
  director.onHitstop(3)
  tickUntilResolved(director, host, 1000 / 60)
  assert.equal(calls.filter((call) => call === 'resume').length, 1, 'with no card the hit-stop gives it back')
})

test('DeathSequence.onPlayerGameOver payload carries the active stage id (stageId fix)', () => {
  const { host, log } = makeDeathHost({ activeStageId: 'pyro_maw', currentCheckpointId: 'pyro_start' })
  const death = new DeathSequence(host)

  death.onPlayerGameOver()

  const started = log.find((l) => l.startsWith('scene.start:'))
  assert.ok(started, 'scene.start was called')
  assert.equal(started, 'scene.start:GameOver:{"stageId":"pyro_maw","checkpointId":"pyro_start"}')
})

// ----------------------------------------------------------------------------------
// RunState: capture then apply round-trips position, checkpoint, weapon energy, lives.
// ----------------------------------------------------------------------------------

function makeRunHost(overrides: Partial<RunStateHost> = {}) {
  const log: string[] = []
  const player = {
    setPosition: (x: number, y: number) => log.push(`setPosition:${x},${y}`),
    data: { set: () => {}, get: () => undefined }
  }
  const host = {
    player,
    playerHp: 8,
    playerMaxHp: 10,
    playerLives: 3,
    activeStageId: TUTORIAL_STAGE_ID,
    activeBossId: 'tutorial_sentinel',
    currentCheckpointIndex: getCampaignStage(TUTORIAL_STAGE_ID).arena.checkpoints.length - 1,
    currentCheckpointId: getCampaignStage(TUTORIAL_STAGE_ID).arena.checkpoints.at(-1)!.id,
    currentWeaponIndex: 0,
    weapons: ['buster', 'saber'],
    weaponEnergyById: { buster: 100, saber: 50 },
    sessionStats: { stageElapsedMs: 12345 },
    hud: { updatePlayerHp: () => {}, setLives: () => {} },
    flushStatistics: () => log.push('flushStatistics'),
    getCurrentWeaponId: () => host.weapons[host.currentWeaponIndex],
    restorePlayerHealth: () => 0,
    updateWeaponLabel: () => log.push('updateWeaponLabel'),
    ...overrides
  } as unknown as RunStateHost
  return { host, log }
}

test('RunState.disableProjectileGroups clears every live shot, not only the first in the group (V11-16)', () => {
  const shot = (active: boolean) => {
    const sprite: any = { active, visible: active, body: { enable: active, setVelocity: () => {} } }
    sprite.setActive = (value: boolean) => ((sprite.active = value), sprite)
    sprite.setVisible = (value: boolean) => ((sprite.visible = value), sprite)
    return sprite
  }
  const shots = [shot(false), shot(true), shot(true), shot(true)]
  const pooled = shots[2]
  // Phaser's Set.iterate stops on false; the fake keeps that so the old code fails here.
  const group = (children: any[]): any => ({ getChildren: () => children, children: { iterate: (visit: (child: any) => unknown) => void children.some((child) => visit(child) === false) } })
  const recycle = (sprite: any) => (sprite === pooled ? ((sprite.active = false), true) : false)
  const { host } = makeRunHost({ playerBullets: group([]), bossBullets: group(shots), projectileSystem: { recycle } } as unknown as Partial<RunStateHost>)
  new RunState(host).disableProjectileGroups()
  assert.deepEqual(shots.map((entry) => entry.active), [false, false, false, false])
  assert.equal(shots[3].body.enable, false)
})

test('RunState capture then apply round-trips position, checkpoint, weapon energy and lives', () => {
  const stage = getCampaignStage(TUTORIAL_STAGE_ID)
  const lastCheckpoint = stage.arena.checkpoints.at(-1)!
  const firstCheckpoint = stage.arena.checkpoints[0]
  const { host } = makeRunHost()
  const runState = new RunState(host)

  const snapshot = runState.captureActiveRunSnapshot()
  assert.ok(snapshot)
  assert.equal(snapshot!.stageId, TUTORIAL_STAGE_ID)
  assert.equal(snapshot!.checkpointId, lastCheckpoint.id)
  assert.equal(snapshot!.playerLives, 3)
  assert.deepEqual(snapshot!.weaponEnergyById, { buster: 100, saber: 50 })

  // Mutate the host as if the run had continued and lost progress.
  host.currentCheckpointIndex = 0
  host.currentCheckpointId = firstCheckpoint.id
  host.playerLives = 1
  host.weaponEnergyById = { buster: 0, saber: 0, extra: 10 }

  runState.applyActiveRunSnapshot(snapshot)

  assert.equal(host.currentCheckpointIndex, stage.arena.checkpoints.length - 1)
  assert.equal(host.currentCheckpointId, lastCheckpoint.id)
  assert.deepEqual(host.respawnPoint, { x: lastCheckpoint.x, y: lastCheckpoint.y })
  assert.equal(host.playerLives, 3)
  assert.deepEqual(host.weaponEnergyById, { buster: 100, saber: 50, extra: 10 })
})

test('RunState.captureActiveRunSnapshot uses activeStageId, not a missing stageId field (stageId fix)', () => {
  const { host } = makeRunHost({ activeStageId: 'pyro_maw' })
  const runState = new RunState(host)
  const snapshot = runState.captureActiveRunSnapshot()
  assert.equal(snapshot!.stageId, 'pyro_maw')
})

// ----------------------------------------------------------------------------------
// DevUx: `state.on` is reachable and toggleable through the host without a real scene,
// the same object `Game._dev` (`this.devUx.state`) exposes.
// ----------------------------------------------------------------------------------

test('DevUx.state.on toggles through the host and stays reachable like Game._dev', () => {
  const pressedHandlers = new Map<string, () => void>()
  const host = {
    actions: { onPressed: (action: string, handler: () => void) => pressedHandlers.set(action, handler) },
    events: { once: () => {} },
    add: {
      text: () => ({ setScrollFactor: () => ({ setDepth: () => {} }) }),
      graphics: () => ({ setDepth: () => {} })
    },
    physics: { world: {} }
  } as unknown as DevUxHost
  const devUx = new DevUx(host)

  assert.equal(devUx.state.on, false)

  devUx.init()
  const toggle = pressedHandlers.get('debugOverlay')
  assert.ok(toggle, 'debugOverlay handler was registered')
  toggle!()

  assert.equal(devUx.state.on, true)
})

// ----------------------------------------------------------------------------------
// Prompt 05 §5.2: contact hit-stop, the shake budget and the death sequence timing.
// ----------------------------------------------------------------------------------

test('5.2-1 CameraDirector.onContactHit records the hit before its hit-stop: sword 5, pellet none, full charge 3, weakness 8', (t) => {
  storageFixture(t)
  const { host, calls } = makeCameraHost()
  const director = new CameraDirector(host)
  director.onContactHit('sword_ground', 5)
  assert.equal(host.hitstopRemainingFrames, 5)
  assert.deepEqual(director.contactHits.map((hit) => [hit.kind, hit.frames]), [['sword_ground', 5]])
  assert.deepEqual(director.hitstops.map((stop) => [stop.kind, stop.frames]), [['sword_ground', 5]])
  director.onShotHit(0)
  director.onShotHit(2)
  assert.deepEqual(director.contactHits.slice(1).map((hit) => [hit.kind, hit.frames]), [['pellet', 0], ['pellet', 0]])
  assert.equal(director.hitstops.length, 1, 'a pellet never freezes the game')
  director.onShotHit(3)
  assert.deepEqual([director.hitstops.at(-1)?.kind, director.hitstops.at(-1)?.frames], ['charge', 3])
  director.onContactHit('boss_weakness')
  assert.equal(host.hitstopRemainingFrames, 8)
  assert.equal(calls.filter((call) => call === 'pause').length, 3)
})

test('5.2-6 CameraDirector caps shakes at 0.016 and never stacks a weaker one on a running shake', (t) => {
  storageFixture(t)
  const shakes: Array<{ duration: number; intensity: number; force?: boolean }> = []
  const { host } = makeCameraHost()
  const main = host.cameras.main as unknown as { shake: unknown; shakeEffect: { isRunning: boolean } }
  main.shakeEffect = { isRunning: false }
  main.shake = (duration: number, intensity: number, force?: boolean) => {
    shakes.push({ duration, intensity, force })
    main.shakeEffect.isRunning = true
  }
  const director = new CameraDirector(host)
  director.onCameraShake({ intensity: 0.025, duration: 300 })
  assert.deepEqual(shakes, [{ duration: 300, intensity: 0.016, force: true }])
  director.onCameraShake({ intensity: 0.012, duration: 180 })
  director.onCameraShake({ intensity: 0.016, duration: 300 })
  assert.equal(shakes.length, 1, 'no second shake while one runs')
  main.shakeEffect.isRunning = false
  director.onCameraShake({ intensity: 0.005, duration: 100 })
  assert.equal(shakes.length, 2)
})

test('V11-03 with Screen Shake off the director starts no shake, the quake included', (t) => {
  storageFixture(t)
  t.after(() => Settings.update({ screenShake: true }))
  const { host } = makeCameraHost()
  let shakes = 0
  ;(host.cameras.main as unknown as { shake: () => void }).shake = () => { shakes += 1 }
  const director = new CameraDirector(host)
  Settings.update({ screenShake: false })
  director.onCameraShake(SHAKES.quake)
  assert.equal(shakes, 0)
  Settings.update({ screenShake: true })
  director.onCameraShake(SHAKES.quake)
  assert.equal(shakes, 1)
})

test('5.2-5 DeathSequence plays player_death, freezes 250ms, bursts at 250 and respawns at 900ms with READY', () => {
  const timers: Array<{ delay: number; callback: () => void }> = []
  const emitted: Array<[string, unknown]> = []
  const runtime: string[] = []
  const { host, log } = makeDeathHost({
    time: { now: 1000, delayedCall: (delay: number, callback: () => void) => timers.push({ delay, callback }) },
    events: { emit: (name: string, value: unknown) => (emitted.push([name, value]), true) },
    respawnPoint: { x: 120, y: 200 },
    showStageToast: (message: string, durationMs?: number) => log.push(`toast:${message}:${durationMs}`),
    newPlayerRuntime: {
      playDeath: () => runtime.push('playDeath'),
      playDeathBurst: () => runtime.push('playDeathBurst'),
      playBeamIn: () => runtime.push('playBeamIn'),
      resetForRespawn: (ms?: number) => runtime.push(`resetForRespawn:${ms}`)
    }
  } as unknown as Partial<DeathSequenceHost>)
  const player = host.player as unknown as Record<string, unknown>
  Object.assign(player, { enableBody: () => {}, disableBody: () => {}, setVisible: () => player })
  const death = new DeathSequence(host)

  death.killPlayer('pit')
  assert.deepEqual(runtime, ['playDeath'])
  assert.deepEqual(emitted, [['player.hitstop', 15]])
  assert.deepEqual(timers.map((timer) => timer.delay), [250, 600, 900])
  assert.equal(death.trace?.animationKey, 'player_death')
  assert.equal(death.trace?.sfxKey, 'player_death')
  assert.equal(death.trace?.reason, 'pit')

  for (const timer of timers) {
    ;(host.time as unknown as { now: number }).now = 1000 + timer.delay
    timer.callback()
  }
  assert.deepEqual(runtime, ['playDeath', 'playDeathBurst', 'resetForRespawn:1000', 'playBeamIn'])
  assert.ok(log.includes('toast:READY:600'))
  assert.equal(host.fallingToDeath, false)
  assert.equal(host.playerHp, host.playerMaxHp)
  assert.ok((death.trace?.respawnedAtMs ?? 0) - (death.trace?.diedAtMs ?? 0) >= 900)
})

test('V11-04 the last life plays the same death beats, then Game Over in place of the respawn', () => {
  const timers: Array<{ delay: number; callback: () => void }> = []
  const runtime: string[] = []
  const { host, log } = makeDeathHost({
    playerLives: 1,
    time: { now: 0, delayedCall: (delay: number, callback: () => void) => timers.push({ delay, callback }) },
    events: { emit: () => true },
    respawnPoint: { x: 120, y: 200 },
    newPlayerRuntime: {
      playDeath: () => runtime.push('playDeath'),
      playDeathBurst: () => runtime.push('playDeathBurst'),
      playBeamIn: () => runtime.push('playBeamIn'),
      resetForRespawn: () => runtime.push('resetForRespawn')
    }
  } as unknown as Partial<DeathSequenceHost>)
  const death = new DeathSequence(host)

  death.killPlayer('damage')
  assert.equal(host.playerLives, 0)
  assert.equal(log.includes('gameOver'), false, 'the hero does not vanish at once')
  assert.deepEqual(timers.map((timer) => timer.delay), [250, 600, 900])
  timers.forEach((timer) => timer.callback())
  assert.deepEqual(runtime, ['playDeath', 'playDeathBurst'], 'no respawn')
  assert.equal(log.filter((entry) => entry === 'gameOver').length, 1)
  assert.equal(death.trace?.respawnedAtMs, null)
})

test('5.2-5 the kill plane routes a fall through requestPlayerDamage (fatal, bypassing i-frames)', () => {
  const requests: unknown[] = []
  const { host } = makeDeathHost({
    requestPlayerDamage: ((request: unknown) => (requests.push(request), { accepted: true })) as never
  })
  // Tide Reaver's arena allows falling off; the tutorial's does not, and an early return there made
  // this test a silent no-op (5.2 QA review).
  ;(host as unknown as { activeStageId: string }).activeStageId = 'tide_reaver'
  ;(host.player as unknown as { y: number }).y = 10_000
  const stage = getCampaignStage(host.activeStageId)
  assert.equal(stage.arena.allowFallOff, true, 'the fixture stage must allow falling off')
  new DeathSequence(host).checkStageKillPlane()
  assert.equal(requests.length, 1)
  assert.equal((requests[0] as { sourceType: string }).sourceType, 'fall')
  assert.equal((requests[0] as { bypassIFrames: boolean }).bypassIFrames, true)
})

test('5.2-1 the boss-weakness hit-stop fires only when damage landed at 1.4x or more (never on IMMUNE or BLOCKED)', (t) => {
  storageFixture(t)
  const { host } = makeCameraHost()
  const director = new CameraDirector(host)
  director.onBossHit(1.5, 0) // IMMUNE: nothing applied
  director.onBossHit(0, 0) // BLOCKED by weakness rules
  director.onBossHit(1, 3) // a normal hit
  assert.equal(host.hitstopRemainingFrames, 0)
  assert.equal(director.contactHits.length, 0)
  director.onBossHit(1.5, 3)
  assert.equal(host.hitstopRemainingFrames, 8)
  assert.deepEqual(director.contactHits.map((hit) => hit.kind), ['boss_weakness'])
})

test('V11-04 the hero and a boss cannot both fall: whoever falls first in a frame ends it', () => {
  const taken: string[] = []
  const hero = { player: { active: true }, playerLives: 1, combatDebugBus: { record: () => {} }, time: { now: 0 }, newPlayerRuntime: { receiveDamage: () => { taken.push('hero'); return { accepted: false, reason: 'iframes', amount: 0 } } } }
  const blow = { amount: 9, sourceType: 'boss_contact', sourceId: 'boss' } as never
  assert.equal(new HitWires({ ...hero, victoryTriggered: true } as never).requestPlayerDamage(blow).reason, 'inactive', 'the boss fell first')
  assert.deepEqual(taken, [])
  new HitWires({ ...hero, victoryTriggered: false } as never).requestPlayerDamage(blow)
  assert.deepEqual(taken, ['hero'], 'a fight still going hurts')
  // The dying hero's shot stops before the router reads anything else of the scene.
  assert.equal(new BossDamageRouter({ fallingToDeath: true } as never).applyDamageToBoss(99), false)
})
