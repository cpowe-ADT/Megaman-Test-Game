/** Draws a stage's vignette and drifting motes between the backdrop and the play layer (V11-11); `atmosphere.ts` has the maths. */
import Phaser from 'phaser'
import { BOSS_ROSTER } from '../../bosses/roster'
import type { BossId } from '../../bosses/types'
import { AUTOMATION } from '../../config/automation'
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/renderPolicy'
import { getCampaignStage } from '../../content/campaign'
import { Settings } from '../../systems/Settings'
import { atmosphereFor, atmosphereParts, moteAt, type AtmosphereProfile } from './atmosphere'

/** Over the parallax layers (-40 and up), under everything the hero touches (0 and up). */
const VIGNETTE_DEPTH = -18
const MOTE_DEPTH = -17
/** One mote in three is nearer: a pixel larger each way. */
const NEAR_EVERY = 3
const VIGNETTE_KEY = 'fx-vignette'
/** The vignette is drawn small and stretched: it is all gradient, and 28 KB of texture instead of 450. */
const VIGNETTE_SCALE = 4
/** Past the frame on each side, so a camera shake never shows its edge. */
const VIGNETTE_MARGIN = 8
const VIGNETTE_EDGE_ALPHA = 0.42

/** The game's Reduced Flashing option, or the system's reduced-motion setting. */
export function reducedMotion(): boolean {
  return Settings.get().reducedFlashing || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export class StageAtmosphere {
  private readonly profile: AtmosphereProfile | null
  private readonly pool: Phaser.GameObjects.Rectangle[] = []
  private readonly vignette?: Phaser.GameObjects.Image
  private clockMs = 0

  constructor(private readonly scene: Phaser.Scene, stageId: string) {
    this.profile = atmosphereFor(stageId)
    if (!atmosphereParts({ cosmetics: AUTOMATION.cosmetics, reducedMotion: false }).vignette) return
    this.vignette = scene.add
      .image(-VIGNETTE_MARGIN, -VIGNETTE_MARGIN, ensureVignette(scene))
      .setOrigin(0, 0)
      .setScale(VIGNETTE_SCALE)
      .setScrollFactor(0)
      .setDepth(VIGNETTE_DEPTH)
    if (this.profile) {
      const { count, width, height } = this.profile
      const color = BOSS_ROSTER[getCampaignStage(stageId).bossId as BossId]?.theme.glow ?? 0xffffff
      for (let index = 0; index < count; index += 1) {
        const near = index % NEAR_EVERY === 0 ? 1 : 0
        this.pool.push(scene.add.rectangle(0, 0, width + near, height + near, color).setOrigin(0, 0).setScrollFactor(0).setDepth(MOTE_DEPTH))
      }
    }
    this.applySettings()
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this)
    // Options can change under the pause menu.
    scene.events.on(Phaser.Scenes.Events.RESUME, this.applySettings, this)
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this)
    this.scene.events.off(Phaser.Scenes.Events.RESUME, this.applySettings, this)
    this.vignette?.destroy()
    this.pool.forEach((mote) => mote.destroy())
    this.pool.length = 0
  }

  private applySettings(): void {
    const { motes } = atmosphereParts({ cosmetics: AUTOMATION.cosmetics, reducedMotion: reducedMotion() })
    this.pool.forEach((mote) => mote.setVisible(motes))
  }

  private tick(_time: number, deltaMs: number): void {
    if (!this.profile || !this.pool[0]?.visible) return
    this.clockMs += deltaMs
    const { scrollX, scrollY } = this.scene.cameras.main
    for (let index = 0; index < this.pool.length; index += 1) {
      const mote = moteAt(this.profile, index, this.clockMs, scrollX, scrollY)
      this.pool[index].setPosition(mote.x, mote.y).setAlpha(mote.alpha)
    }
  }
}

function ensureVignette(scene: Phaser.Scene): string {
  if (scene.textures.exists(VIGNETTE_KEY)) return VIGNETTE_KEY
  const width = (GAME_WIDTH + VIGNETTE_MARGIN * 2) / VIGNETTE_SCALE
  const height = (GAME_HEIGHT + VIGNETTE_MARGIN * 2) / VIGNETTE_SCALE
  const texture = scene.textures.createCanvas(VIGNETTE_KEY, width, height)
  if (!texture) return VIGNETTE_KEY
  const context = texture.getContext()
  // An ellipse the shape of the frame: a circle in a square, squeezed.
  context.scale(width / 2, height / 2)
  const gradient = context.createRadialGradient(1, 1, 0.75, 1, 1, Math.SQRT2)
  gradient.addColorStop(0, 'rgba(2, 5, 12, 0)')
  gradient.addColorStop(1, `rgba(2, 5, 12, ${VIGNETTE_EDGE_ALPHA})`)
  context.fillStyle = gradient
  context.fillRect(0, 0, 2, 2)
  texture.refresh()
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR)
  return VIGNETTE_KEY
}
