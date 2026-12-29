import test from 'node:test'
import assert from 'node:assert/strict'
import { BossProjectileController, buildBossSpreadAngles } from '../src/boss/framework/BossProjectileController'
import { BossAttackController } from '../src/boss/framework/BossAttackController'
import { getBossDefinitionById } from '../src/boss/config'
import { toAttackPatternFromDefinition } from '../src/boss/framework/bossDefinitionMapper'
import { planBossTelegraph } from '../src/boss/telegraphPlan'

function createProjectileGroup() {
  const members: any[] = []
  return {
    members,
    getTotalUsed() {
      return members.length
    },
    getLength() {
      return 80
    },
    children: {
      iterate(callback: (child: any) => unknown) {
        members.forEach((member) => callback(member))
      }
    }
  }
}

function createControllerHarness(options: {
  isControllerDriven: boolean
  spawnSequence?: Array<any | null>
}) {
  let now = 0
  const requests: any[] = []
  const hazards: string[] = []
  const player = { x: 24, y: 64 }
  let phaseIndex = 0
  const group = createProjectileGroup()
  const origin = { x: 96, y: 64, active: true }
  const body = { velocityX: 0, setVelocityX(value: number) { body.velocityX = value } }
  const spawnSequence = [...(options.spawnSequence ?? [{}, {}])]

  const controller = new BossProjectileController({
    projectileSystem: {
      spawn(request: any) {
        requests.push(request)
        const result = spawnSequence.length > 0 ? spawnSequence.shift() ?? null : {}
        if (result) {
          group.members.push(result)
        }
        return result as any
      }
    } as any,
    projectileGroup: group as any,
    getNow: () => now,
    isEncounterActive: () => true,
    isControllerDriven: () => options.isControllerDriven,
    getPlayerPosition: () => player,
    getPhaseIndex: () => phaseIndex,
    getBossOrigin: () => origin as any,
    getBossMovementBody: () => body as any,
    getTrailTint: () => 0x55ccff,
    createTrailEmitter: () => null,
    spawnHazard: (id) => hazards.push(id)
  })

  return {
    controller, hazards,
    requests,
    body,
    player,
    setPhase(value: number) {
      phaseIndex = value
    },
    update(value: number) {
      const delta = value - now
      now = value
      controller.update(now, delta)
    },
    setNow(value: number) {
      now = value
    }
  }
}

test('buildBossSpreadAngles returns a centered spread', () => {
  assert.deepEqual(buildBossSpreadAngles(3, 0.3), [-0.15, 0, 0.15])
  assert.deepEqual(buildBossSpreadAngles(1, 0.3), [0])
})

test('BossProjectileController has no watchdog: an attack that spawns nothing forces no bullet (prompt 07 7.1)', () => {
  const harness = createControllerHarness({
    isControllerDriven: true,
    spawnSequence: [null, {}]
  })

  harness.controller.startLoop()
  harness.controller.onBossAttack(
    {
      name: 'spark shot',
      state: 'shoot',
      description: 'Projectile attack',
      telegraph: { telegraphMs: 200, warningFx: 'glow', anchor: 'self' },
      executeMs: 3000,
      cooldownMs: 0
    },
    { hit: { damageAmount: 1 } }
  )
  assert.equal(harness.controller.getPendingTelegraphs().length, 1, 'the attack is in its wind-up')
  assert.equal(harness.controller.getPendingTelegraphs()[0].executeAt - harness.controller.getPendingTelegraphs()[0].startedAt, 200)

  harness.setNow(200)
  harness.controller.update(200, 16)
  assert.equal(harness.controller.getPendingTelegraphs().length, 0, 'the wind-up ends when the attack executes')
  harness.setNow(1700)
  harness.controller.update(1700, 16)

  assert.equal(harness.requests.length, 1, 'only the attack itself tried to spawn')
})

test('BossProjectileController timer loop does not fire while paused and resumes on unpause', () => {
  const harness = createControllerHarness({
    isControllerDriven: false,
    spawnSequence: [{}]
  })

  harness.controller.startLoop()
  harness.controller.onPauseChanged(true)
  harness.setNow(1300)
  harness.controller.update(1300, 16)
  assert.equal(harness.requests.length, 0)

  harness.controller.onPauseChanged(false)
  harness.setNow(1499)
  harness.controller.update(1499, 16)
  assert.equal(harness.requests.length, 0)

  harness.setNow(1501)
  harness.controller.update(1501, 16)
  assert.equal(harness.requests.length, 1)
  assert.equal(harness.requests[0].direction, -1)
  assert.equal(harness.requests[0].speed, 260)
})

function warning(harness: ReturnType<typeof createControllerHarness>) {
  const [pending] = harness.controller.getPendingTelegraphs()
  return planBossTelegraph({ ...pending.attack, spawnPlan: pending.spawns }, {
    boss: { x: 96, top: 32, bottom: 64 },
    muzzle: { x: 96 + 12 * pending.direction, y: 48 },
    facing: pending.direction,
    hero: harness.player,
    floorY: 80
  })
}

