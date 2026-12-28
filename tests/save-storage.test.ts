// V11-07: the copies kept beside a save. Fake storage only; the format test reads a file the previous build wrote.
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readStored, SAVE_NOTICE_TEXT, SaveNotices, writeStored } from '../src/systems/saveStorage'

const V6_SAVE = readFileSync(new URL('./fixtures/saves/v6-mid-campaign.json', import.meta.url), 'utf8')

function fakeStorage(limit = Infinity) {
  const values = new Map<string, string>()
  const state = { limit, blocked: false, locked: false, noDelete: false }
  const size = (skip: string) => [...values].reduce((sum, [key, value]) => (key === skip ? sum : sum + value.length), 0)
  return {
    values,
    state,
    getItem: (key: string) => {
      if (state.locked) throw new Error('SecurityError')
      return values.get(key) ?? null
    },
    setItem: (key: string, value: string) => {
      if (state.blocked || size(key) + value.length > state.limit) throw new Error('QuotaExceededError')
      values.set(key, value)
    },
    removeItem: (key: string) => {
      if (state.noDelete) throw new Error('refused')
      values.delete(key)
    }
  }
}

let sessions = 0
/** A fresh tab: its own copy of the save module (caches, held writes, active slot) over whatever `window` holds. */
async function openTab(): Promise<typeof import('../src/systems/Save')> {
  sessions += 1
  return import(`../src/systems/Save.ts?tab=${sessions}`)
}

function quiet(t: TestContext): void {
  const warn = console.warn
  console.warn = () => {}
  t.after(() => { console.warn = warn })
}

function browserStorage(t: TestContext) {
  const storage = fakeStorage()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } })
  t.after(() => (previous ? Object.defineProperty(globalThis, 'window', previous) : Reflect.deleteProperty(globalThis, 'window')))
  return storage
}

test('a save the previous build wrote loads and writes back byte for byte', async (t) => {
  const storage = browserStorage(t)
  const { Profiles, Save } = await openTab()
  storage.values.set('save.v1', V6_SAVE)
  const loaded = Save.load()
  assert.equal(storage.values.get('save.v1'), V6_SAVE, 'loading writes nothing')
  assert.deepEqual([...storage.values.keys()], ['save.v1'], 'loading a good save makes no copies')
  assert.deepEqual(loaded.clearedBosses, ['pyro_maw', 'tide_reaver', 'volt_hopper'])
  assert.equal(loaded.activeRun?.stageId, 'gale_vixen')
  // A change and its undo: the file was really rewritten, and ends on the same bytes.
  Save.save({ ...loaded, heartTanks: 2 })
  assert.notEqual(storage.values.get('save.v1'), V6_SAVE)
  assert.equal(storage.values.get('save.v1.bak'), V6_SAVE)
  Save.save(loaded)
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
})

test('an unreadable save is kept, and the last good copy takes its place', async (t) => {
  const storage = browserStorage(t)
  const { Profiles, Save } = await openTab()
  storage.values.set('save.v1', V6_SAVE)
  Save.markStorySeen('stage:pyro_maw:briefing')
  const cut = V6_SAVE.slice(0, 900)
  storage.values.set('save.v1', cut)
  const loaded = Save.load()
  assert.equal(storage.values.get('save.v1.corrupt'), cut)
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
  assert.deepEqual(loaded.clearedBosses, ['pyro_maw', 'tide_reaver', 'volt_hopper'])
  assert.equal(Save.takeNotice(), SAVE_NOTICE_TEXT.restored)
  assert.equal(Save.takeNotice(), null)
})

test('with no good copy the unreadable text survives the next write', () => {
  const storage = fakeStorage()
  storage.values.set('k', '{"cut')
  assert.deepEqual(readStored(storage, 'k'), { text: null, source: 'lost' })
  assert.equal(writeStored(storage, 'k', '{"new":1}'), true)
  assert.equal(storage.values.get('k.corrupt'), '{"cut')
  assert.equal(storage.values.has('k.bak'), false, 'damage never becomes the backup')
})

test('text that parses but is no save counts as damage', () => {
  for (const text of ['null', '[]', '7', '"x"']) {
    const storage = fakeStorage()
    storage.values.set('k', text)
    storage.values.set('k.bak', '{"good":1}')
    assert.deepEqual(readStored(storage, 'k'), { text: '{"good":1}', source: 'backup' })
  }
})

