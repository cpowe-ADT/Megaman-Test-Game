/** Fades between full-screen scenes (V11-11): each fades in on its own, and `fadeToScene` fades out before starting the next. */
import type Phaser from 'phaser'
import { AUTOMATION } from '../config/automation'

export const SCENE_FADE_IN_MS = 180
export const SCENE_FADE_OUT_MS = 140
/** The page and stage-card black, so a fade never flashes a different dark. */
const FADE_RGB = [2, 5, 12] as const

/** Loading screens, and the pause menu that opens over a visible game. */
const NO_FADE_IN = new Set(['Boot', 'Preload', 'SystemMenu'])

/** A scene drawn over another (Options or Controls from the pause menu) must not black out what is under it. */
export function shouldFadeIn(input: { key: string; cosmetics: boolean; overAnotherScene: boolean; alreadyFading: boolean }): boolean {
  return input.cosmetics && !NO_FADE_IN.has(input.key) && !input.overAnotherScene && !input.alreadyFading
}

/** `Phaser.Scenes.CREATING` to `Phaser.Scenes.PAUSED`; literals, like the event names below, so tests load this without Phaser. */
const CREATING = 4
const PAUSED = 6

function isDrawn(scene: Phaser.Scene): boolean {
  const { status, visible } = scene.sys.settings
  return visible && status >= CREATING && status <= PAUSED
}

/** Every full-screen scene fades in when it is created, unless its own `create` started a fade. */
export function installSceneFades(game: Phaser.Game): void {
  const bind = () => game.scene.scenes.forEach((scene) => {
    scene.events.on('create', () => {
      const camera = scene.cameras?.main
      if (!camera) return
      const overAnotherScene = game.scene.scenes.some((other) => other !== scene && isDrawn(other))
      const alreadyFading = camera.fadeEffect.isRunning
      if (shouldFadeIn({ key: scene.scene.key, cosmetics: AUTOMATION.cosmetics, overAnotherScene, alreadyFading })) camera.fadeIn(SCENE_FADE_IN_MS, ...FADE_RGB)
    })
  })
  if (game.scene.scenes.length > 0) bind()
  else game.events.once('ready', bind)
}

const leaving = new WeakSet<Phaser.Scene>()

/** True while `scene` fades out on its way to another: a press must not open a menu then, nor a timer start a third scene. */
export function isLeaving(scene: object): boolean {
  return leaving.has(scene as Phaser.Scene)
}

/** Fades `scene` out, then runs `go` once; at once without cosmetics or a running camera. A second call during the fade is ignored. */
export function fadeOutThen(scene: Phaser.Scene, go: () => void): void {
  const camera = scene.cameras?.main
  if (!AUTOMATION.cosmetics || !camera || !scene.scene.isActive()) return go()
  if (leaving.has(scene)) return
  leaving.add(scene)
  scene.events.once('shutdown', () => leaving.delete(scene))
  camera.once('camerafadeoutcomplete', go)
  // Forced: a fade-in still running must not swallow the fade-out, or `go` would never run.
  camera.fadeEffect.start(true, SCENE_FADE_OUT_MS, ...FADE_RGB, true)
}

export function fadeToScene(scene: Phaser.Scene, key: string, data?: object): void {
  fadeOutThen(scene, () => scene.scene.start(key, data))
}
