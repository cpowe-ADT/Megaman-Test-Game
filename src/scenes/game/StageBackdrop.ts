import Phaser from 'phaser'
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/renderPolicy'
import { getCampaignStage } from '../../content/campaign'
import { backdropClimbShift, backdropHorizonY, CLIMB_SHIFT_MAX_PX, skyBands, tintColor } from '../../stage/stageGeometry'
import { hazardStripPattern } from '../../mechanics/mechanicsVisuals'
import { killPitGaps } from '../../boss/bossRoomLayout'
import { StageAtmosphere } from './StageAtmosphere'
import { StageSky } from './StageSky'

const PIT_SLAG_COLOR = 0xff5a1f
const PIT_SLAG_SURFACE_COLOR = 0xffe08a
/** The pattern's teeth: dark enough to read against the orange in greyscale. */
const PIT_SLAG_PATTERN_COLOR = 0x6a1606
const PIT_SLAG_DEPTH_PX = 10

/**
 * The stage backdrop (sky, parallax layers) and the slag at the bottom of each pit; moved out of `Game.ts`
 * (EVAL-P6-009). The picture stays with the camera: in a two-screen room (Heat Works' climb, the tutorial
 * shaft) it only sinks a little as the camera climbs. Over the skyline the sky takes the far layer's own top
 * colour (V11-10: the HUD band used to hide those rows).
 * Game pixels throughout, not `scene.scale` (canvas pixels: the parallax canvases were 252*scale tall, 32MB
 * at scale 6).
 *
 * Each parallax layer is a TileSprite one view wide, not one world wide: a Phaser TileSprite keeps a
 * texture the size of its display, so a world-wide layer cost width x height x 4 bytes (Heat Works,
 * 5824px: four layers, 18.7MB, the stage texture budget 10.5MB). Before each render the sprite moves to
 * `scrollX * factor` (on screen that is the view's left edge) and its tile offset follows, which draws
 * exactly what the world-wide sprite drew; memory no longer grows with the stage.
 */
/** Width of a parallax strip: the view plus a margin for sub-pixel scroll. */
export const PARALLAX_STRIP_WIDTH = GAME_WIDTH + 8
/** The sky reaches past the frame, so a camera shake never shows its edge. */
const SKY_MARGIN_PX = 16

/** Where a view-wide strip sits for a camera scroll: world x `scrollX * factor` shows on screen at 0. */
export function parallaxStripX(scrollX: number, scrollFactorX: number): number {
  return scrollX * scrollFactorX
}

export class StageBackdrop {
  private layers: Phaser.GameObjects.TileSprite[] = []
  private strips: Array<{ sprite: Phaser.GameObjects.TileSprite; factor: number; y: number }> = []
  private followingCamera = false
  private graphics?: Phaser.GameObjects.Graphics
  private slag?: Phaser.GameObjects.Graphics
  private atmosphere?: StageAtmosphere
  private sky?: StageSky

  constructor(private readonly scene: Phaser.Scene) {}

  /** Parallax layer sprites drawn (`render_game_to_text().visuals.backgroundLayerCount`). */
  get layerCount(): number {
    return this.layers.length
  }

