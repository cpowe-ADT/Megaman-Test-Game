/**
 * Its rules. NEW CAMPAIGN without a scene (V11-09 review): what each press or tap does, where it lands, and when it
 * counts at all. Starting over a campaign takes a second, separate answer whose button sits where no press that led
 * here could land, so no run of stray taps can replace a save.
 */
import { GAME_SIZE } from '../../config/renderPolicy'
import { menuRowAt, type MenuPlateBounds } from '../../ui/menu/menuTap'
import { CAMPAIGN_DIFFICULTIES, type NewCampaignModel } from './newCampaignModel'

/** Quiet time after the last press is let go before one counts: longer than the gap inside a double tap. */
export const PRESS_QUIET_MS = 300

export const ROW = { difficulty: 0, mode: 1, seed: 2, start: 3 } as const
const CARD = { width: 132, height: 100, top: 60, pitch: 140 }

export function difficultyCardBox(index: number): MenuPlateBounds {
  return { x: GAME_SIZE.width / 2 + (index - 1) * CARD.pitch - CARD.width / 2, y: CARD.top, width: CARD.width, height: CARD.height }
}

/** Row centres: the cards have none of their own; START drops a little when the mode and seed rows are there. */
export function rowY(row: number, randomizerAvailable: boolean): number {
  return [156, 169, 182, randomizerAvailable ? 200 : 190][row]
}

export function rowBox(row: number, randomizerAvailable: boolean): MenuPlateBounds {
  return { x: 60, y: rowY(row, randomizerAvailable) - 7, width: GAME_SIZE.width - 120, height: row === ROW.start ? 20 : 14 }
}

export type ReplaceAnswer = 'keep' | 'replace'
/** KEEP lies under the cards, where a repeated tap lands; REPLACE lies below every card, row and menu entry before it. */
export const ANSWER_BOX: Readonly<Record<ReplaceAnswer, MenuPlateBounds>> = {
  keep: { x: 94, y: 110, width: 260, height: 30 },
  replace: { x: 134, y: 216, width: 180, height: 22 }
}

/** What the question says about getting a campaign back: always the pilot RESTORE would really return. */
export function restoreNote(after: { pilotName: string | null; thisOne: boolean }): string {
  if (!after.pilotName) return 'IT CANNOT BE BROUGHT BACK'
  if (after.thisOne) return `PILOT SLOTS CAN RESTORE ${after.pilotName}\nUNTIL THE NEW TUTORIAL IS CLEARED`
  return `THIS ONE HAS BARELY BEGUN AND IS NOT KEPT\nPILOT SLOTS CAN STILL RESTORE THE EARLIER ${after.pilotName}`
}

export class NewCampaignFlow {
  row: number = ROW.difficulty
  /** The question is up: starting would replace a campaign. */
  asking = false
  answer: ReplaceAnswer = 'keep'
  /** The old campaign could not be kept or written over, so nothing was replaced. */
  refused = false
  armed = false
  private quietMs = 0
  private done = false

  /** `begin` starts the campaign; false when it changed nothing. */
  constructor(readonly model: NewCampaignModel, readonly replaces: boolean, private readonly begin: () => boolean) {}

  /** Each frame, in real time: `released` is every confirm input and pointer being up. One long hitch is not quiet time. */
  tick(deltaMs: number, released: boolean): void {
    if (this.armed) return
    this.quietMs = released ? this.quietMs + Math.min(deltaMs, 100) : 0
    this.armed = this.quietMs >= PRESS_QUIET_MS
  }

  activeRows(): number[] {
    if (!this.model.randomizerAvailable) return [ROW.difficulty, ROW.start]
    return this.model.mode === 'classic' ? [ROW.difficulty, ROW.mode, ROW.start] : [ROW.difficulty, ROW.mode, ROW.seed, ROW.start]
  }

  /** The question ignores even the cursor until it is armed: a quick direction press must not move it off KEEP. */
  get deaf(): boolean {
    return this.asking && !this.armed
  }

  move(delta: number): void {
    if (this.deaf) return
    if (this.asking) return this.otherAnswer()
    const rows = this.activeRows()
    this.row = rows[(rows.indexOf(this.row) + delta + rows.length) % rows.length]
  }

  change(delta: number): void {
    if (this.deaf) return
    if (this.asking) return this.otherAnswer()
    if (this.row === ROW.mode) this.model.toggleMode()
    else if (this.row === ROW.seed) this.model.reroll()
    else this.model.cycleDifficulty(delta) // the cards, and START, which has nothing of its own to change
    if (!this.activeRows().includes(this.row)) this.row = ROW.start
  }

  confirm(): void {
    if (!this.armed || this.done) return
    if (!this.asking) this.start()
    else if (this.answer === 'keep') this.show(false)
    else this.commit()
  }

  /** True when the tap hit something. A first tap on a card chooses it, a second on the chosen one starts. */
  tap(x: number, y: number): boolean {
    if (!this.armed || this.done) return false
    if (this.asking) {
      const answers = ['keep', 'replace'] as const
      const hit = answers[menuRowAt(answers.map((answer) => ANSWER_BOX[answer]), x, y)]
      if (!hit) return false
      this.answer = hit
      this.confirm()
      return true
    }
    const card = CAMPAIGN_DIFFICULTIES[menuRowAt(CAMPAIGN_DIFFICULTIES.map((_, index) => difficultyCardBox(index)), x, y)]
    if (card) {
      if (card === this.model.difficulty) this.start()
      else {
        this.model.difficulty = card
        this.row = ROW.difficulty
      }
      return true
    }
    const rows = this.activeRows().filter((row) => row !== ROW.difficulty)
    const row = rows[menuRowAt(rows.map((each) => rowBox(each, this.model.randomizerAvailable)), x, y)]
    if (row === undefined) return false
    this.row = row
    if (row === ROW.start) this.start()
    else this.change(1)
    return true
  }

  /** True when the screen should close; on the question, cancel keeps the campaign and goes back to the cards. */
  cancel(): boolean {
    if (this.done) return false
    if (!this.asking) return true
    this.show(false)
    return false
  }

  private otherAnswer(): void {
    this.answer = this.answer === 'keep' ? 'replace' : 'keep'
  }

  private start(): void {
    if (this.replaces) this.show(true)
    else this.commit()
  }

  /** Either way the next press must be a new one. */
  private show(asking: boolean): void {
    this.asking = asking
    this.answer = 'keep'
    this.refused = false
    this.armed = false
    this.quietMs = 0
  }

  private commit(): void {
    this.done = this.begin()
    this.refused = !this.done
  }
}
