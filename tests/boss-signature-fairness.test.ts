import test from 'node:test'
import assert from 'node:assert/strict'
import { getBossDefinitionById } from '../src/boss/config'
import { BOSS_ROOM_FLOOR_Y as floor, bossRoomAnchorXs } from '../src/boss/bossRoomLayout'
import { resolveDesperationArena } from '../src/boss/fightBeats'
import { BossAttackController } from '../src/boss/framework/BossAttackController'
import { TimedAttackModule } from '../src/boss/framework/AttackModules'
import type { AttackContext } from '../src/boss/framework/types'
import { createBossHazard, hazardBodyRect, type BossHazard, type HazardPiece } from '../src/boss/hazards/hazardSpawners'
import { SIGNATURES, type SignatureId } from '../src/boss/hazards/signatureSpawners'
import { rectsOverlap, type BossRect } from '../src/bosses/bossBodies'
import { BossMotionController } from '../src/bosses/BossMotionController'
import { getBossRoomGateX } from '../src/content/stageArenaLayout'
import { BOSS_COMBAT_PROFILES, resolveBossAnchorX } from '../src/bosses/bossCombatProfiles'
import { FINAL_STAGE_ID, TUTORIAL_STAGE_ID, getCampaignStage, getRobotMasterStages } from '../src/content/campaign'
import { conveyorCarryAt } from '../src/mechanics/conveyor'
import { PLAYER_BODY_PROFILES } from '../src/player/PlayerBodyProfiles'
import { PLAYER_GAMEPLAY_CONFIG, FEEL_FRAME_MS } from '../src/player/config'

const movement = PLAYER_GAMEPLAY_CONFIG.movement
const { stand, crouch } = PLAYER_BODY_PROFILES
const dt = FEEL_FRAME_MS / 1000
const reaction = 250
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
const stages = [getCampaignStage(TUTORIAL_STAGE_ID), ...getRobotMasterStages(), getCampaignStage(FINAL_STAGE_ID)]
const promised: Record<SignatureId, [number, number]> = {
  giga_hop: [700, 700], ignition_dash: [600, 700], riptide_crash: [650, 800], storm_grid: [750, 650],
  crustquake: [650, 850], vector_slice: [550, 600], toxic_slide: [650, 750], turbine_slice: [600, 700],
  frost_draw: [480, 650], lockdown_pulse: [800, 900]
}
type Start = { x: number; feet: number }

function roomOf(stage: typeof stages[number]) {
  const { bossRoom, midPlatforms, floorGaps, conveyors } = stage.arena
  const left = bossRoom.x
  const right = left + bossRoom.width
  const gate = getBossRoomGateX(bossRoom) + 6 // StageBuilder's 12px barrier
  const platforms = midPlatforms.filter((p) => p.x >= left && p.type !== 'passThrough').map((p) => ({
    left: p.x - p.width / 2, right: p.x + p.width / 2, top: p.y - (p.height ?? 8) / 2,
    bottom: p.y + (p.height ?? 8) / 2, oneWay: (p.type ?? 'oneWay') === 'oneWay'
  }))
  let x = gate
  for (const gap of (floorGaps ?? []).filter((g) => g.x >= left).sort((a, b) => a.x - b.x)) {
    platforms.push({ left: x, right: gap.x, top: floor, bottom: Infinity, oneWay: false })
    x = gap.x + gap.width
  }
  platforms.push({ left: x, right, top: floor, bottom: Infinity, oneWay: false })
  const starts: Start[] = []
  const half = stand.width / 2
  const blocked = (x: number, feet: number) => platforms.some((p) => !p.oneWay &&
    feet > p.top && feet - stand.height < p.bottom && x + half > p.left && x - half < p.right)
  for (const feet of new Set(platforms.map((p) => p.top))) {
    // The shaft walls end at the world ceiling. There is no standing room above them.
    if (feet < 0) continue
    const xs = new Set<number>([gate + half])
    for (let x = left + half; x <= right - half; x += 8) xs.add(x)
    for (const p of platforms) {
      xs.add(p.left + half)
      xs.add(p.right - half)
      xs.add(p.left - half)
      xs.add(p.right + half)
    }
    for (const x of xs) {
      if (x < gate + half || x > right - half || blocked(x, feet)) continue
      if (platforms.some((p) => p.top === feet && x + half > p.left && x - half < p.right)) starts.push({ x, feet })
    }
  }
  return { left, right, gate, starts, platforms, conveyors: conveyors ?? [] }
}

