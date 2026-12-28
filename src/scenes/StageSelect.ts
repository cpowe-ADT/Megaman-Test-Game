import { IDENTITY } from '../content/identity'
import { pixelFont, RANK_COLORS } from '../ui/menu/menuTheme'
import { stageSecretLocationIds } from '../ui/beats/stageResults'
import { showSaveNotice } from '../ui/menu/saveNotice'
import { openNewCampaign } from './NewCampaignScene'
import { fadeToScene, isLeaving } from './sceneFades'
import { installProgressionDebugHooks } from './game/ProgressionDebugHooks'
import { countClearedRobotMasters } from '../content/campaign'
import Phaser from 'phaser'
import AudioService from '../audio'
import { ORDERED_BOSSES } from '../bosses/roster'
import {
  FINAL_STAGE_ID,
  getCampaignStage,
  getSelectableBossStages,
  isCampaignStageCleared,
  ROBOT_MASTER_STAGE_IDS,
  TUTORIAL_STAGE_ID
} from '../content/campaign'
import { DEBUG_UI } from '../config/debug'
import { showToast } from '../core/navigation'
import InputActions from '../input/InputActions'
import { Profiles, Save, SaveData } from '../systems/Save'
import { formatBestTime } from '../progression/profiles'
import { DIALOGUE_REGISTRY, resolveDialogueText } from '../content/dialogue/index'
import { shouldPlayStory } from '../narrative/storyFlags'
import { DialogueOverlayController } from '../ui/DialogueOverlayController'
import { PORTRAIT_ATLAS_KEY, portraitForSpeaker } from '../ui/dialoguePortraits'
import { queuePortraitAtlas } from '../ui/portraitAtlasLoader'
import { currentStoryPolicy, resolvePlaybackLines } from './game/StoryDirector'
import { DebugOverlay } from '../ui/DebugOverlay'
import {
  evaluateFinalGate,
  formatCheckpointLabel,
  getAccessibleCheckpointIds,
  getBossWeaknessLabel,
  getFinalGateProgressLabel,
  getFinalGateStatusLabel,
  getSelectedCheckpointId,
  getStageBossRewardLabel,
  getStageAccessRequirementLabel,
  getStageLocationDefinitions,
  isStageAccessible
} from '../progression'
import type { SystemMenuAction } from './menu/systemMenuSelector'
import { StageSelectLogic } from './stage-select/StageSelectLogic'
import { resolveSlotClick, truncateLabel } from './stage-select/selectionContract'
import { resolveDistrictDebriefStageId } from './stage-select/districtDebrief'
import { AUTOMATION } from '../config/automation'
import { shouldPlayBossIntro } from './bossIntro/BossIntroLogic'
import { stageVisits } from './game/stageVisits'
import { suggestedNextStage } from '../progression/suggestedStage'
import { DistrictBackdrop, playRestoredFlip, RESTORED_FLIP_MS, revealPortraits, SelectCursor } from '../ui/stageSelect/StageSelectDressing'
import { GAME_SIZE } from '../config/renderPolicy'

type SlotEntry = {
  rect: Phaser.GameObjects.Rectangle
  name: Phaser.GameObjects.Text
  meta: Phaser.GameObjects.Text
  badge: Phaser.GameObjects.Text
  portrait: Phaser.GameObjects.Rectangle
  portraitSprite: Phaser.GameObjects.Image
  weakness: Phaser.GameObjects.Text
  rank: Phaser.GameObjects.Text
  secrets: Phaser.GameObjects.Rectangle[]
  stageIndex: number | null
}

type Layout = {
  headerRect: Phaser.Geom.Rectangle
  gridRect: Phaser.Geom.Rectangle
  previewRect: Phaser.Geom.Rectangle
  footerRect: Phaser.Geom.Rectangle
  slotWidth: number
  slotHeight: number
  slotGapX: number
  slotGapY: number
}

const COLUMNS = 3
const ROWS = 3
const PAGE_SIZE = COLUMNS * ROWS

const FONT = {
  title: pixelFont(2),
  subtitle: pixelFont(1),
  slotTitle: pixelFont(1),
  slotMeta: pixelFont(1),
  panelTitle: pixelFont(1),
  panelName: pixelFont(2),
  panelBody: pixelFont(1),
  footer: pixelFont(1)
}

const COLOR = {
  bgTop: 0x081429,
  bgBottom: 0x040914,
  panel: 0x0b1c3c,
  panelInner: 0x07142a,
  border: 0x4a8cff,
  borderMuted: 0x2b5ca8,
  clearedFill: 0x1b2130,
  clearedStroke: 0x5a637a,
  text: '#f5f8ff',
  textMuted: '#9ec2ff',
  textAccent: '#8bc6ff',
  textCleared: '#a8b3c8'
}

export class StageSelect extends Phaser.Scene {
  private readonly logic = new StageSelectLogic()
  private readonly columns = COLUMNS
  private readonly rows = ROWS
  private readonly pageSize = PAGE_SIZE
  private readonly stages = getSelectableBossStages()

  private layout?: Layout
  private slots: Phaser.Math.Vector2[] = []
  private slotEntries: SlotEntry[] = []

  private index = 0
  private currentPage = 0

  public selectedBossId: string | null = null
  public canConfirm = false
  public confirmArmed = true
  public selectedCheckpointId: string | null = null
  public selectedWeaknessLabel: string | null = null
  public selectedRewardLabel: string | null = null
  public finalGateText: string | null = null

  private saveData: SaveData = Save.load()

