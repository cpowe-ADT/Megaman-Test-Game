import Phaser from 'phaser'
import AudioService from '../audio'
import { AUTOMATION } from '../config/automation'
import { GAME_SIZE } from '../config/renderPolicy'
import { getCampaignStage, TUTORIAL_STAGE_ID } from '../content/campaign'
import InputActions from '../input/InputActions'
import { shouldPlayStory } from '../narrative/storyFlags'
import type { SlotSummary } from '../progression/profiles'
import type { Difficulty } from '../progression/types'
import { Profiles, Save } from '../systems/Save'
import { addMenuBackdrop, addMenuPanel, MENU_COLORS, PIXEL_FONT, pixelFontSize, styleMenuHeading } from '../ui/menu/menuTheme'
import { currentStoryPolicy } from './game/StoryDirector'
import { ANSWER_BOX, difficultyCardBox, NewCampaignFlow, restoreNote, ROW, rowY, type ReplaceAnswer } from './menu/newCampaignFlow'
import { CAMPAIGN_DIFFICULTIES, difficultyLines, NewCampaignModel } from './menu/newCampaignModel'

type Entry = { source: string; randomizerAvailable: boolean; onCancel?: () => void }

/** The slot picker and name entry show in play; automation opts in with `?profiles=on`. */
export function profileScreensEnabled(): boolean {
  if (!AUTOMATION.enabled) return true
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('profiles') === 'on'
}

export function openNewCampaign(source: Phaser.Scene, onCancel?: () => void): void {
  const randomizerAvailable = Save.load().gameCompleted || InputActions.forScene(source).isHeld('modifier')
  source.scene.launch('NewCampaign', { source: source.scene.key, randomizerAvailable, onCancel })
  source.scene.pause()
}

const CARD_ACCENTS: Readonly<Record<Difficulty, number>> = { assist: 0x5de1ff, normal: 0xf2a93b, veteran: 0xe23a3a }

/**
 * NEW CAMPAIGN (V11-09): three difficulty cards side by side, each saying what it changes. Left and right choose,
 * confirm starts from anywhere; a tap chooses a card and a second tap on it starts. Over a started campaign a
 * question comes first, with KEEP as its default. Mode and seed rows show only where the randomizer is available
 * (after an ending, or with Shift held). The rules are in `menu/newCampaignFlow.ts`; this draws them.
 */