type Room = ReturnType<typeof roomOf>
const gapCentre = (a: HazardPiece, b: HazardPiece) => (a.x + a.size!.width / 2 + b.x - b.size!.width / 2) / 2

// Construct a continuous witness with ordinary held inputs. The player observes the previews once,
// never teleports between frames or resets velocity between rounds. No air dash, grace or damage lock.
function survives(hazard: BossHazard, room: Room, start: Start, facing: number, idle: boolean): boolean {
  const id = hazard.id as SignatureId
  const c = SIGNATURES[id]
  let { x, feet } = start
  let vx = 0
  let vy = 0
  let grounded = true
  const env = { hero: null as BossRect | null, boss: { x: room.left, y: floor } }
  const tell = hazard.sample(0, env).pieces
  const inward = x < (room.left + room.right) / 2 ? 1 : -1
  let target = x
  let jumpAt = Infinity
  let jumped = false
  switch (id) {
    case 'giga_hop': target = tell[0].x + inward * 60; break
    case 'riptide_crash':
    case 'crustquake':
      target = gapCentre(tell[0], tell[1])
      // A channel lip cannot be walked up. Jump only if the route meets a cut.
      if (room.platforms.some((p) => p.top > floor && p.left < Math.max(target, x) + 8 && p.right > Math.min(target, x) - 8)) jumpAt = reaction
      break
    case 'toxic_slide':
      target = tell.find((p) => p.cue === 'safe')!.x
      if (Math.abs(target - x) > 64) jumpAt = reaction
      break
    case 'lockdown_pulse': target = gapCentre(tell[0], tell[1]); break
    case 'vector_slice':
      jumpAt = c.tell + Math.abs(tell[0].x - x) / SIGNATURES.vector_slice.speed * 1000 - 350
      break
    case 'ignition_dash':
    case 'turbine_slice': {
      const distance = facing > 0 ? x - room.left : room.right - x
      jumpAt = c.tell + distance / SIGNATURES[id].speed * 1000 - 300
      if (id === 'turbine_slice') {
        if (feet < floor && distance > 200) {
          target = x + inward * 100
          jumpAt = Infinity
        } else if (feet === floor && x - room.left < 24) {
          // Clear the underside of the shaft wall before jumping.
          target = room.left + 48
          jumpAt = Math.max(jumpAt + facing * (target - x) / SIGNATURES.turbine_slice.speed * 1000, reaction + 150)
        }
      }
      break
    }
  }

  for (let step = 0; step < 600; step++) {
    const t = step * FEEL_FRAME_MS
    const react = !idle && t >= reaction
    const profile = react && id === 'frost_draw' && grounded ? crouch : stand
    const half = profile.width / 2
    x = clamp(x, room.gate + half, room.right - half)
    env.hero = { x: x - half, y: feet - profile.height, width: profile.width, height: profile.height }
    const frame = hazard.sample(t, env)
    if (frame.done) return true
    for (const piece of frame.pieces) {
      const body = hazardBodyRect(piece)
      if (body && rectsOverlap(env.hero, body)) return false
    }
    if (id === 'storm_grid' && frame.pieces.length) {
      const dark = frame.pieces.find((p) => p.cue === 'dark')!
      // Stay near the shared boundary of the two lanes.
      const boundary = dark.x + (dark.x === (room.left + room.right) / 2 ? -inward : inward) * dark.size!.width / 2
      target = boundary + Math.sign(dark.x - boundary) * 24
    }
    if (id === 'lockdown_pulse' && t >= c.tell + SIGNATURES.lockdown_pulse.delay) target = gapCentre(tell[2], tell[3])
    const axis = react && Math.abs(target - x) > 5 && id !== 'vector_slice' ? Math.sign(target - x) : 0
    const belt = conveyorCarryAt(room.conveyors, { left: x - half, right: x + half, top: feet - profile.height, bottom: feet }, grounded)
    const accel = grounded ? axis ? movement.accel : movement.decel : movement.airAccel
    vx += clamp(axis * movement.runSpeed + belt.speed - vx, -accel * dt, accel * dt)
    const launch = react && grounded && !jumped && t >= jumpAt
    if (launch) {
      jumped = true
      vy = movement.jumpVelocity
    }
    vy = Math.min(movement.terminalVelocity, vy + movement.gravity * dt * (vy < 0 && !launch ? movement.jumpHoldGravityScale : 1))
    let nextX = clamp(x + vx * dt, room.gate + half, room.right - half)
    for (const p of room.platforms) {
      if (p.oneWay || feet <= p.top || feet - profile.height >= p.bottom) continue
      if (x + half <= p.left && nextX + half > p.left) { nextX = p.left - half; vx = 0 }
      if (x - half >= p.right && nextX - half < p.right) { nextX = p.right + half; vx = 0 }
    }
    x = nextX
    let nextY = feet + vy * dt
    grounded = false
    for (const p of room.platforms) {
      if (x - half >= p.right || x + half <= p.left) continue
      if (feet <= p.top && nextY >= p.top) { nextY = p.top; vy = 0; grounded = true }
      if (!p.oneWay && feet - profile.height >= p.bottom && nextY - profile.height < p.bottom) {
        nextY = p.bottom + profile.height
        vy = 0
      }
    }
    feet = nextY
    if (feet > floor + 16) throw new Error('Hero fell through the room')
  }
  throw new Error('signature never finished')
}

