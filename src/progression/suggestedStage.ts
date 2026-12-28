/** Next stage hint. Where Stage Select points, and why in a few words (V11-09, brief 5). Pure. */
import { getSelectableBossStages, FINAL_STAGE_ID, isCampaignStageCleared } from '../content/campaign'
import type { ProgressionSaveLike } from './types'
import { evaluateFinalGate, getBossWeaknessProfile, isStageAccessible } from './state'

export type StageSuggestion = Readonly<{ stageId: string; reason: string }>

/** An open warden you already hold the answer to, else the gentlest one left; the Core once its gate is open. */
export function suggestedNextStage(save: ProgressionSaveLike): StageSuggestion | null {
  const open = getSelectableBossStages()
    .filter((stage) => stage.id !== FINAL_STAGE_ID && !isCampaignStageCleared(save, stage.id) && isStageAccessible(save, stage.id))
    .sort((a, b) => a.difficultyRating - b.difficultyRating)
  const answered = open.find((stage) => getBossWeaknessProfile(save, stage.bossId)?.weaknessWeaponIds.some((id) => save.weaponsUnlocked.includes(id)))
  if (answered) return { stageId: answered.id, reason: 'YOU HOLD ITS WEAKNESS' }
  if (open[0]) return { stageId: open[0].id, reason: open[0].difficultyRating === 1 ? 'A GOOD FIRST STAGE' : 'THE GENTLEST ONE LEFT' }
  if (!isCampaignStageCleared(save, FINAL_STAGE_ID) && evaluateFinalGate(save).unlocked) return { stageId: FINAL_STAGE_ID, reason: 'THE CORE IS OPEN' }
  return null
}