test('writing the same text again keeps the older backup', () => {
  const storage = fakeStorage()
  writeStored(storage, 'k', '{"a":1}')
  writeStored(storage, 'k', '{"a":2}')
  writeStored(storage, 'k', '{"a":2}')
  assert.equal(storage.values.get('k.bak'), '{"a":1}')
})

test('a full store gives up the backup before it gives up the campaign', () => {
  const storage = fakeStorage(16)
  assert.equal(writeStored(storage, 'k', '{"a":1}'), true)
  assert.equal(writeStored(storage, 'k', '{"a":1234567}'), true)
  assert.equal(storage.values.get('k'), '{"a":1234567}')
  assert.equal(storage.values.has('k.bak'), false)
})

test('a failed write is told once until a write works again', () => {
  const notices = new SaveNotices()
  notices.writeResult(false)
  notices.writeResult(false)
  assert.equal(notices.take(), 'write_failed')
  assert.equal(notices.take(), null)
  notices.writeResult(true)
  notices.writeResult(false)
  assert.equal(notices.take(), 'write_failed')
})

test('a blocked browser store surfaces one line and keeps the old save', async (t) => {
  const storage = browserStorage(t)
  const { Profiles, Save } = await openTab()
  storage.values.set('save.v1', V6_SAVE)
  storage.state.blocked = true
  const warn = console.warn
  console.warn = () => {}
  t.after(() => { console.warn = warn })
  Save.addWeapon('QuakeKnuckle')
  Save.addWeapon('MagcutDisc')
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
  assert.equal(Save.takeNotice(), SAVE_NOTICE_TEXT.write_failed)
  assert.equal(Save.takeNotice(), null)
})

test('deleting a campaign deletes its copies', async (t) => {
  const storage = browserStorage(t)
  const { Profiles, Save } = await openTab()
  storage.values.set('save.v1', V6_SAVE)
  Profiles.debugSetProfile({ slot: 1, pilotName: 'ONE' })
  Save.addWeapon('QuakeKnuckle')
  storage.values.set('save.v1.corrupt', '{"cut')
  assert.ok(storage.values.has('save.v1.bak'))
  Save.deleteAll()
  assert.deepEqual([...storage.values.keys()], ['profiles.v1'])
  assert.doesNotMatch(storage.values.get('profiles.v1') ?? '', /ONE/)
})

// The review of a099406 and c85842b: each of these fails on that code.
const bosses = (text: string | undefined): number => {
  try { return (JSON.parse(text ?? 'null')?.clearedBosses ?? []).length } catch { return -1 }
}

test('a hollow save is damage: the good backup comes back and later writes never bury it', async (t) => {
  quiet(t)
  for (const hollow of ['', '{}', '{"saveVersion":6}', '{"other":1}']) {
    const storage = browserStorage(t)
    storage.values.set('save.v1', hollow)
    storage.values.set('save.v1.bak', V6_SAVE)
    const { Save } = await openTab()
    assert.equal(Save.load().clearedBosses.length, 3, hollow)
    Save.markStorySeen('a')
    Save.markTutorialCleared()
    Save.addGameOver('pyro_maw')
    assert.equal(bosses(storage.values.get('save.v1')), 3, hollow)
    assert.equal(bosses(storage.values.get('save.v1.bak')), 3, hollow)
  }
})

test('a save the loader cannot rebuild from is kept whole through any number of writes', async (t) => {
  quiet(t)
  const good = JSON.parse(V6_SAVE)
  for (const field of Object.keys(good)) {
    for (const junk of [null, 5, 'x', [], {}, true, [null], [{}], { a: null }]) {
      if (field === 'clearedBosses') continue
      const storage = browserStorage(t)
      storage.values.set('save.v1', JSON.stringify({ ...good, [field]: junk }))
      const { Save } = await openTab()
      Save.load()
      Save.markStorySeen('a')
      Save.markTutorialCleared()
      Save.markStorySeen('b')
      assert.ok([...storage.values.values()].some((text) => bosses(text) === 3), `${field}=${JSON.stringify(junk)}`)
    }
  }
})

