import Phaser from 'phaser'
import type { EnemyAttackPhase, HitboxRect } from './attackHitbox'

const BEAM_COLORS = { warning: 0xff5a4d, edge: 0xff3b30, core: 0xfff1d6 } as const

/**
 * Draws a beam attack from the lane that decides its hit (`enemyBeam.resolveBeamLane`): a thin line that
 * thickens through the windup, then the beam at the hitbox's own height.
 */
export class EnemyBeamView {
  private graphics?: Phaser.GameObjects.Graphics

  constructor(private readonly scene: Phaser.Scene) {}

  draw(lane: HitboxRect | null, phase: EnemyAttackPhase, windupShare: number): void {
    if (!lane || lane.width <= 0 || (phase !== 'windup' && phase !== 'active')) {
      this.graphics?.setVisible(false)
      return
    }
    const graphics = (this.graphics ??= this.scene.add.graphics().setDepth(3))
    graphics.clear().setVisible(true)
    if (phase === 'windup') {
      const height = windupShare > 0.7 ? 2 : 1
      graphics.fillStyle(BEAM_COLORS.warning, 0.35 + 0.5 * windupShare)
      graphics.fillRect(lane.x, Math.round(lane.y + (lane.height - height) / 2), lane.width, height)
      return
    }
    graphics.fillStyle(BEAM_COLORS.edge, 0.9).fillRect(lane.x, lane.y, lane.width, lane.height)
    graphics.fillStyle(BEAM_COLORS.core, 1).fillRect(lane.x, lane.y + 2, lane.width, Math.max(1, lane.height - 4))
  }

  destroy(): void {
    this.graphics?.destroy()
    this.graphics = undefined
  }
}
