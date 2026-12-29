import test from 'node:test'
import assert from 'node:assert/strict'
import { createWaitBudget, waitBudgetSpent } from '../scripts/lib/waitBudget.mjs'

test('a smoke wait keeps its limit when the game runs, and stretches only while frames are starved', () => {
  const timeoutMs = 6000
  assert.equal(waitBudgetSpent({ elapsedMs: 5999, frames: 360, timeoutMs }), false)
  assert.equal(waitBudgetSpent({ elapsedMs: 6000, frames: 360, timeoutMs }), true, 'at 60 fps the limit is the limit')
  assert.equal(waitBudgetSpent({ elapsedMs: 6000, frames: 180, timeoutMs }), false, 'at 30 fps half the game is still to come')
  assert.equal(waitBudgetSpent({ elapsedMs: 6000, frames: 90, timeoutMs }), false, 'at 15 fps the game has not had its time')
  assert.equal(waitBudgetSpent({ elapsedMs: 12000, frames: 360, timeoutMs }), true)
  assert.equal(waitBudgetSpent({ elapsedMs: 36000, frames: 0, timeoutMs }), true, 'a frozen game still fails')
  assert.equal(waitBudgetSpent({ elapsedMs: 6000, frames: null, timeoutMs }), true, 'no game, no stretch')
})

test('the frame count survives a page reload', async () => {
  const readings = [100, 40, 90]
  const budget = createWaitBudget({ evaluate: async () => readings.shift() }, 1000)
  await budget.sample()
  await budget.sample()
  await budget.sample()
  assert.match(budget.describe(), /90 game frames/)
})
