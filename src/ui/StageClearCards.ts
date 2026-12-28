import Phaser from 'phaser'
import AudioService from '../audio'
import { AUTOMATION } from '../config/automation'
import { GAME_SIZE } from '../config/renderPolicy'
import { IDENTITY } from '../content/identity'
import { getWeaponConfig } from '../content/weapons'
import InputActions from '../input/InputActions'
import bindMenuConfirmCancel from '../input/menuInputBinder'
import { HUD_ICONS_ATLAS, weaponArtFrame, weaponArtTextureKey, weaponHudIconFrame } from '../projectiles/weaponArt'
import { typewriterVisibleChars } from './dialogueTypewriter'
import { PORTRAIT_ATLAS_KEY, portraitForSpeaker } from './dialoguePortraits'
import { ensurePortraitAtlas } from './portraitAtlasLoader'
import { MENU_COLORS, PIXEL_FONT, pixelFontSize, RANK_COLORS, type PixelFontScale } from './menu/menuTheme'
import { damageTakenSoFar, RESULTS_HOLD_MS, stageEntrySnapshot, stageRunEntry, type StageEntrySnapshot, type StageResults, type RunEntryHost, type StageRunEntry } from './beats/stageResults'
import type { StageRunStart } from '../progression/stageRank'
import { showSaveNotice } from './menu/saveNotice'
import { WEAPON_GET_STING_SFX, type WeaponGetView } from './beats/weaponGet'
import { getCampaignStage, type CampaignStageId } from '../content/campaign'
import { DEMO_SHOT_FLIGHT_MS, PLAYER_ATLAS_KEY, heroDemoFrames, heroPoseAt, pickDemoTarget, targetPoseAt, type HeroDemoFrames, type TargetDemoFrames } from './beats/weaponDemoStaging'
import { buildWeaponDemoView, WEAPON_DEMO_BEAT_MS, WEAPON_DEMO_TOTAL_MS, weaponDemoPhaseAt, type WeaponDemoView } from './beats/weaponDemo'

export type StageClearCard = 'weapon_get' | 'weapon_demo' | 'results'

export type StageClearShowOptions = {
  /** The district the demo is staged in (its backdrop and one of its enemies); without it the demo is the plain band. */
  stageId?: string
  stageTitle: string
  /** What the boss-clear claim gave; null (a replayed stage) goes straight to the results. */
  reward: WeaponGetView | null
  results: StageResults
  onNext: () => void
}

export type StageClearDebugState = {
  card: StageClearCard | null
  cards: StageClearCard[]
  weaponGet: WeaponGetView | null
  results: StageResults | null
  holdRemainingMs: number | null
  portraitFrame: string | null
  iconFrame: string | null
  /** 13d, EVAL-P13-013: `render_game_to_text().victory.weaponDemo` (and `.weaponDemo` at the top level, main.ts). */
  weaponDemo: { weaponId: string; name: string; phase: string; elapsedMs: number; chargedMoveName: string | null } | null
}

const DEPTH = 18000
const HERO_PORTRAIT = portraitForSpeaker('hero')
/** The rank lands this long after the figures are up. */
const RANK_STAMP_MS = 600

/**
 * The victory path after the defeat dialogue (prompt 04 phase 4.2 items 3 and 5, part 12i, EVAL-P8-004; it replaces
 * the old victory modal): the full-frame weapon-get card (Enter continues), then the stage results, which run the
 * victory return on Enter or after RESULTS_HOLD_MS. Built at stage entry so it holds the entry snapshot the results
 * compare against. Presentation only: the claim already granted the reward.
 */
