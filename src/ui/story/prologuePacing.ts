/** Page timing. How long a prologue page stays before it turns itself (V11-09): time to look at the picture, then an easy reading pace. Pure. */
export const PROLOGUE_LOOK_MS = 2000
export const PROLOGUE_MS_PER_CHARACTER = 55

/**
 * Null when the page waits for a press: under Reduced Flashing (nothing should change by itself), under automation
 * (a stepped run must find the page it left), and once the player has pressed anything on this visit.
 */
export function prologueAutoAdvanceMs(text: string, state: { reducedFlashing: boolean; automation: boolean; pressed: boolean }): number | null {
  if (state.reducedFlashing || state.automation || state.pressed) return null
  return PROLOGUE_LOOK_MS + text.length * PROLOGUE_MS_PER_CHARACTER
}
