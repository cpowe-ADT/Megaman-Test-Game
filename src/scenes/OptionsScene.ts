import Phaser from 'phaser'
import AudioService from '../audio'
import InputActions from '../input/InputActions'
import bindMenuConfirmCancel from '../input/menuInputBinder'
import { Profiles, Save } from '../systems/Save'
import { Settings, VOLUME_STEPS } from '../systems/Settings'
import { addMenuBackdrop, addMenuPanel, MENU_COLORS, styleMenuHeading, PIXEL_FONT, pixelFontSize } from '../ui/menu/menuTheme'
import { applyDisplayOptionChange, DISPLAY_OPTION_HINTS, displayOptionsRows, isDisplayOptionId, withDisplayRows, type DisplayOptionsRow, type FullscreenState } from '../ui/menu/displayOptions'
import { advanceDeleteConfirmation, applyOptionsChange, deleteHint, DELETE_HOLD_MS, DELETE_WORD, deleteHold, optionsRows, VOLUME_PIP, volumeFromPip, type OptionsRow } from './menu/optionsModel'
import { selectMenuIndex } from './menu/systemMenuSelector'
import { GAME_SIZE } from '../config/renderPolicy'
import { cycleTouchControls, TOUCH_CONTROLS_HINT, touchOptionsRow, withTouchRow, type TouchOptionsRow } from '../ui/menu/touchOptions'
import { menuRowAt, menuTapIntent } from '../ui/menu/menuTap'
import { showSaveNotice } from '../ui/menu/saveNotice'

type OptionsSceneData = { returnSceneKey?: string }
type AnyOptionsRow = OptionsRow | DisplayOptionsRow | TouchOptionsRow

const isVolumeRow = (id: string): id is 'musicVolume' | 'sfxVolume' => id === 'musicVolume' || id === 'sfxVolume'

const FULLSCREEN_EVENTS = [
  Phaser.Scale.Events.ENTER_FULLSCREEN, Phaser.Scale.Events.LEAVE_FULLSCREEN,
  Phaser.Scale.Events.FULLSCREEN_FAILED, Phaser.Scale.Events.FULLSCREEN_UNSUPPORTED
]

/** Device settings, difficulty, controls, and the typed delete. Reachable from Title, the route console and the pause menu. */
export class OptionsScene extends Phaser.Scene {
  private returnSceneKey = 'Title'
  private rows: AnyOptionsRow[] = []
  private labels: Phaser.GameObjects.Text[] = []
  private values: Phaser.GameObjects.Text[] = []
  private backplates: Phaser.GameObjects.Rectangle[] = []
  private cursor?: Phaser.GameObjects.Rectangle
  private hint!: Phaser.GameObjects.Text
  private index = 0
  private typed = ''
  private deleting = false
  private hold = { armed: false, ms: 0 }
  private pips = new Map<number, Phaser.GameObjects.Rectangle[]>()
  private fullscreenFailed = false
  private keyHandler?: (event: KeyboardEvent) => void

  constructor() {
    super('Options')
  }