  clear(): void {
    this.layers.forEach((layer) => layer.destroy())
    this.layers = []
    this.strips = []
    if (this.followingCamera) {
      this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.followCamera, this)
      this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.clear, this)
      this.followingCamera = false
    }
    this.graphics?.destroy()
    this.graphics = undefined
    this.slag?.destroy()
    this.slag = undefined
    this.atmosphere?.destroy()
    this.atmosphere = undefined
    this.sky?.destroy()
    this.sky = undefined
  }

  render(stageId: string, worldWidth: number): void {
    this.clear()
    const { scene } = this
    const stage = getCampaignStage(stageId)
    const height = GAME_HEIGHT
    const layers = stage.arena.background?.layers ?? []
    const baseColor = Phaser.Display.Color.HexStringToColor(stage.arena.background.baseColor).color
    const horizonY = backdropHorizonY(layers)
    const skyColor = this.skyColor(layers.find((layer) => layer.y === horizonY), baseColor)
    const sky = skyBands(horizonY, skyColor)
    const skyWidth = GAME_WIDTH + SKY_MARGIN_PX * 2
    const overhead = CLIMB_SHIFT_MAX_PX + SKY_MARGIN_PX
    const backdrop = scene.add.graphics().setDepth(-50).setScrollFactor(0)
    backdrop.fillStyle(skyColor, 1).fillRect(-SKY_MARGIN_PX, 0, skyWidth, height + SKY_MARGIN_PX)
    backdrop.fillStyle(sky[0]?.color ?? skyColor, 1).fillRect(-SKY_MARGIN_PX, -overhead, skyWidth, overhead)
    sky.forEach((band) => backdrop.fillStyle(band.color, 1).fillRect(-SKY_MARGIN_PX, band.y, skyWidth, band.height))
    this.graphics = backdrop
    layers.forEach((layer, index) => {
      if (!scene.textures.exists(layer.key)) {
        return
      }
      const tileSprite = scene.add
        .tileSprite(0, layer.y, Math.min(worldWidth, PARALLAX_STRIP_WIDTH), Math.max(16, height - layer.y), layer.key)
        .setOrigin(0, 0)
        .setScrollFactor(layer.scrollFactorX, 0)
        .setDepth(-40 + index)
      if (typeof layer.alpha === 'number') tileSprite.setAlpha(layer.alpha)
      if (typeof layer.tint === 'number') tileSprite.setTint(layer.tint)
      this.layers.push(tileSprite)
      this.strips.push({ sprite: tileSprite, factor: layer.scrollFactorX, y: layer.y })
    })
    this.sky = new StageSky(scene, stageId, skyColor)
    if (this.strips.length > 0) {
      this.followCamera()
      scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.followCamera, this)
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.clear, this)
      this.followingCamera = true
    }
    this.atmosphere = new StageAtmosphere(scene, stageId)
    // A boss room channel (12f wave 6) has a bed under its cut: no kill-plane strip there.
    this.renderPitSlag(killPitGaps(stage.arena), height)
  }

  /** The sky colour the far layer was painted on: its top-left pixel under the layer's tint, or the stage's base colour. */
  private skyColor(layer: { key: string; tint?: number } | undefined, fallback: number): number {
    if (!layer || !this.scene.textures.exists(layer.key)) return fallback
    const pixel = this.scene.textures.getPixel(0, 0, layer.key)
    return pixel && pixel.alpha === 255 ? tintColor(pixel.color, layer.tint) : fallback
  }

  /** Keeps each view-wide strip under the camera and its texture in phase with the world-wide layer it replaces. */
  private followCamera(): void {
    const { scrollX, scrollY } = this.scene.cameras.main
    const shift = backdropClimbShift(scrollY)
    this.graphics?.setY(shift)
    this.sky?.follow(scrollX, shift, this.scene.time.now)
    for (const { sprite, factor, y } of this.strips) {
      sprite.y = y + shift
      const x = parallaxStripX(scrollX, factor)
      sprite.x = x
      sprite.tilePositionX = x
    }
  }

  /** Slag glows at the bottom of every pit so a gap reads as deadly before the hero reaches it. */
  private renderPitSlag(gaps: readonly { x: number; width: number }[], height: number): void {
    if (gaps.length === 0) return
    const slag = this.scene.add.graphics().setDepth(3)
    for (const gap of gaps) {
      const top = height - PIT_SLAG_DEPTH_PX
      slag.fillStyle(PIT_SLAG_COLOR, 0.9).fillRect(gap.x, top, gap.width, PIT_SLAG_DEPTH_PX)
      slag.fillStyle(PIT_SLAG_SURFACE_COLOR, 1).fillRect(gap.x, top, gap.width, 2)
      // A pattern as well as a colour (prompt 04 §4.3 colour-blind check): dark teeth and a bright crust.
      const pattern = hazardStripPattern(gap.x, gap.width, top, PIT_SLAG_DEPTH_PX)
      slag.fillStyle(PIT_SLAG_PATTERN_COLOR, 1)
      pattern.teeth.forEach(([x1, y1, x2, y2, x3, y3]) => slag.fillTriangle(x1, y1, x2, y2, x3, y3))
      slag.fillStyle(PIT_SLAG_SURFACE_COLOR, 1)
      pattern.dots.forEach((dot) => slag.fillRect(dot.x, dot.y, dot.width, dot.height))
    }
    this.slag = slag
  }
}
