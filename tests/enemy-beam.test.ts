import test from 'node:test'
import assert from 'node:assert/strict'
import { computeHitboxRect } from '../src/enemy/attackHitbox.ts'
import { AttackTimer } from '../src/enemy/attackTimer.ts'
import { beamLaneCovers, resolveBeamLane } from '../src/enemy/enemyBeam.ts'
import { resolveEnemyBehaviorProfile, shouldEnemyAttackNow } from '../src/enemy/EnemyBehaviorProfiles.ts'
import { EnemyCatalog } from '../src/enemy/EnemyCatalog.ts'
import { PLAYER_BODY_PROFILES, type PlayerBodyProfileKey } from '../src/player/PlayerBodyProfiles.ts'

// V11-05: the laser eye fired at a hero 76 to 236px away with a box that ended 58px out.
const EYE = EnemyCatalog.enemy_laser_eye
const BOX = EYE.hitboxes.beam
const HERO_Y = 214

/** The hero's body rect as `applyPlayerBodyProfile` sets it on the 48px frame. */
function heroBody(x: number, pose: PlayerBodyProfileKey = 'stand') {
  const body = PLAYER_BODY_PROFILES[pose]
  return { x: x - 24 + body.offsetX, y: HERO_Y - 24 + body.offsetY, width: body.width, height: body.height }
}

test('the old 48px box missed a standing hero everywhere the eye fires from; the lane reaches all of it', () => {
  const profile = resolveEnemyBehaviorProfile(EYE)
  const eye = { x: 1000, y: 210 }
  let fired = 0
  for (const facing of [1, -1] as const) {
    for (let distance = 0; distance <= 260; distance += 2) {
      const heroX = eye.x + facing * distance
      if (!shouldEnemyAttackNow(profile, heroX - eye.x, HERO_Y - eye.y, true)) continue
      fired += 1
      const old = computeHitboxRect(eye.x, eye.y, facing, { ...BOX, width: 48 })
      assert.equal(beamLaneCovers(old, heroBody(heroX)), false, `the audit's claim holds at ${distance}px`)
      assert.ok(beamLaneCovers(resolveBeamLane(eye.x, eye.y, facing, BOX, []), heroBody(heroX)), `${distance}px`)
    }
  }
  assert.ok(fired > 100)
})

test('a dash ducks under a floor eye, and a jump clears it', () => {
  const lane = resolveBeamLane(1000, 210, 1, BOX, [])
  assert.ok(beamLaneCovers(lane, heroBody(1150)))
  assert.equal(beamLaneCovers(lane, heroBody(1150, 'dash')), false)
  const jumping = { ...heroBody(1150), y: heroBody(1150).y - 40 }
  assert.equal(beamLaneCovers(lane, jumping), false)
})

test('a solid cuts the lane short on both sides; solids behind, above or below do not', () => {
  const wall = { left: 1100, right: 1116, top: 100, bottom: 236 }
  const right = resolveBeamLane(1000, 210, 1, BOX, [wall])
  assert.deepEqual([right.x, right.width], [1010, 90])
  assert.equal(beamLaneCovers(right, heroBody(1150)), false, 'the hero behind the wall is safe')
  const left = resolveBeamLane(1200, 210, -1, BOX, [wall])
  assert.deepEqual([left.x, left.width], [1116, 74])
  const away = resolveBeamLane(1000, 210, -1, BOX, [wall])
  assert.equal(away.width, BOX.width, 'a wall behind the eye does not count')
  const clear = [{ left: 1100, right: 1116, top: 0, bottom: 200 }, { left: 900, right: 1300, top: 236, bottom: 252 }]
  assert.equal(resolveBeamLane(1000, 210, 1, BOX, clear).width, BOX.width)
})

test('a stunned enemy drops its windup and warns again in full; an active attack runs on', () => {
  const timer = new AttackTimer(EYE.attack)
  timer.begin(1000)
  assert.equal(timer.phase(1200), 'windup')
  assert.equal(timer.cancelWindup(1200, 70), true)
  assert.equal(timer.phase(1450), 'none', 'no beam at the old time')
  assert.deepEqual([timer.canAttack(1269), timer.canAttack(1270)], [false, true])
  timer.begin(1300)
  assert.equal(timer.phase(1699), 'windup')
  assert.equal(timer.phase(1700), 'active')
  assert.equal(timer.cancelWindup(1700, 70), false)
  assert.equal(timer.phase(1701), 'active')
})