const context: AttackContext = {
  nowMs: 0, dtMs: FEEL_FRAME_MS, bossPosition: { x: 100, y: floor }, playerPosition: { x: 124, y: floor },
  distanceToPlayer: 24, lineOfSight: true, isPlayerTooClose: true, phaseIndex: 0, speedMultiplier: 1,
  thinkTimeMultiplier: 1, bossGrounded: true, rng: () => 0.99
}

for (const stage of stages) {
  test(`V12-06 ${stage.bossId} has a route from every surface, facing and phase`, () => {
    const def = getBossDefinitionById(stage.bossId)!
    const signatures = def.attacks.filter((attack) => attack.signature)
    assert.equal(signatures.length, 1)
    const attack = signatures[0]
    const id = attack.signature!
    const room = roomOf(stage)
    assert.ok(room.starts.length >= 50)
    const profile = BOSS_COMBAT_PROFILES[stage.bossId].room
    const actions = new BossAttackController(def.attacks)
    actions.setUnlockedAttacks([])
    let skipped = 0
    for (const [phaseIndex, phase] of def.phases.entries()) {
      const ctx = { ...context, phaseIndex, speedMultiplier: phase.speedMultiplier ?? 1 }
      actions.unlockAttacks(phase.unlockAttacks ?? [])
      actions.setSelectionDeck(phase.patternDeck ?? [])
      actions.setPhaseKit({ enabled: phase.attackEnabled, timing: phase.attackTiming })
      for (let i = 0; i < 9; i++) {
        const current = actions.tryStartAttack({ ...ctx, distanceToPlayer: [0, 90, 450][i % 3] }, 36)
        assert.ok(current)
        skipped = current.signature ? 0 : skipped + 1
        assert.ok(skipped < 3)
        actions.tick(10000, ctx)
        actions.tick(10000, ctx)
      }
      const module = new TimedAttackModule(attack)
      module.setTiming(phase.attackTiming?.[attack.id])
      module.Enter(ctx)
      const { windupTime, activeTime, recoveryTime } = module.definition
      assert.deepEqual([windupTime, recoveryTime], promised[id])
      assert.equal(module.Tick(windupTime + activeTime, ctx).phase, 'recovery')
      assert.equal(module.Tick(recoveryTime - 1, ctx).phase, 'recovery')
      assert.equal(module.Tick(1, ctx).phase, 'done')
      const fractions = phase.desperation ? resolveDesperationArena(profile).anchorFractions : profile.anchorFractions
      const bounds = bossRoomAnchorXs(stage.arena.bossRoom, [0, 1])
      const motion = new BossMotionController(profile)
      motion.setAnchorFractions(fractions)
      const aim = { bounds: { minX: bounds[0], maxX: bounds[1] }, playerY: floor - 12 }
      motion.beginAttack(0, module.definition, BOSS_COMBAT_PROFILES[stage.bossId].attacks[id],
        bounds[0], room.right - 8, floor - 3, aim)
      const locked = motion.signature!
      assert.equal(locked.id, id)
      const at = (t: number) => motion.update({
        nowMs: 10000, attackElapsedMs: t, bounds: aim.bounds, x: bounds[0], y: floor - 3, groundY: floor - 3,
        grounded: true, velocityX: 0, velocityY: 0, playerX: room.left + 8, playerY: floor
      })!
      const env = { hero: null, boss: { x: bounds[0], y: floor } }
      const marks = locked.sample(0, env).pieces
      if (id === 'giga_hop') assert.equal(at(windupTime).setX, marks[0].x)
      if (id === 'riptide_crash') assert.equal(at(650).setX, marks[2].x)
      if (id === 'vector_slice') {
        assert.equal(at(550).setX, marks[0].x)
        assert.equal(at(1650).setX! + marks[0].size!.width / 2, room.right - 72)
      }
      const open = at(windupTime + activeTime)
      const last = at(windupTime + activeTime + recoveryTime - 1)
      assert.equal(open.phase, 'recovery')
      assert.equal(last.phase, 'recovery')
      assert.equal(open.setX, last.setX)
      assert.equal(open.setY, floor - 3)
      assert.equal(last.setY, open.setY)
      assert.equal(last.velocityX, 0)
      for (const facing of [-1, 1] as const) {
        let hits = 0
        const failed: string[] = []
        for (const start of room.starts) {
          const hazard = createBossHazard({
            id, minX: room.left, maxX: room.right, heroX: start.x, heroY: start.feet - stand.height / 2,
            originX: facing > 0 ? bounds[0] : bounds[1], floorY: floor, muzzleY: floor - 24, ceilingY: 0,
            facing, anchorX: resolveBossAnchorX(fractions, bounds[0], bounds[1], start.x), damage: attack.hit.damageAmount
          })
          assert.equal(hazard.damage, id === 'giga_hop' ? 1 : 2)
          const env = { hero: null, boss: { x: start.x, y: floor } }
          const end = windupTime + activeTime
          assert.ok(hazard.sample(0, env).pieces.length)
          assert.ok(hazard.sample(windupTime - 1, env).pieces.every((p) => !p.body))
          assert.equal(hazard.sample(end, env).phase, 'recovery')
          assert.equal(hazard.sample(end + recoveryTime - 1, env).phase, 'recovery')
          assert.equal(hazard.sample(end + recoveryTime, env).done, true)
          if (!survives(hazard, room, start, facing, true)) hits++
          if (!survives(hazard, room, start, facing, false)) failed.push(`${start.x - room.left}/${start.feet}`)
        }
        assert.deepEqual(failed, [], `${id} phase ${phaseIndex} facing ${facing}, blocked x/feet: ${failed.join(' ')}`)
        assert.ok(hits * 3 >= room.starts.length, `${id}: only ${hits}/${room.starts.length} hit`)
      }
    }
  })
}