test('a brand-new save and every older shape pass the check without being touched', async (t) => {
  const run = { savedAt: 1, stageId: 'tide_reaver', bossId: 'tide_reaver', playerHp: 5, playerMaxHp: 8, playerLives: 2, currentWeaponIndex: 0, version: 2 }
  const olderSaves = [
    { weaponsUnlocked: ['FlameSerpent'], gameOverCounts: { pyro_maw: 2 } },
    { weaponsUnlocked: ['FlameSerpent'], gameOverCounts: {}, clearedBosses: ['pyro_maw'], tutorialCleared: true, finalBossCleared: false, gameCompleted: false, activeRun: run },
    { weaponsUnlocked: ['FlameSerpent'], clearedBosses: ['pyro_maw'], tutorialCleared: true, progressionWorld: { progressionMode: 'classic' }, collectedChecks: [], heartTanks: 0, subTanks: 0 },
    { weaponsUnlocked: ['FlameSerpent'], difficulty: 'veteran', stats: { playTimeMs: 4_320_000, deaths: 2 }, storyFlags: ['prologue'], clearedBosses: ['pyro_maw'], tutorialCleared: true },
    { weaponsUnlocked: ['FlameSerpent'], difficulty: 'assist', subTankFill: [], clearedBosses: ['pyro_maw'], tutorialCleared: true, progressionWorld: { progressionMode: 'classic' } }
  ]
  for (const older of olderSaves) {
    const storage = browserStorage(t)
    const text = JSON.stringify(older)
    storage.values.set('save.v1', text)
    const { Save } = await openTab()
    assert.deepEqual(Save.load().weaponsUnlocked, ['FlameSerpent'])
    assert.equal(Save.takeNotice(), null)
    assert.deepEqual([...storage.values], [['save.v1', text]])
  }
  const storage = browserStorage(t)
  const first = await openTab()
  first.Save.startNewCampaign()
  const fresh = storage.values.get('save.v1')
  const second = await openTab()
  second.Save.load()
  assert.equal(storage.values.get('save.v1'), fresh)
  assert.equal(second.Save.takeNotice(), null)
})

test('a store that throws on a read is never written over', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const { Save } = await openTab()
  storage.state.locked = true
  Save.markTutorialCleared()
  Save.addWeapon('AeroDarts')
  assert.equal(Save.takeNotice(), SAVE_NOTICE_TEXT.read_failed)
  storage.state.locked = false
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
  Save.markStorySeen('later')
  assert.equal(Save.load().clearedBosses.length, 3)
  assert.equal(bosses(storage.values.get('save.v1')), 3)
})

test('a store that throws on the profile list does not lose the other pilots', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  const before = await openTab()
  before.Profiles.debugSetProfile({ slot: 2, pilotName: 'AVA' })
  before.Profiles.debugSetProfile({ slot: 1, pilotName: 'KIT' })
  const list = storage.values.get('profiles.v1')
  const { Profiles } = await openTab()
  storage.state.locked = true
  Profiles.touch()
  Profiles.recordStageBest('pyro_maw', { timeMs: 1, deaths: 0, secretsFound: 0, rank: 'S' })
  storage.state.locked = false
  assert.equal(storage.values.get('profiles.v1'), list)
  assert.deepEqual(Profiles.cards().map((card) => card.pilotName), ['KIT', 'AVA', 'EMPTY'])
})

test('progress a full store refused stays in the session and goes in with the next write that works', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const { Save } = await openTab()
  storage.state.blocked = true
  Save.markBossCleared('gale_vixen')
  assert.ok(Save.load().clearedBosses.includes('gale_vixen'))
  storage.state.blocked = false
  Save.markStorySeen('later')
  assert.ok(JSON.parse(storage.values.get('save.v1')!).clearedBosses.includes('gale_vixen'))
})

test('a delete, a new campaign and an import each drop progress the store had refused', async (t) => {
  quiet(t)
  const hold = async () => {
    const storage = browserStorage(t)
    storage.values.set('save.v1', V6_SAVE)
    const tab = await openTab()
    tab.Profiles.touch()
    storage.state.blocked = true
    tab.Save.markBossCleared('gale_vixen')
    storage.state.blocked = false
    return { storage, ...tab }
  }
  const deleted = await hold()
  assert.equal(deleted.Save.deleteAll(), true)
  assert.equal(deleted.Save.exists(), false)
  assert.equal(deleted.Save.load().clearedBosses.length, 0)
  const renewed = await hold()
  renewed.Save.startNewCampaign()
  assert.equal(renewed.Save.load().clearedBosses.length, 0)
  assert.equal(bosses(renewed.storage.values.get('save.v1')), 0)
  const imported = await hold()
  imported.Save.importProgression({ ...imported.Save.exportProgression(), checkedLocations: ['pyro_maw:boss_clear'], receivedItems: [] })
  assert.ok(!imported.Save.load().clearedBosses.includes('gale_vixen'))
})

