import type Phaser from 'phaser'
import { PIXEL_FONT, pixelFontSize } from './pixelFont'
import { PLAY_OVERLAY_MAX_BOTTOM } from './overlayLayout'
import { toastBox, toastMotion, toastWrapWidth, type ToastBox } from './toastLayout'

export type ToastLaneItem = {
  /** `hint`: a UI key hint (never dialogue), e.g. the tutorial's `DASH: Z`. */
  kind: 'toast' | 'radio' | 'hint'
  /** Items on one channel replace each other through `supersede` (the tutorial coach). */
  channel?: string
  text: string
  speaker?: string
  durationMs: number
  /** The persistent hint presented while the lane is idle (`setStickyHint`); it ends when anything else is queued. */
  sticky?: boolean
}

/** A sticky hint never runs out; a big finite number keeps the slide-out maths ordinary. */
const STICKY_MS = 1e9

export type ToastLaneSnapshot = {
  active: boolean
  kind: ToastLaneItem['kind'] | null
  speaker: string | null
  text: string | null
  queued: number
  bounds: ReturnType<ToastLane['getBounds']> | null
}

const FILL = { toast: 0x0a1626, radio: 0x07142a, hint: 0x2a2208 } as const
const LINE = { toast: 0x8fb6d8, radio: 0x62b6ff, hint: 0xffc24a } as const

/**
 * One presentation lane at the top of the playfield, between the HUD's rails, for stage toasts and radio lines.
 * Items play one at a time in order, so the boss-gate toast and a radio call can never overlap; each is boxed to
 * its own text (`toastLayout.ts`) and slides in and out. Gameplay keeps running; the lane is non-blocking.
 */
export class ToastLane {
  private readonly queue: ToastLaneItem[] = []
  private current: ToastLaneItem | null = null
  private remainingMs = 0
  private elapsedMs = 0
  /** A hint that stays until its verb is done or the room is left (V11-16): shown whenever the lane is idle, and as the device changes. */
  private stickyHint: (() => string) | null = null
  private box: ToastBox = toastBox({ kind: 'toast', textWidth: 0, textHeight: 0, speakerWidth: 0 })
  /** Children sit at their resting screen positions; the container only carries the slide and the fade. */
  private readonly container: Phaser.GameObjects.Container
  private readonly background: Phaser.GameObjects.Graphics
  private readonly speakerText: Phaser.GameObjects.Text
  private readonly bodyText: Phaser.GameObjects.Text

  constructor(private readonly scene: Phaser.Scene, private readonly touchShown: () => boolean = () => false) {
    this.background = scene.add.graphics()
    this.speakerText = scene.add.text(0, 0, '', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#7de8ff' }).setOrigin(0, 0)
    this.bodyText = scene.add.text(0, 0, '', {
      fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#f4f8ff', lineSpacing: 1,
      wordWrap: { width: toastWrapWidth(false), useAdvancedWrap: true }
    }).setOrigin(0, 0)
    this.container = scene.add.container(0, 0, [this.background, this.speakerText, this.bodyText])
    this.container.setScrollFactor(0).setDepth(3000).setVisible(false)
    scene.events.once('shutdown', () => this.destroy()) // Phaser.Scenes.Events.SHUTDOWN; a type-only import keeps the lane testable without Phaser
  }

  /** Lane rectangle at rest in game pixels, for automation: the text must stay inside it and inside the frame. */
  getBounds(): { x: number; y: number; width: number; height: number; textBottom: number; textRight: number } {
    const { x, y, width, height, textX, bodyY } = this.box
    return { x, y, width, height, textBottom: bodyY + this.bodyText.height, textRight: textX + this.bodyText.width }
  }

  enqueue(item: ToastLaneItem): void {
    this.queue.push(item)
    if (!this.current || this.current.sticky) this.next()
  }

  /** The persistent key hint: `read` is asked every frame, so a device switch rewrites it. Null removes it. */
  setStickyHint(read: (() => string) | null): void {
    this.stickyHint = read
    if (this.current?.sticky || (!this.current && read)) this.next()
  }

  /**
   * Replaces a channel: its queued items are dropped, its playing item ends now, and `items` play
   * next, ahead of other channels' queued items. The tutorial coach follows the armed lock this way
   * instead of queueing behind a stale prompt.
   */
  supersede(channel: string, items: ToastLaneItem[]): void {
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      if (this.queue[index].channel === channel) this.queue.splice(index, 1)
    }
    this.queue.unshift(...items.map((item) => ({ ...item, channel })))
    if (!this.current || this.current.sticky || this.current.channel === channel) this.next()
  }

