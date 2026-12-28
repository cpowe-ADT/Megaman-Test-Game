/** Where a toast, hint or radio line sits and how it moves (V11-10): pure game-pixel maths for `ToastLane.ts`, no Phaser. */
import { GAME_WIDTH } from '../config/renderPolicy'
import { toastLaneTop } from './overlayLayout'

/** Between the HUD's rails, with a margin. */
export const LANE_MAX_WIDTH = 352
/** Between the touch pad's L and R buttons, which share the lane's rows. */
export const LANE_MAX_WIDTH_TOUCH = 272
/** Room between the hero's name plate and the boss's, for a one-line pill at the very top. */
export const PILL_MAX_WIDTH = 170
const PILL_TOP = 9
const PILL_HEIGHT = 16
const PAD_X = 8
const PAD_Y = 5
const SPEAKER_ROW = 10

export type ToastBox = { x: number; y: number; width: number; height: number; pill: boolean; textX: number; speakerY: number; bodyY: number }

/** The text column for a lane this wide. */
export function toastWrapWidth(touchShown: boolean): number {
  return (touchShown ? LANE_MAX_WIDTH_TOUCH : LANE_MAX_WIDTH) - PAD_X * 2
}

/**
 * The box is as wide as its text. A short one-line toast is a pill at the top centre, between the two name
 * plates; anything longer, spoken or a key hint hangs under them where it is read in play.
 */
export function toastBox(input: { kind: 'toast' | 'radio' | 'hint'; textWidth: number; textHeight: number; speakerWidth: number }): ToastBox {
  const width = Math.ceil(Math.max(input.textWidth, input.speakerWidth)) + PAD_X * 2
  const pill = input.kind === 'toast' && input.speakerWidth === 0 && input.textHeight < 16 && width <= PILL_MAX_WIDTH
  const x = Math.round((GAME_WIDTH - width) / 2)
  if (pill) return { x, y: PILL_TOP, width, height: PILL_HEIGHT, pill, textX: x + PAD_X, speakerY: PILL_TOP, bodyY: PILL_TOP + 4 }
  const y = toastLaneTop()
  const speakerRow = input.speakerWidth > 0 ? SPEAKER_ROW : 0
  return {
    x, y, width, pill,
    height: PAD_Y * 2 + speakerRow + Math.ceil(input.textHeight),
    textX: x + PAD_X, speakerY: y + PAD_Y, bodyY: y + PAD_Y + speakerRow
  }
}

export const TOAST_IN_MS = 140
export const TOAST_OUT_MS = 160
const TOAST_SLIDE_PX = 8

/** Slides down and fades in, then leaves the way it came; whole pixels, so the text stays sharp. */
export function toastMotion(elapsedMs: number, remainingMs: number): { alpha: number; offsetY: number } {
  const shown = Math.max(0, Math.min(1, elapsedMs / TOAST_IN_MS, remainingMs / TOAST_OUT_MS))
  const eased = 1 - (1 - shown) * (1 - shown)
  return { alpha: eased, offsetY: -Math.round((1 - eased) * TOAST_SLIDE_PX) || 0 }
}
