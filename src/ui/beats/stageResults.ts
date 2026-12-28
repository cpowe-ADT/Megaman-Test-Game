import { getStageLocationDefinitions } from '../../progression/catalog'
import type { StageBest, StageRunResult } from '../../progression/profiles'
import { stageRank, type StageRank, type StageRunStart } from '../../progression/stageRank'

// Stage results (prompt 04 phase 4.2 item 5, part 12i, EVAL-P8-004): time, secrets found, lives used and difficulty,
// all derived from the save as the stage was entered and as it was cleared. V11-07 adds the rank and the time against
// the profile's best (`ProfileMeta.stageBests`, which already had these fields). No save field is added.

/** Results hold this long, then the victory return runs on its own (Enter returns at once). */
export const RESULTS_HOLD_MS = 4000

/** The save as the stage was entered: what the clear is compared against. */
export type StageEntrySnapshot = { collectedChecks: readonly string[]; deaths: number }

type SaveLike = {
  collectedChecks?: readonly string[]
  stats?: { deaths?: number }
  difficulty?: string
  progressionWorld?: { placements?: Readonly<Record<string, string | undefined>> } | null
}

export type StageResults = {
  stageId: string
  /** Null when the clock gave nothing usable (not finite, or not above zero): no time, no record. */
  timeMs: number | null
  timeLabel: string
  /** Heart and sub tank checks of this stage collected between entry and clear. */
  secretsFound: number
  /** The stage's heart and sub tank checks (two per warden stage, none on the tutorial or the Core). */
  secretsTotal: number
  /** Deaths between entry and clear (the save's `stats.deaths` delta). */
  livesUsed: number
  difficulty: string
  /** The stage's secrets collected so far, this run or an earlier one. */
  secretsHeld: number
  damageTaken: number
  start: StageRunStart
  rank: StageRank
  /** This run beats, or is, the stage's fastest timed clear. */
  newBest: boolean
  /** Under the time: `NEW BEST  -0:12`, `BEST 3:20  +0:08`, `FIRST RECORD`, or why no time counts. */
  bestLine: string
}

/** What the scene knew as the stage was entered: where the run began and the damage already on the books. */
export type StageRunEntry = { start: StageRunStart; damageBefore: number }

export type RunEntryHost = { loadedFromSave?: boolean; currentCheckpointIndex?: number; segmentTelemetry?: { snapshot(): { damageTakenBySegment: Record<string, number> } } }

/** HP lost in this scene so far (the telemetry outlives a stage, so a run is the difference between two reads). */
export function damageTakenSoFar(host: RunEntryHost): number {
  return Object.values(host.segmentTelemetry?.snapshot().damageTakenBySegment ?? {}).reduce((sum, amount) => sum + amount, 0)
}

export function stageRunEntry(host: RunEntryHost): StageRunEntry {
  const start: StageRunStart = host.loadedFromSave ? 'resumed' : (host.currentCheckpointIndex ?? 0) > 0 ? 'checkpoint' : 'whole'
  return { start, damageBefore: damageTakenSoFar(host) }
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0)

export function stageEntrySnapshot(save: SaveLike): StageEntrySnapshot {
  return { collectedChecks: [...(save.collectedChecks ?? [])], deaths: count(save.stats?.deaths) }
}

/** The stage's secret locations: its `heart_tank` and `sub_tank` checks. */
export function stageSecretLocationIds(stageId: string): string[] {
  return getStageLocationDefinitions(stageId)
    .filter((location) => location.category === 'heart_tank' || location.category === 'sub_tank')
    .map((location) => location.id)
}

/** `MM:SS.cc`; an hour or more reads as minutes past 59 (`75:02.40`). */
export function formatStageTime(ms: number): string {
  const centis = Math.floor(Math.max(0, Number.isFinite(ms) ? ms : 0) / 10)
  const minutes = Math.floor(centis / 6000)
  const seconds = Math.floor((centis % 6000) / 100)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(minutes)}:${pad(seconds)}.${pad(centis % 100)}`
}

/** `0:12`, `3:20`: whole seconds, for differences and bests. */
export function formatShortTime(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function bestLineFor(start: StageRunStart, timeMs: number | null, best: number | null): { newBest: boolean; bestLine: string } {
  if (start === 'checkpoint') return { newBest: false, bestLine: 'CHECKPOINT START: TIME NOT KEPT' }
  if (timeMs === null) return { newBest: false, bestLine: 'TIME NOT KEPT' }
  if (best === null) return { newBest: true, bestLine: 'FIRST RECORD' }
  if (timeMs < best) return { newBest: true, bestLine: `NEW BEST  -${formatShortTime(best - timeMs)}` }
  return { newBest: false, bestLine: `BEST ${formatShortTime(best)}  +${formatShortTime(timeMs - best)}` }
}

export type StageResultsInput = {
  stageId: string
  entry: StageEntrySnapshot
  clear: SaveLike
  elapsedMs: number
  run?: { start: StageRunStart; damageTaken: number }
  previousBest?: StageBest
}

/** What the profile keeps from a clear; a checkpoint start keeps only its secrets, a resumed run not its deaths. */
export function stageRunResult(results: StageResults): StageRunResult {
  return {
    timeMs: results.start === 'checkpoint' ? null : results.timeMs,
    deaths: results.start === 'whole' ? results.livesUsed : null,
    secretsFound: results.secretsHeld,
    rank: results.rank
  }
}

/** What to keep from a clear, or null for one a debug hook forced. */
export function clearRecord(results: StageResults, forced: boolean): StageRunResult | null {
  return forced ? null : stageRunResult(results)
}

export function computeStageResults(input: StageResultsInput): StageResults {
  const secrets = stageSecretLocationIds(input.stageId)
  const cleared = input.clear.collectedChecks ?? []
  const timeMs = Number.isFinite(input.elapsedMs) && input.elapsedMs > 0 ? Math.max(1, Math.round(input.elapsedMs)) : null
  const start = input.run?.start ?? 'whole'
  const damageTaken = Math.max(0, input.run?.damageTaken ?? 0)
  const livesUsed = Math.max(0, count(input.clear.stats?.deaths) - input.entry.deaths)
  return {
    stageId: input.stageId,
    timeMs,
    timeLabel: timeMs === null ? '--:--.--' : formatStageTime(timeMs),
    secretsFound: secrets.filter((id) => cleared.includes(id) && !input.entry.collectedChecks.includes(id)).length,
    secretsTotal: secrets.length,
    livesUsed,
    difficulty: String(input.clear.difficulty ?? 'normal').toUpperCase(),
    secretsHeld: secrets.filter((id) => cleared.includes(id)).length,
    damageTaken,
    start,
    rank: stageRank({ stageId: input.stageId, timeMs, deaths: livesUsed, damageTaken, start }),
    ...bestLineFor(start, timeMs, input.previousBest?.bestTimeMs ?? null)
  }
}

/**
 * The item a first clear's claim gave (the location's placement: the stage weapon in Classic, whatever the seed put
 * there in the randomizer); null when the check was already collected before the claim (a replay gains nothing).
 */
export function clearRewardItemId(before: SaveLike, after: SaveLike, locationId: string): string | null {
  if ((before.collectedChecks ?? []).includes(locationId)) return null
  return after.progressionWorld?.placements?.[locationId] ?? null
}