  /** Out of sight while the dialogue panel, which it would show through, is up; the next `update` brings it back where it was. */
  hold(): void {
    this.container.setVisible(false)
  }

  /** Call once per frame; paused scenes stop calling and the lane holds. */
  update(deltaMs: number): void {
    if (!this.current) return
    if (this.current.sticky) {
      const text = this.stickyHint?.() ?? null
      if (text === null) return this.next()
      if (text !== this.current.text) this.present({ ...this.current, text })
      this.elapsedMs += deltaMs
      this.applyMotion()
      return
    }
    this.remainingMs -= deltaMs
    this.elapsedMs += deltaMs
    if (this.remainingMs <= 0) this.next()
    else this.applyMotion()
  }

  isActive(): boolean {
    return this.current !== null
  }

  getDebugState(): ToastLaneSnapshot {
    return {
      active: this.current !== null,
      kind: this.current?.kind ?? null,
      speaker: this.current?.speaker ?? null,
      text: this.current?.text ?? null,
      queued: this.queue.length,
      bounds: this.current ? this.getBounds() : null
    }
  }

  destroy(): void {
    this.queue.length = 0
    this.current = null
    this.container.destroy(true)
  }

  private next(): void {
    const text = this.queue.length === 0 ? this.stickyHint?.() ?? null : null
    const item = this.queue.shift() ?? (text === null ? null : { kind: 'hint' as const, text, durationMs: STICKY_MS, sticky: true })
    if (!item) {
      this.current = null
      this.container.setVisible(false)
      return
    }
    this.elapsedMs = 0
    this.present(item)
  }

  /** Lays out and shows `item` as the current one (its own clock is the caller's). */
  private present(item: ToastLaneItem): void {
    this.current = item
    this.remainingMs = item.durationMs
    const { kind, speaker, text } = item
    this.speakerText.setText(speaker ? speaker.toUpperCase() : '').setVisible(Boolean(speaker))
    this.bodyText.setWordWrapWidth(toastWrapWidth(this.touchShown()), true).setText(text)
    this.box = toastBox({ kind, textWidth: this.bodyText.width, textHeight: this.bodyText.height, speakerWidth: speaker ? this.speakerText.width : 0 })
    this.speakerText.setPosition(this.box.textX, this.box.speakerY)
    this.bodyText.setPosition(this.box.textX, this.box.bodyY)
    this.drawBox(kind)
    this.container.setVisible(true)
    this.applyMotion()
    // Same floor line as the dialogue panel (game-director review of 5.8): the floor row stays visible.
    if (this.box.y + this.box.height > PLAY_OVERLAY_MAX_BOTTOM) throw new Error('ToastLane text is too long for the playfield')
  }

  private applyMotion(): void {
    const { alpha, offsetY } = toastMotion(this.elapsedMs, this.remainingMs)
    this.container.setVisible(true).setAlpha(alpha).setY(offsetY)
  }

  /** A one-pixel outline with its corners cut: two steps for a pill, one for a box. */
  private drawBox(kind: ToastLaneItem['kind']): void {
    const { x, y, width, height, pill } = this.box
    const cut = pill ? 3 : 1
    const g = this.background.clear().fillStyle(FILL[kind], 0.92)
    g.fillRect(x + cut, y, width - cut * 2, height).fillRect(x, y + cut, cut, height - cut * 2).fillRect(x + width - cut, y + cut, cut, height - cut * 2)
    g.fillStyle(LINE[kind], 0.9)
    g.fillRect(x + cut, y, width - cut * 2, 1).fillRect(x + cut, y + height - 1, width - cut * 2, 1)
    g.fillRect(x, y + cut, 1, height - cut * 2).fillRect(x + width - 1, y + cut, 1, height - cut * 2)
    for (let step = 1; step < cut; step += 1) {
      const inset = cut - step
      for (const left of [x + step, x + width - 1 - step]) g.fillRect(left, y + inset, 1, 1).fillRect(left, y + height - 1 - inset, 1, 1)
    }
  }
}
