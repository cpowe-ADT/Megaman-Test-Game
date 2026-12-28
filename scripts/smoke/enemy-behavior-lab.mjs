// Smoke `64-enemy-behavior-lab` (12c, EVAL-P6-006): the mechanics lab (`mechanics_lab`, no enemy markers
// of its own, a continuous flat floor, `GAME_FLOOR_TOP`) debug-spawns one of each new behaviour through
// `enemySpawner.spawn`/`applyDamageToSprite` and steps frames with the loop asleep, as `miniboss-custodian.mjs`
// does. Three beats, each its own screen so the camera's `isOnscreen` attack gate sees the hero beside it:
// (a) x 300, `enemy_armored_bot`: it reaches attack range at spawn, winds up (380 ms), then its `charge`
//     consumes `chargeSpeed` (150 px/s) toward the hero, moving it off its spawn x (`shot-armored-charge.png`);
// (b) x 900, `enemy_laser_eye`: the 400 ms telegraph (`attack_windup`, `shot-beam-telegraph.png`), then the
//     timed line hitbox goes active (`shot-beam-active.png`);
// (c) x 1500, `enemy_shield_drone`, facing forced right (shield covers the right, gap on the left):
//     a front bullet (arriving from the right) clashes for no damage, the same bullet from behind (the
//     left) lands (`shot-shield-front-blocked.png`, `shot-shield-back-hit.png`), and on a fresh second
//     drone a charged front bullet (damage 2, the buster clash rule) punches through;
// (d) V11-05, x 2300: a laser eye hits a hero 200px away along the lane it drew (`shot-beam-lane-active.png`),
//     and a 90-frame pause in its windup freezes it there with its warning kept;
// (e) V11-05: an unseen shock hopper, bouncer and drone travel, turn at both limits and stay inside them.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

