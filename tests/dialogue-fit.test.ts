import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DIALOGUE_CONTENT, resolveDialogueText } from '../src/content/dialogue/index.ts'
import {
  DIALOGUE_BODY_ROWS,
  DIALOGUE_BODY_WIDTH,
  PROLOGUE_BODY_ROWS,
  PROLOGUE_BODY_WIDTH,
  fitsBox,
  textWidth,
  wrapLines,
  type AdvanceFn
} from '../src/ui/dialogueFit.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const table = fs.readFileSync(path.join(root, 'assets/fonts/source/omega-pixel.glyphs.txt'), 'utf8')

/** Glyph width + 1 blank column, per character, read from the font's own source table. */
const advances = new Map<string, number>()
for (const block of table.split(/^(?=U\+[0-9A-F]{4,6} )/m)) {
  const head = block.match(/^U\+([0-9A-F]{4,6})/)
  if (!head) continue
  const rows = block.split('\n').slice(1).filter((row) => /^[#.]+$/.test(row))
  if (rows.length) advances.set(String.fromCodePoint(parseInt(head[1]!, 16)), rows[0]!.length + 1)
}
const advance: AdvanceFn = (ch) => advances.get(ch) ?? 8

// The widest values the tokens take at runtime.
const WORST = { hero: 'WREN', rewardLabel: 'GLACIER RONIN CORE', clearedCount: '8', remainingCount: '8', districtName: 'Central Core District', wardenName: 'Glacier Ronin' }

type Line = { speakerId?: string; text: string }
const unseen = new Set(['credits', 'epilogue', 'epilogue_secret', 'game_over', 'prologue'])

test('V11-16 dialogue fit: every blocking-overlay line fits the panel body at the pixel font', () => {
  const failures: string[] = []
  const groups = [...DIALOGUE_CONTENT.sequences.filter((s: any) => !unseen.has(s.trigger)), ...DIALOGUE_CONTENT.milestones]
  for (const group of groups as Array<{ id: string; lines: Line[] }>) {
    group.lines.forEach((line, i) => {
      const text = resolveDialogueText(line.text, WORST as any)
      if (!fitsBox(text, DIALOGUE_BODY_WIDTH, DIALOGUE_BODY_ROWS, advance)) {
        failures.push(`${group.id}[${i}] ${wrapLines(text, DIALOGUE_BODY_WIDTH, advance).length} rows: ${text}`)
      }
    })
  }
  assert.deepEqual(failures, [])
})

test('V11-16 dialogue fit: every prologue page fits the prologue box', () => {
  const sequence = DIALOGUE_CONTENT.sequences.find((s: any) => s.trigger === 'prologue') as { lines: Line[] }
  const failures = sequence.lines.filter((line) => !fitsBox(resolveDialogueText(line.text, WORST as any), PROLOGUE_BODY_WIDTH, PROLOGUE_BODY_ROWS, advance)).map((l) => l.text)
  assert.deepEqual(failures, [])
})

test('V11-16 dialogue fit: the measure is real (a long run of text wraps, a word wider than the box is not hidden)', () => {
  assert.ok(textWidth('WWWW', advance) > textWidth('iiii', advance))
  assert.equal(wrapLines('aaa bbb', 20, () => 4).length, 2)
  assert.equal(fitsBox('x'.repeat(200), 100, 3, () => 4), false)
})