export class StageClearCards {
  readonly entry: StageEntrySnapshot
  private runEntry: StageRunEntry = { start: 'whole', damageBefore: 0 }
  private card: StageClearCard | null = null
  private shown: StageClearCard[] = []
  private options?: StageClearShowOptions
  private container?: Phaser.GameObjects.Container
  private unbind?: () => void
  private holdTimer?: Phaser.Time.TimerEvent
  private stampTimer?: Phaser.Time.TimerEvent
  private enteredAtMs = -1
  private portraitFrame: string | null = null
  private iconFrame: string | null = null
  private demoView: WeaponDemoView | null = null
  private demoElapsedMs = 0
  private demoNameText?: Phaser.GameObjects.Text
  private demoUseLineText?: Phaser.GameObjects.Text
  private demoPlainShot?: Phaser.GameObjects.Sprite
  private demoChargedShot?: Phaser.GameObjects.Sprite
  private demoChargeAura?: Phaser.GameObjects.Rectangle
  /** Real sprites (V11-16): the hero's idle and shoot frames and the district enemy's idle, hurt and death frames. */
  private demoHero?: { image: Phaser.GameObjects.Image; frames: HeroDemoFrames }
  private demoTarget?: { image: Phaser.GameObjects.Image; frames: TargetDemoFrames; baseX: number }

  constructor(private readonly scene: Phaser.Scene, entrySave: Parameters<typeof stageEntrySnapshot>[0]) {
    this.entry = stageEntrySnapshot(entrySave)
    // These cards are built before the scene places the hero; where the run starts is known once `create` is done.
    scene.events?.once?.(Phaser.Scenes.Events.CREATE, () => { this.runEntry = stageRunEntry(scene as RunEntryHost) })
  }

  /** Where this run began and the HP lost since. */
  runSoFar(): { start: StageRunStart; damageTaken: number } {
    return { start: this.runEntry.start, damageTaken: Math.max(0, damageTakenSoFar(this.scene as RunEntryHost) - this.runEntry.damageBefore) }
  }

  isOpen(): boolean {
    return this.card !== null
  }

  show(options: StageClearShowOptions): void {
    this.close()
    this.options = options
    this.shown = []
    // The fanfare finishes first; this bed carries the cards until Stage Select.
    AudioService.playMusic(this.scene, 'results')
    this.unbind = bindMenuConfirmCancel(this.scene, { onConfirm: () => this.confirm(), onCancel: () => this.confirm() })
    this.enter(options.reward ? 'weapon_get' : 'results')
  }

  /** Enter, Esc or a click. A second press in the frame a card opened (Esc is pause and cancel) is ignored. */
  confirm(): void {
    if (!this.card || this.scene.time.now === this.enteredAtMs) return
    if (this.card === 'weapon_get') {
      // A weapon (not an item or upgrade) demos its new move before the results (13d, EVAL-P13-013).
      this.enter(this.options?.reward?.kind === 'weapon' ? 'weapon_demo' : 'results')
      return
    }
    if (this.card === 'weapon_demo') {
      this.enter('results')
      return
    }
    InputActions.flushTransientState(this.scene)
    const next = this.options?.onNext
    this.destroy()
    next?.()
  }

  /** Per frame while the demo card is open (13d): the typewriter reveal and the scripted shots. A no-op otherwise. */
  update(deltaMs: number): void {
    if (this.card !== 'weapon_demo' || !this.demoView) return
    this.demoElapsedMs += Math.max(0, deltaMs)
    const phase = weaponDemoPhaseAt(this.demoElapsedMs)
    if (this.demoNameText) {
      const full = this.demoView.name
      this.demoNameText.setText(full.slice(0, typewriterVisibleChars(full.length, this.demoElapsedMs - WEAPON_DEMO_BEAT_MS.name)))
    }
    if ((phase === 'plain' || phase === 'charge' || phase === 'charged' || phase === 'useLine' || phase === 'done') && this.demoPlainShot && !this.demoPlainShot.getData('fired')) {
      this.demoPlainShot.setData('fired', true).setVisible(true)
      this.scene.tweens.add({ targets: this.demoPlainShot, x: this.demoPlainShot.x + 288, duration: DEMO_SHOT_FLIGHT_MS, ease: 'Linear' })
    }
    this.demoChargeAura?.setVisible(phase === 'charge')
    this.poseDemoSprites()
    if ((phase === 'charged' || phase === 'useLine' || phase === 'done') && this.demoChargedShot && !this.demoChargedShot.getData('fired')) {
      this.demoChargedShot.setData('fired', true).setVisible(true)
      this.scene.tweens.add({ targets: this.demoChargedShot, x: this.demoChargedShot.x + 288, duration: DEMO_SHOT_FLIGHT_MS, ease: 'Linear' })
    }
    if (this.demoUseLineText && (phase === 'useLine' || phase === 'done')) {
      const full = this.demoView.useLine
      this.demoUseLineText.setText(full.slice(0, typewriterVisibleChars(full.length, this.demoElapsedMs - WEAPON_DEMO_BEAT_MS.useLine)))
    }
  }