test('two tabs: a stale one keeps the records the other made, and neither moves the other to its slot', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const first = await openTab()
  first.Profiles.touch()
  const second = await openTab()
  second.Profiles.active()
  first.Profiles.recordStageBest('pyro_maw', { timeMs: 100_000, deaths: 0, secretsFound: 0, rank: 'S' })
  second.Profiles.touch()
  assert.equal((await openTab()).Profiles.active()?.stageBests.pyro_maw?.bestTimeMs, 100_000)
  second.Profiles.debugSetProfile({ slot: 2, pilotName: 'AVA' })
  first.Save.markTutorialCleared()
  assert.equal(first.Profiles.activeSlot(), 1)
  assert.equal(storage.values.has('save.v1.slot2'), false)
})

test('a refused delete says so and keeps the pilot', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const { Profiles, Save } = await openTab()
  Profiles.touch()
  storage.state.noDelete = true
  assert.equal(Save.deleteAll(), false)
  assert.equal(Save.takeNotice(), SAVE_NOTICE_TEXT.delete_failed)
  assert.equal(Save.load().clearedBosses.length, 3)
  assert.equal(Profiles.cards()[0].empty, false)
})

test('a replaced campaign leaves no copy to come back from', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const { Profiles, Save } = await openTab()
  Save.addWeapon('AeroDarts')
  assert.ok(storage.values.has('save.v1.bak'))
  Profiles.beginNew(1, 'AVA')
  Save.startNewCampaign()
  Profiles.commitNewCampaign()
  assert.equal(storage.values.has('save.v1.bak'), false)
  Save.addWeapon('AeroDarts')
  const file = Profiles.exportSlot(1)!
  assert.equal(Profiles.importSlot(1, file.text).ok, true)
  assert.equal(storage.values.has('save.v1.bak'), false)
})

/** The slot picker's OVERWRITE, a name, and START, as the scene calls them. */
function overwrite(tab: Awaited<ReturnType<typeof openTab>>, slot: 1 | 2 | 3, pilotName: string): boolean {
  tab.Profiles.beginNew(slot, pilotName)
  if (!tab.Save.startNewCampaign()) return false
  tab.Profiles.commitNewCampaign()
  return true
}

test('a replaced campaign and its pilot can come back until the new one has real progress', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  tab.Profiles.debugSetProfile({ slot: 1, pilotName: 'AVA' })
  tab.Profiles.recordStageBest('pyro_maw', { timeMs: 100_000, deaths: 0, secretsFound: 1, rank: 'S' })
  const before = tab.Profiles.active()
  assert.equal(overwrite(tab, 1, 'BO'), true)
  assert.equal(bosses(storage.values.get('save.v1')), 0)
  assert.equal(tab.Profiles.previous(1)?.pilotName, 'AVA')
  tab.Save.markStorySeen('prologue')
  // Starting again at once must not push AVA out with the campaign that has only just begun.
  assert.equal(overwrite(tab, 1, 'CY'), true)
  assert.equal(tab.Profiles.previous(1)?.pilotName, 'AVA')
  const reopened = await openTab()
  assert.equal(reopened.Profiles.restorePrevious(1), true)
  assert.equal(storage.values.get('save.v1'), V6_SAVE, 'byte for byte')
  assert.deepEqual(reopened.Profiles.active(), before)
  assert.equal(reopened.Profiles.previous(1), null)
  // The new tutorial cleared is the point of no return.
  assert.equal(overwrite(reopened, 1, 'BO'), true)
  assert.ok(reopened.Profiles.previous(1))
  reopened.Save.markTutorialCleared()
  assert.equal(reopened.Profiles.previous(1), null)
  assert.equal(storage.values.has('save.v1.previous'), false)
})

test('a new campaign that cannot keep the old one changes nothing', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  tab.Profiles.touch()
  const profiles = storage.values.get('profiles.v1')
  storage.state.blocked = true
  assert.equal(overwrite(tab, 1, 'BO'), false)
  assert.equal(tab.Save.startNewCampaign(), false)
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
  assert.equal(storage.values.get('profiles.v1'), profiles)
  assert.equal(tab.Save.load().clearedBosses.length, 3)
})

test('deleting a slot deletes the campaign it replaced, and a damaged save outlives a new campaign', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  overwrite(tab, 1, 'BO')
  assert.equal(tab.Save.deleteAll(), true)
  assert.deepEqual([...storage.values.keys()].filter((key) => key.startsWith('save.v1')), [])
  const damaged = V6_SAVE.slice(0, -40)
  storage.values.set('save.v1.slot2', damaged)
  const again = await openTab()
  overwrite(again, 2, 'BO')
  assert.equal(storage.values.get('save.v1.slot2.corrupt'), damaged)
})