test('V12-06 room dimensions, moving fronts and second strikes match the previews', () => {
  const env = { hero: null, boss: { x: 400, y: floor } }
  const pieces = (id: SignatureId, t: number, heroY = floor) => createBossHazard({
    id, heroX: 80, heroY, minX: 0, maxX: 448, originX: 400, facing: -1,
    ceilingY: 0, floorY: floor, damage: 2, muzzleY: floor - 16
  }).sample(t, env).pieces
  const gap = (row: HazardPiece[]) => row[1].x - row[1].size!.width / 2 - row[0].x - row[0].size!.width / 2
  for (const [id, speed, height] of [['ignition_dash', 180, 28], ['turbine_slice', 220, 36], ['frost_draw', 260, 8]] as const) {
    const first = pieces(id, 700)[0]
    assert.equal(first.x - pieces(id, 1700)[0].x, speed)
    assert.equal(first.body?.height, height)
  }
  assert.equal(pieces('turbine_slice', 700, 104)[0].y, 104)
  assert.equal(pieces('turbine_slice', 700, 40)[0].y, 40)
  assert.equal(pieces('frost_draw', 480)[0].y, floor - 20)
  assert.equal(gap(pieces('riptide_crash', 1000)), 88)
  assert.equal(gap(pieces('crustquake', 850)), 96)
  const acid = pieces('toxic_slide', 650)
  assert.ok(acid[2].size!.width >= 96)
  assert.equal(pieces('toxic_slide', 1650)[1].body!.width - acid[1].body!.width, 120)
  const dark = (t: number) => pieces('storm_grid', t).findIndex((p) => p.cue === 'dark')
  for (const [start, tell] of [[0, 750], [970, 950]]) {
    assert.ok(dark(start) >= 0)
    assert.equal(dark(start), dark(start + tell))
    assert.equal(pieces('storm_grid', start + tell - 1).filter((p) => p.body).length, 0)
    assert.equal(pieces('storm_grid', start + tell).filter((p) => p.body).length, 2)
  }
  assert.notEqual(dark(0), dark(970))
  const waves = pieces('lockdown_pulse', 0)
  assert.ok(Math.abs(gapCentre(waves[0], waves[1]) - gapCentre(waves[2], waves[3])) <= 72)
  for (const i of [0, 1]) {
    const t = 800 + i * 900
    const row = pieces('lockdown_pulse', t).slice(2 * i)
    assert.equal(gap(row), 104)
    assert.equal(row[0].x, waves[2 * i].x)
    assert.ok(row[0].body)
    assert.equal(pieces('lockdown_pulse', t - 1)[2 * i].body, null)
  }
})

