/** Keeps screen-fixed UI still while the camera shakes (V11-10): the HUD sits 8 px from the edge, so a shake pushed it out of the frame. */
import type Phaser from 'phaser'

type ShakeOffsets = { isRunning: boolean; _offsetX: number; _offsetY: number }

/** Before each render, moves `targets` (resting at 0,0) against the camera's shake, which Phaser applies in canvas pixels. */
export function steadyUnderShake(scene: Phaser.Scene, targets: ReadonlyArray<{ setPosition(x: number, y: number): unknown }>): void {
  let moved = false
  const steady = () => {
    const camera = scene.cameras.main
    const shake = camera.shakeEffect as unknown as ShakeOffsets
    if (!shake.isRunning && !moved) return
    moved = shake.isRunning
    const x = moved ? -shake._offsetX / camera.zoom : 0
    const y = moved ? -shake._offsetY / camera.zoom : 0
    targets.forEach((target) => target.setPosition(x, y))
  }
  scene.events.on('prerender', steady)
  scene.events.once('shutdown', () => scene.events.off('prerender', steady))
}