  create(data?: OptionsSceneData): void {
    this.returnSceneKey = data?.returnSceneKey || 'Title'
    // Scene instances are reused: without this, every visit indexed the first visit's destroyed rows.
    this.labels = []
    this.values = []
    this.backplates = []
    this.pips = new Map()
    this.index = 0
    this.typed = ''
    this.deleting = false
    this.fullscreenFailed = false
    const { width, height } = GAME_SIZE
    const panelWidth = 330
    const panelHeight = 238
    const panelX = Math.round(width / 2)
    const panelY = Math.round(height / 2)
    this.add.rectangle(panelX, panelY, width, height, 0x000000, 0.6)
    addMenuBackdrop(this, 0.34)
    addMenuPanel(this, panelX, panelY, panelWidth, panelHeight)
    this.add.text(panelX, panelY - panelHeight / 2 + 8, 'DEVICE AND CAMPAIGN', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#5de1ff', letterSpacing: 2 }).setOrigin(0.5, 0)
    styleMenuHeading(this.add.text(panelX, panelY - panelHeight / 2 + 17, 'OPTIONS', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(2), color: '#f5f8ff' }).setOrigin(0.5, 0))
    this.rows = this.currentRows()
    const rowStartY = panelY - panelHeight / 2 + 47
    // Twelve rows share the space eight had: 15px apart with 13px plates.
    const rowSpacing = Math.min(17, Math.floor((panelHeight - 47 - 24) / Math.max(1, this.rows.length - 1)))
    this.cursor = this.add.rectangle(panelX - panelWidth / 2 + 12, rowStartY, 3, rowSpacing - 2, MENU_COLORS.cyan, 1)
    this.rows.forEach((row, idx) => {
      const y = rowStartY + idx * rowSpacing
      this.backplates.push(this.add.rectangle(panelX, y, panelWidth - 20, rowSpacing - 2, MENU_COLORS.panelBright, 0.2))
      this.labels.push(this.add.text(panelX - panelWidth / 2 + 22, y, row.label.toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#f5f8ff' }).setOrigin(0, 0.5))
      this.values.push(this.add.text(panelX + panelWidth / 2 - 22, y, row.value, { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#7de8ff' }).setOrigin(1, 0.5))
      if (!isVolumeRow(row.id)) return
      const left = panelX + panelWidth / 2 - 54 - VOLUME_STEPS * VOLUME_PIP.pitch
      this.pips.set(idx, Array.from({ length: VOLUME_STEPS }, (_, pip) =>
        this.add.rectangle(left + pip * VOLUME_PIP.pitch, y, VOLUME_PIP.width, VOLUME_PIP.height, MENU_COLORS.cyan, 1).setOrigin(0, 0.5)))
    })
    this.hint = this.add.text(panelX, panelY + panelHeight / 2 - 10, '', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#8faed8' }).setOrigin(0.5)
    this.renderRows()

    const actions = InputActions.forScene(this)
    actions.onPressed('aimUp', () => this.move(-1))
    actions.onPressed('aimDown', () => this.move(1))
    actions.onPressed('moveLeft', () => this.change(-1))
    actions.onPressed('moveRight', () => this.change(1))
    bindMenuConfirmCancel(this, { onConfirm: () => this.activate(), onCancel: () => { if (this.deleting) this.cancelDelete(); else this.close() } })
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onTap(pointer.worldX, pointer.worldY))
    this.keyHandler = (event: KeyboardEvent) => this.onTypedKey(event)
    window.addEventListener('keydown', this.keyHandler)
    // Entering or leaving clears a refusal; a refusal (no user gesture, or no Fullscreen API) shows in the hint.
    const onFullscreen = (name: string) => () => {
      this.fullscreenFailed = name === Phaser.Scale.Events.FULLSCREEN_FAILED || name === Phaser.Scale.Events.FULLSCREEN_UNSUPPORTED
      this.renderRows()
    }
    const handlers = FULLSCREEN_EVENTS.map((name) => [name, onFullscreen(name)] as const)
    handlers.forEach(([name, handler]) => this.scale.on(name, handler))
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler)
      handlers.forEach(([name, handler]) => this.scale.off(name, handler))
    })
  }

  getDebugState(): { index: number; rows: AnyOptionsRow[]; typed: string; deleting: boolean; rowObjects: number; shownValues: Array<string | null>; fullscreenFailed: boolean } {
    return {
      index: this.index,
      rows: this.rows,
      typed: this.typed,
      deleting: this.deleting,
      rowObjects: this.labels.length,
      shownValues: this.values.map((value) => (value.active ? value.text : null)),
      fullscreenFailed: this.fullscreenFailed
    }
  }

  /** Only the delete question runs here: a held confirm or a finger on its row fills the wait, then erases. */
  update(_time: number, delta: number): void {
    if (!this.deleting) return
    const pointer = this.input.activePointer
    const held = InputActions.forScene(this).isHeld('confirm') || (pointer.isDown && this.rows[this.rowAt(pointer.worldX, pointer.worldY)]?.id === 'delete')
    const before = this.hold.ms
    const next = deleteHold(this.hold, held, delta)
    this.hold = next
    if (next.done) this.erase()
    else if (next.ms !== before) this.renderRows()
  }

  private rowAt(x: number, y: number): number {
    return menuRowAt(this.backplates.map((plate) => plate.getBounds()), x, y)
  }

  private fullscreenState(): FullscreenState {
    if (!this.scale.fullscreen.available) return 'unavailable'
    return this.scale.isFullscreen ? 'on' : 'off'
  }

  private currentRows(): AnyOptionsRow[] {
    const settings = Settings.get()
    const display = displayOptionsRows({ fullscreen: this.fullscreenState(), pixelScaling: settings.pixelScaling, reducedFlashing: settings.reducedFlashing })
    return withTouchRow(withDisplayRows(optionsRows({ settings, difficulty: Save.load().difficulty }), display), touchOptionsRow(settings.touchControls))
  }

  private renderRows(): void {
    this.rows = this.currentRows()
    this.rows.forEach((row, idx) => {
      this.values[idx]?.setText(row.id !== 'delete' || !this.deleting ? row.value
        : this.hold.ms > 0 ? `ERASING IN ${Math.ceil((DELETE_HOLD_MS - this.hold.ms) / 1000)}` : `TYPE ${DELETE_WORD}: ${this.typed}_`)
      const lit = isVolumeRow(row.id) ? Settings.get()[row.id] : 0
      this.pips.get(idx)?.forEach((pip, at) => pip.setFillStyle(at < lit ? MENU_COLORS.cyan : MENU_COLORS.blue, at < lit ? 1 : 0.45))
    })
    this.backplates.forEach((plate, idx) => {
      const selected = idx === this.index
      plate.setFillStyle(selected ? MENU_COLORS.panelBright : MENU_COLORS.panel, selected ? 0.95 : 0.24)
      if (this.rows[idx]?.id === 'delete') this.labels[idx]?.setColor(selected ? '#ff8f8f' : '#f05a5a')
      else this.labels[idx]?.setColor(selected ? '#ffffff' : '#c8dcf8')
    })
    const row = this.labels[this.index]
    if (row && this.cursor) this.cursor.setPosition(row.x - 10, row.y)
    const selected = this.rows[this.index]
    this.hint.setText(
      this.deleting ? deleteHint(Profiles.previous(Profiles.activeSlot())?.pilotName ?? null)
        : selected?.id === 'fullscreen' && this.fullscreenFailed ? 'THE BROWSER REFUSED FULLSCREEN: TRY AGAIN WITH A KEY OR CLICK'
          : selected && isDisplayOptionId(selected.id) ? DISPLAY_OPTION_HINTS[selected.id]
            : selected?.id === 'touchControls' ? TOUCH_CONTROLS_HINT
            : selected?.id === 'difficulty' ? 'BOSS HEALTH APPLIES ON THE NEXT STAGE ENTRY   LEFT / RIGHT CHANGE'
              : selected?.kind === 'cycle' ? 'LEFT / RIGHT CHANGE     ESC BACK' : 'ENTER CONFIRM     ESC BACK'
    )
  }

  private move(delta: number): void {
    if (this.deleting) return
    AudioService.playSfx('ui_move')
    this.index = selectMenuIndex(this.index, delta, this.rows.length)
    this.renderRows()
  }

  private change(delta: number): void {
    if (this.deleting) return
    const row = this.rows[this.index]
    if (!row || row.kind !== 'cycle') return
    if (row.id === 'touchControls') {
      Settings.update({ touchControls: cycleTouchControls(Settings.get().touchControls, delta) })
    } else if (isDisplayOptionId(row.id)) {
      this.changeDisplay(row.id)
    } else {
      const patch = applyOptionsChange({ settings: Settings.get(), difficulty: Save.load().difficulty }, row.id, delta)
      if (patch.settings) Settings.update(patch.settings)
      if (patch.difficulty) {
        const state = Save.load()
        state.difficulty = patch.difficulty
        Save.save(state)
      }
    }
    AudioService.playSfx('ui_move')
    this.renderRows()
  }

  private changeDisplay(id: DisplayOptionsRow['id']): void {
    const settings = Settings.get()
    const change = applyDisplayOptionChange({ fullscreen: this.fullscreenState(), pixelScaling: settings.pixelScaling, reducedFlashing: settings.reducedFlashing }, id)
    if (change.settings) Settings.update(change.settings)
    // main.ts re-measures the render scale on every window resize; the pixel-scaling source reads the new setting.
    if (change.settings?.pixelScaling) window.dispatchEvent(new Event('resize'))
    if (change.fullscreen === true) this.scale.startFullscreen()
    if (change.fullscreen === false) this.scale.stopFullscreen()
  }

  private activate(): void {
    if (this.deleting) return
    const row = this.rows[this.index]
    if (!row) return
    if (row.id === 'controls') {
      this.scene.launch('Controls', { returnSceneKey: 'Options' })
      this.scene.pause()
      return
    }
    if (row.id === 'delete') {
      this.deleting = true
      this.typed = ''
      this.hold = { armed: false, ms: 0 }
      this.renderRows()
      return
    }
    // Confirm on a setting steps it; only BACK (and cancel) leaves the screen.
    if (row.kind === 'cycle') this.change(1)
    else this.close()
  }

  /** A tap selects its row; a cycle row steps with its outer thirds and its middle, action rows activate (part 12i). */
  private onTap(x: number, y: number): void {
    const hit = this.rowAt(x, y)
    const row = this.rows[hit]
    if (this.deleting) {
      if (row?.id !== 'delete') this.cancelDelete()
      return
    }
    const plate = this.backplates[hit]
    if (!row || !plate) return
    AudioService.unlock()
    this.index = hit
    const pip = isVolumeRow(row.id) ? volumeFromPip(x - (this.pips.get(hit)?.[0]?.x ?? 0)) : null
    if (pip !== null && isVolumeRow(row.id)) {
      Settings.update({ [row.id]: pip })
      AudioService.playSfx('ui_move')
      this.renderRows()
      return
    }
    const intent = menuTapIntent(x - plate.getBounds().x, plate.width, row.kind)
    if (intent === 'previous') this.change(-1)
    else if (intent === 'next' || row.kind === 'cycle') this.change(1)
    else {
      this.renderRows()
      this.activate()
    }
  }

  private onTypedKey(event: KeyboardEvent): void {
    if (!this.deleting) return
    if (event.key.length !== 1) return
    // A letter of the word may also be bound to an action: it is a letter here, so its latched press is dropped.
    InputActions.forScene(this).reset()
    this.typed = advanceDeleteConfirmation(this.typed, event.key)
    if (this.typed === DELETE_WORD) {
      this.erase()
      return
    }
    this.renderRows()
  }

  /** Cancel takes the question back and stays on the screen. */
  private cancelDelete(): void {
    this.deleting = false
    this.typed = ''
    this.hold = { armed: false, ms: 0 }
    this.renderRows()
  }

  private erase(): void {
    this.deleting = false
    this.typed = ''
    if (!Save.deleteAll()) {
      // The browser kept the file: say so here, and leave the settings and the pilot as they were.
      showSaveNotice(this)
      this.renderRows()
      return
    }
    Settings.update({ musicVolume: 8, sfxVolume: 8, screenShake: true, storyReplay: false, reducedFlashing: false })
    AudioService.playSfx('ui_confirm')
    const stop = [this.returnSceneKey, 'SystemMenu', 'Game', 'StageSelect'].filter((key) => this.scene.isActive(key) || this.scene.isPaused(key))
    this.scene.stop()
    stop.forEach((key) => this.scene.stop(key))
    this.scene.start('Title')
  }

  private close(): void {
    const target = this.returnSceneKey
    this.scene.stop()
    if (this.scene.isPaused(target)) this.scene.resume(target)
  }
}

export default OptionsScene
