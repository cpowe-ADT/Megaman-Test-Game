// The difficulty screen's rules over the real save module: no stray press may replace a campaign (review of 8766733).
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { forceVictory } from '../src/scenes/game/forceVictory'
import { ANSWER_BOX, difficultyCardBox, NewCampaignFlow, PRESS_QUIET_MS, restoreNote, ROW, rowBox } from '../src/scenes/menu/newCampaignFlow'
import { CAMPAIGN_DIFFICULTIES, NewCampaignModel } from '../src/scenes/menu/newCampaignModel'
import { deleteHint } from '../src/scenes/menu/optionsModel'

const V6_SAVE = readFileSync(new URL('./fixtures/saves/v6-mid-campaign.json', import.meta.url), 'utf8')
/** New Campaign's row in Stage Select's console: inside the NORMAL card. */
const CONSOLE_ROW = { x: 224, y: 125 }
const centre = (box: { x: number; y: number; width: number; height: number }) => [box.x + box.width / 2, box.y + box.height / 2] as const

let sessions = 0
async function open(t: TestContext, save: string | null, randomizer = false) {
  const values = new Map<string, string>(save ? [['save.v1', save]] : [])
  const localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  t.after(() => (previous ? Object.defineProperty(globalThis, 'window', previous) : Reflect.deleteProperty(globalThis, 'window')))
  sessions += 1
  const { Profiles, Save }: typeof import('../src/systems/Save') = await import(`../src/systems/Save.ts?flow=${sessions}`)
  if (save) Profiles.touch()
  const model = new NewCampaignModel(randomizer, null)
  const flow = new NewCampaignFlow(model, Profiles.slotStarted(1), () => {
    if (!Save.startNewCampaign(model.selection())) return false
    Profiles.commitNewCampaign()
    return true
  })
  const settle = () => { for (let ms = 0; ms <= PRESS_QUIET_MS; ms += 16) flow.tick(16, true) }
  return { flow, model, settle, saved: () => values.get('save.v1') ?? null }
}

test('stray taps where New Campaign was pressed never replace a campaign, however many and however slow', async (t) => {
  const { flow, settle, saved } = await open(t, V6_SAVE)
  assert.equal(flow.tap(CONSOLE_ROW.x, CONSOLE_ROW.y), false, 'the second half of a double tap does nothing')
  flow.confirm()
  assert.equal(flow.asking, false)
  for (let tap = 0; tap < 9; tap += 1) {
    settle()
    flow.tap(CONSOLE_ROW.x, CONSOLE_ROW.y)
    flow.tap(CONSOLE_ROW.x, CONSOLE_ROW.y)
    flow.confirm()
    assert.equal(saved(), V6_SAVE, `after tap ${tap + 1}`)
  }
})

test('a press counts only once everything has been let go for a moment', async (t) => {
  const { flow } = await open(t, V6_SAVE)
  for (let frame = 0; frame < 200; frame += 1) flow.tick(16, false)
  assert.equal(flow.armed, false, 'held')
  flow.tick(PRESS_QUIET_MS * 4, true)
  assert.equal(flow.armed, false, 'one long frame is not a moment')
  for (let ms = 0; ms < PRESS_QUIET_MS; ms += 16) flow.tick(16, true)
  assert.equal(flow.armed, true)
})

test('replacing takes a second answer, by tap or by the cursor keys and pad share, and KEEP is the default', async (t) => {
  for (const by of ['tap', 'cursor'] as const) {
    const { flow, settle, saved } = await open(t, V6_SAVE)
    settle()
    if (by === 'tap') flow.tap(...centre(difficultyCardBox(1)))
    else flow.confirm()
    assert.deepEqual([flow.asking, flow.answer, flow.armed], [true, 'keep', false], by)
    settle()
    flow.confirm()
    assert.equal(flow.asking, false, 'the default answer goes back to the cards')
    assert.equal(saved(), V6_SAVE)
    settle()
    flow.confirm()
    settle()
    if (by === 'tap') flow.tap(...centre(ANSWER_BOX.replace))
    else {
      flow.move(1)
      flow.confirm()
    }
    assert.deepEqual(JSON.parse(saved()!).clearedBosses, [], by)
  }
})

test('a direction pressed right after the question opens does not move it off KEEP', async (t) => {
  for (const press of [(flow: NewCampaignFlow) => flow.change(1), (flow: NewCampaignFlow) => flow.move(1)]) {
    const { flow, settle, saved } = await open(t, V6_SAVE)
    settle()
    flow.confirm()
    press(flow)
    assert.equal(flow.answer, 'keep')
    settle()
    flow.confirm()
    assert.equal(saved(), V6_SAVE)
  }
})

test('the question and the delete prompt name the campaign that is really kept or lost', () => {
  assert.match(restoreNote({ pilotName: 'BO', thisOne: true }), /RESTORE BO\n/)
  assert.match(restoreNote({ pilotName: 'AVA', thisOne: false }), /NOT KEPT\n.*EARLIER AVA$/)
  assert.match(restoreNote({ pilotName: null, thisOne: false }), /CANNOT/)
  assert.match(deleteHint('AVA'), /ERASES AVA'S KEPT CAMPAIGN TOO/)
  assert.doesNotMatch(deleteHint(null), /KEPT CAMPAIGN/)
})

test('cancel on the question keeps the campaign and closes only the question', async (t) => {
  const { flow, settle, saved } = await open(t, V6_SAVE)
  settle()
  flow.confirm()
  flow.move(1)
  assert.equal(flow.cancel(), false)
  assert.equal(flow.asking, false)
  assert.equal(flow.cancel(), true, 'and a second one leaves the screen')
  assert.equal(saved(), V6_SAVE)
})

test('with no campaign to lose, one press starts, by key or by tap', async (t) => {
  for (const press of [(flow: NewCampaignFlow) => flow.confirm(), (flow: NewCampaignFlow) => void flow.tap(...centre(difficultyCardBox(1)))]) {
    const { flow, settle, saved } = await open(t, null)
    settle()
    press(flow)
    assert.equal(flow.asking, false)
    assert.ok(saved(), 'the campaign is written')
  }
})

test('REPLACE sits clear of everything that could have been pressed on the way to it', () => {
  const overlaps = (a: typeof ANSWER_BOX.keep, b: typeof ANSWER_BOX.keep) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  const before = CAMPAIGN_DIFFICULTIES.map((_, index) => difficultyCardBox(index))
  for (const randomizer of [false, true]) for (const row of [ROW.mode, ROW.seed, ROW.start]) before.push(rowBox(row, randomizer))
  before.push({ x: 94, y: CONSOLE_ROW.y - 8, width: 260, height: 16 }, ANSWER_BOX.keep)
  for (const box of before) assert.equal(overlaps(ANSWER_BOX.replace, box), false, JSON.stringify(box))
  assert.ok(ANSWER_BOX.replace.y + ANSWER_BOX.replace.height <= 244)
})

test('forceVictory marks the clear as forced before the defeat is recorded', () => {
  const order: string[] = []
  const bossBeats = { forcedClear: false, presentation: { finishDeathNow: () => void order.push('death') } }
  forceVictory({ bossBeats, onBossDefeated: () => void order.push(`defeat, forced ${bossBeats.forcedClear}`), dialogueOverlay: { skip: () => void order.push('skip') } })
  assert.deepEqual(order, ['defeat, forced true', 'death', 'skip'])
})