  destroy(): void {
    this.close()
    this.options = undefined
  }

  getDebugState(): StageClearDebugState {
    const hold = this.holdTimer && (this.card === 'results' || this.card === 'weapon_demo') ? Math.max(0, Math.round(this.holdTimer.getRemaining())) : null
    return {
      card: this.card,
      cards: [...this.shown],
      weaponGet: this.options?.reward ?? null,
      results: this.options?.results ?? null,
      holdRemainingMs: hold,
      portraitFrame: this.card === 'weapon_get' ? this.portraitFrame : null,
      iconFrame: this.card === 'weapon_get' ? this.iconFrame : null,
      weaponDemo:
        this.card === 'weapon_demo' && this.demoView
          ? {
              weaponId: this.demoView.weaponId,
              name: this.demoView.name,
              phase: weaponDemoPhaseAt(this.demoElapsedMs),
              elapsedMs: Math.round(this.demoElapsedMs),
              chargedMoveName: this.demoView.charged?.moveName ?? null
            }
          : null
    }
  }

  private close(): void {
    this.unbind?.()
    this.unbind = undefined
    this.stampTimer?.remove(false)
    this.stampTimer = undefined
    this.holdTimer?.remove(false)
    this.holdTimer = undefined
    this.container?.destroy(true)
    this.container = undefined
    this.card = null
    this.demoView = null
    this.demoElapsedMs = 0
    this.demoNameText = undefined
    this.demoUseLineText = undefined
    this.demoPlainShot = undefined
    this.demoChargedShot = undefined
    this.demoChargeAura = undefined
    this.demoHero = undefined
    this.demoTarget = undefined
  }

  private enter(card: StageClearCard): void {
    const options = this.options
    if (!options) return
    this.holdTimer?.remove(false)
    this.holdTimer = undefined
    this.container?.destroy(true)
    this.card = card
    this.shown.push(card)
    this.enteredAtMs = this.scene.time.now
    const container = this.scene.add.container(0, 0).setDepth(DEPTH).setScrollFactor(0)
    this.container = container
    container.add(this.backdrop())
    if (card === 'weapon_get' && options.reward) {
      this.drawWeaponGet(container, options.reward)
      AudioService.playSfx(WEAPON_GET_STING_SFX)
    } else if (card === 'weapon_demo' && options.reward) {
      this.drawWeaponDemo(container, options.reward)
      this.holdTimer = this.scene.time.delayedCall(WEAPON_DEMO_TOTAL_MS, () => this.confirm())
    } else {
      this.drawResults(container, options.stageTitle, options.results)
      this.holdTimer = this.scene.time.delayedCall(RESULTS_HOLD_MS, () => this.confirm())
    }
  }

  private backdrop(): Phaser.GameObjects.GameObject[] {
    const { width, height } = GAME_SIZE
    const back = this.scene.add.rectangle(width / 2, height / 2, width, height, MENU_COLORS.ink, 1).setInteractive()
    back.on('pointerdown', () => {
      AudioService.unlock()
      AudioService.playSfx('ui_confirm')
      this.confirm()
    })
    const band = this.scene.add.rectangle(width / 2, 22, width, 28, MENU_COLORS.navy, 1).setStrokeStyle(1, MENU_COLORS.cyan, 0.55)
    const footer = this.text(width / 2, height - 14, 'ENTER CONTINUE', 1, '#8faed8').setOrigin(0.5)
    return [back, band, footer]
  }

