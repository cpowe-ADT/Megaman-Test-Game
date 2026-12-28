// Smoke 12 extension (prompt 07 phase 7.3, EVAL-P7-004): one shot per warden weapon, its art, HUD icon and
// on-hit tag, each tag seen acting in the running Game scene. Targets are plain physics dummies in the enemies
// group (legacy hp path), placed in the shot's path; nothing here changes game rules.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

/** Each weapon's charged form (13d, EVAL-P13-008): its own art group, nine sheets cut to `weapons_charged_v1`. */
const CHARGED_IDENTITIES = {
  FlameSerpent: { group: 'flame_serpent_charged', onHitTag: 'burn' },
  HydroLance: { group: 'hydro_lance_charged', onHitTag: 'pierce' },
  ThunderSpike: { group: 'thunder_spike_charged', onHitTag: 'chain' },
  QuakeKnuckle: { group: 'quake_knuckle_charged', onHitTag: 'quake' },
  MagcutDisc: { group: 'magcut_disc_charged', onHitTag: 'magnet' },
  AcidGlob: { group: 'acid_glob_charged', onHitTag: 'corrode' },
  AeroDarts: { group: 'aero_darts_charged', onHitTag: 'bounce' },
  FrostShatter: { group: 'frost_shatter_charged', onHitTag: 'freeze' }
}

const IDENTITIES = {
  FlameSerpent: { behavior: 'hold_stream', onHitTag: 'burn', group: 'flame_serpent' },
  HydroLance: { behavior: 'aim', onHitTag: 'pierce', group: 'hydro_lance' },
  ThunderSpike: { behavior: 'charge', onHitTag: 'chain', group: 'thunder_spike' },
  QuakeKnuckle: { behavior: 'lob', onHitTag: 'quake', group: 'quake_knuckle' },
  MagcutDisc: { behavior: 'boomerang', onHitTag: 'magnet', group: 'magcut_disc' },
  AcidGlob: { behavior: 'lob', onHitTag: 'corrode', group: 'acid_glob' },
  AeroDarts: { behavior: 'fan', onHitTag: 'bounce', group: 'aero_darts' },
  FrostShatter: { behavior: 'straight', onHitTag: 'freeze', group: 'frost_shatter' }
}

function installHelpers() {
  const scene = () => window.__phaserGame.scene.getScene('Game')
  window.__w12 = {
    scene,
    equip(id) {
      const s = scene()
      const index = s.weapons.indexOf(id)
      if (index < 0) return null
      s.currentWeaponIndex = index
      s.weaponRuntime.updateLabel()
      window.stageDebug.setWeaponEnergy(id, 999)
      return { weapon: s.weaponRuntime.getCurrentWeaponId(), icon: s.hud?.getWeaponIconState?.() ?? null }
    },
    fire(chargeLevel = 0, forceCharge = false) {
      const s = scene()
      return s.weaponRuntime.fire({ type: chargeLevel ? 'charge' : 'pellet', chargeLevel, facing: s.facing ?? 1 }, { forceCharge })
    },
    latest(projectileId) {
      const s = scene()
      return s.playerBullets.getChildren().filter((b) => b.active && b.data?.get('projectileId') === projectileId).sort((a, b) => b.data.get('spawnedAt') - a.data.get('spawnedAt'))[0] ?? null
    },
    dummies: [],
    dummy(x, y) {
      const s = scene()
      const d = s.physics.add.sprite(x, y, 'atlas_weapons_v1', 'weapons_v1/boss_orb/000')
      d.setDataEnabled()
      d.data.set('hp', 40)
      d.data.set('maxHp', 40)
      d.setAlpha(0.55)
      s.enemies.add(d)
      d.body.setAllowGravity(false)
      d.body.setImmovable(true)
      d.body.setVelocity(0, 0)
      this.dummies.push(d)
      return d
    },
    clear() {
      this.dummies.forEach((d) => d.destroy())
      this.dummies = []
    },
    counts() {
      const s = scene()
      return { onHit: { ...s.projectileCollisionRouter.onHitCounts }, impact: { ...s.projectileSystem.impactCounts }, lastOnHit: s.projectileCollisionRouter.lastOnHit, lastImpact: s.projectileSystem.lastImpact }
    }
  }
}

