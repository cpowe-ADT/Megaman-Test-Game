import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EnemyCatalog } from '../src/enemy/EnemyCatalog.ts'
import { resolveEnemyBehaviorProfile } from '../src/enemy/EnemyBehaviorProfiles.ts'
import { AttackTimer } from '../src/enemy/attackTimer.ts'
import { EnemyClock } from '../src/enemy/enemyClock.ts'
import { easeShare, nextPatrolDirection, planHopVelocityX, resolvePatrolRange, HOP_CHASE_DROP, type HopPlan } from '../src/enemy/enemyMotion.ts'

const lerp = (from: number, to: number, share: number) => from + (to - from) * share

test('enemy easing closes the same distance per second at 60, 120 and 144 Hz, with the 60 Hz numbers unchanged', () => {
  for (const share of [0.18, 0.25, 0.35]) {
    assert.ok(Math.abs(easeShare(share, 1000 / 60) - share) < 1e-12, `${share} at 60 Hz`)
    const after = (hz: number) => {
      let speed = 0
      for (let frame = 0; frame < hz / 10; frame += 1) speed = lerp(speed, 100, easeShare(share, 1000 / hz))
      return speed
    }
    let shipped = 0
    for (let frame = 0; frame < 6; frame += 1) shipped = lerp(shipped, 100, share)
    assert.ok(Math.abs(after(60) - shipped) < 1e-9)
    assert.ok(Math.abs(after(120) - shipped) < 1e-9)
    // 144 Hz has no whole frame count in 100 ms: compare over 1/12 s (12 frames) with the closed form.
    let speed144 = 0
    for (let frame = 0; frame < 12; frame += 1) speed144 = lerp(speed144, 100, easeShare(share, 1000 / 144))
    assert.ok(Math.abs(speed144 - 100 * (1 - Math.pow(1 - share, 5))) < 1e-9)
  }
  assert.equal(easeShare(0.25, 0), 0)
  assert.ok(easeShare(0.25, 5000) <= 1)
})

const GROUND = { left: 0, right: 400, top: 236, bottom: 252 }
const hopper = EnemyCatalog.enemy_shock_hopper
/** The scene's 800 plus the body's own 800; a chase hop leaves the ground at 250 px/s. */
const AIR_MS = (2000 * 250) / 1600
const hop = (overrides: Partial<HopPlan>): HopPlan => ({
  solids: [GROUND],
  x: 200,
  halfWidth: hopper.collider.width / 2,
  floorTop: 236,
  direction: 1,
  speed: hopper.stats.speed,
  airMs: AIR_MS,
  rise: 250 ** 2 / (2 * 1600),
  maxDrop: HOP_CHASE_DROP,
  range: { minX: 0, maxX: 1000 },
  ...overrides
})

test('a hop travels at the speed it took off with; the shipped easing killed it in the air', () => {
  let speed = hopper.stats.speed
  let shipped = 0
  for (let ms = 0; ms < AIR_MS; ms += 1000 / 60) {
    speed = lerp(speed, 0, 0.25)
    shipped += speed / 60
  }
  assert.ok(shipped < 5, `the audit's claim: about 4px a hop (${shipped.toFixed(1)})`)
  assert.equal(planHopVelocityX(hop({})), hopper.stats.speed)
  assert.equal(planHopVelocityX(hop({ direction: -1 })), -hopper.stats.speed)
  assert.ok((hopper.stats.speed * AIR_MS) / 1000 > 20)
})

test('a hop never ends over a pit or outside its range', () => {
  for (const direction of [1, -1] as const) {
    for (let x = 6; x <= 394; x += 1) {
      const vx = planHopVelocityX(hop({ x, direction }))
      const landing = x + (vx * AIR_MS) / 1000
      assert.ok(landing - 6 >= GROUND.left - 0.01 && landing + 6 <= GROUND.right + 0.01, `from ${x} to ${landing}`)
    }
  }
  assert.equal(planHopVelocityX(hop({ x: 393 })), 0, 'at the edge it hops on the spot')
  const far = { left: 410, right: 600, top: 236, bottom: 252 }
  assert.equal(planHopVelocityX(hop({ x: 393, solids: [GROUND, far] })), 0, 'and does not jump a pit')
  const short = planHopVelocityX(hop({ range: { minX: 150, maxX: 210 } }))
  assert.ok(short > 0 && 200 + (short * AIR_MS) / 1000 <= 210.01, 'a range limit shortens the hop')
})

test('a hop may come down off a block, but not where the lower ground runs out', () => {
  const block = { left: 150, right: 210, top: 212, bottom: 236 }
  assert.ok(planHopVelocityX(hop({ solids: [GROUND, block], floorTop: 212 })) > 0)
  const cliff = { left: 0, right: 214, top: 236, bottom: 252 }
  const vx = planHopVelocityX(hop({ solids: [cliff, block], floorTop: 212 }))
  assert.ok(200 + (vx * AIR_MS) / 1000 + 6 <= 210.01, 'stays on the block')
})

