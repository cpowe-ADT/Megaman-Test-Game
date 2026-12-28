import Phaser from 'phaser'
import AudioService from '../audio'
import { AUTOMATION } from '../config/automation'
import { GAME_SIZE } from '../config/renderPolicy'
import { getCampaignStage, TUTORIAL_STAGE_ID } from '../content/campaign'
import InputActions from '../input/InputActions'
import { shouldPlayStory } from '../narrative/storyFlags'
import type { Difficulty } from '../progression/types'
import { Profiles, Save } from '../systems/Save'
import { menuRowAt } from '../ui/menu/menuTap'
import { addMenuBackdrop, addMenuPanel, MENU_COLORS, PIXEL_FONT, pixelFontSize, styleMenuHeading } from '../ui/menu/menuTheme'
import { currentStoryPolicy } from './game/StoryDirector'
import { CAMPAIGN_DIFFICULTIES, difficultyLines, NewCampaignModel } from './menu/newCampaignModel'

type Entry = { source: string; randomizerAvailable: boolean; onCancel?: () => void }
type Box = { x: number; y: number; width: number; height: number }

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

const ROW = { difficulty: 0, mode: 1, seed: 2, start: 3 } as const
const CARD = { width: 132, height: 100, top: 60, pitch: 140 }
const CARD_ACCENTS: Readonly<Record<Difficulty, number>> = { assist: 0x5de1ff, normal: 0xf2a93b, veteran: 0xe23a3a }

/**
 * NEW CAMPAIGN (V11-09): three difficulty cards side by side, each saying what it changes. Left and right choose,
 * confirm starts from anywhere; a tap chooses a card and a second tap on it starts. Mode and seed rows show only
 * where the randomizer is available (after an ending, or with Shift held).
 */
export class NewCampaignScene extends Phaser.Scene {
  model!: NewCampaignModel
  confirmArmed = false
  private entry!: Entry
  private row = 0
  private committed = false
  private lines: Phaser.GameObjects.Text[] = []
  private cards: Array<{ plate: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text }> = []

  constructor() {
    super('NewCampaign')
  }

