// Pause menu, options persistence, and the Title continue path (prompt 01, Phase 1.5).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

function scenarioDir(outputDir, name) {
  const dir = path.join(outputDir, name)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

async function open(browser, readState, dir) {
  const page = await browser.newPage({ viewport: { width: 448, height: 252 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  const capture = async (label) => {
    await page.locator('canvas').screenshot({ path: path.join(dir, `shot-${label}.png`) })
    fs.writeFileSync(path.join(dir, `state-${label}.json`), JSON.stringify(await readState(page), null, 2))
  }
  return { page, errors, capture }
}

export async function runOptionsPersistScenario(name, { outputDir, titleUrl, readState, waitForState, advanceFrames, tapKey }) {
  const dir = scenarioDir(outputDir, name)
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const { page, errors, capture } = await open(browser, readState, dir)
  try {
    await page.goto(titleUrl)
    await waitForState(page, (state) => state.scene === 'Title')
    await tapKey(page, 'o')
    const opened = await waitForState(page, (state) => state.options && state.scene === 'Options')
    assert.equal(opened.options.rows[0].id, 'musicVolume')
    assert.equal(opened.settings.musicVolume, 8)
    await tapKey(page, 'ArrowLeft')
    await tapKey(page, 'ArrowLeft')
    await waitForState(page, (state) => state.settings?.musicVolume === 6)
    await tapKey(page, 'ArrowDown')
    await tapKey(page, 'ArrowDown')
    await tapKey(page, 'ArrowRight')
    const changed = await waitForState(page, (state) => state.settings?.screenShake === false)
    assert.equal(changed.options.index, 2)
    assert.equal(changed.audio.musicVolume, 6)
    await capture('options-changed')
    await tapKey(page, 'Escape')
    await waitForState(page, (state) => state.scene === 'Title' && !state.options)
    await page.reload()
    const reloaded = await waitForState(page, (state) => state.scene === 'Title')
    assert.equal(reloaded.settings.musicVolume, 6)
    assert.equal(reloaded.settings.screenShake, false)
    assert.equal(reloaded.audio.musicVolume, 6)
    await capture('reloaded')
    // Second and third visits in one page: the scene instance is reused, so its row arrays must be
    // rebuilt, not appended to, and a change must show on the rows that are actually on screen.
    for (let visit = 0; visit < 2; visit += 1) {
      await tapKey(page, 'o')
      await waitForState(page, (state) => state.options && state.scene === 'Options')
      if (visit === 0) {
        await tapKey(page, 'Escape')
        await waitForState(page, (state) => state.scene === 'Title' && !state.options)
      }
    }
    // V11-08: confirm on a setting steps it and stays; cancelling the delete question stays too, and DELETE is last.
    await tapKey(page, 'ArrowUp')
    await tapKey(page, 'Enter')
    const asking = await waitForState(page, (state) => state.options?.deleting === true)
    assert.equal(asking.options.rows.at(-1).id, 'delete')
    await capture('delete-question')
    await tapKey(page, 'Escape')
    await waitForState(page, (state) => state.scene === 'Options' && state.options?.deleting === false)
    await tapKey(page, 'ArrowDown')
    await tapKey(page, 'Enter')
    await waitForState(page, (state) => state.settings?.musicVolume === 7 && state.scene === 'Options')
    await tapKey(page, 'ArrowLeft')
    await tapKey(page, 'ArrowLeft')
    const revisited = await waitForState(page, (state) => state.settings?.musicVolume === 5 && state.options)
    assert.equal(revisited.options.rowObjects, revisited.options.rows.length, 'one set of Options rows per visit')
    assert.equal(revisited.options.shownValues[0], revisited.options.rows[0].value, 'the visible music row shows the new value')
    await capture('options-revisited')
    await tapKey(page, 'Escape')
    await waitForState(page, (state) => state.scene === 'Title' && !state.options)
    assert.deepEqual(errors, [])
    return reloaded.settings
  } finally { await browser.close() }
}

export async function runPauseWeaponSelectScenario(name, { outputDir, titleUrl, readState, waitForState, waitForPageCheck, advanceFrames, tapKey }) {
  const dir = scenarioDir(outputDir, name)
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const { page, errors, capture } = await open(browser, readState, dir)
  await page.addInitScript(() => localStorage.setItem('save.v1', JSON.stringify({
    weaponsUnlocked: ['FlameSerpent'], tutorialCleared: true, progressionWorld: { progressionMode: 'classic' }
  })))
  try {
    await page.goto(`${titleUrl}&startScene=StageSelect`)
    await waitForState(page, (state) => state.scene === 'StageSelect')
    await tapKey(page, 'Enter')
    await waitForState(page, (state) => state.scene === 'Game' && state.newPlayer?.locomotion?.grounded === true)
    await waitForPageCheck(page, () => Boolean(window.stageDebug?.setSubTanks))
    const setup = await page.evaluate(() => {
      const tanks = window.stageDebug.setSubTanks(1, [1])
      const damage = window.stageDebug.damagePlayer(4)
      return { tanks, damage }
    })
    assert.equal(setup.tanks.subTanks, 1)
    assert.equal(setup.damage.hp, 4)
    await tapKey(page, 'Escape')
    const paused = await waitForState(page, (state) => state.systemMenu && state.playerState?.paused === true)
    assert.deepEqual(paused.systemMenu.options.map((option) => option.id), ['weapon', 'sub_tank', 'resume', 'controls', 'options', 'stage_select'])
    assert.equal(paused.systemMenu.index, 2, 'the cursor opens on Resume')
    await capture('paused')
    await tapKey(page, 'ArrowUp')
    await tapKey(page, 'ArrowUp')
    await waitForState(page, (state) => state.systemMenu?.index === 0)
    await tapKey(page, 'ArrowRight')
    const equipped = await waitForState(page, (state) => state.playerState?.weapon === 'FlameSerpent')
    assert.match(equipped.systemMenu.options[0].label, /Flame Serpent/)
    await capture('weapon-equipped')
    await tapKey(page, 'ArrowDown')
    await waitForState(page, (state) => state.systemMenu?.index === 1)
    assert.equal(equipped.systemMenu.options[1].enabled, true)
    await tapKey(page, 'Enter')
    const drunk = await waitForState(page, (state) => state.save?.subTankFill?.[0] === 0)
    assert.equal(drunk.playerState.paused, true, 'drinking keeps the menu open')
    await tapKey(page, 'ArrowDown')
    await tapKey(page, 'Enter')
    const resumed = await waitForState(page, (state) => state.playerState?.paused === false && !state.systemMenu)
    const healed = await waitForState(page, (state) => Number(state.playerState?.hp) >= 8, 4000)
    assert.equal(healed.playerState.hp, 8)
    assert.equal(healed.playerState.weapon, 'FlameSerpent')
    await capture('healed')
    // Surplus health at full HP refills the tank.
    await page.evaluate(() => window.stageDebug.spawnPickup('health', 8))
    const refilled = await waitForState(page, (state) => Number(state.save?.subTankFill?.[0]) > 0, 6000)
    assert.ok(refilled.save.subTankFill[0] > 0)
    assert.equal(refilled.save.hasActiveRun, true, 'autosave keeps an active run during the stage')
    assert.equal(resumed.scene, 'Game')
    // A second pause reuses the SystemMenu scene: one backplate per row, not one per row per visit.
    await tapKey(page, 'Escape')
    const repaused = await waitForState(page, (state) => state.systemMenu && state.playerState?.paused === true)
    assert.equal(repaused.systemMenu.rowBackplates, repaused.systemMenu.options.length, 'one set of pause-menu backplates')
    await tapKey(page, 'Escape')
    await waitForState(page, (state) => state.playerState?.paused === false && !state.systemMenu)
    assert.deepEqual(errors, [])
    return { setup, healed: healed.playerState, tank: refilled.save.subTankFill }
  } finally { await browser.close() }
}

export async function runTitleContinueScenario(name, { outputDir, titleUrl, readState, waitForState, advanceFrames, tapKey }) {
  const dir = scenarioDir(outputDir, name)
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const { page, errors, capture } = await open(browser, readState, dir)
  await page.addInitScript(() => localStorage.setItem('save.v1', JSON.stringify({
    weaponsUnlocked: ['FlameSerpent'], tutorialCleared: true, progressionWorld: { progressionMode: 'classic' },
    stats: { playTimeMs: 4320000, deaths: 2, clearTimeMsByStage: {}, secretsFoundByStage: {} },
    activeRun: { version: 2, savedAt: Date.now(), stageId: 'tide_reaver', bossId: 'tide_reaver', playerHp: 6, playerMaxHp: 8, playerLives: 2, currentWeaponIndex: 1, currentWeaponId: 'FlameSerpent', weaponEnergyById: { Buster: 28, FlameSerpent: 17 } }
  })))
  try {
    await page.goto(titleUrl)
    const title = await waitForState(page, (state) => state.scene === 'Title')
    assert.equal(title.save.hasActiveRun, true)
    const titleList = () => page.evaluate(() => window.__phaserGame.scene.getScene('Title').getDebugState())
    const rows = (await titleList()).rows
    assert.deepEqual(rows.map((row) => row.label), ['CONTINUE', 'NEW GAME', 'OPTIONS', 'CONTROLS'])
    assert.equal(rows[0].detail, 'WARDENS 0/8  1H 12M')
    await capture('title')
    // V11-08: Esc used to drop the saved mission on the spot. It asks, and KEEP IT is under the cursor.
    await tapKey(page, 'Escape')
    await advanceFrames(page, 2)
    assert.equal((await titleList()).mode, 'abandon')
    await capture('title-asks')
    await tapKey(page, 'Enter')
    await advanceFrames(page, 2)
    assert.equal((await titleList()).mode, 'menu')
    assert.equal((await readState(page)).save.hasActiveRun, true, 'the saved mission is still there')
    await tapKey(page, 'Enter')
    const resumed = await waitForState(page, (state) => state.scene === 'Game' && state.activeRun?.loadedFromSave === true && state.playerState?.weapon === 'FlameSerpent', 20000)
    assert.equal(resumed.stageRuntime.stageId, 'tide_reaver')
    assert.equal(resumed.weaponEnergy.current, 17)
    assert.equal(resumed.playerState.lives, 2)
    assert.equal(resumed.playerState.hp, 6)
    assert.equal(resumed.stageIntro.phase, 'idle', 'a resumed run shows no card or briefing')
    await capture('resumed')
    assert.deepEqual(errors, [])
    // V11-11 with fades on: CONTINUE pressed while Title is still fading in must be answered, and Quit to Warden Select
    // must leave the mission paused for the length of its fade.
    const faded = await open(browser, readState, dir)
    await faded.page.addInitScript(() => localStorage.setItem('save.v1', JSON.stringify({ tutorialCleared: true, progressionWorld: { progressionMode: 'classic' } })))
    await faded.page.goto(`${titleUrl}&fx=on`)
    await waitForState(faded.page, (state) => state.scene === 'Title')
    const pressedAt = await faded.page.evaluate(() => new Promise((resolve) => {
      const title = window.__phaserGame.scene.getScene('Title')
      title.events.once('create', () => {
        const press = () => {
          const fade = title.cameras.main.fadeEffect
          if (!fade.isRunning || !title.scene.isActive()) return requestAnimationFrame(press)
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }))
          setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter' })), 120)
          resolve({ running: fade.isRunning, progress: fade.progress })
        }
        requestAnimationFrame(press)
      })
      title.scene.restart()
    }))
    assert.ok(pressedAt.running && pressedAt.progress < 1, 'the press lands inside the fade-in')
    await waitForState(faded.page, (state) => state.scene === 'StageSelect', 8000, 'CONTINUE pressed during the fade-in')
    await waitForState(faded.page, (state) => state.stageSelect?.confirmArmed === true)
    await tapKey(faded.page, 'Enter')
    await waitForState(faded.page, (state) => state.scene === 'Game' && state.newPlayer?.locomotion?.grounded === true, 20000)
    await tapKey(faded.page, 'Escape')
    await faded.page.waitForFunction(() => window.__phaserGame.scene.isActive('SystemMenu'), {}, { timeout: 4000 })
    const leaving = await faded.page.evaluate(() => new Promise((resolve) => {
      const game = window.__phaserGame.scene.getScene('Game')
      const seen = []
      const watch = () => seen.push({ paused: game.paused, physics: game.physics.world.isPaused, fading: game.cameras.main.fadeEffect.isRunning })
      game.events.on('postupdate', watch)
      game.events.once('shutdown', () => { game.events.off('postupdate', watch); resolve(seen) })
      window.__phaserGame.scene.stop('SystemMenu')
      game.onSystemMenuAction('stage_select')
    }))
    assert.ok(leaving.some((frame) => frame.fading), 'the mission fades out')
    // The world itself is let go on the last frame, once the fade is over and the scene is already on its way out.
    assert.ok(leaving.every((frame) => frame.paused && (frame.physics || !frame.fading)), `paused on every frame of it: ${JSON.stringify(leaving)}`)
    await waitForState(faded.page, (state) => state.scene === 'StageSelect')
    assert.deepEqual(faded.errors, [])
    // 5.6: new-versus-continue reads the profile's campaignStarted, so an Options visit (which writes the
    // save key) no longer skips the difficulty pick and the prologue on the next Enter.
    const fresh = await open(browser, readState, dir)
    await fresh.page.goto(titleUrl.replace('storyIntro=off', 'storyIntro=on'))
    await waitForState(fresh.page, (state) => state.scene === 'Title')
    await tapKey(fresh.page, 'o')
    const options = await waitForState(fresh.page, (state) => Array.isArray(state.options?.rows))
    const difficultyRow = options.options.rows.findIndex((row) => row.id === 'difficulty')
    assert.ok(difficultyRow >= 0, 'Options lists difficulty')
    for (let step = 0; step < difficultyRow; step += 1) await tapKey(fresh.page, 'ArrowDown')
    await tapKey(fresh.page, 'ArrowRight')
    await waitForState(fresh.page, (state) => state.save?.exists === true && state.save?.difficulty !== 'normal')
    await tapKey(fresh.page, 'Escape')
    const afterOptions = await waitForState(fresh.page, (state) => state.scene === 'Title' && !state.options)
    assert.equal(afterOptions.save.exists, true, 'the Options visit wrote the save key')
    const primary = await fresh.page.evaluate(() => window.__phaserGame.scene.getScene('Title').getDebugState().rows[0].label)
    assert.equal(primary, 'NEW GAME', 'an Options visit is not a campaign')
    await fresh.capture('options-visit-title')
    await tapKey(fresh.page, 'Enter')
    await waitForState(fresh.page, (state) => state.scene === 'NewCampaign' && state.newCampaign?.confirmArmed === true)
    await tapKey(fresh.page, 'Enter')
    const prologue = await waitForState(fresh.page, (state) => state.scene === 'Prologue' && state.prologue?.pageCount > 0)
    assert.equal(prologue.prologue.pageIndex, 0, 'the prologue plays after an Options visit')
    await fresh.capture('options-visit-prologue')
    assert.deepEqual(fresh.errors, [])
    return resumed.playerState
  } finally { await browser.close() }
}
