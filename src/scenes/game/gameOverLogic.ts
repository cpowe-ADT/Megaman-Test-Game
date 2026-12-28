import { IDENTITY } from '../../content/identity'
import type { Difficulty } from '../../progression/types'
import type { SegmentDeathRecord } from '../../telemetry/segmentTelemetry'

export const GAME_OVER_AUTO_CONTINUE_MS = 5000
export const LIVES_PER_STAGE_ENTRY = 3

export type GameOverChoice = 'continue' | 'quit'

/**
 * Death economy: Normal and Assist continue from the last checkpoint with lives reset; Veteran
 * continues from the stage start. Quit returns to Warden Select and abandons the run.
 */
export function resolveContinueCheckpoint(difficulty: Difficulty, lastCheckpointId: string | null | undefined): string | undefined {
  if (difficulty === 'veteran') return undefined
  return lastCheckpointId ?? undefined
}

export function gameOverChoices(): Array<{ id: GameOverChoice; label: string }> {
  return [
    { id: 'continue', label: 'Continue' },
    { id: 'quit', label: 'Quit To Warden Select' }
  ]
}

/** How long the countdown waits for the line above it to be read: a second to look up, then an easy 60 ms a letter. */
export function gameOverReadMs(line: string | null | undefined): number {
  return line ? 1000 + line.length * 60 : 0
}

/**
 * What ended the run, when the death record already names it in words a player knows: a warden or a fall. Other
 * killers are spawn and attack ids with no public name, so they say nothing rather than something wrong.
 */
export function stoppedByLabel(death: Pick<SegmentDeathRecord, 'cause' | 'killedBy'> | null | undefined): string | null {
  if (!death) return null
  if (death.cause === 'pit') return 'STOPPED BY A FALL'
  const id = death.killedBy?.split(':')[0] ?? ''
  const name = Object.keys(IDENTITY.WARDEN_NAMES).includes(id) ? (IDENTITY.WARDEN_NAMES as Readonly<Record<string, string>>)[id] : null
  return name ? `STOPPED BY ${name.toUpperCase()}` : null
}