  private text(x: number, y: number, value: string, scale: PixelFontScale, color: string, wrapWidth?: number): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, value, {
      fontFamily: PIXEL_FONT,
      fontSize: pixelFontSize(scale),
      color,
      lineSpacing: 4,
      ...(wrapWidth ? { wordWrap: { width: wrapWidth, useAdvancedWrap: true } } : {})
    })
  }

  private drawWeaponGet(container: Phaser.GameObjects.Container, view: WeaponGetView): void {
    const { width } = GAME_SIZE
    const title = this.text(width / 2, 22, view.title, 2, '#7de8ff').setOrigin(0.5)
    const frame = this.scene.add.rectangle(64, 90, 76, 76, MENU_COLORS.panel, 1).setStrokeStyle(1, MENU_COLORS.cyan, 0.8)
    const callsign = this.text(64, 140, IDENTITY.HERO_CALLSIGN.toUpperCase(), 1, '#8faed8').setOrigin(0.5)
    container.add([title, frame, callsign])
    this.addPortrait(container)
    this.iconFrame = null
    let nameX = 112
    if (view.kind === 'weapon' && this.scene.textures.exists(HUD_ICONS_ATLAS.key)) {
      const iconFrame = weaponHudIconFrame(view.itemId)
      if (this.scene.textures.get(HUD_ICONS_ATLAS.key).has(iconFrame)) {
        container.add(this.scene.add.image(124, 62, HUD_ICONS_ATLAS.key, iconFrame).setDisplaySize(24, 24))
        this.iconFrame = iconFrame
        nameX = 144
      }
    }
    container.add(this.text(nameX, 62, view.name, 2, '#f5f8ff').setOrigin(0, 0.5))
    if (view.energy !== null) container.add(this.text(112, 88, `ENERGY ${view.energy}`, 1, '#f5f8ff').setOrigin(0, 0.5))
    if (view.switchHint) container.add(this.text(width - 24, 88, view.switchHint, 1, '#ffc857').setOrigin(1, 0.5))
    if (view.effect) container.add(this.text(112, 88, view.effect.toUpperCase(), 1, '#ffc857').setOrigin(0, 0.5))
    if (view.tutorial) container.add(this.text(112, 102, view.tutorial, 1, '#dbeafe', width - 136))
    if (view.registry) {
      const panel = this.scene.add.rectangle(width / 2, 186, width - 32, 50, MENU_COLORS.navy, 0.95).setStrokeStyle(1, MENU_COLORS.blue, 0.7)
      const speaker = this.text(24, 168, view.registry.speakerName.toUpperCase(), 1, '#7de8ff')
      const line = this.text(24, 182, view.registry.text, 1, '#f5f8ff', width - 48)
      container.add([panel, speaker, line])
    }
  }

  /** WREN's portrait from the dialogue atlas (loaded on first use; a card shown before it arrives gets it when it does). */
  private addPortrait(container: Phaser.GameObjects.Container): void {
    this.portraitFrame = null
    if (!HERO_PORTRAIT) return
    const place = () => {
      if (this.container !== container || this.card !== 'weapon_get') return
      container.add(this.scene.add.image(64, 90, PORTRAIT_ATLAS_KEY, HERO_PORTRAIT).setDisplaySize(72, 72))
      this.portraitFrame = HERO_PORTRAIT
    }
    if (this.scene.textures.exists(PORTRAIT_ATLAS_KEY)) place()
    else ensurePortraitAtlas(this.scene, place)
  }

  /**
   * A plain band (13d, EVAL-P13-013): the hero fires the weapon at a target dummy, then its charged form,
   * while the name and a one-line use type out (`update`, driven by the real `resolvePlayerShot` script in
   * `weaponDemo.ts`). Grants nothing (rule 8): these are decorative sprites in this card's own container,
   * never the live ProjectileSystem or player energy.
   */
  private drawWeaponDemo(container: Phaser.GameObjects.Container, reward: WeaponGetView): void {
    const { width, height } = GAME_SIZE
    const demo = buildWeaponDemoView(reward.itemId)
    this.demoView = demo
    this.demoElapsedMs = 0
    const title = this.text(width / 2, 22, 'WEAPON DEMO', 2, '#7de8ff').setOrigin(0.5)
    const laneY = height / 2 + 6
    const heroX = 72
    const dummyX = width - 72
    const sprites = this.demoSprites()
    const bandHeight = sprites ? 96 : 64
    const floorY = laneY + bandHeight / 2 - 8
    /** Where a shot leaves: the hero's muzzle height on its floor, or the band's middle for the plain band. */
    const shotY = sprites ? floorY - 22 : laneY
    const band = this.scene.add.rectangle(width / 2, laneY, width - 32, bandHeight, MENU_COLORS.panel, 1).setStrokeStyle(1, MENU_COLORS.cyan, 0.6)
    container.add(band)
    this.demoNameText = this.text(width / 2, 48, '', 2, '#f5f8ff').setOrigin(0.5)
    this.demoUseLineText = this.text(width / 2, laneY + (sprites ? 56 : 46), '', 1, '#dbeafe', width - 64).setOrigin(0.5, 0)
    if (sprites) {
      // The district's own backdrop behind the band, the hero on its floor and one of its enemies as the target.
      container.add(this.demoBackdrop(sprites.stageId, width / 2, laneY, width - 34, bandHeight - 2))
      container.add(this.scene.add.rectangle(width / 2, floorY + 4, width - 34, 10, 0x0a1220, 0.9))
      const hero = this.scene.add.image(heroX, floorY, PLAYER_ATLAS_KEY, sprites.hero.idle).setOrigin(0.5, 1)
      const target = this.scene.add.image(dummyX, floorY, sprites.target.atlas, sprites.target.idle).setOrigin(0.5, 1).setFlipX(true)
      this.demoHero = { image: hero, frames: sprites.hero }
      this.demoTarget = { image: target, frames: sprites.target, baseX: dummyX }
      container.add([hero, target, this.demoNameText, this.demoUseLineText])
    } else {
      const hero = this.scene.add.rectangle(heroX, laneY, 14, 28, 0xdbeafe, 1)
      const dummy = this.scene.add.rectangle(dummyX, laneY, 18, 28, 0x3a4a68, 1).setStrokeStyle(1, 0xff6677, 0.9)
      const dummyLabel = this.text(dummyX, laneY + 24, 'DUMMY', 1, '#ff98a0').setOrigin(0.5)
      container.add([hero, dummy, dummyLabel, this.demoNameText, this.demoUseLineText])
    }
    container.add(title)

    const tint = getWeaponConfig(demo.weaponId).tint
    this.demoChargeAura = this.scene.add.rectangle(heroX, sprites ? floorY - 24 : laneY, 30, 36, tint ?? 0x9fe8ff, 0.35).setVisible(false)
    container.add(this.demoChargeAura)

    const atlasHasFrame = (group: string) => {
      const key = weaponArtTextureKey(group)
      return this.scene.textures.exists(key) && this.scene.textures.get(key).has(weaponArtFrame(group, 0))
    }
    if (atlasHasFrame(demo.plain.artGroup)) {
      this.demoPlainShot = this.scene.add
        .sprite(heroX + 18, shotY, weaponArtTextureKey(demo.plain.artGroup), weaponArtFrame(demo.plain.artGroup, 0))
        .setVisible(false)
      container.add(this.demoPlainShot)
    }
    if (demo.charged && atlasHasFrame(demo.charged.artGroup)) {
      this.demoChargedShot = this.scene.add
        .sprite(heroX + 18, shotY, weaponArtTextureKey(demo.charged.artGroup), weaponArtFrame(demo.charged.artGroup, 0))
        .setScale(1.15)
        .setVisible(false)
      container.add(this.demoChargedShot)
    }
  }

  /** The hero's and the district enemy's real frames when both are loaded; null keeps the plain band. */
  private demoSprites(): { stageId: CampaignStageId; hero: HeroDemoFrames; target: TargetDemoFrames } | null {
    const stageId = this.options?.stageId as CampaignStageId | undefined
    const { textures } = this.scene
    if (!stageId || !textures.exists(PLAYER_ATLAS_KEY)) return null
    const hero = heroDemoFrames(textures.get(PLAYER_ATLAS_KEY).getFrameNames())
    const target = pickDemoTarget(getCampaignStage(stageId).enemyMarkers, (typeKey) => (textures.exists(`atlas_${typeKey}`) ? textures.get(`atlas_${typeKey}`).getFrameNames() : null))
    return hero && target ? { stageId, hero, target } : null
  }

  /** The stage's background layers, cropped to the band (`tileSprite` shows only its own size), over its base colour. */
  private demoBackdrop(stageId: CampaignStageId, x: number, y: number, w: number, h: number): Phaser.GameObjects.GameObject[] {
    const { background } = getCampaignStage(stageId).arena
    const parts: Phaser.GameObjects.GameObject[] = [this.scene.add.rectangle(x, y, w, h, Phaser.Display.Color.HexStringToColor(background.baseColor).color, 1)]
    for (const layer of background.layers) {
      if (!this.scene.textures.exists(layer.key)) continue
      const source = this.scene.textures.get(layer.key).getSourceImage()
      const tile = this.scene.add.tileSprite(x, y, w, h, layer.key).setAlpha(layer.alpha ?? 1)
      tile.tilePositionY = Math.max(0, source.height - h)
      if (layer.tint !== undefined) tile.setTint(layer.tint)
      parts.push(tile)
    }
    return parts
  }

  /** Hero and target take their frame for this moment of the script (`weaponDemoStaging.ts`). */
  private poseDemoSprites(): void {
    const { demoHero: hero, demoTarget: target } = this
    if (hero) hero.image.setFrame(heroPoseAt(this.demoElapsedMs) === 'shoot' ? hero.frames.shoot : hero.frames.idle)
    if (target) {
      const pose = targetPoseAt(this.demoElapsedMs, target.frames.death.length)
      const frame = pose.frame === 'idle' ? target.frames.idle : pose.frame === 'hurt' ? target.frames.hurt : target.frames.death[pose.frame]
      target.image.setFrame(frame).setX(target.baseX + pose.shakeX).setAlpha(pose.alpha)
    }
  }

  /** Time against the best, secrets, deaths, and the rank stamped on the right a beat later (V11-07). */
  private drawResults(container: Phaser.GameObjects.Container, stageTitle: string, results: StageResults): void {
    const { width } = GAME_SIZE
    const title = this.text(width / 2, 22, 'STAGE CLEAR', 2, '#7de8ff').setOrigin(0.5)
    const stage = this.text(width / 2, 50, `${stageTitle}  ·  ${results.difficulty}`.toUpperCase(), 1, '#8faed8').setOrigin(0.5)
    container.add([title, stage])
    const valueX = 292
    const rows: Array<[string, string, string]> = [
      ['TIME', results.timeLabel, '#ffc857'],
      ['SECRETS', `${results.secretsHeld}/${results.secretsTotal}`, '#7de8ff'],
      ['DEATHS', String(results.livesUsed), '#7de8ff']
    ].filter(([label]) => label !== 'SECRETS' || results.secretsTotal > 0) as Array<[string, string, string]>
    rows.forEach(([label, value, color], index) => {
      const y = index === 0 ? 86 : 104 + index * 34
      container.add(this.text(36, y, label, 2, '#f5f8ff').setOrigin(0, 0.5))
      container.add(this.text(valueX, y, value, 2, color).setOrigin(1, 0.5))
    })
    container.add(this.text(valueX, 104, results.bestLine, 1, results.newBest ? '#ffc857' : '#8faed8').setOrigin(1, 0.5))
    const rankX = 370
    container.add([
      this.scene.add.rectangle(rankX, 130, 92, 108, MENU_COLORS.navy, 1).setStrokeStyle(1, MENU_COLORS.cyan, 0.55),
      this.text(rankX, 88, 'RANK', 1, '#8faed8').setOrigin(0.5)
    ])
    const letter = this.text(rankX + 4, 136, results.rank, 4, RANK_COLORS[results.rank]).setFontSize(64).setOrigin(0.5).setName('stage-rank').setScale(1.75).setAlpha(0)
    container.add(letter)
    this.stampTimer = this.scene.time.delayedCall(RANK_STAMP_MS, () => {
      letter.setAlpha(1)
      AudioService.playSfx('ui_confirm')
      // Tweens run on the wall clock, so a stepped capture would catch the letter mid-stamp.
      if (AUTOMATION.enabled) letter.setScale(1)
      else this.scene.tweens.add({ targets: letter, scale: 1, duration: 140, ease: 'Quad.In' })
    })
    showSaveNotice(this.scene)
  }
}
