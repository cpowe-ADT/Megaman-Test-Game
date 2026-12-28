/**
 * Does a dialogue line fit its box? Pure word wrap over a glyph-advance function (V11-16). The pixel font is
 * proportional (advance = glyph width + 1 column, one column per game pixel at 8px), so the tests feed the
 * advances from `assets/fonts/source/omega-pixel.glyphs.txt` and every line in `src/content/dialogue/` is
 * measured against the panel's real width and row count.
 */
import { GAME_WIDTH } from '../config/renderPolicy'

export type AdvanceFn = (ch: string) => number

/** Overlay body text: left edge after the portrait slot (27 + 48 + 8), right margin 27, 8px pixel font. */
export const DIALOGUE_BODY_WIDTH = GAME_WIDTH - (27 + 48 + 8) - 27
/** Extra pixels between lines of the overlay body (Phaser adds it to the font's own line height). */
export const DIALOGUE_BODY_LINE_SPACING = 4
/** Rows of the 60px top-panel body at 8px type plus that spacing (12px a row, checked in the capture). */
export const DIALOGUE_BODY_ROWS = 5

/** The prologue page: centred in the width minus a 28px margin each side, three rows above the counter. */
export const PROLOGUE_BODY_WIDTH = GAME_WIDTH - 56
export const PROLOGUE_BODY_ROWS = 3

export function textWidth(text: string, advance: AdvanceFn): number {
  let w = 0
  for (const ch of text) w += advance(ch)
  return w
}

/** Greedy word wrap; the trailing blank column of each line is not counted against the box. */
export function wrapLines(text: string, maxWidth: number, advance: AdvanceFn): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const candidate = line ? `${line} ${word}` : word
      if (line && textWidth(candidate, advance) - 1 > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    lines.push(line)
  }
  return lines
}

export function fitsBox(text: string, maxWidth: number, rows: number, advance: AdvanceFn): boolean {
  const lines = wrapLines(text, maxWidth, advance)
  return lines.length <= rows && lines.every((l) => textWidth(l, advance) - 1 <= maxWidth)
}
