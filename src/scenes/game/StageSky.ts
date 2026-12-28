/** Draws a district's moon, stars and drifting clouds over the far layer's empty sky; `skyDressing.ts` has the shapes. */
import Phaser from 'phaser'
import { AUTOMATION } from '../../config/automation'
import { reducedMotion } from './StageAtmosphere'
import { blendOpaqueColor } from '../../stage/stageGeometry'
import { discRuns, skyCloudX, skyClouds, skyDressingFor, skyStars, type SkyCloud, type SkyDressing } from '../../stage/skyDressing'

/** Over the far layer (-40), under the middle one (-39). */
const SKY_DEPTH = -39.5
/** The moon's lit limb is a disc a little up and to the left of its shaded one. */
const MOON_SHADE = 0.72
/** A frame adds this much drift at most, so a pause or a slow load does not make the clouds jump. */
const STEP_MAX_MS = 50

export class StageSky {
  private readonly dressing: SkyDressing | null
  private still?: Phaser.GameObjects.Graphics
  private readonly clouds: Array<{ shape: SkyCloud; art: Phaser.GameObjects.Graphics }> = []

  private moving = true
  private lastMs = 0
  private driftMs = 0

  constructor(private readonly scene: Phaser.Scene, stageId: string, skyColor: number) {
    // Cosmetics stay out of automation unless `?fx=on` asks, as the weather does.
    this.dressing = AUTOMATION.cosmetics ? skyDressingFor(stageId) : null
    if (!this.dressing) return
    const { light, moon, stars, clouds, cloudMix } = this.dressing
    const still = scene.add.graphics().setDepth(SKY_DEPTH).setScrollFactor(0)
    const lit = (mix: number) => blendOpaqueColor(skyColor, light, mix)
    for (const star of skyStars(stars)) still.fillStyle(lit(star.mix), 1).fillRect(star.x, star.y, 1, 1)
    if (moon) {
      const runs = discRuns(moon.radius)
      still.fillStyle(lit(moon.mix * MOON_SHADE), 1)
      runs.forEach((run) => still.fillRect(moon.x + run.x, moon.y + run.y, run.width, 1))
      still.fillStyle(lit(moon.mix), 1)
      discRuns(moon.radius - 2).forEach((run) => still.fillRect(moon.x - 2 + run.x, moon.y - 1 + run.y, run.width, 1))
    }
    this.still = still
    this.applySettings()
    // Options can change under the pause menu.
    scene.events.on(Phaser.Scenes.Events.RESUME, this.applySettings, this)
    for (const shape of skyClouds(clouds)) {
      const art = scene.add.graphics().setDepth(SKY_DEPTH).setScrollFactor(0).fillStyle(lit(cloudMix * shape.shade), 1)
      shape.runs.forEach((run) => art.fillRect(run.x, run.y, run.width, 1))
      this.clouds.push({ shape, art })
    }
  }

  /** Before each render: `shift` is how far the backdrop has sunk for a climb. */
  follow(scrollX: number, shift: number, nowMs: number): void {
    if (!this.dressing) return
    if (this.moving) this.driftMs += Phaser.Math.Clamp(nowMs - this.lastMs, 0, STEP_MAX_MS)
    this.lastMs = nowMs
    this.still?.setY(shift)
    for (const { shape, art } of this.clouds) art.setPosition(skyCloudX(shape, this.dressing.drift, this.driftMs, scrollX), shape.y + shift)
  }

  private applySettings(): void {
    this.moving = !reducedMotion()
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.RESUME, this.applySettings, this)
    this.still?.destroy()
    this.clouds.forEach(({ art }) => art.destroy())
    this.clouds.length = 0
  }
}
