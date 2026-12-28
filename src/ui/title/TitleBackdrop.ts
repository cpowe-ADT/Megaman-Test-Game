import Phaser from 'phaser'
import { GAME_SIZE } from '../../config/renderPolicy'
import { STAGE_BACKGROUND_ASSETS } from '../../content/stageBackgroundCatalog'
import { shouldFlipPlayerSpriteForFacing } from '../../player/config'
import { districtPreviewPlan, liftTint } from '../stageSelect/districtPreview'
import { ATTRACT_BEAT_IDS, attractFrame, attractKeysToEvict, attractLayerKeys, rooftopAlpha, TITLE_KEYART } from './titleAttract'

const HERO_ATLAS_KEY = 'atlas_player_main'
const SHADE_KEY = 'title_shade'
/** Relay rooftop (style sheet relay row): shadow body, base band, edge on the walkable top. Right side, clear of the menu. */
const ROOF = { top: 206, width: 112, shadow: 0x1c2e47, base: 0x304a6d, edge: 0x5c7fa8, amber: 0xf2a93b }
/** The Title shows the districts brighter than a stage does (a stage darkens them behind its tiles). */
const TINT_LIFT = 0.35
/** The key art's two lights: OMEGA's red eye on the tower and the roof lamp beside the hero. */
const KEYART_LIGHTS = [{ x: 218, y: 84, radius: 5, color: 0xff4a3a }, { x: 382, y: 179, radius: 7, color: 0xffc04a }]

export type TitleBackdropState = { beat: number; stageId: string; fade: number; built: string[]; elapsedMs: number }

/**
 * The Title backdrop (part 12i, EVAL-P8-003; V11-08): the drawn key art, and, once the Title has been left alone, the
 * attract cycle's districts cross-fading over it with the game's own hero on a rooftop (`titleAttract.ts`). A soft
 * dark gradient on the left keeps the menu readable over all of them.
 * Loading and eviction: the key art loads in `Title.preload`; each district loads 2 s before its beat and is dropped
 * once its beat has faded out; `destroy()` (Title shutdown) drops every one of them, the key art included.
 */
export class TitleBackdrop {
  private readonly beats = new Map<string, { container: Phaser.GameObjects.Container; strips: { sprite: Phaser.GameObjects.TileSprite; drift: number }[] }>()
  private readonly requested = new Set<string>()
  private readonly rooftop: Phaser.GameObjects.Container
  private elapsedMs = 0
  private destroyed = false

  constructor(private readonly scene: Phaser.Scene) {
    this.rooftop = this.buildRooftop()
    this.buildShade()
    this.update(0)
  }

  /** Jumps the cycle (automation and captures; a press on the Title calls it with 0 to bring the key art back). */
  seek(elapsedMs: number): void {
    this.elapsedMs = Math.max(0, elapsedMs)
    this.update(0)
  }

  update(deltaMs: number): void {
    if (this.destroyed) return
    this.elapsedMs += Math.max(0, deltaMs)
    const frame = attractFrame(this.elapsedMs)
    frame.resident.forEach((beatId) => this.ensureBeat(beatId))
    this.beats.forEach((beat, beatId) => {
      if (!frame.resident.includes(beatId)) {
        beat.container.destroy(true)
        this.beats.delete(beatId)
        return
      }
      const onScreen = beatId === frame.stageId
      const under = beatId === ATTRACT_BEAT_IDS[frame.previous] && !onScreen
      beat.container.setVisible(onScreen || under).setAlpha(onScreen ? frame.fade : 1).setDepth(onScreen ? -19 : -20)
      beat.strips.forEach((strip) => { strip.sprite.tilePositionX += (strip.drift * deltaMs) / 1000 })
    })
    this.rooftop.setAlpha(rooftopAlpha(frame)).setVisible(this.rooftop.alpha > 0)
    const keys = this.scene.textures.getTextureKeys()
    attractKeysToEvict(keys, this.elapsedMs).forEach((key) => {
      this.scene.textures.remove(key)
      this.requested.delete(key)
    })
  }

  getDebugState(): TitleBackdropState {
    const frame = attractFrame(this.elapsedMs)
    return { beat: frame.beat, stageId: frame.stageId, fade: Math.round(frame.fade * 100) / 100, built: [...this.beats.keys()], elapsedMs: Math.round(this.elapsedMs) }
  }

  destroy(): void {
    this.destroyed = true
    this.beats.forEach((beat) => beat.container.destroy(true))
    this.beats.clear()
    ;[SHADE_KEY, ...ATTRACT_BEAT_IDS.flatMap(attractLayerKeys)].forEach((key) => {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
    })
  }

