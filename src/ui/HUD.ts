/** The HUD rails (V11-10): hero health and weapon energy at the left edge, the boss at the right, floating over the playfield. */
import Phaser from 'phaser'
import { IDENTITY } from '../content/identity'
import { PIXEL_FONT, PIXEL_FONT_PX } from './pixelFont'
import { GAME_WIDTH } from '../config/renderPolicy'
import {
  ENERGY_CELLS, getHudLayout, healthCellCount, healthTone, HUD_DEPTH, litCells, nextHudAlpha, railCellOrigin, RailTrail, rectsOverlap,
  type HudRail, type HudRect
} from './hudLayout'
import { blendOpaqueColor } from '../stage/stageGeometry'
import { BakedGraphics } from './BakedGraphics'
import { getRenderScale } from '../config/hdRender'
import { HUD_ICONS_ATLAS, weaponHudIconFrame } from '../projectiles/weaponArt'
import AudioService from '../audio'
import { Settings } from '../systems/Settings'
import { isLowHp, LOW_HP_BEEP_SFX, LowHpPulse, type LowHpSnapshot } from './beats/lowHp'
import { PORTRAIT_ATLAS_KEY } from './dialoguePortraits'
import { ensurePortraitAtlas } from './portraitAtlasLoader'
import { bossPortraitFrameForLabel } from './hudBossPortrait'
import { steadyUnderShake } from './steadyOverlay'

type HudText = Phaser.GameObjects.BitmapText | Phaser.GameObjects.Text
type HudScene = Phaser.Scene & {
  player?: Phaser.GameObjects.Sprite & { body?: { x: number; y: number; width: number; height: number } | null }
  dialogueOverlay?: { isActive(): boolean }
}

const PLATE_COLOR = 0x030913
const PLATE_ALPHA = 0.7
const HERO_LINE = 0x4c7da8
const BOSS_LINE = 0xa8485a
const EMPTY_CELL = 0x12263c
const TRAIL_COLOR = 0xffffff
const BOSS_COLOR = 0xff6677
const HEALTH_COLORS = { good: 0x63ff88, warn: 0xffc24a, danger: 0xff5148 } as const
/** The logo's relay ring, 12x12: `#` red, `o` its lit edge. */
const EMBLEM = ['....oooo....', '..oo####oo..', '.o##....##o.', '.o#......#o.', 'o#...##...#o', 'o#..#oo#..#o', 'o#..#oo#..#o', 'o#...##...#o', '.o#......#o.', '.o##....##o.', '..oo####oo..', '....oooo....']
/** The hero's frames rise this far above the compact body. */
const HERO_ART_ABOVE_BODY = 24

export class HUD {
  private readonly scene: HudScene
  /** Hero and boss groups fade apart: the hero is usually behind one of them at most. */
  private readonly heroGroup: Phaser.GameObjects.Container
  private readonly bossGroup: Phaser.GameObjects.Container
  // Rails are baked into textures (see BakedGraphics): drawn live, the old bars cost about 4ms a frame.
  private readonly gEmblem: BakedGraphics
  private readonly gPlayer: BakedGraphics
  private readonly gWeapon: BakedGraphics
  private readonly gBoss: BakedGraphics
  private readonly heroPlate: Phaser.GameObjects.Rectangle
  private readonly bossPlate: Phaser.GameObjects.Rectangle
  private readonly tPlayer: HudText
  private readonly tLives: HudText
  private readonly tWeapon: HudText
  private readonly tBoss: HudText
  /** The equipped weapon's `hud_icons_v1` icon at the head of the energy rail (prompt 07 phase 7.3). */
  private weaponIcon?: Phaser.GameObjects.Image
  private playerSnapshot = { current: 0, max: 1 }
  private weaponSnapshot = { current: 0, max: 1 }
  private bossSnapshot = { current: 0, max: 1 }
  private readonly trails = { player: new RailTrail(), boss: new RailTrail() }
  /** Hidden until beginBossCombat calls setBossBarVisible(true): no boss framing before the fight starts. */
  private bossBarVisible = false
  private weaponColor = 0x58d8ff
  /** The Buster spends nothing, so its energy rail stays off. */
  private energyRailVisible = false
  /** What each rail last baked (cells, colour and render scale). */
  private drawnRails = new WeakMap<BakedGraphics, string>()
  /** Low HP (part 12i): the health rail pulses and a soft beep plays every 1.5 s at or under 25%; off under Reduced Flashing. */
  private readonly lowHp = new LowHpPulse()
  /** Part 12i (EVAL-P8-003): the boss's portrait at the head of its rail. */
  private bossPortrait?: Phaser.GameObjects.Image
  private bossPortraitFrame: string | null = null
  /** The intro's bar fill (prompt 07 phase 7.2 item 4): a fraction caps the drawn rail; null draws the HP. `bossSnapshot` stays the HP. */
  private bossBarFill: number | null = null
  /** The scene shut down: its objects are gone, but the next run's `create` still writes a weapon name here before it builds a new HUD. */
  private retired = false