  private previewTitle?: Phaser.GameObjects.Text
  private bossNameText?: Phaser.GameObjects.Text
  private infoText?: Phaser.GameObjects.Text
  /** Milestone playback on the return from a clear; automation reads its state. */
  dialogueOverlay?: DialogueOverlayController
  private detailsText?: Phaser.GameObjects.Text
  private previewGlow?: Phaser.GameObjects.Ellipse
  private previewSprite?: Phaser.GameObjects.Sprite
  private previewMaskShape?: Phaser.GameObjects.Graphics
  private pageIndicator?: Phaser.GameObjects.Text
  private headerProgress?: Phaser.GameObjects.Text
  private footerControls?: Phaser.GameObjects.Text
  private footerStatus?: Phaser.GameObjects.Text
  private toastHandle?: Phaser.GameObjects.Container
  /** Part 12i (EVAL-P8-003): the selected warden's district behind the grid, and the cursor that glides between tiles. */
  private district?: DistrictBackdrop
  private cursor?: SelectCursor

  private requestedTransition: { scene: string; data: Record<string, unknown> } | null = null
  private transitionRequestedAt = 0
  private armConfirmAfterRelease = false
  private confirmArmAvailableAt = 0
  private debriefing = false
  private pendingTalk?: () => void
  private debriefText: string | null = null
  private debriefLineMs = 0

  private debugOverlay?: DebugOverlay
  private debugToggleHandler?: () => void

  constructor() {
    super('StageSelect')
  }

  preload(): void {
    queuePortraitAtlas(this)
  }

  create(): void {
    AudioService.playMusic(this, 'stage_select')
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => AudioService.onSceneShutdown(this))
    this.saveData = Save.load()
    this.requestedTransition = null
    this.transitionRequestedAt = 0
    this.armConfirmAfterRelease = false
    this.confirmArmAvailableAt = 0
    this.confirmArmed = true
    this.debriefing = false
    this.pendingTalk = undefined
    this.debriefText = null
    const { width, height } = GAME_SIZE

    this.cameras.main.setBackgroundColor('#050d1a')

    this.layout = this.computeLayout(width, height)
    this.district = new DistrictBackdrop(this)
    this.createBackdrop(width, height)
    this.createHeader()
    this.createGrid()
    this.cursor = new SelectCursor(this, this.layout.slotWidth, this.layout.slotHeight)
    this.createPreviewPanel()
    this.createFooter()

    this.refreshPage()
    this.setSelection(this.index)
    revealPortraits(this, this.slotEntries.map((slot) => slot.portraitSprite))
    this.applyPostReturnState()
    this.events.on(Phaser.Scenes.Events.RESUME, this.refreshFromSave, this)

    installProgressionDebugHooks(this, () => this.refreshFromSave())
    this.registerKeyboardShortcuts()
    this.input.on('pointerdown', () => { this.closeDebrief() })
    InputActions.init(this)

    InputActions.forScene(this).onPressed('debugOverlay', () => this.debugOverlay?.toggle())

