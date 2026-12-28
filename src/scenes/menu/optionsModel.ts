import type { Difficulty } from '../../progression/types'
import { VOLUME_STEPS, type KnownSettings } from '../../systems/Settings'

export type OptionsRowId = 'musicVolume' | 'sfxVolume' | 'screenShake' | 'storyReplay' | 'difficulty' | 'controls' | 'delete' | 'back'
export type OptionsRow = { id: OptionsRowId; label: string; value: string; kind: 'cycle' | 'action' }

export const DIFFICULTIES: Difficulty[] = ['assist', 'normal', 'veteran']
export const DELETE_WORD = 'DELETE'
/** A pad or a finger cannot type the word: holding confirm, or the row, this long erases instead. */
export const DELETE_HOLD_MS = 3000

/** The line under the delete question; a kept earlier campaign goes with the slot, so it is named. */
export function deleteHint(keptPilot: string | null): string {
  return keptPilot
    ? `ERASES ${keptPilot}'S KEPT CAMPAIGN TOO  HOLD CONFIRM  ESC KEEPS BOTH`
    : `TYPE ${DELETE_WORD}, OR HOLD CONFIRM, TO ERASE IT ALL   ESC KEEPS IT`
}

export type OptionsState = { settings: Pick<KnownSettings, 'musicVolume' | 'sfxVolume' | 'screenShake' | 'storyReplay'>; difficulty: Difficulty }

export function optionsRows(state: OptionsState): OptionsRow[] {
  const onOff = (value: boolean) => (value ? 'ON' : 'OFF')
  return [
    { id: 'musicVolume', label: 'Music Volume', value: `${state.settings.musicVolume}/${VOLUME_STEPS}`, kind: 'cycle' },
    { id: 'sfxVolume', label: 'Sound Volume', value: `${state.settings.sfxVolume}/${VOLUME_STEPS}`, kind: 'cycle' },
    { id: 'screenShake', label: 'Screen Shake', value: onOff(state.settings.screenShake), kind: 'cycle' },
    { id: 'storyReplay', label: 'Replay Story', value: onOff(state.settings.storyReplay), kind: 'cycle' },
    { id: 'difficulty', label: 'Difficulty', value: state.difficulty.toUpperCase(), kind: 'cycle' },
    { id: 'controls', label: 'Controls', value: '', kind: 'action' },
    { id: 'back', label: 'Back', value: '', kind: 'action' },
    // Last, so no run of presses meant for another row ends on it.
    { id: 'delete', label: 'Delete All Data', value: '', kind: 'action' }
  ]
}

/** Applies a left/right change to a cycle row; returns the patch to persist (settings and/or difficulty). */
export function applyOptionsChange(
  state: OptionsState,
  row: OptionsRowId,
  delta: number
): { settings?: Partial<OptionsState['settings']>; difficulty?: Difficulty } {
  const step = delta < 0 ? -1 : 1
  switch (row) {
    case 'musicVolume':
      return { settings: { musicVolume: Math.max(0, Math.min(VOLUME_STEPS, state.settings.musicVolume + step)) } }
    case 'sfxVolume':
      return { settings: { sfxVolume: Math.max(0, Math.min(VOLUME_STEPS, state.settings.sfxVolume + step)) } }
    case 'screenShake':
      return { settings: { screenShake: !state.settings.screenShake } }
    case 'storyReplay':
      return { settings: { storyReplay: !state.settings.storyReplay } }
    case 'difficulty': {
      const index = DIFFICULTIES.indexOf(state.difficulty)
      return { difficulty: DIFFICULTIES[(index + step + DIFFICULTIES.length) % DIFFICULTIES.length] }
    }
    default:
      return {}
  }
}

/** Typed confirmation: feed key names one at a time; returns the matched prefix length, or 0 on a wrong key. */
export function advanceDeleteConfirmation(typed: string, key: string): string {
  const next = typed + key.toUpperCase()
  return DELETE_WORD.startsWith(next) ? next : ''
}

/** The ten pips of a volume row, in game pixels: right-aligned beside the number. */
export const VOLUME_PIP = Object.freeze({ width: 8, height: 7, pitch: 10 })

/** The volume a tap on the pips asks for: the pip under the finger is the last one lit. Null off the pips. */
export function volumeFromPip(offsetX: number): number | null {
  if (offsetX < 0 || offsetX >= VOLUME_STEPS * VOLUME_PIP.pitch) return null
  return Math.floor(offsetX / VOLUME_PIP.pitch) + 1
}

/** One frame of the hold that erases: the press that opened the question must be let go before it counts. */
export function deleteHold(state: { armed: boolean; ms: number }, held: boolean, deltaMs: number): { armed: boolean; ms: number; done: boolean } {
  if (!held) return { armed: true, ms: 0, done: false }
  if (!state.armed) return { armed: false, ms: 0, done: false }
  const ms = state.ms + deltaMs
  return { armed: true, ms, done: ms >= DELETE_HOLD_MS }
}
