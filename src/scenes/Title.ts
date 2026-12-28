import Phaser from 'phaser'
import AudioService from '../audio'
import { AUTOMATION } from '../config/automation'
import { GAME_SIZE } from '../config/renderPolicy'
import { countClearedRobotMasters, getCampaignStage, TUTORIAL_STAGE_ID } from '../content/campaign'
import { IDENTITY } from '../content/identity'
import InputActions from '../input/InputActions'
import { TouchOverlay } from '../input/touch/TouchOverlay'
import bindMenuConfirmCancel from '../input/menuInputBinder'
import { DEFAULT_PILOT_NAME } from '../progression/profiles'
import { Profiles, Save } from '../systems/Save'
import { Settings } from '../systems/Settings'
import { LOGO_PATH, LOGO_TEXTURE_KEY } from '../ui/loading/LoadingScreen'
import { menuRowAt } from '../ui/menu/menuTap'
import { PIXEL_FONT, pixelFontSize, styleMenuHeading } from '../ui/menu/menuTheme'
import { showSaveNotice } from '../ui/menu/saveNotice'
import { cursorAlpha, TITLE_KEYART } from '../ui/title/titleAttract'
import { TitleBackdrop, type TitleBackdropState } from '../ui/title/TitleBackdrop'
import { ABANDON_QUESTION, titleCancel, titleRows, type TitleMode, type TitleRow, type TitleRowId } from '../ui/title/titleMenu'
import { stageVisits } from './game/stageVisits'
import { selectMenuIndex } from './menu/systemMenuSelector'
import { openNewCampaign, profileScreensEnabled } from './NewCampaignScene'
import { fadeToScene, isLeaving } from './sceneFades'