test('an unaware flyer turns at both limits, walks home from outside them, and every family has a beat', () => {
  const range = resolvePatrolRange('flyer', 500)
  assert.deepEqual(range, { minX: 444, maxX: 556 })
  assert.deepEqual(resolvePatrolRange('flyer', 500, { minX: 480, maxX: 520 }), { minX: 480, maxX: 520 })
  let x = 500
  let direction: 1 | -1 = 1
  const seen = new Set<number>()
  for (let frame = 0; frame < 1200; frame += 1) {
    direction = nextPatrolDirection(x, direction, range, false)
    x += (direction * 52) / 60
    seen.add(direction)
    assert.ok(x >= range.minX && x <= range.maxX, `inside its limits at ${x}`)
  }
  assert.equal(seen.size, 2)
  assert.equal(nextPatrolDirection(700, 1, range, false), -1)
  assert.equal(nextPatrolDirection(700, -1, range, false), -1, 'no flip-flop outside the range')
  assert.equal(nextPatrolDirection(500, 1, range, true), -1, 'a wall turns it')
  assert.deepEqual(resolvePatrolRange('turret', 90, { minX: 0, maxX: 200 }), { minX: 90, maxX: 90 })
})

test('attacks, cooldowns and stuns resume where they were after a pause', () => {
  const clock = new EnemyClock()
  const timer = new AttackTimer(EnemyCatalog.enemy_laser_eye.attack)
  timer.begin(clock.read(5000))
  assert.equal(timer.phase(clock.read(5300)), 'windup')
  assert.equal(clock.hold(5300), true)
  assert.equal(clock.hold(9000), false, 'holding twice changes nothing')
  assert.equal(clock.read(60000), 5300, 'time stands still')
  assert.equal(clock.release(65300), true)
  assert.equal(timer.phase(clock.read(65300)), 'windup', 'a minute later the windup is still 300 ms old')
  assert.equal(timer.phase(clock.read(65399)), 'windup')
  assert.equal(timer.phase(clock.read(65400)), 'active', 'the last 100 ms still had to pass')
  assert.equal(clock.release(65400), false)
})

test('a hitch cannot skip a windup: one update moves enemy time by at most 100 ms', () => {
  const clock = new EnemyClock()
  const timer = new AttackTimer(EnemyCatalog.enemy_laser_eye.attack)
  clock.tick(5000)
  timer.begin(clock.read(5000))
  clock.tick(5016)
  assert.equal(clock.read(5016), 5016, 'an ordinary frame counts in full')
  assert.equal(clock.read(7016), 5116, 'a read before the update is capped too')
  clock.tick(7016)
  assert.equal(clock.read(7016), 5116)
  assert.equal(timer.phase(clock.read(7016)), 'windup')
  clock.tick(7032)
  assert.equal(clock.read(7032), 5132, 'and time runs on from there')
  clock.hold(7032)
  clock.release(20000)
  clock.tick(20016)
  assert.equal(clock.read(20016), 5148, 'a pause is still taken out whole')
})

test('a standing hero is noticed from each family’s normal height', () => {
  const sees = (key: string, heightAboveHero: number) =>
    resolveEnemyBehaviorProfile(EnemyCatalog[key]).verticalAggroTolerance >= heightAboveHero
  // Crates and decks stand 40px over the floor, tall ones 56; fliers hover at y 110 to 150 over a hero at y 214.
  for (const key of ['enemy_gunner_bot', 'enemy_rocket_bot', 'enemy_mine_bot']) assert.ok(sees(key, 40), key)
  assert.ok(sees('enemy_rocket_bot', 56))
  assert.ok(sees('enemy_drone', 104))
  assert.ok(sees('enemy_shield_drone', 94))
  assert.ok(sees('enemy_laser_eye', 64))
  assert.ok(sees('enemy_frost_turret', 64))
  // Character: height still gets the hero past the ground bruisers and the ambush plant.
  for (const key of ['enemy_armored_bot', 'enemy_slicer_bot', 'enemy_fly_trap']) assert.ok(!sees(key, 56), key)
})

test('the exported catalog the game loads matches EnemyCatalog (run `npm run enemies:export` after editing it)', () => {
  const file = new URL('../src/content/enemies/enemy_catalog.generated.json', import.meta.url)
  const { entries } = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const [typeKey, definition] of Object.entries(EnemyCatalog)) {
    assert.deepEqual(entries[typeKey], JSON.parse(JSON.stringify(definition)), typeKey)
  }
})