  create(entry: Entry): void {
    this.entry = entry
    this.row = ROW.difficulty
    this.committed = false
    this.confirmArmed = false
    const urlSeed = new URLSearchParams(window.location.search).get('seed')
    this.model = new NewCampaignModel(entry.randomizerAvailable, urlSeed)

    const { width, height } = GAME_SIZE
    this.add.rectangle(width / 2, height / 2, width, height, MENU_COLORS.ink, 1)
    addMenuBackdrop(this)
    addMenuPanel(this, width / 2, height / 2, 432, 236)
    styleMenuHeading(this.text(width / 2, 24, 'CHOOSE A DIFFICULTY', 2, '#f5f8ff'))
    const pending = Profiles.pending()
    const card = Profiles.cards()[(pending?.slot ?? Profiles.activeSlot()) - 1]
    const replaces = pending ? Profiles.slotStarted(pending.slot) : Boolean(Profiles.active()?.campaignStarted)
    this.text(width / 2, 44, replaces ? `STARTING REPLACES ${card?.pilotName ?? 'THIS PILOT'}'S CAMPAIGN AND SAVED MISSION` : 'YOU CAN CHANGE IT LATER IN OPTIONS', 1, replaces ? '#ffc857' : '#a9c9f2')

    this.cards = CAMPAIGN_DIFFICULTIES.map((difficulty, index) => this.buildCard(difficulty, this.cardBox(index)))
    this.lines = [156, 169, 182, entry.randomizerAvailable ? 200 : 190].map((y, index) => this.text(width / 2, y, '', index === ROW.start ? 2 : 1, '#ffffff').setWordWrapWidth(400, true))
    this.text(width / 2, 226, 'LEFT / RIGHT CHOOSE     ENTER START     ESC BACK', 1, '#8faed8')

    const actions = InputActions.forScene(this)
    actions.onPressed('moveLeft', () => this.change(-1))
    actions.onPressed('moveRight', () => this.change(1))
    actions.onPressed('aimUp', () => this.move(-1))
    actions.onPressed('aimDown', () => this.move(1))
    actions.onPressed('confirm', () => { if (this.confirmArmed) this.start() })
    actions.onPressed('cancel', () => this.cancel())
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onTap(pointer.worldX, pointer.worldY))
    this.render()
  }

  /** The press that opened this screen must be let go before a confirm counts. */
  update(): void {
    if (InputActions.forScene(this).confirmReleased()) this.confirmArmed = true
  }

  private text(x: number, y: number, value: string, scale: 1 | 2, color: string): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(scale), color, align: 'center' }).setOrigin(0.5)
  }

  private cardBox(index: number): Box {
    return { x: GAME_SIZE.width / 2 + (index - 1) * CARD.pitch - CARD.width / 2, y: CARD.top, width: CARD.width, height: CARD.height }
  }

  private buildCard(difficulty: Difficulty, box: Box): { plate: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text } {
    const x = box.x + box.width / 2
    const plate = this.add.rectangle(x, box.y + box.height / 2, box.width, box.height, MENU_COLORS.panel, 1)
    this.add.rectangle(x, box.y + 3, box.width - 4, 3, CARD_ACCENTS[difficulty], 1)
    const name = this.text(x, box.y + 20, difficulty.toUpperCase(), 2, '#f5f8ff')
    difficultyLines(difficulty).forEach((line, index) => this.text(x, box.y + 48 + index * 17, line, 1, '#c8dcf8'))
    return { plate, name }
  }

  private activeRows(): number[] {
    if (!this.model.randomizerAvailable) return [ROW.difficulty, ROW.start]
    return this.model.mode === 'classic' ? [ROW.difficulty, ROW.mode, ROW.start] : [ROW.difficulty, ROW.mode, ROW.seed, ROW.start]
  }

  private move(delta: number): void {
    const rows = this.activeRows()
    this.row = rows[(rows.indexOf(this.row) + delta + rows.length) % rows.length]
    AudioService.playSfx('ui_move')
    this.render()
  }

  private change(delta: number): void {
    if (this.row === ROW.mode) this.model.toggleMode()
    else if (this.row === ROW.seed) this.model.reroll()
    else this.model.cycleDifficulty(delta) // the cards, and START, which has nothing of its own to change
    AudioService.playSfx('ui_move')
    this.render()
  }

  private onTap(x: number, y: number): void {
    if (this.committed) return
    AudioService.unlock()
    const card = menuRowAt(CAMPAIGN_DIFFICULTIES.map((_, index) => this.cardBox(index)), x, y)
    if (card >= 0) {
      if (CAMPAIGN_DIFFICULTIES[card] === this.model.difficulty) {
        this.start()
        return
      }
      this.model.difficulty = CAMPAIGN_DIFFICULTIES[card]
      this.row = ROW.difficulty
      AudioService.playSfx('ui_move')
      this.render()
      return
    }
    const rows = this.activeRows().filter((row) => row !== ROW.difficulty)
    const hit = rows[menuRowAt(rows.map((row) => ({ x: 60, y: this.lines[row].y - 7, width: GAME_SIZE.width - 120, height: row === ROW.start ? 20 : 14 })), x, y)]
    if (hit === undefined) return
    this.row = hit
    if (hit === ROW.start) this.start()
    else this.change(1)
  }

  private render(): void {
    const active = this.activeRows()
    if (!active.includes(this.row)) this.row = ROW.start
    const classic = this.model.mode === 'classic'
    const values = ['', `MODE   < ${classic ? 'CLASSIC' : 'RELAY RANDOMIZER'} >`, classic ? '' : `SEED ${this.model.seed}   REROLL`, 'START CAMPAIGN']
    this.lines.forEach((line, index) => line.setText(values[index]).setVisible(active.includes(index)).setColor(index === this.row ? '#ffffff' : '#a9c9f2'))
    this.lines[ROW.start].setColor(this.row === ROW.start || this.row === ROW.difficulty ? '#ffc857' : '#a9c9f2')
    this.cards.forEach((card, index) => {
      const chosen = CAMPAIGN_DIFFICULTIES[index] === this.model.difficulty
      card.plate.setFillStyle(chosen ? MENU_COLORS.panelBright : 0x081a34, 1)
        .setStrokeStyle(chosen ? 2 : 1, chosen ? (this.row === ROW.difficulty ? 0xffffff : MENU_COLORS.cyan) : MENU_COLORS.blue, chosen ? 1 : 0.5)
      card.name.setColor(chosen ? '#ffffff' : '#8faed8')
    })
  }

  private start(): void {
    if (this.committed) return
    this.committed = true
    Profiles.commitNewCampaign()
    Save.startNewCampaign(this.model.selection())
    AudioService.playSfx('ui_confirm')
    this.scene.stop(this.entry.source)
    const stage = getCampaignStage(TUTORIAL_STAGE_ID)
    const next = { stageId: stage.id, bossId: stage.bossId, runtimeBossConfigId: stage.runtimeBossConfigId }
    // The tutorial teaches the keys one gate at a time, so no page of them stands in the way here (V11-09).
    if (shouldPlayStory(Save.load().storyFlags, 'prologue', currentStoryPolicy())) this.scene.start('Prologue', { next })
    else this.scene.start('Game', next)
  }

  private cancel(): void {
    if (this.committed) return
    this.scene.resume(this.entry.source)
    this.entry.onCancel?.()
    this.scene.stop()
  }
}
