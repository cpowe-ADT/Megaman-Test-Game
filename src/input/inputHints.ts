/**
 * Hint text for the device the player is using (V11-16): the keyboard's binding, the pad's button (a remap shows
 * the remapped one) or the touch button's own name. Pure. The keyboard strings are the ones the tutorial always showed.
 */
import { formatKeyCode } from '../mechanics/roomLock'
import type { RoomLockInput } from '../mechanics/roomLock'
import type { ActionName, InputBindings, PadBindings, PadInput } from './ActionState'
import type { InputDevice } from './inputDevice'

/** The tutorial's verbs, and the cracked-wall tip. */
export type HintVerb = RoomLockInput | 'charge_wall'

const PAD_LABELS: Readonly<Partial<Record<PadInput, string>>> = {
  DpadUp: 'D-PAD UP', DpadDown: 'D-PAD DOWN', DpadLeft: 'D-PAD LEFT', DpadRight: 'D-PAD RIGHT',
  LStickUp: 'STICK UP', LStickDown: 'STICK DOWN', LStickLeft: 'STICK LEFT', LStickRight: 'STICK RIGHT',
  Select: 'SELECT', Start: 'START'
}

export function padInputLabel(input: PadInput): string {
  return PAD_LABELS[input] ?? input.toUpperCase()
}

/** The first pad input bound to the action, or '?' when a remap cleared it. */
function padKey(action: ActionName, padBindings: PadBindings): string {
  const input = padBindings[action]?.[0]
  return input ? padInputLabel(input) : '?'
}

export function hintText(verb: HintVerb, device: InputDevice, bindings: InputBindings, padBindings: PadBindings): string {
  const key = (action: ActionName): string => (device === 'gamepad' ? padKey(action, padBindings) : formatKeyCode(bindings[action]?.[0] ?? '?'))
  if (device === 'touch') {
    switch (verb) {
      case 'jump': return 'TAP JUMP'
      case 'dash': return 'TAP DASH'
      case 'wall_jump': return 'WALL JUMP: TAP JUMP'
      case 'charge': return 'HOLD SHOT TO CHARGE'
      case 'saber': return 'TAP SABER'
      case 'charge_wall': return 'CRACKED WALL: HOLD SHOT, LET GO'
    }
  }
  switch (verb) {
    case 'jump': return `JUMP: ${key('jump')}`
    case 'dash': return `DASH: ${key('dash')}`
    case 'wall_jump': return `WALL JUMP: ${key('jump')}`
    case 'charge': return `HOLD ${key('shoot')} TO CHARGE`
    case 'saber': return `SABER: ${key('saber')}`
    case 'charge_wall': return `CRACKED WALL: HOLD ${key('shoot')}, LET GO`
  }
}