test('V12-01: a fast stream and volley retain shot count, scaled spacing and launch phase across a transition', () => {
  for (const [boss, id, count, interval] of [
    ['pyro_maw', 'serpent_stream', 10, 45],
    ['tide_reaver', 'lance_volley', 3, 75]
  ] as const) {
    const base = getBossDefinitionById(boss)!.attacks.find((entry) => entry.id === id)!
    const actions = new BossAttackController([base])
    const ctx = { distanceToPlayer: 90, phaseIndex: 1, speedMultiplier: 2, rng: () => 0.5, bossGrounded: true } as any
    const attack = actions.tryStartAttack(ctx, 30)!
    const h = createControllerHarness({ isControllerDriven: true })
    h.controller.startLoop()
    h.setPhase(1)
    h.controller.onBossAttack(toAttackPatternFromDefinition(attack), attack)
    h.setPhase(0)
    assert.equal(warning(h).durationMs, 180)
    h.update(179)
    assert.equal(h.requests.length, 0)
    h.update(187) // late frame must not shift all remaining shots
    assert.equal(h.requests.length, 1)
    for (let i = 1; i < count; i += 1) {
      h.update(180 + interval * i - 1)
      assert.equal(h.requests.length, i)
      h.update(180 + interval * i)
      assert.equal(h.requests.length, i + 1)
    }
    h.update(180 + attack.activeTime + attack.recoveryTime + 1000)
    assert.equal(h.requests.length, count)
  }
})

test('V12-02: each warning ray matches its projectile in both facings, with custom and mixed spreads', () => {
  for (const facing of [-1, 1]) {
    for (const spawns of [['slow_bullet'], ['dart_spread'], ['arc_shards', 'slow_bullet']]) {
      const h = createControllerHarness({ isControllerDriven: true })
      h.controller.startLoop()
      h.player.x = 96 + facing * 60
      h.controller.onBossAttack({
        name: 'test', description: '', state: 'shoot', spawns, executeMs: 240, cooldownMs: 300,
        telegraph: { telegraphMs: 200, warningFx: 'fan-lines', anchor: 'target' }
      }, { params: { count: 5, spread: 0.72 } })
      h.player.x = 96 - facing * 60
      h.player.y = 0
      const { lines } = warning(h)
      h.update(200)
      assert.equal(h.requests.length, spawns[0] === 'slow_bullet' ? 1 : 4 + spawns.length)
      assert.equal(lines.length, h.requests.length)
      lines.forEach(({ x1, y1, x2, y2 }, i) => {
        const { x, y, velocity } = h.requests[i]
        assert.deepEqual([x1, y1], [x, y])
        assert.equal(Math.sign(velocity.x), facing)
        assert.ok(Math.abs(Math.atan2(y2 - y1, x2 - x1) - Math.atan2(velocity.y, velocity.x)) < 1e-9)
      })
      if (lines.length > 1) assert.ok(Math.abs(Math.abs(h.requests[0].velocity.y) / 240 - Math.sin(0.36)) < 1e-9)
    }
  }
})

test('V12-03/06: Rail Shot keeps the locked bolt and orb. Storm Grid starts one immediate rail tell', () => {
  for (const id of ['rail_shot', 'storm_grid']) {
    const attack = getBossDefinitionById('volt_hopper')!.attacks.find((entry) => entry.id === id)!
    const h = createControllerHarness({ isControllerDriven: true })
    h.controller.startLoop()
    h.controller.onBossAttack(toAttackPatternFromDefinition(attack), attack)
    if (id === 'storm_grid') {
      assert.deepEqual(h.hazards, ['storm_grid'])
      assert.equal(warning(h).durationMs, 600)
      h.update(attack.windupTime)
      assert.deepEqual(h.hazards, ['storm_grid'])
      assert.equal(h.requests.length, 0)
      assert.equal(h.controller.getPendingTelegraphs().length, 0)
      continue
    }
    const marker = { group: 'floor_marker', x: 24, y: 80, follow: 'none' }
    assert.deepEqual(warning(h).marks[0], marker)
    h.player.x = 164
    h.update(attack.windupTime - 1)
    assert.deepEqual(warning(h).marks[0], marker)
    assert.equal(h.requests.length, 0)
    h.update(attack.windupTime)
    assert.equal(h.controller.getPendingTelegraphs().length, 0)
    assert.equal(h.requests.length, 2)
    const [bolt, orb] = h.requests
    assert.equal(bolt.x, 24)
    assert.ok(bolt.y < h.player.y && bolt.velocity.y > 0)
    assert.equal(bolt.velocity.x, 0)
    if (orb) {
      assert.equal(orb.id, 'boss_static_orb')
      assert.ok(orb.velocity.x < 0 && Math.abs(orb.velocity.y) < 1e-9)
      assert.equal(orb.y, 48)
    }
  }
})
