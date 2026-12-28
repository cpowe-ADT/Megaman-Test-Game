import Phaser from 'phaser'
import { fadeToScene } from './sceneFades'
import AudioService from '../audio'
import { BOSS_ROSTER } from '../bosses/roster'
import type { BossId } from '../bosses/types'
import { getCampaignStage } from '../content/campaign'
import { GAME_SIZE } from '../config/renderPolicy'
import InputActions from '../input/InputActions'
import { PIXEL_FONT, pixelFontSize } from '../ui/menu/menuTheme'
import { typewriterBlipTicked } from '../ui/dialogueTypewriter'
import { DistrictBackdrop } from '../ui/stageSelect/StageSelectDressing'
import { BossIntroSequence, resolveBossIntroFrames, type BossIntroSnapshot } from './bossIntro/BossIntroLogic'

export type BossIntroSceneData = Record<string, unknown> & { stageId: string; bossId: string }

const BAND_HEIGHT = 48
/** The band sits low and the sprite stands above it, feet clear of the name (V11-09: it used to cover it). */
const BAND_Y = 200
const SPRITE_FEET_Y = 170
const TEXT_MARGIN = 24
const SPRITE_SCALE = 2
const ANIM_FRAME_RATE = 4

function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`
}

/**
 * The pre-stage boss card (part 13g, `EVAL-P13-012`): after Stage Select confirms a warden and before the
 * stage loads, the boss's 4-frame `intro` pose stands at 2x over its own district, dimmed, above a band with
 * its name typed in with the `ui_move` blip, the district beneath and the element on the right. About 3 s; confirm, Esc,
 * a click or a tap ends it early.
 *
 * Loads only this boss's atlas (`atlas_<bossId>`, the same key `stageBackgroundLoading.ts` uses); it never
 * evicts it here because the very next scene is always that boss's own stage, which keeps it loaded through
 * `queueStageScopedAtlases` (skips the reload when the texture already exists).
 */
export class BossIntroScene extends Phaser.Scene {
  private readonly sequence = new BossIntroSequence()
  private sceneData!: BossIntroSceneData
  private atlasKey = ''
  private codename = ''
  private nameText!: Phaser.GameObjects.Text
  private previousVisibleChars = 0
  private finished = false

  constructor() {
    super('BossIntro')
  }

  init(data: BossIntroSceneData): void {
    this.sceneData = data
    this.atlasKey = `atlas_${data.bossId}`
    this.finished = false
    this.previousVisibleChars = 0
  }

  preload(): void {
    if (this.sceneData?.bossId && !this.textures.exists(this.atlasKey)) {
      this.load.atlas(this.atlasKey, `/assets/sprites/bosses/${this.sceneData.bossId}.png`, `/assets/sprites/bosses/${this.sceneData.bossId}.json`)
    }
  }

  create(): void {
    if (!this.sceneData?.bossId || !this.sceneData?.stageId) {
      this.finish()
      return
    }
    const blueprint = BOSS_ROSTER[this.sceneData.bossId as BossId]
    const stage = getCampaignStage(this.sceneData.stageId)
    this.codename = String(blueprint?.codename ?? this.sceneData.bossId).toUpperCase()
    const accent = blueprint?.theme.accent ?? 0xffffff
    const primary = blueprint?.theme.primary ?? 0x62b6ff

    const { width, height } = GAME_SIZE
    const y = BAND_Y
    this.cameras.main.setBackgroundColor('#02050c')
    // The district Stage Select was already showing; its layers are the ones the stage draws next, so they stay loaded.
    const district = new DistrictBackdrop(this)
    district.keep(this.sceneData.stageId)
    district.show(this.sceneData.stageId)
    this.add.rectangle(width / 2, height / 2, width, height, 0x02050c, 0.55)
    this.add.rectangle(width / 2, y, width, BAND_HEIGHT, 0x07142a, 0.98).setStrokeStyle(1, primary, 0.9)
    this.buildSprite(width / 2, SPRITE_FEET_Y)

    this.nameText = this.add
      .text(TEXT_MARGIN, y - 9, '', { fontFamily: PIXEL_FONT, fontSize: pixelFontSize(2), color: hexColor(accent), letterSpacing: 2 })
      .setOrigin(0, 0.5).setName('boss-intro-name')
    this.add
      .text(TEXT_MARGIN, y + 13, stage.district.toUpperCase(), {
        fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: '#a9c9f2', letterSpacing: 1
      })
      .setOrigin(0, 0.5)
    this.add
      .text(width - TEXT_MARGIN, y, `${String(blueprint?.element ?? 'NORMAL').toUpperCase()} TYPE`, {
        fontFamily: PIXEL_FONT, fontSize: pixelFontSize(1), color: hexColor(accent), letterSpacing: 1
      })
      .setOrigin(1, 0.5)

    AudioService.playSfx('boss_intro_sting')
    this.sequence.start(this.codename.length)
    this.applySnapshot(this.sequence.snapshot())

    const actions = InputActions.forScene(this)
    actions.onPressed('confirm', () => this.finish())
    actions.onPressed('cancel', () => this.finish())
    this.input.once('pointerdown', () => { AudioService.unlock(); this.finish() })
  }

  update(_time: number, delta: number): void {
    if (this.finished) return
    if (this.sequence.tick(delta)) this.finish()
    else this.applySnapshot(this.sequence.snapshot())
  }

  /** `render_game_to_text().bossIntro` while this scene is active (AGENTS.md rule 9; see TESTING.md). */
  getDebugState(): { phase: string; name: string; visibleCharacters: number; charactersTotal: number } {
    const snapshot = this.sequence.snapshot()
    return { phase: snapshot.phase, name: this.codename, visibleCharacters: snapshot.visibleChars, charactersTotal: this.codename.length }
  }

  private buildSprite(x: number, y: number): void {
    if (!this.textures.exists(this.atlasKey)) return
    const frameNames = this.textures.get(this.atlasKey).getFrameNames()
    const introFrames = resolveBossIntroFrames(frameNames, this.sceneData.bossId)
    const firstFrame = introFrames[0] ?? frameNames[0]
    if (!firstFrame) return
    const sprite = this.add.sprite(x, y, this.atlasKey, firstFrame).setOrigin(0.5, 1).setScale(SPRITE_SCALE).setName('boss-intro-sprite')
    this.tweens.add({ targets: sprite, alpha: { from: 0, to: 1 }, duration: 160 })
    if (introFrames.length > 1) {
      const animKey = `${this.sceneData.bossId}_boss_intro_card`
      if (!this.anims.exists(animKey)) {
        this.anims.create({ key: animKey, frames: introFrames.map((frame) => ({ key: this.atlasKey, frame })), frameRate: ANIM_FRAME_RATE, repeat: -1 })
      }
      sprite.play(animKey)
    }
  }

  private applySnapshot(snapshot: BossIntroSnapshot): void {
    if (typewriterBlipTicked(this.previousVisibleChars, snapshot.visibleChars)) AudioService.playSfx('dialogue_blip', { rate: 0.75 })
    this.previousVisibleChars = snapshot.visibleChars
    this.nameText?.setText(this.codename.slice(0, snapshot.visibleChars))
  }

  private finish(): void {
    if (this.finished) return
    this.finished = true
    this.sequence.skip()
    fadeToScene(this, 'Game', this.sceneData)
  }
}