/** Automation's `?startScene=StageSelect` skips the Title before it draws anything. */
function redirectsToStageSelect(): boolean {
  if (!AUTOMATION.enabled || typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('startScene') === 'StageSelect'
}

export type TitleSnapshot = {
  logo: boolean
  mode: TitleMode
  index: number
  rows: Array<TitleRow & { bounds: { x: number; y: number; width: number; height: number } }>
  cursorAlpha: number
  attract: TitleBackdropState | null
}

/** The list, in game pixels: left of the key art's hero, under the logo. */
const LIST = { x: 34, top: 112, pitch: 22, width: 214, plateX: 14 }
/** Under the touch overlay the d-pad covers that corner, so the list moves to the clear middle, its detail above it. */
const TOUCH_LIST = { ...LIST, x: 208, width: 150, plateX: 188 }

/**
 * The Title (part 12i, EVAL-P8-003; V11-08): the drawn logo and key art, and one list the keyboard, a pad, the mouse
 * and a finger all drive: CONTINUE (with wardens freed and play time), NEW GAME, OPTIONS, CONTROLS. Left alone, the
 * attract cycle passes three districts behind it (`src/ui/title/`); any press brings the key art back.
 * Loading: the key art loads here and the districts one beat ahead; the backdrop drops them all at shutdown.
 */
export class Title extends Phaser.Scene {
  private backdrop?: TitleBackdrop
  private elapsedMs = 0
  private mode: TitleMode = 'menu'
  private index = 0
  private place = LIST
  private rows: TitleRow[] = []
  private list?: Phaser.GameObjects.Container
  private labels: Phaser.GameObjects.Text[] = []
  private cursor?: Phaser.GameObjects.Triangle

  constructor() {
    super('Title')
  }

  preload(): void {
    if (redirectsToStageSelect()) return
    if (!this.textures.exists(LOGO_TEXTURE_KEY)) this.load.image(LOGO_TEXTURE_KEY, LOGO_PATH)
    if (!this.textures.exists(TITLE_KEYART.key)) this.load.image(TITLE_KEYART.key, TITLE_KEYART.path)
  }

  create(): void {
    const { width, height } = GAME_SIZE
    if (redirectsToStageSelect()) {
      this.scene.start('StageSelect')
      return
    }
    AudioService.playMusic(this, 'title')
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => AudioService.onSceneShutdown(this))
    stageVisits.reset()
    this.elapsedMs = 0
    this.cameras.main.setBackgroundColor('#030711')
    this.backdrop = new TitleBackdrop(this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.backdrop?.destroy()
      this.backdrop = undefined
    })

    // The logo replaces the text title; smoke reads it by name, and its label is the title for anything that needs text.
    if (this.textures.exists(LOGO_TEXTURE_KEY)) {
      this.add.image(width / 2, 42, LOGO_TEXTURE_KEY).setName('identity-title').setData('label', IDENTITY.GAME_TITLE)
    } else {
      styleMenuHeading(this.add.text(width / 2, 42, IDENTITY.GAME_TITLE, {
        fontFamily: PIXEL_FONT, fontSize: pixelFontSize(4), color: '#f5f8ff', stroke: '#06132a', strokeThickness: 3
      }).setOrigin(0.5).setName('identity-title'))
    }
    this.add.text(width / 2, height - 12, IDENTITY.GAME_SUBTITLE, {
      fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#a9c9f2', letterSpacing: 0.5
    }).setOrigin(0.5).setName('identity-subtitle')

    this.cursor = this.add.triangle(0, 0, 0, 0, 7, 5, 0, 10, 0xf2a93b, 1).setOrigin(0, 0.5)
    this.openMenu('menu')
    this.events.on(Phaser.Scenes.Events.RESUME, this.refresh, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, this.refresh, this))
    showSaveNotice(this)
    this.bindInput()
  }

  update(_time: number, delta: number): void {
    this.elapsedMs += delta
    this.backdrop?.update(delta)
    if (this.place !== this.wantedPlace()) this.refresh()
    this.cursor?.setAlpha(cursorAlpha(this.elapsedMs, Settings.get().reducedFlashing))
  }

  /** Automation and captures: the list with its hit boxes, the cursor, and the attract beat. `seekAttract` jumps the cycle. */
  getDebugState(): TitleSnapshot {
    return {
      logo: this.textures.exists(LOGO_TEXTURE_KEY),
      mode: this.mode,
      index: this.index,
      rows: this.rows.map((row, index) => ({ ...row, bounds: this.plate(index) })),
      cursorAlpha: this.cursor?.alpha ?? 0,
      attract: this.backdrop?.getDebugState() ?? null
    }
  }

  seekAttract(elapsedMs: number): void {
    this.backdrop?.seek(elapsedMs)
  }

  private bindInput(): void {
    const actions = InputActions.forScene(this)
    actions.onPressed('aimUp', () => this.move(-1))
    actions.onPressed('aimDown', () => this.move(1))
    bindMenuConfirmCancel(this, { onConfirm: () => this.activate(), onCancel: () => this.cancel() })
    // A pad's Start is what a hand reaches for on a title screen; the keyboard's pause key is Esc, so this is pad only.
    actions.onPadPressed((input) => { if (input === 'Start') this.activate() })
    // Kept as quiet shortcuts; the list is how the screen reads.
    actions.onPressed('newCampaign', () => this.run('new_game'))
    actions.onPressed('controls', () => this.run('controls'))
    actions.onPressed('options', () => this.run('options'))
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const hit = this.rowAt(pointer)
      if (hit >= 0 && hit !== this.index) this.select(hit)
    })
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      AudioService.unlock()
      this.backdrop?.seek(0)
      const hit = this.rowAt(pointer)
      if (hit < 0) return
      this.select(hit)
      AudioService.playSfx('ui_confirm')
      this.activate()
    })
  }

  private wantedPlace(): typeof LIST {
    return TouchOverlay.isShown() ? TOUCH_LIST : LIST
  }

  private plate(index: number): { x: number; y: number; width: number; height: number } {
    return { x: this.place.plateX, y: LIST.top + index * LIST.pitch - LIST.pitch / 2, width: this.place.width, height: LIST.pitch }
  }

  private rowAt(pointer: Phaser.Input.Pointer): number {
    return menuRowAt(this.rows.map((_, index) => this.plate(index)), pointer.worldX, pointer.worldY)
  }

  private openMenu(mode: TitleMode): void {
    this.mode = mode
    this.index = 0
    this.refresh()
  }

  /** Redraws the rows from the save; also on the way back from Options, which may have changed them. */
  private refresh(): void {
    this.place = this.wantedPlace()
    const { x } = this.place
    const save = Save.load()
    this.rows = titleRows(this.mode, {
      started: Boolean(Profiles.active()?.campaignStarted),
      wardensCleared: countClearedRobotMasters(save),
      wardenTerm: IDENTITY.WARDEN_TERM_PLURAL,
      playTimeMs: save.stats?.playTimeMs ?? 0
    })
    this.list?.destroy(true)
    const list = this.add.container(0, 0)
    this.list = list
    const text = (x: number, y: number, value: string, scale: 1 | 2, color: string) => {
      const label = this.add.text(x, y, value, { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(scale), color, stroke: '#030711', strokeThickness: 2 * scale }).setOrigin(0, 0.5)
      list.add(label)
      return label
    }
    if (this.mode === 'abandon') text(x, LIST.top - LIST.pitch, ABANDON_QUESTION, 1, '#ffc857').setName('title-question')
    this.labels = this.rows.map((row, index) => {
      const y = LIST.top + index * LIST.pitch
      const label = text(x, y, row.label, 2, '#a9c9f2').setName(index === 0 ? 'title-primary' : `title-${row.id}`)
      if (row.detail) {
        const beside = this.place === LIST
        text(beside ? Math.ceil(label.x + label.width) + 8 : x, beside ? y + 2 : y - 16, row.detail, 1, '#7de8ff').setName('title-detail')
      }
      return label
    })
    this.select(Math.min(this.index, this.rows.length - 1))
  }

  private select(index: number): void {
    this.index = index
    this.elapsedMs = 0
    this.labels.forEach((label, at) => label.setColor(at === index ? '#ffffff' : '#a9c9f2'))
    this.cursor?.setPosition(this.place.x - 14, LIST.top + index * LIST.pitch)
  }

  private move(delta: number): void {
    AudioService.playSfx('ui_move')
    this.backdrop?.seek(0)
    this.select(selectMenuIndex(this.index, delta, this.rows.length))
  }

  private cancel(): void {
    this.backdrop?.seek(0)
    const next = titleCancel(this.mode, Save.hasActiveRun())
    if (next !== this.mode) this.openMenu(next)
  }

  private activate(): void {
    const row = this.rows[this.index]
    if (row) this.run(row.id)
  }

  private run(id: TitleRowId): void {
    if (isLeaving(this)) return
    AudioService.unlock()
    switch (id) {
      case 'continue':
        resumeActiveSlot(this)
        return
      case 'new_game':
        this.startNewGame()
        return
      case 'options':
        this.openChild('Options')
        return
      case 'controls':
        this.openChild('Controls')
        return
      case 'abandon_run':
        Save.clearActiveRun()
        this.openMenu('menu')
        return
      case 'keep_run':
        this.openMenu('menu')
    }
  }

  private openChild(key: 'Options' | 'Controls'): void {
    this.scene.launch(key, { returnSceneKey: 'Title' })
    this.scene.pause()
  }

  /**
   * NEW GAME. Until a slot holds a campaign there is nothing to choose between, so the first one goes to slot 1 under
   * the default name and straight on to the difficulty; after that the slot picker opens first (`?profiles=on` under
   * automation, which otherwise skips it).
   */
  private startNewGame(): void {
    if (!profileScreensEnabled()) {
      openNewCampaign(this)
      return
    }
    if (Profiles.anyStarted()) {
      fadeToScene(this, 'Profiles')
      return
    }
    Profiles.beginNew(1, DEFAULT_PILOT_NAME)
    openNewCampaign(this, () => Profiles.cancelPending())
  }
}

/** CONTINUE for the active slot: the saved mission, else the tutorial, else Stage Select. */
export function resumeActiveSlot(scene: Phaser.Scene): void {
  Profiles.touch()
  const run = Save.hasActiveRun() ? Save.loadActiveRun() : null
  if (run) {
    fadeToScene(scene, 'Game', { stageId: run.stageId, bossId: run.bossId, loadFromSave: true })
    return
  }
  if (!Save.load().tutorialCleared) {
    const stage = getCampaignStage(TUTORIAL_STAGE_ID)
    fadeToScene(scene, 'Game', { stageId: stage.id, bossId: stage.bossId, runtimeBossConfigId: stage.runtimeBossConfigId })
    return
  }
  fadeToScene(scene, 'StageSelect')
}

export default Title