async function until(page, advanceFrames, predicate, arg, maxFrames = 90) {
  for (let frame = 0; frame < maxFrames; frame += 1) {
    const value = await page.evaluate(predicate, arg)
    if (value) return value
    await advanceFrames(page, 1)
  }
  return page.evaluate(predicate, arg)
}

export async function runWeaponIdentityMatrix(page, scenarioDir, { advanceFrames }) {
  await page.evaluate(installHelpers)
  const evidence = {}
  for (const [weaponId, identity] of Object.entries(IDENTITIES)) {
    const equipped = await page.evaluate((id) => window.__w12.equip(id), weaponId)
    assert.equal(equipped?.weapon, weaponId, `${weaponId} equips`)
    assert.equal(equipped.icon?.frame, `hud_icons_v1/${identity.group}/000`, `${weaponId} HUD icon`)
    await advanceFrames(page, 2)
    let aimed = null
    if (weaponId === 'HydroLance') {
      await page.keyboard.down('ArrowUp')
      await advanceFrames(page, 1)
      aimed = await page.evaluate(() => window.__w12.fire(0))
      await page.keyboard.up('ArrowUp')
      assert.equal(aimed?.aim, -1, 'HydroLance aims up with up held')
      assert.ok(aimed.velocityY < 0 && aimed.angle < 0, `HydroLance flies and tilts up (${JSON.stringify(aimed)})`)
      await advanceFrames(page, 20)
    }
    const magnetDrop = weaponId === 'MagcutDisc' ? await page.evaluate(() => window.stageDebug.spawnPickup('ammo', 56)) : null
    // A plain tap (chargeLevel 0): every weapon's own identity, not its charged form (13d, EVAL-P13-008 -- a
    // release below chargeLevel 4 is a plain shot; the charged sweep below fires each weapon's charged form).
    const receipt = await page.evaluate(() => window.__w12.fire(0))
    assert.equal(receipt?.weaponId, weaponId)
    assert.equal(receipt.behavior, identity.behavior)
    assert.equal(receipt.onHitTag, identity.onHitTag)
    assert.equal(receipt.textureKey, 'atlas_weapons_v1', `${weaponId} draws weapons_v1`)
    assert.ok(String(receipt.frame).startsWith(`weapons_v1/${identity.group}/`), `${weaponId} frame ${receipt.frame}`)
    assert.ok(receipt.bodyWidth > 0 && receipt.displayWidth > 0)
    if (weaponId === 'AeroDarts') assert.equal(receipt.projectileCount, 3, 'AeroDarts fans three darts')
    if (weaponId === 'ThunderSpike') assert.equal(receipt.chainJumps, 1, 'a plain hit chains once (Storm Burst, the charged release, chains up to five)')
    // Targets in the shot's path (the chain's next links sit above it, out of the spike's flight).
    await page.evaluate(({ weaponId, projectileId }) => {
      const w = window.__w12
      const shot = w.latest(projectileId)
      if (!shot) return
      if (weaponId === 'FlameSerpent' || weaponId === 'HydroLance' || weaponId === 'FrostShatter') w.dummy(shot.x + 40, shot.y)
      if (weaponId === 'ThunderSpike') {
        const a = w.dummy(shot.x + 40, shot.y)
        w.dummy(a.x + 30, a.y - 50)
        w.dummy(a.x + 60, a.y - 90)
      }
      if (weaponId === 'AcidGlob') w.dummy(shot.x + 40, shot.y - 16)
    }, { weaponId, projectileId: receipt.projectileId })
    await advanceFrames(page, 3)
    await page.screenshot({ path: path.join(scenarioDir, `weapon-${weaponId}.png`) })
    const tag = identity.onHitTag
    let applied
    if (tag === 'quake' || tag === 'bounce') {
      const kind = tag === 'quake' ? 'quake' : 'bounce'
      applied = await until(page, advanceFrames, (k) => ((window.__w12.counts().impact[k] ?? 0) > 0 ? window.__w12.counts() : null), kind, 120)
      assert.ok(applied?.impact?.[kind] > 0, `${weaponId}: ${kind} seen (${JSON.stringify(applied)})`)
    } else if (tag === 'magnet') {
      applied = await until(page, advanceFrames, () => {
        const s = window.__w12.scene()
        const pulled = s.drops?.getChildren().find((d) => d.data?.get('pulledBy') === 'MagcutDisc')
        return pulled ? { pulledBy: 'MagcutDisc', drop: { x: Math.round(pulled.x), y: Math.round(pulled.y) } } : null
      }, null, 40)
      assert.equal(applied?.pulledBy, 'MagcutDisc', `MagcutDisc pulls the drop (${JSON.stringify({ magnetDrop, applied })})`)
    } else {
      applied = await until(page, advanceFrames, (t) => ((window.__w12.counts().onHit[t] ?? 0) > 0 ? window.__w12.counts() : null), tag, 60)
      assert.ok(applied?.onHit?.[tag] > 0, `${weaponId}: on-hit ${tag} applied (${JSON.stringify(applied)})`)
      if (tag === 'burn') {
        const puddle = await until(page, advanceFrames, () => (window.__w12.counts().impact.burn_puddle ?? 0) > 0, null, 10)
        assert.ok(puddle, 'FlameSerpent leaves a burn puddle')
      }
      if (tag === 'chain') assert.equal(applied.lastOnHit.applied, 'chain:1')
      if (tag === 'freeze') {
        const frozen = await page.evaluate(() => {
          const s = window.__w12.scene()
          const d = window.__w12.dummies[0]
          // The canvas renderer (CI's headless Linux falls back to it) draws no tint; the ice block is the freeze there.
          return { frozenUntilSet: typeof d.data.get('frozenUntil') === 'number', frozenFor: Math.round((d.data.get('frozenUntil') ?? 0) - s.time.now), tinted: Boolean(d.isTinted), webgl: s.sys.game.renderer.type === 2 }
        })
        // The duration comes from the hit's own record (`freeze:1500`): the time left when this read lands depends on
        // the machine (CI read 133 ms left of 1500 in run 36106414492).
        const freezeMs = Number(String(applied.lastOnHit?.applied ?? '').match(/^freeze:(\d+)$/)?.[1] ?? 0)
        assert.ok(freezeMs >= 1000 && frozen.frozenUntilSet && (frozen.tinted || !frozen.webgl), `FrostShatter freezes (${JSON.stringify({ freezeMs, ...frozen })})`)
        applied.frozen = frozen
      }
      if (tag === 'corrode') {
        await advanceFrames(page, 90)
        applied.dummyHpAfterTicks = await page.evaluate(() => window.__w12.dummies[0].data.get('hp'))
        assert.ok(applied.dummyHpAfterTicks <= 40 - 3 - 3, `AcidGlob ticks after its hit (${applied.dummyHpAfterTicks})`)
      }
    }
    evidence[weaponId] = { equipped, receipt, aimed, applied }
    await page.evaluate(() => window.__w12.clear())
    await advanceFrames(page, 30)
  }

  // Charged sweep (13d, EVAL-P13-008, Craig: "different animation comes out"): each weapon's charged form
  // (not Flame Serpent, whose charge is the held-stream release tested below) is its own move and art,
  // captured mid-flight. `window.__w12.fire(4)` releases at chargeLevel 4, the Buster's own top level.
  const chargedEvidence = {}
  for (const [weaponId, identity] of Object.entries(CHARGED_IDENTITIES)) {
    if (weaponId === 'FlameSerpent') continue
    await page.evaluate((id) => window.__w12.equip(id), weaponId)
    await advanceFrames(page, 2)
    const receipt = await page.evaluate(() => window.__w12.fire(4))
    assert.equal(receipt?.weaponId, weaponId)
    assert.equal(receipt.chargeLevel, 4, `${weaponId} charged release reports chargeLevel 4`)
    assert.equal(receipt.onHitTag, identity.onHitTag, `${weaponId} charged on-hit tag`)
    assert.equal(receipt.textureKey, 'atlas_weapons_charged_v1', `${weaponId} charged draws weapons_charged_v1`)
    assert.ok(String(receipt.frame).startsWith(`weapons_charged_v1/${identity.group}/`), `${weaponId} charged frame ${receipt.frame}`)
    assert.ok(receipt.energyCost > 0, `${weaponId} charged costs energy`)
    if (weaponId === 'ThunderSpike') assert.equal(receipt.chainJumps, 5, 'Storm Burst chains up to five')
    if (weaponId === 'QuakeKnuckle') assert.equal(receipt.projectileCount, 2, 'Fault Line lands both ways')
    if (weaponId === 'AeroDarts') assert.equal(receipt.projectileCount, 5, 'Cyclone Volley fans five darts')
    await advanceFrames(page, 4)
    await page.screenshot({ path: path.join(scenarioDir, `weapon-charged-${weaponId}.png`) })
    chargedEvidence[weaponId] = receipt
    await advanceFrames(page, 20)
  }

  // The stream counts game time, so a hold is measured in it too: 70 slow frames can be two seconds and run the weapon dry.
  // One update counts for two 60 Hz frames at most (`advanceStream`), here as in the game, so under 30 fps the hold lasts longer.
  const holdShoot = async (frames) => {
    await page.evaluate(() => {
      const scene = window.__w12.scene()
      window.__w12.heldMs = 0
      window.__w12.onHeld = (_time, delta) => { window.__w12.heldMs += Math.min(delta, 2000 / 60) }
      scene.events.on('update', window.__w12.onHeld)
    })
    await page.keyboard.down('x')
    await page.waitForFunction((ms) => window.__w12.heldMs >= ms, (frames * 1000) / 60, { polling: 'raf', timeout: 30000 })
    await page.keyboard.up('x')
    return page.evaluate(() => { window.__w12.scene().events.off('update', window.__w12.onHeld); return Math.round(window.__w12.heldMs) })
  }

  // FlameSerpent held: the first flame at the authored (13d) cost of 2, then a sustain-cost flame per interval.
  await page.evaluate(() => window.__w12.equip('FlameSerpent'))
  const before = await page.evaluate(() => window.__w12.scene().weaponEnergyById.FlameSerpent)
  const heldMs = await holdShoot(40)
  const after = await page.evaluate(() => window.__w12.scene().weaponEnergyById.FlameSerpent)
  const spent = before - after
  evidence.flameStream = { heldMs, before, after, spent, flames: spent > 0 ? spent - 2 : 0 }
  assert.ok(spent >= 2 + 2 && spent < 15, `a held FlameSerpent streams at the sustain cost (${JSON.stringify(evidence.flameStream)})`)
  await advanceFrames(page, 20)

  // Inferno Coil (13d, EVAL-P13-008): a stream held past chargeReadyFrames (60), then released, fires the
  // charged form instead of just stopping -- WeaponRuntime.updateStream, not the generic charge timer
  // (Flame Serpent keeps allowCharge false so the two never race for the same release). It fires from
  // WeaponRuntime directly (not through NewPlayerRuntime's spawnProjectile hook, the way a keyboard pellet
  // does), so `combatDebug.player.lastProjectile` never sees it -- read the live bullet instead.
  const beforeCharged = await page.evaluate(() => window.__w12.scene().weaponEnergyById.FlameSerpent)
  const chargedHeldMs = await holdShoot(70)
  await advanceFrames(page, 2)
  const chargedShot = await page.evaluate(() => {
    const shot = window.__w12.latest('player_weapon_FlameSerpent_charged')
    if (!shot) return null
    return { weaponId: shot.data.get('weaponId'), chargeLevel: shot.data.get('chargeLevel'), onHitTag: shot.data.get('onHitTag'), textureKey: shot.texture?.key, frame: shot.frame?.name }
  })
  const afterCharged = await page.evaluate(() => window.__w12.scene().weaponEnergyById.FlameSerpent)
  evidence.flameChargedRelease = { ...chargedShot, heldMs: chargedHeldMs, before: beforeCharged, spent: beforeCharged - afterCharged }
  assert.equal(chargedShot?.weaponId, 'FlameSerpent', `Inferno Coil keeps the FlameSerpent identity (${JSON.stringify(evidence.flameChargedRelease)})`)
  assert.equal(chargedShot?.textureKey, 'atlas_weapons_charged_v1', 'Inferno Coil draws weapons_charged_v1')
  assert.ok(String(chargedShot?.frame ?? '').startsWith('weapons_charged_v1/flame_serpent_charged/'), `Inferno Coil frame ${chargedShot?.frame}`)
  await page.screenshot({ path: path.join(scenarioDir, 'weapon-charged-FlameSerpent.png') })

  fs.writeFileSync(path.join(scenarioDir, 'weapons-evidence.json'), JSON.stringify({ ...evidence, chargedEvidence }, null, 2))
  return evidence
}