test('a slot whose own save holds a campaign is never EMPTY, whatever the profile list says', async (t) => {
  quiet(t)
  for (const list of ['{cut', null, '{"version":1,"activeSlot":1,"slots":{}}']) {
    const storage = browserStorage(t)
    storage.values.set('save.v1.slot2', V6_SAVE)
    if (list) storage.values.set('profiles.v1', list)
    const { Profiles } = await openTab()
    const card = Profiles.cards()[1]
    assert.equal(card.empty, false, String(list))
    assert.equal(card.wardensCleared, 3)
    assert.equal(Profiles.slotStarted(2), true)
    assert.equal(Profiles.anyStarted(), true, 'so NEW GAME opens the slot picker')
    assert.equal(Profiles.slotStarted(1), false)
  }
})

test('RESTORE is offered under the name it will really return, and only while nothing newer would be lost', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  tab.Profiles.debugSetProfile({ slot: 1, pilotName: 'AVA' })
  assert.deepEqual(tab.Profiles.afterReplacing(1), { pilotName: 'AVA', thisOne: true })
  overwrite(tab, 1, 'BO')
  tab.Save.markStorySeen('prologue')
  assert.deepEqual(tab.Profiles.afterReplacing(1), { pilotName: 'AVA', thisOne: false }, 'BO has barely begun, so AVA stays the one kept')
  overwrite(tab, 1, 'CY')
  assert.equal(tab.Profiles.previous(1)?.pilotName, 'AVA', 'as the question said')
  // A browser that will not remove the copy: RESTORE must not lie in wait to undo the new campaign's progress.
  storage.state.noDelete = true
  tab.Save.markTutorialCleared()
  assert.ok(storage.values.has('save.v1.previous'))
  assert.equal(tab.Profiles.previous(1), null)
  assert.equal(tab.Profiles.restorePrevious(1), false)
  assert.equal(JSON.parse(storage.values.get('save.v1')!).tutorialCleared, true)
  assert.deepEqual(tab.Profiles.afterReplacing(1), { pilotName: 'CY', thisOne: true })
})

test('a new campaign whose own write is refused leaves the save, the pilot and the session as they were', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  tab.Profiles.debugSetProfile({ slot: 1, pilotName: 'AVA' })
  const profiles = storage.values.get('profiles.v1')
  const { setItem } = storage
  storage.setItem = (key, value) => {
    if (key === 'save.v1') throw new Error('QuotaExceededError')
    setItem(key, value)
  }
  assert.equal(overwrite(tab, 1, 'BO'), false)
  assert.equal(storage.values.get('save.v1'), V6_SAVE)
  assert.equal(storage.values.get('profiles.v1'), profiles)
  assert.equal(tab.Save.load().clearedBosses.length, 3, 'the session is back on it too')
  assert.equal(tab.Profiles.previous(1), null)
  storage.setItem = setItem
  tab.Save.addWeapon('AeroDarts')
  assert.equal(bosses(storage.values.get('save.v1')), 3)
})

test('a browser that refuses every write still starts a first campaign for the session', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.state.blocked = true
  const tab = await openTab()
  assert.equal(overwrite(tab, 1, 'BO'), true)
  assert.equal(tab.Profiles.active()?.pilotName, 'BO')
})

test('the replaced campaign is let go only once the new progress is on disk', async (t) => {
  quiet(t)
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const tab = await openTab()
  overwrite(tab, 1, 'BO')
  storage.state.blocked = true
  tab.Save.markTutorialCleared()
  assert.ok(storage.values.has('save.v1.previous'), 'the refused write must not cost the copy')
  storage.state.blocked = false
  tab.Save.markStorySeen('q')
  assert.equal(storage.values.has('save.v1.previous'), false)
})

test('a campaign exported and imported into another slot is the same campaign', async (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  const { Profiles, Save } = await openTab()
  Profiles.touch()
  Profiles.recordStageBest('pyro_maw', { timeMs: 201_345, deaths: 1, secretsFound: 1, rank: 'A' })
  const file = Profiles.exportSlot(1)!
  assert.equal(Profiles.importSlot(2, file.text).ok, true)
  assert.equal(Profiles.activeSlot(), 2)
  assert.deepEqual(Save.exportProgression(), JSON.parse(file.text).progression)
  assert.deepEqual(JSON.parse(Profiles.exportSlot(2)!.text).profile.stageBests, JSON.parse(file.text).profile.stageBests)
  assert.equal(storage.values.get('save.v1'), V6_SAVE, 'the first slot is untouched')
})
