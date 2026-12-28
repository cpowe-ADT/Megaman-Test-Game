// V11-07: the stage rank rule, its par table, and what a clear leaves in the profile's stage bests.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGN_STAGES } from '../src/content/campaign'
import { newProfileMeta, recordStageBest } from '../src/progression/profiles'
import { STAGE_PAR_MS, stageRank } from '../src/progression/stageRank'
import { clearRecord, computeStageResults, stageEntrySnapshot, stageRunEntry, stageRunResult } from '../src/ui/beats/stageResults'

const par = STAGE_PAR_MS.pyro_maw
const rank = (over: Partial<Parameters<typeof stageRank>[0]>) => stageRank({ stageId: 'pyro_maw', timeMs: par, deaths: 0, damageTaken: 0, ...over })

test('every campaign stage has a par, and only campaign stages do', () => {
  assert.deepEqual(Object.keys(STAGE_PAR_MS).sort(), Object.keys(CAMPAIGN_STAGES).sort())
  for (const [stageId, ms] of Object.entries(STAGE_PAR_MS)) assert.ok(ms >= 60_000 && ms <= 15 * 60_000, stageId)
})

test('S needs par, no deaths, little damage and one sitting', () => {
  assert.equal(rank({}), 'S')
  assert.equal(rank({ deaths: 1 }), 'A')
  assert.equal(rank({ timeMs: par + 1 }), 'A')
  assert.equal(rank({ damageTaken: 5 }), 'A')
  for (const timeMs of [0, par]) for (const deaths of [1, 2, 9]) assert.notEqual(rank({ timeMs, deaths }), 'S')
})

test('a resumed run stops at B, because its earlier deaths are not carried', () => {
  assert.equal(rank({ start: 'resumed' }), 'B')
  assert.equal(rank({ start: 'resumed', deaths: 1 }), 'B')
  assert.equal(rank({ start: 'resumed', timeMs: par * 3, deaths: 3 }), 'C')
})

test('a clock that is not finite and above zero keeps no time and is never an S', () => {
  for (const elapsedMs of [Number.NaN, Number.POSITIVE_INFINITY, -5, 0]) {
    const results = computeStageResults({ stageId: 'pyro_maw', entry: stageEntrySnapshot({}), clear: {}, elapsedMs })
    assert.equal(stageRunResult(results).timeMs, null, String(elapsedMs))
    assert.equal(results.newBest, false)
    assert.notEqual(results.rank, 'S', String(elapsedMs))
    assert.equal(recordStageBest(newProfileMeta(1, 'WREN', 0), 'pyro_maw', stageRunResult(results)).stageBests.pyro_maw.bestTimeMs, null)
  }
})

test('a clear forced by a debug hook leaves no record; a played one does', () => {
  const results = computeStageResults({ stageId: 'pyro_maw', entry: stageEntrySnapshot({}), clear: {}, elapsedMs: par })
  assert.equal(clearRecord(results, true), null)
  assert.equal(clearRecord(results, false)?.rank, 'S')
})

test('a rank never improves as time, deaths or damage grow', () => {
  const order = ['S', 'A', 'B', 'C']
  for (const key of ['timeMs', 'deaths', 'damageTaken'] as const) {
    const steps = key === 'timeMs' ? [1, 1.4, 1.9, 5].map((share) => par * share) : [0, 1, 6, 40]
    const ranks = steps.map((value) => order.indexOf(rank({ [key]: value })))
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), key)
  }
  assert.equal(rank({ timeMs: par * 3, deaths: 3 }), 'C')
})

test('a run from a later checkpoint is a C and sets no time or death record', () => {
  assert.equal(rank({ timeMs: 1000, start: 'checkpoint' }), 'C')
  const entry = stageEntrySnapshot({})
  const results = computeStageResults({ stageId: 'pyro_maw', entry, clear: { collectedChecks: ['pyro_maw:sub_tank'] }, elapsedMs: 20_000, run: { start: 'checkpoint', damageTaken: 0 } })
  assert.equal(results.newBest, false)
  const meta = recordStageBest(newProfileMeta(1, 'WREN', 0), 'pyro_maw', stageRunResult(results))
  assert.deepEqual(meta.stageBests.pyro_maw, { bestTimeMs: null, fewestDeaths: null, secretsFound: 1, rank: 'C' })
})

test('the time line compares with the best before this clear', () => {
  const line = (elapsedMs: number, bestTimeMs: number | null) => computeStageResults({
    stageId: 'pyro_maw', entry: stageEntrySnapshot({}), clear: {}, elapsedMs,
    previousBest: { bestTimeMs, fewestDeaths: null, secretsFound: 0, rank: null }
  }).bestLine
  assert.equal(line(200_000, null), 'FIRST RECORD')
  assert.equal(line(188_000, 200_000), 'NEW BEST  -0:12')
  assert.equal(line(208_500, 200_000), 'BEST 3:20  +0:08')
})

test('where a run began comes from the scene as the stage opened', () => {
  assert.equal(stageRunEntry({ loadedFromSave: false, currentCheckpointIndex: 0 }).start, 'whole')
  assert.equal(stageRunEntry({ loadedFromSave: true, currentCheckpointIndex: 2 }).start, 'resumed')
  assert.equal(stageRunEntry({ currentCheckpointIndex: 1 }).start, 'checkpoint')
  const host = { segmentTelemetry: { snapshot: () => ({ damageTakenBySegment: { 'pyro_maw:0': 3, 'tide_reaver:1': 4 } }) } }
  assert.equal(stageRunEntry(host).damageBefore, 7)
})
