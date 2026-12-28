// V11-07: the copies kept beside a save. Fake storage only; the format test reads a file the previous build wrote.
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readStored, SAVE_NOTICE_TEXT, SaveNotices, writeStored } from '../src/systems/saveStorage'
import { Profiles, Save } from '../src/systems/Save'

const V6_SAVE = readFileSync(new URL('./fixtures/saves/v6-mid-campaign.json', import.meta.url), 'utf8')

function fakeStorage(limit = Infinity) {
  const values = new Map<string, string>()
  const state = { limit, blocked: false }
  const size = (skip: string) => [...values].reduce((sum, [key, value]) => (key === skip ? sum : sum + value.length), 0)
  return {
    values,
    state,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (state.blocked || size(key) + value.length > state.limit) throw new Error('QuotaExceededError')
      values.set(key, value)
    },
    removeItem: (key: string) => { values.delete(key) }
  }
}

function browserStorage(t: TestContext) {
  const storage = fakeStorage()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } })
  t.after(() => (previous ? Object.defineProperty(globalThis, 'window', previous) : Reflect.deleteProperty(globalThis, 'window')))
  return storage
}

test('a save the previous build wrote loads and writes back byte for byte', (t) => {
  const storage = browserStorage(t)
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

test('an unreadable save is kept, and the last good copy takes its place', (t) => {
  const storage = browserStorage(t)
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

test('a blocked browser store surfaces one line and keeps the old save', (t) => {
  const storage = browserStorage(t)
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

test('deleting a campaign deletes its copies', (t) => {
  const storage = browserStorage(t)
  storage.values.set('save.v1', V6_SAVE)
  Profiles.debugSetProfile({ slot: 1, pilotName: 'ONE' })
  Save.addWeapon('QuakeKnuckle')
  storage.values.set('save.v1.corrupt', '{"cut')
  assert.ok(storage.values.has('save.v1.bak'))
  Save.deleteAll()
  assert.deepEqual([...storage.values.keys()], ['profiles.v1'])
  assert.doesNotMatch(storage.values.get('profiles.v1') ?? '', /ONE/)
})
