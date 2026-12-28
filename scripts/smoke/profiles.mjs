// Smoke 41-profiles (prompt 05 5.6, EVAL-P5-008): first run straight to the difficulty, slot picker, name entry,
// `{hero}` and the HUD label from the pilot name, CONTINUE into the same slot, export, clear, import.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

export async function runProfilesScenario(name, { outputDir, storyUrl, readState, waitForState, advanceFrames, tapKey }) {
  const dir = path.join(outputDir, name)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 448, height: 252 }, acceptDownloads: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  const capture = async (label) => {
    await page.locator('canvas').screenshot({ path: path.join(dir, `shot-${label}.png`) })
    fs.writeFileSync(path.join(dir, `state-${label}.json`), JSON.stringify(await readState(page), null, 2))
  }
  const profileUrl = `${storyUrl}&profiles=on`
  const titleLabel = () => page.evaluate(() => window.__phaserGame.scene.getScene('Title').getDebugState().rows[0].label)
  const useSlotOne = async () => {
    await page.evaluate(() => localStorage.setItem('save.v1', JSON.stringify({ weaponsUnlocked: ['Buster'], tutorialCleared: true, clearedBosses: [], storyFlags: ['prologue'] })))
    await page.goto(profileUrl)
    await waitForState(page, (state) => state.scene === 'Title' && state.profiles?.slots?.[0]?.empty === false)
  }
  try {
    await page.goto(profileUrl)
    await waitForState(page, (state) => state.scene === 'Title')
    // V11-09: with no used slot there is nothing to choose, so NEW GAME goes to slot 1 under the default name.
    await tapKey(page, 'Enter')
    const direct = await waitForState(page, (state) => state.scene === 'NewCampaign')
    assert.deepEqual(direct.profiles.pending, { slot: 1, pilotName: 'WREN' })
    await capture('0-first-run-difficulty')
    await tapKey(page, 'Escape')
    const backed = await waitForState(page, (state) => state.scene === 'Title')
    assert.equal(backed.profiles.pending, null, 'backing out leaves every slot alone')
    // One used slot is what brings the picker up.
    await useSlotOne()
    await tapKey(page, 'n')
    const picker = await waitForState(page, (state) => state.scene === 'Profiles' && state.profiles?.screen?.mode === 'slots')
    assert.deepEqual(picker.profiles.slots.map((card) => card.pilotName), ['WREN', 'EMPTY', 'EMPTY'])
    await tapKey(page, 'ArrowRight')
    await waitForState(page, (state) => state.profiles?.screen?.slot === 2)
    await capture('1-slot-picker')
    await tapKey(page, 'Enter')
    const entry = await waitForState(page, (state) => state.profiles?.screen?.mode === 'name')
    assert.equal(entry.profiles.screen.name, 'WREN', 'the name defaults to WREN')
    for (const key of ['a', 'v', 'a']) await tapKey(page, key)
    await waitForState(page, (state) => state.profiles?.screen?.name === 'AVA')
    await capture('2-name-entry')
    await tapKey(page, 'Enter')
    const campaign = await waitForState(page, (state) => state.scene === 'NewCampaign')
    assert.deepEqual(campaign.profiles.pending, { slot: 2, pilotName: 'AVA' })
    await waitForState(page, (state) => state.newCampaign?.confirmArmed === true)
    await tapKey(page, 'Enter')
    const prologue = await waitForState(page, (state) => state.scene === 'Prologue' && state.prologue?.pageCount > 0)
    assert.equal(prologue.profiles.activeSlot, 2, 'the tutorial teaches the keys, so nothing stands between the difficulty and the story')
    assert.equal(prologue.profiles.active.pilotName, 'AVA')
    await page.evaluate(() => window.narrativeDebug?.skip?.())
    const briefing = await waitForState(page, (state) => state.scene === 'Game' && state.stageIntro?.phase === 'briefing' && state.dialogue?.active === true, 10000)
    assert.equal(briefing.dialogue.sequenceId, 'tutorial_sentinel_briefing')
    assert.match(briefing.dialogue.text, /\bAVA\b/, 'the briefing line names the pilot')
    await capture('4-briefing-names-pilot')
    await page.evaluate(() => window.stageDebug?.skipDialogue?.())
    const control = await waitForState(page, (state) => state.stageIntro?.phase === 'done' && state.newPlayer?.locomotion?.grounded === true, 8000)
    assert.equal(control.identity.heroLabel, 'AVA', 'the HUD label follows the pilot')
    await page.evaluate(() => window.stageDebug.crossNextCheckpoint())
    const checkpoint = await waitForState(page, (state) => (state.stageRuntime?.checkpointIndex ?? 0) >= 1, 8000)
    await capture('5-first-checkpoint')
    // Quit (reload) and continue from Title into the same slot.
    await page.goto(profileUrl)
    const title = await waitForState(page, (state) => state.scene === 'Title')
    assert.equal(title.profiles.activeSlot, 2)
    assert.match(await titleLabel(), /^CONTINUE/)
    await capture('6-title-continue')
    await tapKey(page, 'Enter')
    const second = await waitForState(page, (state) => state.scene === 'Game' && state.newPlayer?.locomotion?.grounded === true, 20000)
    assert.ok(!second.activeScenes.includes('Controls'), 'no page of keys stands in the way')
    assert.equal(second.stageRuntime.stageId, 'tutorial_sentinel')
    assert.equal(second.identity.heroLabel, 'AVA')
    const renamed = await page.evaluate(() => window.stageDebug.setProfile({ slot: 2, pilotName: 'ava' }))
    assert.equal(renamed.ok, true)
    assert.equal(renamed.profiles.active.pilotName, 'AVA')
    await capture('7-second-entry')
    // Export from the slot picker, clear storage, import into the empty slot: the slot returns.
    await page.goto(profileUrl)
    await waitForState(page, (state) => state.scene === 'Title')
    await tapKey(page, 'n')
    await waitForState(page, (state) => state.scene === 'Profiles' && state.profiles?.screen?.slot === 2)
    const [download] = await Promise.all([page.waitForEvent('download'), tapKey(page, 'e')])
    assert.equal(download.suggestedFilename(), 'omega-relay-ava.json')
    const exportPath = path.join(dir, 'omega-relay-ava.json')
    await download.saveAs(exportPath)
    const exported = JSON.parse(fs.readFileSync(exportPath, 'utf8'))
    assert.equal(exported.kind, 'omega-relay-profile')
    assert.equal(exported.profile.pilotName, 'AVA')
    await capture('8-exported')
    await page.evaluate(() => localStorage.clear())
    await page.goto(profileUrl)
    const cleared = await waitForState(page, (state) => state.scene === 'Title')
    assert.equal(cleared.profiles.slots[1].empty, true)
    await useSlotOne()
    await tapKey(page, 'n')
    await waitForState(page, (state) => state.scene === 'Profiles')
    await tapKey(page, 'ArrowRight')
    await waitForState(page, (state) => state.profiles?.screen?.slot === 2)
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tapKey(page, 'i')])
    await chooser.setFiles(exportPath)
    const restored = await waitForState(page, (state) => state.profiles?.slots?.[1]?.pilotName === 'AVA')
    assert.equal(restored.profiles.activeSlot, 2)
    assert.equal(restored.profiles.active.campaignStarted, true)
    assert.match(restored.profiles.screen.status, /IMPORTED AVA INTO SLOT 2/)
    await capture('9-imported')

    // V11-09 review: a stray second tap on New Campaign in Stage Select's console must not replace the campaign.
    await page.evaluate(() => localStorage.clear())
    await useSlotOne()
    await page.goto(`${profileUrl}&startScene=StageSelect`)
    await waitForState(page, (state) => state.scene === 'StageSelect')
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('save.v1')).tutorialCleared)
    const click = async ({ x, y }) => {
      const box = await page.locator('canvas').boundingBox()
      await page.mouse.click(box.x + (x / 448) * box.width, box.y + (y / 252) * box.height)
      await advanceFrames(page, 2)
    }
    const flow = () => page.evaluate(() => { const { asking, answer, armed } = window.__phaserGame.scene.getScene('NewCampaign').flow; return { asking, answer, armed } })
    await tapKey(page, 'Escape')
    await page.waitForFunction(() => window.__phaserGame.scene.isActive('SystemMenu'), {}, { timeout: 4000 })
    const row = await page.evaluate(() => { const menu = window.__phaserGame.scene.getScene('SystemMenu'); const { x, y } = menu.rowBackplates[menu.options.findIndex((option) => option.id === 'new_game')]; return { x, y } })
    for (let tap = 0; tap < 3 && !(await readState(page)).newCampaign; tap += 1) await click(row)
    await waitForState(page, (state) => state.scene === 'NewCampaign')
    assert.equal(await page.evaluate(() => window.__phaserGame.scene.scenes.filter((scene) => scene.sys.settings.visible && scene.sys.settings.status >= 4 && scene.sys.settings.status <= 6).pop().scene.key), 'NewCampaign', 'the difficulty cards are drawn on top')
    await click(row)
    assert.deepEqual([(await readState(page)).scene, await saved()], ['NewCampaign', true], 'the stray tap')
    // On a slow machine the stray tap can come after the quiet time and count: then the question is already up, and the
    // first slow tap lands on KEEP. Either way each tap must swap the question and the cards, and never move off KEEP.
    let asking = (await flow()).asking
    let captured = false
    // Four taps, and a fifth when the stray one counted, so the cards are showing at the end.
    const taps = asking ? 5 : 4
    for (let tap = 0; tap < taps; tap += 1) {
      await waitForState(page, (state) => state.newCampaign?.confirmArmed === true)
      await click(row)
      assert.equal(await saved(), true, 'slow taps in the same place')
      asking = !asking
      const { asking: nowAsking, answer } = await flow()
      assert.deepEqual({ asking: nowAsking, answer }, { asking, answer: 'keep' }, `slow tap ${tap + 1}`)
      if (asking && !captured) {
        captured = true
        await capture('10-replace-question')
      }
    }
    assert.equal((await flow()).asking, false)
    await waitForState(page, (state) => state.newCampaign?.confirmArmed === true)
    await tapKey(page, 'Enter')
    await waitForState(page, (state) => state.newCampaign?.confirmArmed === true)
    await click({ x: 224, y: 227 })
    await waitForState(page, (state) => state.scene === 'Prologue' || state.scene === 'Game', 8000)
    assert.equal(await saved(), false, 'REPLACE is the only way over it')
    // And it can still come back from the slot picker.
    await page.goto(profileUrl)
    await waitForState(page, (state) => state.scene === 'Title')
    await tapKey(page, 'n')
    await waitForState(page, (state) => state.scene === 'Profiles')
    await tapKey(page, 'Enter')
    await waitForState(page, (state) => state.profiles?.screen?.mode === 'used')
    await tapKey(page, 'ArrowRight')
    assert.equal((await readState(page)).profiles.screen.choice, 'RESTORE')
    await capture('11-restore')
    await tapKey(page, 'Enter')
    const back = await waitForState(page, (state) => /RESTORED WREN TO SLOT 1/.test(state.profiles?.screen?.status ?? ''))
    assert.equal(back.profiles.slots[0].empty, false)
    assert.equal(await saved(), true)
    assert.deepEqual(errors, [])
    return { checkpointIndex: checkpoint.stageRuntime.checkpointIndex, briefingLine: briefing.dialogue.text, restored: restored.profiles.slots[1] }
  } finally {
    await browser.close()
  }
}