  /** Builds the beat once its art exists; queues what is missing otherwise. */
  private ensureBeat(beatId: string): void {
    if (this.beats.has(beatId)) return
    if (beatId === TITLE_KEYART.id) {
      if (this.scene.textures.exists(TITLE_KEYART.key)) this.beats.set(beatId, { container: this.buildKeyArt(), strips: [] })
      return
    }
    const plan = districtPreviewPlan(beatId)
    const missing = plan.layers.filter((layer) => !this.scene.textures.exists(layer.key))
    if (missing.length > 0) {
      missing.forEach((layer) => {
        const asset = STAGE_BACKGROUND_ASSETS.find((entry) => entry.key === layer.key)
        if (!asset || this.requested.has(layer.key)) return
        this.requested.add(layer.key)
        this.scene.load.image(layer.key, asset.path)
      })
      if (!this.scene.load.isLoading()) this.scene.load.start()
      return
    }
    const { width, height } = GAME_SIZE
    const base = this.scene.add.rectangle(0, 0, width, height, Phaser.Display.Color.HexStringToColor(plan.baseColor).color).setOrigin(0, 0)
    const strips = plan.layers.map((layer) => {
      const sprite = this.scene.add.tileSprite(0, layer.y, width, Math.max(16, height - layer.y), layer.key).setOrigin(0, 0)
      sprite.setTint(liftTint(layer.tint, TINT_LIFT)).setAlpha(layer.alpha)
      return { sprite, drift: layer.driftPxPerS }
    })
    const container = this.scene.add.container(0, 0, [base, ...strips.map((strip) => strip.sprite)]).setDepth(-20).setVisible(false)
    this.beats.set(beatId, { container, strips })
  }

  /** The still, with its two lamps breathing slowly (a 1.6 s swell, never a flash). */
  private buildKeyArt(): Phaser.GameObjects.Container {
    const image = this.scene.add.image(0, 0, TITLE_KEYART.key).setOrigin(0, 0)
    const lights = KEYART_LIGHTS.map((light) => {
      const glow = this.scene.add.circle(light.x, light.y, light.radius, light.color, 0.34)
      this.scene.tweens.add({ targets: glow, alpha: 0.25, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
      return glow
    })
    return this.scene.add.container(0, 0, [image, ...lights]).setDepth(-20)
  }

  /** Dark on the left behind the menu and along the foot behind the subtitle, clear by the middle. A drawn texture, so both renderers show the same ramp. */
  private buildShade(): void {
    const { width, height } = GAME_SIZE
    if (!this.scene.textures.exists(SHADE_KEY)) {
      const canvas = this.scene.textures.createCanvas(SHADE_KEY, width, height)
      if (!canvas) return
      const context = canvas.getContext()
      const side = context.createLinearGradient(0, 0, 250, 0)
      side.addColorStop(0, 'rgba(3, 7, 17, 0.88)')
      side.addColorStop(0.5, 'rgba(3, 7, 17, 0.66)')
      side.addColorStop(1, 'rgba(3, 7, 17, 0)')
      context.fillStyle = side
      context.fillRect(0, 0, 250, height)
      const foot = context.createLinearGradient(0, height - 46, 0, height)
      foot.addColorStop(0, 'rgba(3, 7, 17, 0)')
      foot.addColorStop(1, 'rgba(3, 7, 17, 0.92)')
      context.fillStyle = foot
      context.fillRect(0, height - 46, width, 46)
      canvas.refresh()
    }
    this.scene.add.image(0, 0, SHADE_KEY).setOrigin(0, 0).setDepth(-3)
  }

  /** The hero on a relay rooftop at the lower right, facing the city, beside a mast with a slow amber beacon. */
  private buildRooftop(): Phaser.GameObjects.Container {
    const { width, height } = GAME_SIZE
    const left = width - ROOF.width
    const mast = width - 14
    const roof = this.scene.add.graphics()
    roof.fillStyle(ROOF.shadow, 1).fillRect(left, ROOF.top, ROOF.width, height - ROOF.top)
    roof.fillStyle(ROOF.base, 1).fillRect(left, ROOF.top + 1, ROOF.width, 6)
    roof.fillStyle(ROOF.edge, 1).fillRect(left, ROOF.top, ROOF.width, 1)
    roof.fillStyle(ROOF.edge, 1).fillRect(mast, ROOF.top - 58, 2, 58)
    const beacon = this.scene.add.rectangle(mast + 1, ROOF.top - 60, 4, 3, ROOF.amber, 1)
    this.scene.tweens.add({ targets: beacon, alpha: 0.35, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    const container = this.scene.add.container(0, 0, [roof, beacon]).setDepth(-6)
    if (!this.scene.textures.exists(HERO_ATLAS_KEY)) return container
    const hero = this.scene.add.sprite(width - 52, ROOF.top, HERO_ATLAS_KEY).setOrigin(0.5, 46 / 48)
    hero.setFlipX(shouldFlipPlayerSpriteForFacing(-1))
    if (this.scene.anims.exists('player-idle')) hero.play('player-idle')
    container.add(hero)
    return container
  }
}
