/** The line under the boss name (V11-10): the boss's phase, attack or hit result; on stage entry, the district's name for a moment. */
import type Phaser from 'phaser'
import { GAME_WIDTH } from '../config/renderPolicy'
import { getHudLayout, HUD_DEPTH } from './hudLayout'
import { PIXEL_FONT, pixelFontSize } from './pixelFont'
import { steadyUnderShake } from './steadyOverlay'

/** How long the district's name stays once the hero has control, and the fade at the end of it. */
export const DISTRICT_NAME_MS = 2600
const DISTRICT_FADE_MS = 400

type StatusScene = Phaser.Scene & { isPlayInputActive?: () => boolean; dialogueOverlay?: { isActive(): boolean } }

export class HudStatusLabel {
  private readonly text: Phaser.GameObjects.Text
  /** Counts down the district name; null shows the text until it changes. */
  private remainingMs: number | null = null

  constructor(private readonly scene: StatusScene) {
    this.text = scene.add
      .text(0, 0, '', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#d4e7ff', align: 'right', lineSpacing: 1, stroke: '#030913', strokeThickness: 3 })
      .setOrigin(1, 0)
    const group = scene.add.container(0, 0, [this.text]).setScrollFactor(0).setDepth(HUD_DEPTH)
    steadyUnderShake(scene, [group])
    scene.events.on('update', this.tick, this)
    scene.events.once('shutdown', () => scene.events.off('update', this.tick, this))
  }

  setText(text: string): void {
    this.show(text, getHudLayout(GAME_WIDTH).statusLabel)
  }

  /** Before the boss, the district takes the empty name row. */
  announceDistrict(district: string): void {
    this.show(district.toUpperCase(), getHudLayout(GAME_WIDTH).bossLabel)
    this.remainingMs = DISTRICT_NAME_MS
  }

  private show(text: string, at: { x: number; y: number }): void {
    this.remainingMs = null
    this.text.setText(text).setPosition(at.x, at.y).setAlpha(1)
  }

  private tick(_time: number, deltaMs: number): void {
    this.text.setVisible(!this.scene.dialogueOverlay?.isActive())
    // The stage card and briefing hold control first: the name waits for them.
    if (this.remainingMs === null || this.scene.isPlayInputActive?.() === false) return
    this.remainingMs -= deltaMs
    if (this.remainingMs <= 0) this.setText('')
    else this.text.setAlpha(Math.min(1, this.remainingMs / DISTRICT_FADE_MS))
  }
}
