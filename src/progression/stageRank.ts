/** Stage rank. S, A, B or C (V11-07) from time against the stage's par, deaths and damage taken. Pure. */
import type { CampaignStageId } from '../content/campaign'

export type StageRank = 'S' | 'A' | 'B' | 'C'

/**
 * How a run began. `whole`: from the stage's start in one sitting. `resumed`: a saved mission, whose clock carries on
 * but whose earlier deaths are not known. `checkpoint`: from a later checkpoint, so it has no stage time at all.
 */
export type StageRunStart = 'whole' | 'resumed' | 'checkpoint'

const minutes = (value: number): number => value * 60_000

/**
 * Par: a clean run by someone who knows the stage, set from the route's length and difficulty rating (a first clear of
 * a one-star stage is five to six minutes, `docs/design/stage-briefs.md`). Estimates until real times are in.
 */
export const STAGE_PAR_MS: Readonly<Record<CampaignStageId, number>> = {
  tutorial_sentinel: minutes(2),
  pyro_maw: minutes(3.5),
  tide_reaver: minutes(3.75),
  volt_hopper: minutes(4),
  basalt_titan: minutes(3.75),
  ferro_blade: minutes(4),
  mire_wraith: minutes(4.25),
  gale_vixen: minutes(4.5),
  glacier_ronin: minutes(4.25),
  omega_fortress: minutes(12)
}

/** `timeMs` is null when the clock gave nothing usable; that run is ranked as if it were slow, never as if it were instant. */
export type StageRankInput = { stageId: string; timeMs: number | null; deaths: number; damageTaken: number; start?: StageRunStart }

/** Time: par 0, 1.5x par 1, 2x par 2, slower 3. Deaths: one point each to three. Damage: up to 4 HP 0, up to 12 HP 1, more 2. */
export function stageRankPoints(input: StageRankInput): number {
  const par = STAGE_PAR_MS[input.stageId as CampaignStageId] ?? minutes(4)
  const pace = input.timeMs !== null && input.timeMs > 0 ? input.timeMs / par : Number.POSITIVE_INFINITY
  const time = pace <= 1 ? 0 : pace <= 1.5 ? 1 : pace <= 2 ? 2 : 3
  const deaths = Math.min(3, Math.max(0, Math.floor(input.deaths)))
  const damage = input.damageTaken <= 4 ? 0 : input.damageTaken <= 12 ? 1 : 2
  return time + deaths + damage
}

/** S is a clean run at par with no deaths, in one sitting. A resumed run stops at B (its earlier deaths are not carried); a run from a later checkpoint is always C. */
export function stageRank(input: StageRankInput): StageRank {
  if (input.start === 'checkpoint') return 'C'
  const points = stageRankPoints(input)
  if (input.start === 'resumed') return points <= 4 ? 'B' : 'C'
  return points === 0 ? 'S' : points <= 2 ? 'A' : points <= 4 ? 'B' : 'C'
}
