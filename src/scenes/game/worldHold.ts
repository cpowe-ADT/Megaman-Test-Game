/**
 * The pause menu holds the whole mission: physics, the scene's timers and its tweens. With physics alone held, a boss
 * intro played on behind the menu and the fight began there. A paused mission that shuts down must let go again:
 * Phaser keeps `Clock.paused` across a scene restart.
 */
type HeldScene = {
  physics: { world?: { pause(): unknown; resume(): unknown } | null }
  time?: { paused: boolean } | null
  tweens?: { paused: boolean } | null
}

export function holdWorld(scene: HeldScene, held: boolean): void {
  if (held) scene.physics.world?.pause()
  else scene.physics.world?.resume() // already gone when a paused mission shuts down
  if (scene.time) scene.time.paused = held
  if (scene.tweens) scene.tweens.paused = held
}
