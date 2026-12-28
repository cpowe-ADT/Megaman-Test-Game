import test from 'node:test'
import assert from 'node:assert/strict'
import { BOSS_INTRO_TIMING, BOSS_RETRY_BAR } from '../src/boss/fightBeats'
import { getSelectableBossStages, FINAL_STAGE_ID } from '../src/content/campaign'
import { DIALOGUE_REGISTRY } from '../src/content/dialogue/index'
import { DIFFICULTY_TABLE } from '../src/progression/difficulty'
import { createFreshProgressionState } from '../src/progression/state'
import { suggestedNextStage } from '../src/progression/suggestedStage'
import { shouldPlayBossIntro } from '../src/scenes/bossIntro/BossIntroLogic'
import { READY_MS, StageIntroSequence } from '../src/scenes/game/StageIntroSequence'
import { StageVisitLog } from '../src/scenes/game/stageVisits'
import { CAMPAIGN_DIFFICULTIES, difficultyLines } from '../src/scenes/menu/newCampaignModel'
import { prologueAutoAdvanceMs } from '../src/ui/story/prologuePacing'

test('a retry is the same stage entered again, until another stage or a reset', () => {
  const visits = new StageVisitLog()
  assert.equal(visits.enter('pyro_maw'), false)
  assert.equal(visits.meetBoss('pyro_maw'), false)
  assert.equal(visits.meetBoss('pyro_maw'), true, 'back at the door after a death')
  assert.equal(visits.isRetry('pyro_maw'), true)
  assert.equal(visits.enter('pyro_maw'), true)
  assert.equal(visits.meetBoss('pyro_maw'), true, 'a game over does not forget the boss')
  assert.equal(visits.enter('tide_reaver'), false)
  assert.equal(visits.enter('pyro_maw'), false)
  assert.equal(visits.meetBoss('pyro_maw'), false, 'a new visit plays the full intro again')
  visits.reset()
  assert.equal(visits.isRetry('pyro_maw'), false)
})

test('a retry has no boss card, and its bar fill is the short one', () => {
  const entry = { stageId: 'pyro_maw', bossId: 'pyro_maw', tutorialStageId: 'tutorial_sentinel', storyIntroEnabled: true, automationEnabled: false, automationBossIntro: false }
  assert.equal(shouldPlayBossIntro(entry), true)
  assert.equal(shouldPlayBossIntro({ ...entry, retry: true }), false)
  assert.ok(BOSS_RETRY_BAR.barFillMs <= 600)
  assert.ok(BOSS_INTRO_TIMING.barFillMs > BOSS_RETRY_BAR.barFillMs)
})

test('READY: confirm ends it, and a retry opens on it without the card', () => {
  const intro = new StageIntroSequence()
  assert.equal(intro.start({ card: false, briefing: false, ready: true }).phase, 'ready')
  intro.tick(100)
  assert.equal(intro.snapshot().readyRemainingMs, READY_MS - 100)
  assert.equal(intro.advance(), true)
  assert.equal(intro.snapshot().phase, 'done')
  assert.equal(intro.advance(), false)
})

test('the prologue is four pages, turns itself, and stops turning itself for a press, automation or Reduced Flashing', () => {
  assert.equal(DIALOGUE_REGISTRY.getGlobalSequence('prologue')?.lines.length, 4)
  const calm = { reducedFlashing: false, automation: false, pressed: false }
  assert.ok((prologueAutoAdvanceMs('x'.repeat(150), calm) ?? 0) >= 9000, 'three lines get about ten seconds')
  for (const why of ['reducedFlashing', 'automation', 'pressed'] as const) {
    assert.equal(prologueAutoAdvanceMs('text', { ...calm, [why]: true }), null, why)
  }
})

test('the difficulty cards say what the difficulty table does', () => {
  assert.deepEqual(difficultyLines('assist'), ['HITS HURT HALF AS MUCH', 'BOSS HEALTH 15% LOWER', 'CONTINUE AT CHECKPOINTS'])
  assert.deepEqual(difficultyLines('normal'), ['HITS HURT AS DESIGNED', 'BOSS HEALTH AS DESIGNED', 'CONTINUE AT CHECKPOINTS'])
  assert.deepEqual(difficultyLines('veteran'), ['HITS HURT 50% MORE', 'BOSS HEALTH 25% HIGHER', 'CONTINUE AT STAGE START'])
  for (const difficulty of CAMPAIGN_DIFFICULTIES) {
    // "Hits" covers bosses and enemies, so the two halves of the table must agree for the line to be true.
    assert.equal(DIFFICULTY_TABLE[difficulty].bossDamageMultiplier, DIFFICULTY_TABLE[difficulty].enemyDamageMultiplier)
  }
})

test('the suggested stage: the gentlest first, then one whose weakness you hold, then the Core', () => {
  const save: any = { ...createFreshProgressionState('classic', 'classic'), weaponsUnlocked: ['Buster'], clearedBosses: [], tutorialCleared: true, finalBossCleared: false, gameCompleted: false }
  assert.deepEqual(suggestedNextStage(save), { stageId: 'pyro_maw', reason: 'A GOOD FIRST STAGE' })
  const armed = suggestedNextStage({ ...save, clearedBosses: ['pyro_maw'], weaponsUnlocked: ['Buster', 'FlameSerpent'] })
  assert.equal(armed?.reason, 'YOU HOLD ITS WEAKNESS')
  assert.notEqual(armed?.stageId, 'pyro_maw')
  const wardens = getSelectableBossStages().map((stage) => stage.id).filter((id) => id !== FINAL_STAGE_ID)
  const last = suggestedNextStage({ ...save, clearedBosses: wardens })
  assert.ok(last === null || last.stageId === FINAL_STAGE_ID, 'nothing but the Core is left')
})