test('V12-06 scene uses the aim snapshot, masks room damage, then retires every zone on recovery or interruption', async () => {
  const { BossHazards } = await import('../src/scenes/game/BossHazards')
  const spec = {
    id: 'storm_grid' as const, minX: 0, maxX: 448, floorY: floor, ceilingY: 0, muzzleY: floor - 16,
    heroX: 8, originX: 400, facing: -1 as const, damage: 2
  }
  const hazard = createBossHazard(spec)
  const controller: { activeSignature?: { hazard: BossHazard; elapsedMs: number } } = { activeSignature: { hazard, elapsedMs: 0 } }
  const obstacle = (x: number) => ({ body: { center: { x }, gameObject: {}, enable: true, checkCollision: { none: false } } })
  const room = [obstacle(-80), obstacle(140), obstacle(308)]
  const zones: Array<{ enable: boolean; x: number }> = []
  const graphics = {
    clear() {}, destroy() {}, setDepth() { return this }, lineStyle() { return this }, fillStyle() { return this },
    fillRect() { return this }, strokeRect() { return this }, lineBetween() { return this }, strokePoints() { return this }, fillTriangle() { return this }
  }
  const sprite = {
    setOrigin() { return this }, setPosition() { return this }, setFrame() { return this }, setAlpha() { return this },
    setScale() { return this }, setFlipX() { return this }, setVisible() { return this }, setDepth() { return this },
    frame: { realWidth: 56, realHeight: 28 }, setCrop() { return this }, setDisplaySize() { return this }, destroy() {}
  }
  const scene = {
    activeBossRoom: { x: 0, width: 448 }, bossController: controller, hazards: { getChildren: () => room },
    physics: { add: { group: () => ({ add() {} }) } },
    add: {
      sprite: () => sprite, graphics: () => graphics,
      zone() {
        const body = {
          enable: true, x: 0, setAllowGravity() {}, setImmovable() {}, setSize() {},
          reset(x: number) { this.x = x }
        }
        zones.push(body)
        return { body, setSize() {}, setData() {}, destroy() { body.enable = false } }
      }
    }
  }
  const hazards = new BossHazards(scene as unknown as ConstructorParameters<typeof BossHazards>[0])
  hazards.spawn({ ...spec, id: 'charge_mine' }, 'previous')
  hazards.spawn({ ...spec, heroX: 440 }, 'Storm Grid')
  assert.equal(hazards.countActive(), 1)
  assert.deepEqual(room.map((o) => o.body.checkCollision.none), [false, true, true])
  room.push(obstacle(200))
  hazards.update(750)
  assert.equal(room[3].body.checkCollision.none, true)
  assert.deepEqual(zones.filter((z) => z.enable).map((z) => z.x), [224, 378])
  controller.activeSignature!.elapsedMs = 750
  hazards.update(1390)
  assert.ok(zones.every((z) => !z.enable))
  controller.activeSignature!.elapsedMs = 2140
  hazards.update(650)
  assert.ok(room.every((o) => !o.body.checkCollision.none && o.body.enable))
  assert.equal(hazards.countActive(), 0)
  controller.activeSignature!.elapsedMs = 0
  hazards.spawn(spec, 'Storm Grid')
  hazards.update(750)
  controller.activeSignature = undefined
  hazards.update(16)
  assert.ok(room.every((o) => !o.body.checkCollision.none))
  assert.ok(zones.every((z) => !z.enable))
  assert.equal(hazards.countActive(), 0)
})

test('V12-06 a deck that excludes the signature cannot postpone it across a phase change', () => {
  const def = getBossDefinitionById('omega_core')!
  const actions = new BossAttackController(def.attacks)
  const ctx = { ...context, distanceToPlayer: 90 }
  actions.setSelectionDeck(['directive_volley', 'core_ram'])
  assert.equal(actions.tryStartAttack(ctx, 36)?.id, 'directive_volley')
  actions.tick(10000, ctx)
  assert.equal(actions.tryStartAttack(ctx, 36)?.id, 'core_ram')
  actions.tick(10000, ctx)
  actions.setSelectionDeck(['override_cascade', 'core_ram'])
  actions.setPhaseKit({ enabled: def.phases[2].attackEnabled, timing: def.phases[2].attackTiming })
  assert.equal(actions.tryStartAttack(ctx, 100)?.id, 'lockdown_pulse')
})