    if (DEBUG_UI) {
      this.debugOverlay = new DebugOverlay(this)
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.debugOverlay?.destroy())
    }
  }

  update(_time: number, delta: number): void {
    this.tickDebrief(delta)
    if (this.armConfirmAfterRelease && !this.confirmArmed) {
      if (this.time.now >= this.confirmArmAvailableAt && InputActions.forScene(this).confirmReleased()) {
        this.confirmArmed = true
        this.armConfirmAfterRelease = false
        this.confirmArmAvailableAt = 0
      }
    }

    if (DEBUG_UI) {
      this.debugOverlay?.update({
        sceneName: this.scene.key,
        managerName: this.scene.key,
        confirmHint: 'Enter / NumpadEnter',
        jumpHint: 'Space (gameplay)',
        pauseHint: 'Esc (gameplay)',
        transitionRequestedAt: this.transitionRequestedAt
      })
    }

  }

  private computeLayout(width: number, height: number): Layout {
    const headerRect = new Phaser.Geom.Rectangle(8, 4, width - 16, 28)
    const gridRect = new Phaser.Geom.Rectangle(8, 36, width - 16, 146)
    const previewRect = new Phaser.Geom.Rectangle(8, 186, width - 16, 40)
    const footerRect = new Phaser.Geom.Rectangle(8, height - 22, width - 16, 18)

    const slotGapX = 4
    const slotGapY = 4
    const slotWidth = Math.floor((gridRect.width - slotGapX * (this.columns - 1)) / this.columns)
    const slotHeight = Math.floor((gridRect.height - slotGapY * (this.rows - 1)) / this.rows)

    return { headerRect, gridRect, previewRect, footerRect, slotWidth, slotHeight, slotGapX, slotGapY }
  }

  private createBackdrop(width: number, height: number): void {
    // A veil, not a wall: the selected district (DistrictBackdrop, depth -40) shows through it.
    const top = this.add.rectangle(width / 2, height / 2, width, height, COLOR.bgTop, 0.22)
    top.setDepth(-30)

    const stripe = this.add.rectangle(width / 2, height * 0.82, width, height * 0.45, COLOR.bgBottom, 0.2)
    stripe.setDepth(-29)

    const scan = this.add.graphics()
    scan.setDepth(-28)
    scan.fillStyle(0x9ec2ff, 0.03)
    for (let y = 0; y < height; y += 4) {
      scan.fillRect(0, y, width, 1)
    }
  }

  private createHeader(): void {
    const layout = this.layout!

    this.add
      .rectangle(layout.headerRect.centerX, layout.headerRect.centerY, layout.headerRect.width, layout.headerRect.height, COLOR.panel, 0.88)
      .setStrokeStyle(2, COLOR.border, 0.8)

    this.add
      .text(layout.headerRect.x + 8, layout.headerRect.y + 1, `${IDENTITY.WARDEN_TERM} SELECT`, {
        font: FONT.title,
        color: COLOR.text,
        letterSpacing: 1,
        // The 16px pixel-font em, so the box never depends on how an OS rasterises the metrics string.
        fixedHeight: 16
      })
      .setOrigin(0, 0).setName('identity-stage-title')

    this.add.text(layout.headerRect.right - 8, layout.headerRect.y + 4,
      `8 ${IDENTITY.WARDEN_TERM_PLURAL} + ${IDENTITY.ANTAGONIST_NAME.split(' ')[0]}`,
      { font: FONT.subtitle, color: COLOR.textMuted }).setOrigin(1, 0).setName('identity-stage-caption')

    this.headerProgress = this.add
      .text(layout.headerRect.centerX, layout.headerRect.bottom - 1, '', {
        font: FONT.subtitle,
        color: COLOR.textMuted,
        align: 'center',
        fixedHeight: 8
      })
      .setOrigin(0.5, 1)
  }

  private createGrid(): void {
    const layout = this.layout!

    this.add
      .rectangle(layout.gridRect.centerX, layout.gridRect.centerY, layout.gridRect.width, layout.gridRect.height, COLOR.panelInner, 0.12)
      .setStrokeStyle(1, COLOR.borderMuted, 0.7)

    this.slots = []
    this.slotEntries = []

    const startX = layout.gridRect.x + layout.slotWidth / 2
    const startY = layout.gridRect.y + layout.slotHeight / 2

    for (let row = 0; row < this.rows; row += 1) {
      for (let col = 0; col < this.columns; col += 1) {
        const slotIndex = row * this.columns + col
        const x = Math.round(startX + col * (layout.slotWidth + layout.slotGapX))
        const y = Math.round(startY + row * (layout.slotHeight + layout.slotGapY))

        const rect = this.add
          .rectangle(x, y, layout.slotWidth, layout.slotHeight, 0x0d2247, 0.5)
          .setStrokeStyle(2, COLOR.borderMuted, 0.8)
          .setInteractive({ useHandCursor: true })

        rect.on('pointerdown', () => this.handleSlotPointerDown(slotIndex))

        const name = this.add
          .text(x, y - 10, '', {
            font: FONT.slotTitle,
            color: COLOR.text,
            align: 'center'
          })
          .setOrigin(0.5, 0)

        const meta = this.add
          .text(x, y + 2, '', {
            font: FONT.slotMeta,
            color: COLOR.textAccent,
            align: 'center',
            wordWrap: { width: layout.slotWidth - 10, useAdvancedWrap: true }
          })
          .setOrigin(0.5, 0)

        const badge = this.add
          .text(x + layout.slotWidth / 2 - 5, y - layout.slotHeight / 2 + 3, '', {
            font: FONT.slotMeta,
            color: '#0b1220',
            backgroundColor: '#d1d9e8',
            padding: { x: 3, y: 1 }
          })
          .setOrigin(1, 0)
          .setVisible(false)

        const rank = this.add.text(x + layout.slotWidth / 2 - 5, y - layout.slotHeight / 2 + 24, '', { font: pixelFont(2), fixedHeight: 16 }).setOrigin(1, 0)
        const secrets = [0, 1].map((pip) => this.add.rectangle(x + layout.slotWidth / 2 - 15 + pip * 8, y - layout.slotHeight / 2 + 8, 5, 5).setVisible(false))
        const portrait = this.add.rectangle(x - layout.slotWidth / 2 + 20, y - layout.slotHeight / 2 + 20, 32, 32).setStrokeStyle(1, COLOR.borderMuted).setFillStyle(0x07142a, .5)
        const portraitSprite = this.add.image(portrait.x, portrait.y, 'px').setVisible(false)
        // A fixed 8px box: Linux's monospace fallback measures 9px and crossed the selection outline (CI run 36099719476).
        const weakness = this.add.text(x - layout.slotWidth / 2 + 4, y - layout.slotHeight / 2 + 37, '', { font: FONT.slotMeta, color: COLOR.textMuted, fixedHeight: 8 })
        this.slots.push(new Phaser.Math.Vector2(x, y))
        this.slotEntries.push({ rect, name, meta, badge, portrait, portraitSprite, weakness, rank, secrets, stageIndex: null })
      }
    }
  }

  private createPreviewPanel(): void {
    const r = this.layout!.previewRect
    this.add.rectangle(r.centerX, r.centerY, r.width, r.height, COLOR.panel, .9).setStrokeStyle(1, COLOR.border)
    this.infoText = this.add.text(r.x + 5, r.y + 3, '', { font: FONT.panelBody, color: COLOR.text, wordWrap: { width: r.width - 10 }, lineSpacing: 0 })
    this.detailsText = this.add.text(r.x + 5, r.y + 22, '', { font: pixelFont(1), color: COLOR.textMuted, wordWrap: { width: r.width - 10 } })
      .setFixedSize(r.width - 10, Math.max(8, r.height - 24)) // inside the panel on every OS (Linux font metrics wrapped past it)
  }

  private createFooter(): void {
    const layout = this.layout!

    this.add
      .rectangle(layout.footerRect.centerX, layout.footerRect.centerY, layout.footerRect.width, layout.footerRect.height, COLOR.panel, 0.86)
      .setStrokeStyle(1, COLOR.borderMuted, 0.8)

    this.footerControls = this.add
      .text(layout.footerRect.centerX, layout.footerRect.y + 1, 'ARROWS MOVE · L/R CHECKPOINT · ENTER DEPLOY · T TUTORIAL · F FINAL · ESC MENU', {
        font: FONT.footer,
        color: COLOR.textMuted,
        align: 'center',
        // A fixed box: Linux's monospace fallback measures taller and crossed the footer (CI run 36103408364).
        fixedHeight: 8
      })
      .setOrigin(0.5, 0)

    this.footerStatus = this.add
      .text(layout.footerRect.centerX, layout.footerRect.y + 10, '', {
        font: FONT.footer,
        color: COLOR.textAccent,
        align: 'center',
        // A fixed box: Linux's monospace fallback measures taller and crossed the footer (CI run 36103408364).
        fixedHeight: 8
      })
      .setOrigin(0.5, 0)
  }

  /** The 32x32 slot shows the boss's 48x48 dialogue portrait, scaled down; locked stages tint it to a silhouette. */
  private bindPortrait(sprite: Phaser.GameObjects.Image, bossId: string, accessible: boolean, cleared: boolean): void {
    const frame = portraitForSpeaker(bossId)
    if (!frame || !this.textures.exists(PORTRAIT_ATLAS_KEY) || !this.textures.get(PORTRAIT_ATLAS_KEY).has(frame)) {
      sprite.setVisible(false)
      return
    }
    sprite.setTexture(PORTRAIT_ATLAS_KEY, frame)
    const fit = 30 / Math.max(sprite.width, sprite.height, 1)
    sprite.setScale(Math.min(1, fit)).setVisible(true)
    if (!accessible) sprite.setTint(0x1a2a4a)
    else if (cleared) sprite.setTint(0x9fb3cc)
    else sprite.clearTint()
  }

  /** Where to go next and why, in the header; the same stage the cursor lands on after a clear. */
  private suggestionText(): string {
    const next = suggestedNextStage(this.saveData)
    if (!next) return ''
    return ` · NEXT ${next.stageId === FINAL_STAGE_ID ? 'FINAL' : getCampaignStage(next.stageId).title.toUpperCase()}: ${next.reason}`
  }

  private refreshPage(): void {
    this.headerProgress?.setText(`${IDENTITY.WARDEN_TERM_PLURAL} ${countClearedRobotMasters(this.saveData)}/8${this.saveData.progressionWorld?.progressionMode === 'classic' ? '' : ' · RELAY RANDOMIZER'}${this.suggestionText()}`)
    const totalPages = Math.max(1, Math.ceil(this.stages.length / this.pageSize))
    this.currentPage = Phaser.Math.Clamp(this.currentPage, 0, totalPages - 1)
    const start = this.currentPage * this.pageSize

    this.slotEntries.forEach((slot, slotIndex) => {
      const stage = this.stages[start + slotIndex]
      if (!stage) {
        slot.stageIndex = null
        slot.rect.setVisible(false).disableInteractive()
        slot.name.setVisible(false)
        slot.portraitSprite.setVisible(false)
        slot.meta.setVisible(false)
        slot.badge.setVisible(false)
        this.showRecord(slot, '', false)
        return
      }

      slot.stageIndex = start + slotIndex
      slot.rect.setVisible(true).setInteractive({ useHandCursor: true })
      slot.name.setVisible(true)
      slot.meta.setVisible(true)

      const bossEntry = ORDERED_BOSSES.find((entry) => entry.id === stage.bossId)
      const stageId = stage.id
      const accessible = isStageAccessible(this.saveData, stageId)
      const cleared = isCampaignStageCleared(this.saveData, stageId)
      const checkProgress = this.getStageCheckProgress(stage.id)
      slot.name.setText(stage.selectLabel)
      slot.name.setColor(cleared ? COLOR.textCleared : COLOR.text)
      slot.meta.setText(`${'●'.repeat(stage.difficultyRating)}${'○'.repeat(3-stage.difficultyRating)} ${cleared ? formatBestTime(Profiles.active()?.stageBests[stageId]) ?? 'DONE' : accessible ? 'OPEN' : 'LOCKED'}`)
      slot.weakness.setText(stage.id === FINAL_STAGE_ID ? `${IDENTITY.WARDEN_TERM_PLURAL} ${countClearedRobotMasters(this.saveData)}/8` : `WEAK: ${getBossWeaknessLabel(this.saveData, stage.bossId)}`)
      slot.meta.setColor(cleared ? '#8793ad' : '#9ec2ff')
      slot.badge.setVisible(false)
      this.showRecord(slot, stageId, cleared)
      this.bindPortrait(slot.portraitSprite, stage.bossId, accessible, cleared)

      this.layoutSlotText(slot)
    })

    const finalState = getFinalGateStatusLabel(this.saveData)
    this.finalGateText = finalState
    this.footerStatus?.setText(finalState)
    this.updateSelectionVisuals()
  }

  /** V11-07: a cleared tile carries its rank letter and one pip per secret, filled once found. */
  private showRecord(slot: SlotEntry, stageId: string, cleared: boolean): void {
    const rank = cleared ? Profiles.active()?.stageBests[stageId]?.rank ?? '' : ''
    slot.rank.setText(rank).setColor(RANK_COLORS[rank] ?? COLOR.text)
    const ids = cleared ? stageSecretLocationIds(stageId) : []
    slot.secrets.forEach((pip, index) => {
      const found = Boolean(ids[index]) && this.saveData.collectedChecks.includes(ids[index])
      pip.setVisible(index < ids.length).setFillStyle(0xf2a93b, found ? 1 : 0).setStrokeStyle(1, found ? 0xffd27a : 0x6f86a8, 1)
    })
  }

  private layoutSlotText(slot: SlotEntry): void {
    const left = slot.rect.x - slot.rect.width / 2, top = slot.rect.y - slot.rect.height / 2
    slot.name.setOrigin(0, 0).setPosition(left + 40, top + 4).setWordWrapWidth(slot.rect.width - 44)
    slot.meta.setOrigin(0, 0).setPosition(left + 40, top + 27)
  }

  private registerKeyboardShortcuts(): void {
    const actions = InputActions.forScene(this)
    actions.onPressed('moveLeft', () => this.move(-1))
    actions.onPressed('moveRight', () => this.move(1))
    actions.onPressed('aimUp', () => this.move(-this.columns))
    actions.onPressed('aimDown', () => this.move(this.columns))
    actions.onPressed('pagePrev', () => this.changePage(-1))
    actions.onPressed('pageNext', () => this.changePage(1))
    actions.onPressed('checkpointNext', () => this.cycleCheckpoint(1))
    actions.onPressed('checkpointPrev', () => this.cycleCheckpoint(-1))
    actions.onPressed('tutorial', () => { if (!this.openPendingTalk()) this.launchCampaignStage(TUTORIAL_STAGE_ID) })
    actions.onPressed('finalRoute', () => { if (!this.openPendingTalk()) this.launchFinalRoute() })
    actions.onPressed('confirm', () => this.handleKeyboardConfirm())
    actions.onPressed('cancel', () => {
      if (isLeaving(this)) return
      if (this.dialogueOverlay?.isActive()) {
        this.dialogueOverlay.skip()
        return
      }
      if (!this.scene.isActive('SystemMenu')) {
        AudioService.playSfx('ui_cancel')
        this.scene.launch('SystemMenu', { sourceScene: 'StageSelect' })
      }
    })
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.RESUME, this.refreshFromSave, this)
      this.toastHandle?.destroy(true)
      this.toastHandle = undefined
    })
  }

  onSystemMenuAction(action: SystemMenuAction): void {
    if (action === 'back' || action === 'resume') {
      return
    }

    if (action === 'load_game') {
      const run = Save.loadActiveRun()
      if (!run) {
        this.toastHandle?.destroy(true)
        this.toastHandle = showToast(this, 'No valid saved game found.', 1200)
        return
      }
      fadeToScene(this, 'Game', {
        bossId: run.bossId,
        stageId: run.stageId,
        loadFromSave: true
      })
      return
    }

    if (action === 'new_game') {
      openNewCampaign(this)
      return
    }

    if (action === 'clear_save') {
      Save.clearAll()
      this.saveData = Save.load()
      this.refreshPage()
      this.setSelection(0)
      this.toastHandle?.destroy(true)
      this.toastHandle = showToast(this, 'Save data cleared.', 1200)
    }
  }

  refreshFromSave(): void {
    this.saveData = Save.load()
    this.refreshPage()
    this.setSelection(this.index)
    this.updatePreview()
    this.updateDebugSelectionState()
  }

  private move(delta: number): void {
    if (this.dialogueOverlay?.isActive()) return
    const total = this.stages.length
    if (total === 0) {
      return
    }

    const next = (this.index + delta + total) % total
    if (next !== this.index) {
      AudioService.unlock()
      AudioService.playSfx('ui_move')
    }
    this.setSelection(next)
  }

  private changePage(delta: number): void {
    const totalPages = Math.max(1, Math.ceil(this.stages.length / this.pageSize))
    this.currentPage = (this.currentPage + delta + totalPages) % totalPages
    AudioService.unlock()
    AudioService.playSfx('ui_move')

    const start = this.currentPage * this.pageSize
    const end = Math.min(start + this.pageSize - 1, this.stages.length - 1)
    const next = Phaser.Math.Clamp(this.index, start, end)

    this.refreshPage()
    this.setSelection(next)
  }

  private handleSlotPointerDown(slotIndex: number): void {
    const slot = this.slotEntries[slotIndex]
    if (!slot || slot.stageIndex == null || !this.confirmArmed || this.dialogueOverlay?.isActive() || this.openPendingTalk()) {
      return
    }

    const resolution = resolveSlotClick(this.index, slot.stageIndex)
    AudioService.unlock()
    AudioService.playSfx(resolution.shouldConfirm ? 'ui_confirm' : 'ui_move')
    this.setSelection(resolution.nextIndex)

    if (resolution.shouldConfirm) {
      this.confirmSelection()
    }
  }

  private setSelection(nextIndex: number): void {
    this.index = Phaser.Math.Clamp(nextIndex, 0, Math.max(this.stages.length - 1, 0))
    this.logic.setIndex(this.index)
    this.logic.setCheckpointId(this.getSelectedCheckpointForStage(this.stages[this.index]?.id ?? ''))
    this.ensurePageForIndex()
    this.updateSelectionVisuals()
    this.updatePreview()
    this.updateDebugSelectionState()
  }

  private ensurePageForIndex(): void {
    const targetPage = Math.floor(this.index / this.pageSize)
    if (targetPage !== this.currentPage) {
      this.currentPage = targetPage
      this.refreshPage()
    }
  }

  private updateSelectionVisuals(): void {
    this.slotEntries.forEach((slot) => {
      if (slot.stageIndex == null) {
        return
      }

      const stage = this.stages[slot.stageIndex]
      const entry = ORDERED_BOSSES.find((boss) => boss.id === stage?.bossId)
      const primary = entry?.blueprint.theme.primary ?? COLOR.borderMuted
      const isSelected = slot.stageIndex === this.index
      const isCleared = stage ? isCampaignStageCleared(this.saveData, stage.id) : false
      slot.rect
        .setStrokeStyle(
          isSelected ? 2 : 1,
          isSelected ? 0xffffff : isCleared ? COLOR.clearedStroke : primary,
          isSelected ? 1 : 0.85
        )
        .setFillStyle(
          isSelected ? (isCleared ? 0x3b465f : 0x2a57a6) : isCleared ? COLOR.clearedFill : 0x0d2247,
          // Idle tiles let the selected warden's district read through (part 12i).
          isSelected ? 0.6 : isCleared ? 0.58 : 0.36
        )
      if (isSelected) this.cursor?.moveTo(slot.rect.x, slot.rect.y)
    })
  }

  private updatePreview(): void {
    const stage = this.stages[this.index]
    if (!stage || !this.infoText || !this.detailsText) return
    this.district?.show(stage.id)
    const cleared = isCampaignStageCleared(this.saveData, stage.id)
    const checks = this.getStageCheckProgress(stage.id)
    const checkpoint = formatCheckpointLabel(this.getSelectedCheckpointForStage(stage.id))
    const reward = getStageBossRewardLabel(this.saveData, stage.id)
    const weakness = stage.id === FINAL_STAGE_ID ? '—' : getBossWeaknessLabel(this.saveData, stage.bossId)
    const restored = cleared ? DIALOGUE_REGISTRY.getStageSequence(stage.id as any, 'district_restored') : undefined
    const restoredText = restored
      ? resolveDialogueText(restored.lines[0].text, { districtName: stage.district, hero: IDENTITY.HERO_CALLSIGN })
      : `MISSION RECORD COMPLETE · ${stage.district}`
    this.infoText.setText(cleared ? restoredText : stage.description)
    const access = stage.id !== FINAL_STAGE_ID && !isStageAccessible(this.saveData, stage.id) ? `NEEDS: ${getStageAccessRequirementLabel(stage.id)}` : `${checkpoint} · CHECKS ${checks.collected}/${checks.total}`
    this.detailsText.setText(`REWARD: ${reward} · WEAK: ${weakness}\n${access}`)
  }

  getPanelEvidence() {
    return { selectionOutline: this.slotEntries.find(slot => slot.stageIndex === this.index)?.rect.getBounds(), preview: this.layout?.previewRect, footer: this.layout?.footerRect, description: this.infoText?.getBounds(), details: this.detailsText?.getBounds(), footerControls: this.footerControls?.getBounds(), footerStatus: this.footerStatus?.getBounds(), district: this.district?.getDebugState() ?? null, cursor: this.cursor?.position ?? null }
  }

  getLayoutEvidence() {
    return this.slotEntries.map(slot => ({ title: slot.name.text, stageId: slot.stageIndex == null ? null : this.stages[slot.stageIndex].id, difficultyRating: slot.stageIndex == null ? null : this.stages[slot.stageIndex].difficultyRating, nameBounds: slot.name.getBounds(), tileBounds: slot.rect.getBounds(), portraitBounds: slot.portrait.getBounds(), weaknessBounds: slot.weakness.getBounds(), rank: slot.rank.text, rankBounds: slot.rank.getBounds(), secrets: slot.secrets.filter(pip => pip.visible).map(pip => pip.fillAlpha === 1) }))
  }

  private updateDebugSelectionState(): void {
    const stage = this.stages[this.index]
    this.selectedBossId = stage?.bossId ?? null
    this.selectedCheckpointId = stage ? this.getSelectedCheckpointForStage(stage.id) : null
    this.canConfirm = Boolean(stage && isStageAccessible(this.saveData, stage.id))
    this.selectedWeaknessLabel = stage ? getBossWeaknessLabel(this.saveData, stage.bossId) : null
    this.selectedRewardLabel = stage ? getStageBossRewardLabel(this.saveData, stage.id) : null
    this.finalGateText = getFinalGateStatusLabel(this.saveData)
  }

  private applyPostReturnState(): void {
    const toastMessage = this.registry.get('ui.stageSelect.toast') as string | undefined
    const focusBossId = this.registry.get('ui.stageSelect.focusBossId') as string | null | undefined
    const requireConfirmRelease = Boolean(this.registry.get('ui.stageSelect.requireConfirmRelease'))
    const returnReason = this.registry.get('ui.stageSelect.returnReason') as string | undefined

    this.armConfirmAfterRelease = requireConfirmRelease
    this.confirmArmed = !requireConfirmRelease
    this.confirmArmAvailableAt = requireConfirmRelease ? this.time.now + 120 : 0

    let flipped = false
    if (focusBossId) {
      const focusIndex = this.stages.findIndex((entry) => entry.id === focusBossId || entry.bossId === focusBossId)
      if (focusIndex >= 0) {
        const next = this.stages.findIndex((entry) => entry.id === suggestedNextStage(this.saveData)?.stageId)
        this.setSelection(next >= 0 ? next : focusIndex)
        if (returnReason === 'victory') flipped = this.flipRestoredTile(focusIndex)
      }
    }

    this.registry.remove('ui.stageSelect.toast')
    this.registry.remove('ui.stageSelect.focusBossId')
    this.registry.remove('ui.stageSelect.returnReason')
    this.registry.remove('ui.stageSelect.requireConfirmRelease')
    const milestoneCount = this.registry.get('ui.stageSelect.milestoneCount') as number | null | undefined
    this.registry.remove('ui.stageSelect.milestoneCount')
    const debriefStageId = resolveDistrictDebriefStageId({ returnReason, focusStageId: focusBossId, wardenStageIds: ROBOT_MASTER_STAGE_IDS })
    const talk = () => this.playDebrief(debriefStageId, () => this.playMilestone(milestoneCount ?? null))
    // One thing at a time: the tile flips and says DISTRICT RESTORED, then Vale talks. The toast is for returns
    // that have no flip to say it (the tutorial, a quit); trouble with the save file is always said.
    if (flipped) {
      this.pendingTalk = talk
      this.time.delayedCall(RESTORED_FLIP_MS, () => { this.openPendingTalk() })
    } else {
      talk()
    }
    if (!showSaveNotice(this) && !flipped && toastMessage && toastMessage.trim().length > 0) {
      this.toastHandle?.destroy(true)
      this.toastHandle = showToast(this, toastMessage.trim(), 1800)
    }
  }

  /**
   * The return debrief (part 13g, EVAL-P13-014): the just-cleared warden's extended `district_restored`
   * exchange (Iona, WREN), skippable, blocking, before any milestone line. Plays once (the sequence's own
   * seen flag), so a replay clear never repeats it; `after` always runs, whether or not it played.
   */
  private playDebrief(stageId: string | null, after: () => void): void {
    const sequence = stageId ? DIALOGUE_REGISTRY.getStageSequence(stageId as any, 'district_restored') : undefined
    if (!sequence || !shouldPlayStory(this.saveData.storyFlags, sequence.id, currentStoryPolicy())) {
      after()
      return
    }
    Save.markStorySeen(sequence.id)
    this.saveData = Save.load()
    const stage = getCampaignStage(stageId as string)
    const lines = resolvePlaybackLines(sequence.id, sequence.lines, {
      hero: IDENTITY.HERO_CALLSIGN,
      districtName: stage.district
    })
    this.dialogueOverlay = new DialogueOverlayController(this, 'bottom')
    this.debriefing = true
    this.dialogueOverlay.play(lines, () => {
      this.debriefing = false
      this.quietConfirm()
      // A frame later, so the press that closed this exchange cannot also reach the milestone's first line.
      this.time.delayedCall(1, after)
    })
  }

  /**
   * The debrief is an aside: its lines turn at a reading pace, and one press (or tap) closes all of it. Its first line
   * stays readable in the preview of the restored district. Under automation it waits, so a stepped run can read it.
   */
  private tickDebrief(delta: number): void {
    const overlay = this.dialogueOverlay
    if (!this.debriefing || AUTOMATION.enabled || !overlay?.isActive()) return
    const text = overlay.getDebugState().text ?? ''
    if (text !== this.debriefText) {
      this.debriefText = text
      this.debriefLineMs = 1400 + text.length * 55
    }
    this.debriefLineMs -= delta
    if (this.debriefLineMs <= 0) overlay.advance()
  }

  /** Opens the talk that waits for the flip, early if a press asks; true when it put a line on screen. */
  private openPendingTalk(): boolean {
    const talk = this.pendingTalk
    this.pendingTalk = undefined
    talk?.()
    return Boolean(talk && this.dialogueOverlay?.isActive())
  }

  private closeDebrief(): boolean {
    if (!this.debriefing || !this.confirmArmed || !this.dialogueOverlay?.isActive()) return false
    this.dialogueOverlay.skip()
    return true
  }

  /** A press just closed something: the next one counts only once it has been let go and a moment has passed. */
  private quietConfirm(): void {
    this.confirmArmed = false
    this.armConfirmAfterRelease = true
    this.confirmArmAvailableAt = this.time.now + 250
  }

  /** Part 12i: the district-restored tile flip and its sting, once, on the return from the clear that restored it. */
  private flipRestoredTile(stageIndex: number): boolean {
    const stage = this.stages[stageIndex]
    const slot = this.slotEntries.find((entry) => entry.stageIndex === stageIndex)
    if (!stage || !slot || !isCampaignStageCleared(this.saveData, stage.id)) return false
    const primary = ORDERED_BOSSES.find((boss) => boss.id === stage.bossId)?.blueprint.theme.primary ?? COLOR.clearedStroke
    playRestoredFlip(this, slot.rect, 0x0d2247, primary)
    return true
  }

  private confirmSelection(): void {
    this.logic.setIndex(this.index)
    this.logic.setCheckpointId(this.selectedCheckpointId)
    const transition = this.logic.confirm()
    if (!transition) {
      return
    }
    if (!isStageAccessible(this.saveData, transition.data.stageId)) {
      this.toastHandle?.destroy(true)
      AudioService.playSfx('ui_cancel')
      this.toastHandle = showToast(this, 'Stage locked. Clear more checks first.', 1300)
      return
    }

    AudioService.unlock()
    AudioService.playSfx('ui_confirm')
    this.startSceneTransition(transition.scene, transition.data as Record<string, unknown>)
  }

  /** Count milestones play here, once, blocking and skippable, after the qualifying clear. */
  private playMilestone(clearedCount: number | null): void {
    if (clearedCount === null) return
    const milestone = DIALOGUE_REGISTRY.getMilestone(clearedCount)
    if (!milestone || !shouldPlayStory(this.saveData.storyFlags, milestone.id, currentStoryPolicy())) return
    Save.markStorySeen(milestone.id)
    this.saveData = Save.load()
    const lines = resolvePlaybackLines(milestone.id, milestone.lines, {
      hero: IDENTITY.HERO_CALLSIGN,
      clearedCount,
      remainingCount: Math.max(0, 8 - clearedCount)
    })
    this.dialogueOverlay = new DialogueOverlayController(this, 'bottom')
    this.dialogueOverlay.play(lines, () => {})
  }

  private handleKeyboardConfirm(): void {
    if (isLeaving(this)) return
    if (this.closeDebrief()) return
    // During the flip a press brings the talk forward; it never deploys past a debrief that would not play again.
    if (this.confirmArmed && this.openPendingTalk()) return
    if (!this.confirmArmed || this.scene.isActive('SystemMenu') || this.dialogueOverlay?.isActive()) {
      return
    }
    this.confirmSelection()
  }

  private launchCampaignStage(stageId: string): void {
    if (isLeaving(this)) return
    const stage = getCampaignStage(stageId)
    if (!isStageAccessible(this.saveData, stage.id)) {
      this.toastHandle?.destroy(true)
      AudioService.playSfx('ui_cancel')
      this.toastHandle = showToast(this, 'Stage locked. Find the access code first.', 1400)
      return
    }
    const checkpointId = this.getSelectedCheckpointForStage(stage.id)
    AudioService.unlock()
    AudioService.playSfx('ui_confirm')
    this.startSceneTransition('Game', {
      stageId: stage.id,
      bossId: stage.bossId,
      runtimeBossConfigId: stage.runtimeBossConfigId,
      checkpointId
    })
  }

  private launchFinalRoute(): void {
    const gate = evaluateFinalGate(this.saveData)
    if (!gate.unlocked) {
      this.toastHandle?.destroy(true)
      AudioService.playSfx('ui_cancel')
      this.toastHandle = showToast(
        this,
        `Final route locked. ${gate.rules.map((rule) => `${rule.category} ${gate.counts[rule.category]}/${rule.required}`).join(' • ')}`,
        1800
      )
      return
    }
    this.launchCampaignStage(FINAL_STAGE_ID)
  }

  private startSceneTransition(scene: string, data: Record<string, unknown>): void {
    if (isLeaving(this)) return
    this.requestedTransition = { scene, data }
    this.transitionRequestedAt = performance.now()
    if (scene === 'Game') this.district?.keep(typeof data.stageId === 'string' ? data.stageId : null)
    if (scene === 'Game' && this.shouldShowBossIntro(data)) {
      fadeToScene(this, 'BossIntro', data)
      return
    }
    fadeToScene(this, scene, data)
  }

  /**
   * The pre-stage boss card (part 13g, EVAL-P13-012): a warden entry, story on, and (under automation) a smoke
   * that asked for it. `BossIntroScene` starts `Game` itself with this same `data` when it ends or is skipped.
   */
  private shouldShowBossIntro(data: Record<string, unknown>): boolean {
    return shouldPlayBossIntro({
      stageId: typeof data.stageId === 'string' ? data.stageId : null,
      bossId: typeof data.bossId === 'string' ? data.bossId : null,
      tutorialStageId: TUTORIAL_STAGE_ID,
      loadFromSave: Boolean(data.loadFromSave),
      storyIntroEnabled: currentStoryPolicy().enabled,
      automationEnabled: AUTOMATION.enabled,
      automationBossIntro: AUTOMATION.bossIntro,
      retry: typeof data.stageId === 'string' && stageVisits.isRetry(data.stageId)
    })
  }

  private getAccessibleCheckpointIdsForStage(stageId: string): string[] {
    const stage = this.stages.find((entry) => entry.id === stageId) ?? getCampaignStage(stageId)
    return getAccessibleCheckpointIds(
      this.saveData,
      stage.id,
      stage.arena.checkpoints.map((checkpoint) => checkpoint.id)
    )
  }

  private getSelectedCheckpointForStage(stageId: string): string | null {
    if (!stageId) {
      return null
    }
    const accessible = this.getAccessibleCheckpointIdsForStage(stageId)
    if (accessible.length === 0) {
      return null
    }
    const saved = getSelectedCheckpointId(this.saveData, stageId)
    const selected = saved && accessible.includes(saved) ? saved : accessible[0]
    if (selected && saved !== selected) {
      this.saveData = Save.load()
      Save.setSelectedCheckpoint(stageId, selected)
      this.saveData = Save.load()
    }
    return selected
  }

  private getStageCheckProgress(stageId: string): { collected: number; total: number } {
    const locations = getStageLocationDefinitions(stageId)
    const collected = locations.filter((location) => this.saveData.collectedChecks.includes(location.id)).length
    return {
      collected,
      total: locations.length
    }
  }

  private cycleCheckpoint(delta: number): void {
    const stage = this.stages[this.index]
    if (!stage) {
      return
    }
    const accessible = this.getAccessibleCheckpointIdsForStage(stage.id)
    if (accessible.length <= 1) {
      return
    }
    const current = this.getSelectedCheckpointForStage(stage.id)
    const currentIndex = Math.max(0, accessible.indexOf(current ?? accessible[0]))
    const nextIndex = Phaser.Math.Wrap(currentIndex + delta, 0, accessible.length)
    const nextCheckpointId = accessible[nextIndex] ?? accessible[0]
    Save.setSelectedCheckpoint(stage.id, nextCheckpointId)
    this.saveData = Save.load()
    this.logic.setCheckpointId(nextCheckpointId)
    this.updatePreview()
    this.updateDebugSelectionState()
    AudioService.unlock()
    AudioService.playSfx('ui_move')
  }
}