export async function runEnemyBehaviorLabScenario(name, { outputDir, storyUrl, waitForState }) {
  const dir = path.join(outputDir, name)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 448, height: 252 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  const capture = async (label) => {
    await page.locator('canvas').screenshot({ path: path.join(dir, `shot-${label}.png`) })
  }
  const evidence = {}

  await page.addInitScript(() =>
    localStorage.setItem('save.v1', JSON.stringify({ tutorialCleared: true, progressionWorld: { progressionMode: 'classic' } }))
  )
  try {
    await page.goto(`${storyUrl}&startScene=StageSelect`)
    await waitForState(page, (state) => state.scene === 'StageSelect', 15000)
    await page.evaluate(() => window.__phaserGame.scene.getScene('StageSelect').scene.start('Game', { stageId: 'mechanics_lab' }))
    await waitForState(page, (state) => state.scene === 'Game' && state.stageRuntime?.stageId === 'mechanics_lab', 15000, 'lab loaded')
    await page.evaluate(() => { window.stageDebug?.skipStageIntro?.(); window.stageDebug?.skipDialogue?.() })

    // (a) armored_bot: charge consumes chargeSpeed, leaving its spawn.
    const charge = await page.evaluate(async () => {
      const game = window.__phaserGame.scene.getScene('Game')
      const hero = game.player
      hero.setPosition(260, 214)
      hero.body?.setVelocity?.(0, 0)
      const entity = game.enemySpawner.spawn('enemy_armored_bot', 320, 180)
      const loop = window.__phaserGame.loop
      if (loop.running) loop.sleep()
      for (let i = 0; i < 40; i += 1) window.stageDebug.replayInputs([{ frame: 0, held: [] }, { frame: 1, held: [] }])
      const spawnX = entity.sprite.x
      let sawWindup = false
      let activeStartX = null
      let activeEndX = null
      let maxDelta = 0
      for (let i = 0; i < 200; i += 1) {
        window.stageDebug.replayInputs([{ frame: 0, held: [] }, { frame: 1, held: [] }])
        if (!entity.sprite.active) break
        if (entity.state === 'attack_windup') sawWindup = true
        if (entity.state === 'attack_active') {
          if (activeStartX === null) activeStartX = entity.sprite.x
          activeEndX = entity.sprite.x
          maxDelta = Math.max(maxDelta, Math.abs(entity.sprite.x - spawnX))
        }
        if (sawWindup && activeEndX !== null && entity.state !== 'attack_active' && entity.state !== 'attack_windup') break
      }
      loop.wake()
      return { spawnX, activeStartX, activeEndX, maxDelta, sawWindup, finalState: entity.state, chargeSpeed: entity.definition.attack.chargeSpeed }
    })
    evidence.armoredBotCharge = charge
    await capture('armored-charge')
    assert.ok(charge.sawWindup, 'the charge telegraphs (attack_windup) before it moves')
    assert.ok(charge.maxDelta >= 8, `it left its spawn during the charge (moved ${charge.maxDelta}px of a possible ${charge.chargeSpeed * 0.26}px)`)

    // (b) laser_eye: a 400 ms telegraph, then the timed line hitbox.
    const beam = await page.evaluate(async () => {
      const game = window.__phaserGame.scene.getScene('Game')
      const hero = game.player
      hero.setPosition(780, 214)
      hero.body?.setVelocity?.(0, 0)
      const entity = game.enemySpawner.spawn('enemy_laser_eye', 900, 214)
      const loop = window.__phaserGame.loop
      if (loop.running) loop.sleep()
      let windupFrames = 0
      let sawWindup = false
      let sawActive = false
      for (let i = 0; i < 200; i += 1) {
        window.stageDebug.replayInputs([{ frame: 0, held: [] }, { frame: 1, held: [] }])
        if (!entity.sprite.active) break
        if (entity.state === 'attack_windup') {
          sawWindup = true
          windupFrames += 1
        }
        if (entity.state === 'attack_active' && !sawActive) {
          sawActive = true
        }
        if (sawActive) break
      }
      loop.wake()
      return { sawWindup, sawActive, windupFrames, windupMs: entity.definition.attack.windupMs, finalState: entity.state }
    })
    evidence.laserEyeBeam = beam
    await capture('beam-telegraph')
    assert.ok(beam.sawWindup, 'the beam telegraphs first')
    assert.equal(beam.windupMs, 400, 'the telegraph is 400 ms')
    assert.ok(beam.sawActive, 'the timed line hitbox goes active after the telegraph')
    await capture('beam-active')

    // (c) shield_drone: a front bullet clashes, the same bullet from behind lands, a charged front bullet
    // punches through (the buster clash rule mirrored on damage: SHIELD_PUNCH_THROUGH_DAMAGE = 2).
    const shield = await page.evaluate(async () => {
      const game = window.__phaserGame.scene.getScene('Game')
      const hero = game.player
      hero.setPosition(1460, 214)
      hero.body?.setVelocity?.(0, 0)
      const entity = game.enemySpawner.spawn('enemy_shield_drone', 1500, 150)
      entity.facing = 1 // shield covers its right (the front), gap on the left (the back)
      const hp0 = entity.combat.currentHp
      // EnemyCombat's own knockback path calls `.clone().scale()` (a real Phaser.Math.Vector2 normally);
      // a hit the shield does not block reaches it, so this stands in for one without importing Phaser.
      const vec = (x, y) => ({ x, y, clone() { return vec(this.x, this.y) }, scale(s) { this.x *= s; this.y *= s; return this } })
      // The generic AI drifts `facing` toward the hero on its own each real frame (`advanceTime` below
      // runs it); re-forcing it right before each hit keeps the fixture's "shield covers the right" fact
      // true regardless, so each hit tests only the shield arc, not the AI's facing.
      const faceRight = () => { entity.facing = 1 }
      faceRight()
      // A shot travelling left (knockback.x < 0) arrives at the drone from its right: the front.
      const frontBlocked = game.enemySpawner.applyDamageToSprite(entity.sprite, {
        amount: 1,
        type: 'bullet',
        knockback: vec(-120, -20),
        sourceId: 'lab_front'
      })
      const hpAfterFront = entity.combat.currentHp
      // The drone's own `invulnerabilityMs` (80) would otherwise swallow the next hit outright: each real
      // hit waits it out first, same as a player would between two separate shots landing.
      await window.advanceTime(90)
      faceRight()
      // The same shot travelling right (knockback.x > 0) arrives from the left: the back, through the gap.
      const backHit = game.enemySpawner.applyDamageToSprite(entity.sprite, {
        amount: 1,
        type: 'bullet',
        knockback: vec(120, -20),
        sourceId: 'lab_back'
      })
      const hpAfterBack = entity.combat.currentHp
      // A fresh second drone for the punch-through: its own `invulnerabilityMs` window (just spent on the
      // first drone's two hits above) never enters into this one at all.
      const puncher = game.enemySpawner.spawn('enemy_shield_drone', 1540, 150)
      puncher.facing = 1
      const punchHp0 = puncher.combat.currentHp
      const chargedFront = game.enemySpawner.applyDamageToSprite(puncher.sprite, {
        amount: 2,
        type: 'bullet',
        knockback: vec(-120, -20),
        sourceId: 'lab_charged_front'
      })
      const hpAfterChargedFront = puncher.combat.currentHp
      return { hp0, hpAfterFront, hpAfterBack, punchHp0, hpAfterChargedFront, frontBlocked, backHit, chargedFront }
    })
    evidence.shieldDrone = shield
    await capture('shield-front-blocked')
    assert.equal(shield.hpAfterFront, shield.hp0, 'a front shot clashes: no damage')
    assert.equal(shield.hpAfterBack, shield.hp0 - 1, 'the same shot from behind lands')
    await capture('shield-back-hit')
    assert.equal(shield.hpAfterChargedFront, shield.punchHp0 - 2, 'a charged front shot punches through')

    // (d) V11-05 the beam reaches what it fires at: a hero standing 200px away is hit once, through the lane
    // the warning line drew, and a pause in the middle of the windup neither fires it nor eats the warning.
    const lane = await page.evaluate(async () => {
      const game = window.__phaserGame.scene.getScene('Game')
      const hero = game.player
      const loop = window.__phaserGame.loop
      const step = () => window.stageDebug.replayInputs([{ frame: 0, held: [] }, { frame: 1, held: [] }])
      for (const entry of game.enemySpawner.getEntities()) game.enemySpawner.applyDamageToSprite(entry.sprite, { amount: 999, type: 'explosive' })
      hero.setPosition(2100, 214)
      hero.body?.setVelocity?.(0, 0)
      if (loop.running) loop.sleep()
      for (let i = 0; i < 90; i += 1) step()
      game.newPlayerRuntime?.resetForRespawn?.(0)
      const entity = game.enemySpawner.spawn('enemy_laser_eye', 2300, 210)
      const hits = []
      const damage = entity.context.applyDamageToPlayer
      entity.context.applyDamageToPlayer = (request) => { const result = damage(request); hits.push(result.accepted); return result }
      let windupFrames = 0
      let pausedFrames = 0
      let activeAtFrame = -1
      const pausedStates = new Set()
      for (let i = 0; i < 260 && activeAtFrame < 0; i += 1) {
        step()
        if (entity.combat.getAttackPhase(entity.context.now()) === 'windup') windupFrames += 1
        if (entity.state === 'attack_active') activeAtFrame = i
        if (windupFrames === 12 && pausedFrames === 0) {
          const before = entity.context.now()
          game.setPaused(true)
          for (; pausedFrames < 90; pausedFrames += 1) { step(); pausedStates.add(entity.state) }
          game.setPaused(false)
          window.__pauseClock = { before, after: entity.context.now(), hitsWhilePaused: hits.length }
        }
      }
      const rect = entity.combat.getActiveHitboxRect(entity.facing)
      window.__laneLoop = loop
      return { windupFrames, pausedFrames, pausedStates: [...pausedStates], clock: window.__pauseClock, activeAtFrame, hits, heroX: hero.x, eyeX: entity.sprite.x, rect: rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height } }
    })
    evidence.beamLane = lane
    await capture('beam-lane-active')
    await page.evaluate(() => window.__laneLoop.wake())
    assert.equal(lane.pausedFrames, 90, 'the pause landed inside the windup')
    assert.deepEqual(lane.pausedStates, ['attack_windup'], 'the enemy stands still in its windup while paused')
    assert.equal(lane.clock.hitsWhilePaused, 0, 'nothing hits a paused hero')
    assert.ok(lane.clock.after - lane.clock.before < 40, `enemy time stood still (${lane.clock.after - lane.clock.before} ms over 90 frames)`)
    assert.ok(lane.windupFrames >= 23 && lane.windupFrames <= 26, `the whole 400 ms warning still showed (${lane.windupFrames} live frames)`)
    assert.ok(lane.rect.width >= 230 && lane.rect.x <= lane.heroX, `the lane covers the hero (${JSON.stringify(lane.rect)})`)
    assert.deepEqual(lane.hits, [true], 'a standing hero 200px away is hit, once')

    // (e) V11-05 movement: an unseen hopper really travels and an unseen drone patrols; both turn at their limits.
    const patrol = await page.evaluate(async () => {
      const game = window.__phaserGame.scene.getScene('Game')
      const loop = window.__phaserGame.loop
      const step = () => window.stageDebug.replayInputs([{ frame: 0, held: [] }, { frame: 1, held: [] }])
      for (const entry of game.enemySpawner.getEntities()) game.enemySpawner.applyDamageToSprite(entry.sprite, { amount: 999, type: 'explosive' })
      if (loop.running) loop.sleep()
      const x0 = game.player.x + 260
      const walkers = ['enemy_shock_hopper', 'enemy_bouncer', 'enemy_drone'].map((typeKey) => {
        const entity = game.enemySpawner.spawn(typeKey, x0, typeKey === 'enemy_drone' ? 90 : 185)
        return { typeKey, entity, range: entity.patrolRange, min: Infinity, max: -Infinity, turns: 0, lastX: x0, dir: 0, states: new Set() }
      })
      for (let i = 0; i < 280; i += 1) {
        step()
        for (const walker of walkers) {
          const x = walker.entity.sprite.x
          const dir = Math.sign(Math.round((x - walker.lastX) * 100))
          if (dir !== 0 && walker.dir !== 0 && dir !== walker.dir) walker.turns += 1
          if (dir !== 0) walker.dir = dir
          walker.lastX = x
          walker.min = Math.min(walker.min, x)
          walker.max = Math.max(walker.max, x)
          walker.states.add(walker.entity.state)
        }
      }
      loop.wake()
      return walkers.map(({ typeKey, range, min, max, turns, states }) => ({ typeKey, range, min, max, turns, states: [...states] }))
    })
    evidence.patrol = patrol
    await capture('patrol')
    for (const walker of patrol) {
      assert.ok(!walker.states.includes('chase'), `${walker.typeKey} never saw the hero (${walker.states})`)
      assert.ok(walker.max - walker.min >= 60, `${walker.typeKey} covers ground (${(walker.max - walker.min).toFixed(1)}px)`)
      assert.ok(walker.min >= walker.range.minX - 2 && walker.max <= walker.range.maxX + 2, `${walker.typeKey} stays in its range (${JSON.stringify(walker)})`)
      assert.ok(walker.turns >= 2, `${walker.typeKey} turns at both limits (${walker.turns})`)
    }

    if (errors.length > 0) {
      fs.writeFileSync(path.join(dir, 'errors.json'), JSON.stringify(errors, null, 2))
      throw new Error(`Smoke test found browser errors in ${dir}`)
    }
    fs.writeFileSync(path.join(dir, 'evidence.json'), JSON.stringify(evidence, null, 2))
  } finally {
    await browser.close()
  }
}