  constructor(scene: Phaser.Scene) {
    this.scene = scene
    this.heroGroup = scene.add.container(0, 0).setScrollFactor(0).setDepth(HUD_DEPTH)
    this.bossGroup = scene.add.container(0, 0).setScrollFactor(0).setDepth(HUD_DEPTH).setVisible(false)
    const layout = getHudLayout(GAME_WIDTH)

    const plate = () => scene.add.rectangle(0, 0, 1, 1, PLATE_COLOR, PLATE_ALPHA).setOrigin(0, 0)
    this.heroPlate = plate()
    this.bossPlate = plate()
    this.gEmblem = new BakedGraphics(scene, 'hud-baked-emblem')
    this.gPlayer = new BakedGraphics(scene, 'hud-baked-player-bar')
    this.gWeapon = new BakedGraphics(scene, 'hud-baked-weapon-bar')
    this.gBoss = new BakedGraphics(scene, 'hud-baked-boss-bar')
    this.heroGroup.add([this.heroPlate, this.gEmblem.image, this.gPlayer.image, this.gWeapon.image])
    this.bossGroup.add([this.bossPlate, this.gBoss.image])

    if (scene.textures.exists(HUD_ICONS_ATLAS.key)) {
      const icon = layout.weaponIcon
      this.weaponIcon = scene.add
        .image(icon.x + icon.width / 2, icon.y + icon.height / 2, HUD_ICONS_ATLAS.key, weaponHudIconFrame('Buster'))
        .setDisplaySize(icon.width, icon.height)
      this.heroGroup.add(this.weaponIcon)
    }
    this.tPlayer = this.makeText(layout.heroLabel.x, layout.heroLabel.y, IDENTITY.HERO_CALLSIGN, 0)
    this.tLives = this.makeText(layout.heroLabel.x, layout.heroLabel.y, '×3', 0)
    this.tWeapon = this.makeText(layout.weaponLabel.x, layout.weaponLabel.y, 'BUSTER', 0)
    this.heroGroup.add([this.tPlayer, this.tLives, this.tWeapon])
    this.tBoss = this.makeText(layout.bossLabel.x, layout.bossLabel.y, '???', 1)
    this.bossGroup.add(this.tBoss)
    this.drawEmblem()
    this.fitPlates()
    steadyUnderShake(scene, [this.heroGroup, this.bossGroup])

    // A lost and restored WebGL context empties every DynamicTexture; bake the rails again.
    const rebake = () => this.resize()
    scene.game.renderer?.on?.('restorewebgl', rebake)
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this)
    scene.events.once('shutdown', () => {
      this.retired = true
      scene.game.renderer?.off?.('restorewebgl', rebake)
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this)
    })
  }

  private makeText(x: number, y: number, value: string, originX: number): HudText {
    if (this.scene.cache.bitmapFont.exists('font')) {
      const text = this.scene.add.bitmapText(x, y, 'font', value, PIXEL_FONT_PX).setTint(0xdcf2ff).setOrigin(originX, 0)
      text.setLetterSpacing(1)
      return text
    }
    return this.scene.add
      .text(x, y, value, { fontFamily: PIXEL_FONT, fontSize: `${PIXEL_FONT_PX}px`, color: '#dcf2ff' })
      .setOrigin(originX, 0)
      .setLetterSpacing(1)
  }

  setNames(playerName: string, bossName: string): void {
    this.tPlayer.setText(this.truncateLabel(playerName.toUpperCase(), 16))
    this.tBoss.setText(this.truncateLabel(bossName.toUpperCase(), 16))
    this.bossPortraitFrame = bossPortraitFrameForLabel(bossName)
    this.refreshBossPortrait()
    this.fitPlates()
  }

  setWeaponName(weaponName: string): void {
    this.tWeapon.setText(this.truncateLabel(weaponName.toUpperCase(), 16))
    this.fitPlates()
  }

  /** Shows the weapon's HUD icon (the Buster's for an unknown id), and the energy rail for a weapon that spends energy. */
  setWeaponIcon(weaponId: string): void {
    const frame = weaponHudIconFrame(weaponId)
    if (this.weaponIcon && this.scene.textures.get(HUD_ICONS_ATLAS.key).has(frame)) this.weaponIcon.setFrame(frame)
    this.energyRailVisible = weaponId !== 'Buster'
    this.gWeapon.image.setVisible(this.energyRailVisible)
  }

  /** Where the weapon icon is and which frame it draws (smoke 12 reads it). */
  getWeaponIconState(): { frame: string; x: number; y: number; size: number; labelRight: number } | null {
    if (!this.weaponIcon) return null
    return {
      frame: String(this.weaponIcon.frame?.name ?? ''),
      x: this.weaponIcon.x,
      y: this.weaponIcon.y,
      size: Math.round(this.weaponIcon.displayWidth),
      labelRight: Math.round(this.tWeapon.x + this.tWeapon.width)
    }
  }

  setWeaponColor(color?: number): void {
    this.weaponColor = typeof color === 'number' ? color : 0x58d8ff
    this.updateWeapon(this.weaponSnapshot.current, this.weaponSnapshot.max)
  }

  setLives(n: number): void {
    this.tLives.setText(`×${Math.max(0, n)}`)
    this.fitPlates()
  }

  /** The low-HP pulse and beep state (smoke 45 reads it). */
  getLowHpState(): LowHpSnapshot {
    return this.lowHp.snapshot()
  }

  private tick(_time: number, deltaMs: number): void {
    this.tickLowHp(deltaMs)
    this.drawPlayerRail(deltaMs)
    if (this.bossBarVisible) this.drawBossRail(deltaMs)
    this.tickVisibility(deltaMs)
  }

  /** Dialogue takes the top of the screen, so the rails step aside; a group with the hero behind it goes translucent. */
  private tickVisibility(deltaMs: number): void {
    const talking = Boolean(this.scene.dialogueOverlay?.isActive())
    this.heroGroup.setVisible(!talking)
    this.bossGroup.setVisible(!talking && this.bossBarVisible)
    const hero = this.heroOnScreen()
    const covers = (rects: HudRect[]) => hero !== null && rects.some((rect) => rectsOverlap(hero, rect, 2))
    const layout = getHudLayout(GAME_WIDTH, this.playerSnapshot.max)
    const heroRects = [layout.health.frame, this.plateRect(this.heroPlate), ...(this.energyRailVisible ? [layout.energy.frame] : [])]
    this.heroGroup.setAlpha(nextHudAlpha(this.heroGroup.alpha, covers(heroRects), deltaMs))
    this.bossGroup.setAlpha(nextHudAlpha(this.bossGroup.alpha, this.bossBarVisible && covers([layout.boss.frame, this.plateRect(this.bossPlate)]), deltaMs))
  }

  /** The hero's art in screen game px, or null without one. */
  private heroOnScreen(): HudRect | null {
    const body = this.scene.player?.active ? this.scene.player.body : null
    if (!body) return null
    const { scrollX, scrollY } = this.scene.cameras.main
    return { x: body.x - scrollX - 4, y: body.y - scrollY - HERO_ART_ABOVE_BODY, width: body.width + 8, height: body.height + HERO_ART_ABOVE_BODY }
  }

  private plateRect(plate: Phaser.GameObjects.Rectangle): HudRect {
    return { x: plate.x, y: plate.y, width: plate.width, height: plate.height }
  }

  /** The pulse holds (and the rail is solid) while the world is paused, frozen or in hit-stop. */
  private tickLowHp(deltaMs: number): void {
    const world = (this.scene as Phaser.Scene & { physics?: { world?: { isPaused?: boolean } } }).physics?.world
    const { current, max } = this.playerSnapshot
    // Settings reads storage, so only at low HP.
    const reducedFlashing = isLowHp(current, max) && Settings.get().reducedFlashing
    const frame = this.lowHp.tick(deltaMs, { current, max, live: world?.isPaused !== true, reducedFlashing })
    if (this.gPlayer.image.alpha !== frame.alpha) this.gPlayer.image.setAlpha(frame.alpha)
    if (frame.beep) AudioService.playSfx(LOW_HP_BEEP_SFX)
  }

  /** Whole-pixel fills only, so a rail is the same at every render scale. Bakes when something changed. */
  private drawRail(layer: BakedGraphics, rail: HudRail, lit: number, trail: number, fill: number, line: number): void {
    const signature = `${rail.cells},${lit},${trail},${fill},${getRenderScale().scale}`
    if (this.drawnRails.get(layer) === signature) return
    this.drawnRails.set(layer, signature)
    const g = layer.graphics
    const { frame, cell } = rail
    g.clear()
    g.fillStyle(PLATE_COLOR, PLATE_ALPHA).fillRect(frame.x, frame.y, frame.width, frame.height)
    g.fillStyle(line, 1)
    g.fillRect(frame.x + 1, frame.y, frame.width - 2, 1).fillRect(frame.x + 1, frame.y + frame.height - 1, frame.width - 2, 1)
    g.fillRect(frame.x, frame.y + 1, 1, frame.height - 2).fillRect(frame.x + frame.width - 1, frame.y + 1, 1, frame.height - 2)
    for (let index = 0; index < rail.cells; index += 1) {
      const color = index < lit ? fill : index < trail ? TRAIL_COLOR : EMPTY_CELL
      const at = railCellOrigin(rail, index)
      g.fillStyle(color, 1).fillRect(at.x, at.y, cell.width, cell.height)
      // A lit top row gives each cell an edge; pre-blended, because the two renderers round a live alpha apart.
      if (index < lit) g.fillStyle(blendOpaqueColor(fill, 0xffffff, 0.45), 1).fillRect(at.x, at.y, cell.width, 1)
    }
    layer.bake(frame)
  }

  private drawEmblem(): void {
    const { emblem } = getHudLayout(GAME_WIDTH)
    const g = this.gEmblem.graphics
    g.clear()
    EMBLEM.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel !== '.') g.fillStyle(pixel === 'o' ? 0xff8f7a : 0xd8303c, 1).fillRect(emblem.x + x, emblem.y + y, 1, 1)
    }))
    this.gEmblem.bake(emblem)
  }

  private drawPlayerRail(deltaMs = 0): void {
    const { current, max } = this.playerSnapshot
    const lit = litCells(current, max, healthCellCount(max))
    this.drawRail(this.gPlayer, getHudLayout(GAME_WIDTH, max).health, lit, this.trails.player.tick(deltaMs, lit), HEALTH_COLORS[healthTone(current, max)], HERO_LINE)
  }

  private drawBossRail(deltaMs = 0): void {
    const { current, max } = this.bossSnapshot
    const rail = getHudLayout(GAME_WIDTH).boss
    const hp = litCells(current, max, rail.cells)
    const lit = this.bossBarFill === null ? hp : Math.min(hp, litCells(this.bossBarFill, 1, rail.cells))
    const trail = this.bossBarFill === null ? this.trails.boss.tick(deltaMs, lit) : this.trails.boss.reset(lit)
    this.drawRail(this.gBoss, rail, lit, trail, BOSS_COLOR, BOSS_LINE)
  }

  updatePlayerHp(cur: number, max: number): void {
    // A new maximum rebuilds the rail; its old cells are not a hit.
    if (max !== this.playerSnapshot.max) this.trails.player.reset(0)
    this.playerSnapshot = { current: cur, max }
    this.drawPlayerRail()
  }

  updateWeapon(cur: number, max: number): void {
    this.weaponSnapshot = { current: cur, max }
    const lit = litCells(cur, max, ENERGY_CELLS)
    this.drawRail(this.gWeapon, getHudLayout(GAME_WIDTH).energy, lit, lit, this.weaponColor, HERO_LINE)
    this.gWeapon.image.setVisible(this.energyRailVisible)
  }

  updateBossHp(cur: number, max: number): void {
    this.bossSnapshot = { current: cur, max }
    this.drawBossRail()
  }

  setBossBarFill(fraction: number | null): void {
    this.bossBarFill = fraction === null ? null : Math.max(0, Math.min(1, fraction))
    this.updateBossHp(this.bossSnapshot.current, this.bossSnapshot.max)
  }

  /** The boss rail, name and portrait hide as one unit until the fight starts. */
  setBossBarVisible(visible: boolean): void {
    this.bossBarVisible = visible
    this.bossGroup.setVisible(visible)
    this.refreshBossPortrait()
  }

  /** The portrait atlas loads on first use (the boss intro's dialogue usually has it in already). */
  private refreshBossPortrait(): void {
    const frame = this.bossPortraitFrame
    if (!this.bossBarVisible || frame === null) {
      this.bossPortrait?.setVisible(false)
      return
    }
    if (!this.scene.textures.exists(PORTRAIT_ATLAS_KEY)) {
      ensurePortraitAtlas(this.scene, () => this.refreshBossPortrait())
      return
    }
    if (!this.scene.textures.get(PORTRAIT_ATLAS_KEY).has(frame)) return
    const badge = getHudLayout(GAME_WIDTH).bossPortrait
    if (!this.bossPortrait) {
      this.bossPortrait = this.scene.add.image(badge.x, badge.y, PORTRAIT_ATLAS_KEY, frame).setOrigin(0, 0).setName('hud-boss-portrait')
      this.bossGroup.add(this.bossPortrait)
    }
    this.bossPortrait.setFrame(frame).setDisplaySize(badge.width, badge.height).setVisible(true)
  }

  getBossPortraitDebug(): { visible: boolean; frame: string | null } {
    const visible = Boolean(this.bossBarVisible && this.bossPortrait?.visible)
    return { visible, frame: visible ? this.bossPortraitFrame : null }
  }

  /** Bakes everything again: the render scale changed, or the WebGL context came back empty. */
  resize(): void {
    this.drawnRails = new WeakMap()
    this.drawEmblem()
    this.drawPlayerRail()
    this.updateWeapon(this.weaponSnapshot.current, this.weaponSnapshot.max)
    this.drawBossRail()
  }

  /** The lives follow the hero's name; each plate is as wide as the text on it. */
  private fitPlates(): void {
    // Measuring a destroyed BitmapText throws, which stopped every second stage from loading.
    if (this.retired) return
    const { heroLabel, bossLabel } = getHudLayout(GAME_WIDTH)
    this.tLives.setX(Math.round(heroLabel.x + this.tPlayer.width + 5))
    const right = Math.ceil(Math.max(this.tLives.x + this.tLives.width, this.tWeapon.x + this.tWeapon.width))
    this.heroPlate.setPosition(heroLabel.x - 3, heroLabel.y - 2).setSize(right - heroLabel.x + 5, 21)
    const bossWidth = Math.ceil(this.tBoss.width)
    this.bossPlate.setPosition(bossLabel.x - bossWidth - 3, bossLabel.y - 2).setSize(bossWidth + 5, 11)
  }

  private truncateLabel(text: string, maxChars: number): string {
    return text.length <= maxChars ? text : `${text.slice(0, Math.max(1, maxChars - 1))}…`
  }
}