export class NewCampaignScene extends Phaser.Scene {
  model!: NewCampaignModel
  flow!: NewCampaignFlow
  private entry!: Entry
  private lastFrameAt = 0
  private lines: Phaser.GameObjects.Text[] = []
  private cards: Array<{ plate: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text }> = []
  private answers!: Record<ReplaceAnswer, { plate: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>
  private notice!: Phaser.GameObjects.Text
  private restoreNote = ''
  /** The cards and the question; one is hidden while the other shows. `view` is the one being built. */
  private cardsView!: Phaser.GameObjects.Container
  private view!: Phaser.GameObjects.Container
  private questionView!: Phaser.GameObjects.Container

  constructor() {
    super('NewCampaign')
  }

  get confirmArmed(): boolean {
    return this.flow?.armed ?? false
  }

  get row(): number {
    return this.flow?.row ?? ROW.difficulty
  }

  create(entry: Entry): void {
    this.entry = entry
    this.lastFrameAt = performance.now()
    // Registered before Stage Select and Game, so without this it opens unseen underneath them, still taking taps.
    this.scene.bringToTop()
    const urlSeed = new URLSearchParams(window.location.search).get('seed')
    this.model = new NewCampaignModel(entry.randomizerAvailable, urlSeed)
    const slot = Profiles.pending()?.slot ?? Profiles.activeSlot()
    this.flow = new NewCampaignFlow(this.model, Profiles.slotStarted(slot), () => this.begin())

    const { width, height } = GAME_SIZE
    this.add.rectangle(width / 2, height / 2, width, height, MENU_COLORS.ink, 1)
    addMenuBackdrop(this)
    addMenuPanel(this, width / 2, height / 2, 432, 236)
    this.buildCards()
    this.buildQuestion(Profiles.cards()[slot - 1])
    this.restoreNote = restoreNote(Profiles.afterReplacing(slot))

    const actions = InputActions.forScene(this)
    const moved = (change: () => void) => () => {
      if (this.flow.deaf) return
      change()
      AudioService.playSfx('ui_move')
      this.render()
    }
    actions.onPressed('moveLeft', moved(() => this.flow.change(-1)))
    actions.onPressed('moveRight', moved(() => this.flow.change(1)))
    actions.onPressed('aimUp', moved(() => this.flow.move(-1)))
    actions.onPressed('aimDown', moved(() => this.flow.move(1)))
    actions.onPressed('confirm', () => {
      this.flow.confirm()
      this.render()
    })
    actions.onPressed('cancel', () => {
      if (this.flow.cancel()) this.close()
      else this.render()
    })
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      AudioService.unlock()
      if (!this.flow.tap(pointer.worldX, pointer.worldY)) return
      AudioService.playSfx('ui_move')
      this.render()
    })
    this.render()
  }

  /** The press that opened this screen, or the question, must be let go and stay up a moment before another counts. */
  update(): void {
    // Real time: the loop's own delta is smoothed, and on a slow device it runs several times slower than a hand does.
    const now = performance.now()
    const elapsed = now - this.lastFrameAt
    this.lastFrameAt = now
    const pointerUp = !this.input.manager.pointers.some((pointer) => pointer?.isDown)
    this.flow.tick(elapsed, pointerUp && InputActions.forScene(this).confirmReleased())
  }

  private text(x: number, y: number, value: string, scale: 1 | 2, color: string): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(scale), color, align: 'center' }).setOrigin(0.5)
    this.view.add(text)
    return text
  }

  private plate(box: { x: number; y: number; width: number; height: number }): Phaser.GameObjects.Rectangle {
    const plate = this.add.rectangle(box.x + box.width / 2, box.y + box.height / 2, box.width, box.height, MENU_COLORS.panel, 1)
    this.view.add(plate)
    return plate
  }

  private buildCards(): void {
    const middle = GAME_SIZE.width / 2
    this.view = this.cardsView = this.add.container(0, 0)
    styleMenuHeading(this.text(middle, 24, 'CHOOSE A DIFFICULTY', 2, '#f5f8ff'))
    this.text(middle, 44, 'YOU CAN CHANGE IT LATER IN OPTIONS', 1, '#a9c9f2')
    this.cards = CAMPAIGN_DIFFICULTIES.map((difficulty, index) => {
      const box = difficultyCardBox(index)
      const x = box.x + box.width / 2
      const plate = this.plate(box)
      this.view.add(this.add.rectangle(x, box.y + 3, box.width - 4, 3, CARD_ACCENTS[difficulty], 1))
      const name = this.text(x, box.y + 20, difficulty.toUpperCase(), 2, '#f5f8ff')
      difficultyLines(difficulty).forEach((line, lineIndex) => this.text(x, box.y + 48 + lineIndex * 17, line, 1, '#c8dcf8'))
      return { plate, name }
    })
    this.lines = Object.values(ROW).map((row) => this.text(middle, rowY(row, this.model.randomizerAvailable), '', row === ROW.start ? 2 : 1, '#ffffff').setWordWrapWidth(400, true))
    this.text(middle, 226, 'LEFT / RIGHT CHOOSE     ENTER START     ESC BACK', 1, '#8faed8')
  }

  private buildQuestion(card: SlotSummary): void {
    const middle = GAME_SIZE.width / 2
    this.view = this.questionView = this.add.container(0, 0)
    styleMenuHeading(this.text(middle, 30, `REPLACE ${card.pilotName}'S CAMPAIGN?`, 2, '#ffc857'))
    this.text(middle, 58, `WARDENS ${card.wardensCleared}/${card.wardensTotal}     TIME ${card.playTime}     ${(card.difficulty ?? 'normal').toUpperCase()}`, 1, '#f5f8ff')
    this.text(middle, 80, `A NEW CAMPAIGN WOULD TAKE ITS PLACE IN SLOT ${card.slot}`, 1, '#a9c9f2')
    this.notice = this.text(middle, 166, '', 1, '#a9c9f2')
    this.text(middle, 196, 'UP / DOWN CHOOSE     ENTER CONFIRM     ESC KEEP', 1, '#8faed8')
    const answer = (id: ReplaceAnswer, label: string) => {
      const box = ANSWER_BOX[id]
      return { plate: this.plate(box), label: this.text(box.x + box.width / 2, box.y + box.height / 2, label, 1, '#ffffff') }
    }
    this.answers = { keep: answer('keep', `KEEP ${card.pilotName}'S CAMPAIGN`), replace: answer('replace', 'REPLACE IT') }
  }

  private render(): void {
    const { flow } = this
    this.cardsView.setVisible(!flow.asking)
    this.questionView.setVisible(flow.asking)
    const active = flow.activeRows()
    const classic = this.model.mode === 'classic'
    const values = ['', `MODE   < ${classic ? 'CLASSIC' : 'RELAY RANDOMIZER'} >`, classic ? '' : `SEED ${this.model.seed}   REROLL`, 'START CAMPAIGN']
    this.lines.forEach((line, index) => line.setText(values[index]).setVisible(active.includes(index)).setColor(index === flow.row ? '#ffffff' : '#a9c9f2'))
    this.lines[ROW.start].setColor(flow.row === ROW.start || flow.row === ROW.difficulty ? '#ffc857' : '#a9c9f2')
    this.cards.forEach((card, index) => {
      const chosen = CAMPAIGN_DIFFICULTIES[index] === this.model.difficulty
      card.plate.setFillStyle(chosen ? MENU_COLORS.panelBright : 0x081a34, 1)
        .setStrokeStyle(chosen ? 2 : 1, chosen ? (flow.row === ROW.difficulty ? 0xffffff : MENU_COLORS.cyan) : MENU_COLORS.blue, chosen ? 1 : 0.5)
      card.name.setColor(chosen ? '#ffffff' : '#8faed8')
    })
    this.notice
      .setText(flow.refused ? 'THE BROWSER REFUSED TO SAVE, SO NOTHING WAS CHANGED' : this.restoreNote)
      .setColor(flow.refused ? '#ff8f8f' : '#a9c9f2')
    for (const id of ['keep', 'replace'] as const) {
      const chosen = flow.answer === id
      const accent = id === 'keep' ? MENU_COLORS.cyan : CARD_ACCENTS.veteran
      this.answers[id].plate.setFillStyle(chosen ? MENU_COLORS.panelBright : 0x081a34, 1).setStrokeStyle(chosen ? 2 : 1, accent, chosen ? 1 : 0.5)
      this.answers[id].label.setColor(chosen ? '#ffffff' : id === 'keep' ? '#a9c9f2' : '#ff8f8f')
    }
  }

  private begin(): boolean {
    if (!Save.startNewCampaign(this.model.selection())) return false
    Profiles.commitNewCampaign()
    AudioService.playSfx('ui_confirm')
    this.scene.stop(this.entry.source)
    const stage = getCampaignStage(TUTORIAL_STAGE_ID)
    const next = { stageId: stage.id, bossId: stage.bossId, runtimeBossConfigId: stage.runtimeBossConfigId }
    // The tutorial teaches the keys one gate at a time, so no page of them stands in the way here (V11-09).
    if (shouldPlayStory(Save.load().storyFlags, 'prologue', currentStoryPolicy())) this.scene.start('Prologue', { next })
    else this.scene.start('Game', next)
    return true
  }

  private close(): void {
    this.scene.resume(this.entry.source)
    this.entry.onCancel?.()
    this.scene.stop()
  }
}
