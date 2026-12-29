import type Phaser from 'phaser'
import type { HazardArt, HazardPiece } from '../../boss/hazards/hazardSpawners'
import type { SignatureId } from '../../boss/hazards/signatureSpawners'

/**
 * How a signature attack looks (V12-06). `signatureSpawners.ts` decides where it hurts; this file only
 * draws those same pieces: art tiled at its own size instead of stretched, and a floor-lit warning
 * instead of a box. Nothing here changes a hitbox.
 */
type Fill = 'fit' | 'row' | 'jet' | 'stack' | 'bolts' | 'blade' | 'beam' | 'boss'

const FILL: Record<SignatureId, Fill> = {
  giga_hop: 'fit',
  ignition_dash: 'fit',
  riptide_crash: 'jet',
  storm_grid: 'bolts',
  crustquake: 'stack',
  vector_slice: 'boss',
  toxic_slide: 'row',
  turbine_slice: 'fit',
  frost_draw: 'blade',
  lockdown_pulse: 'beam'
}

const DANGER = 0xff6348
const WARN = 0xffda76
const SAFE = 0x80ffda
const GLOW_BANDS = 6
/** A wall warning lights this much of the lane from the floor up; the wall itself is taller. */
const GLOW_MAX = 60

/** Room-high walls stand behind the actors (depth 0), so a hit stays visible; the backdrop is at -40 and below. */
const WALL_DEPTH = -1
/** Water jets stand this far apart: closer than the art is wide, so the wall has no holes. */
const JET_STEP = 26
/** The full-height frames of `splash_pillar`; 0 and 3 are its rise and fall. */
const JET_FRAMES = [1, 2]
/** The shaft inside `stone_pillar/003`, without the rubble round its foot: the cap row, then plain rock. */
const STONE = { frame: 3, x: 10, width: 20, capY: 2, rockY: 9, bottomY: 44 }

export interface SignatureTile {
  /** Centre and bottom edge of the whole frame. */
  x: number
  y: number
  width: number
  height: number
  /** A fixed frame, or an offset so neighbours do not move in step. */
  frame?: number
  frameOffset?: number
  /** The part of the frame that shows, in frame pixels. */
  crop?: { x: number; y: number; width: number; height: number }
}

/** The art tiles for one piece. What shows stays inside the piece's box. */
export function tileSignaturePiece(piece: HazardPiece, art: { width: number; height: number }, fill: Fill): SignatureTile[] {
  const size = piece.size
  if (!size || size.width <= 0 || size.height <= 0) return []
  const left = piece.x - size.width / 2
  const top = piece.y - size.height
  const tiles: SignatureTile[] = []
  if (fill === 'fit') {
    const scale = Math.min(size.width / art.width, size.height / art.height)
    tiles.push({ x: piece.x, y: piece.y, width: art.width * scale, height: art.height * scale })
  } else if (fill === 'row') {
    const count = Math.max(1, Math.round(size.width / art.width))
    const width = size.width / count
    for (let i = 0; i < count; i += 1) tiles.push({ x: left + (i + 0.5) * width, y: piece.y, width, height: size.height, frameOffset: i })
  } else if (fill === 'jet') {
    const width = Math.min(art.width, size.width)
    const count = Math.max(1, Math.ceil((size.width - width) / JET_STEP) + 1)
    const step = count > 1 ? (size.width - width) / (count - 1) : 0
    for (let i = 0; i < count; i += 1) {
      tiles.push({ x: left + width / 2 + i * step, y: piece.y, width, height: size.height, frame: JET_FRAMES[(piece.frame + i) % JET_FRAMES.length] })
    }
  } else if (fill === 'stack') {
    const count = Math.max(1, Math.round(size.width / STONE.width))
    const scaleX = size.width / count / STONE.width
    for (let i = 0; i < count; i += 1) {
      let y = top
      for (let row = 0; y < piece.y - 0.01; row += 1) {
        const from = row === 0 ? STONE.capY : STONE.rockY
        const height = Math.min(STONE.bottomY - from, piece.y - y)
        tiles.push({
          x: left + (i * STONE.width - STONE.x + art.width / 2) * scaleX,
          y: y - from + art.height,
          width: art.width * scaleX,
          height: art.height,
          frame: STONE.frame,
          crop: { x: STONE.x, y: from, width: STONE.width, height }
        })
        y += height
      }
    }
  }
  return tiles
}

/** A pool of sprites and one graphics layer for the signature on screen. */
export class SignatureArt {
  private readonly sprites: Phaser.GameObjects.Sprite[] = []
  private readonly graphics: Phaser.GameObjects.Graphics

  constructor(
    private readonly add: Phaser.GameObjects.GameObjectFactory,
    private readonly id: SignatureId,
    private readonly art: HazardArt,
    private readonly texture: string,
    private readonly frameName: (art: HazardArt, index: number) => string,
    private readonly depth: number
  ) {
    this.graphics = add.graphics().setDepth(depth + 1)
  }

  draw(pieces: readonly HazardPiece[], elapsedMs: number): void {
    const g = this.graphics
    const fill = FILL[this.id]
    g.clear()
    let used = 0
    for (const piece of pieces) {
      if (!piece.visible || !piece.size) continue
      if (!piece.body) {
        this.drawCue(piece, elapsedMs)
        // A target that sits still (a hop's mark, the slash's start) shows its ghost; a lane shows only its light.
        if (fill !== 'fit' || piece.cue === 'arrows') continue
      }
      if (piece.body && fill === 'bolts') this.drawBolts(piece, elapsedMs)
      if (piece.body && fill === 'blade') this.drawBlade(piece)
      if (piece.body && fill === 'beam') this.drawBeam(piece, elapsedMs)
      if (piece.body && (fill === 'boss' || (fill === 'fit' && this.id !== 'giga_hop'))) this.drawRush(piece)
      if (piece.body && fill === 'row') g.fillStyle(0xf2ff8a, 0.95).fillRect(piece.x - piece.size.width / 2, piece.y - piece.size.height, piece.size.width, 1)
      // `boss`: the drawn boss is the slash, so only its rush lines are added.
      if (fill === 'bolts' || fill === 'blade' || fill === 'beam' || fill === 'boss') continue
      const source = this.sprites[used] ?? this.makeSprite(used)
      for (const tile of tileSignaturePiece(piece, { width: source.frame.realWidth, height: source.frame.realHeight }, fill)) {
        const sprite = this.sprites[used] ?? this.makeSprite(used)
        used += 1
        sprite
          .setFrame(this.frameName(this.art, tile.frame ?? (piece.frame + (tile.frameOffset ?? 0)) % this.art.frames))
          .setPosition(tile.x, tile.y)
          .setDisplaySize(tile.width, tile.height)
          .setAlpha(piece.alpha)
          .setFlipX(piece.flipX)
          .setVisible(true)
        if (tile.crop) sprite.setCrop(tile.crop.x, tile.crop.y, tile.crop.width, tile.crop.height)
        else sprite.setCrop()
      }
    }
    for (let i = used; i < this.sprites.length; i += 1) this.sprites[i].setVisible(false)
  }

  destroy(): void {
    this.sprites.forEach((sprite) => sprite.destroy())
    this.sprites.length = 0
    this.graphics.destroy()
  }

  private makeSprite(index: number): Phaser.GameObjects.Sprite {
    const sprite = this.add.sprite(0, 0, this.texture, this.frameName(this.art, 0)).setOrigin(0.5, 1)
      .setDepth(FILL[this.id] === 'jet' || FILL[this.id] === 'stack' ? WALL_DEPTH : this.depth).setVisible(false)
    this.sprites[index] = sprite
    return sprite
  }

  /** Light rising from the lane's foot, a bright edge on the floor, and chevrons: down for safe, along for a crossing. */
  private drawCue(piece: HazardPiece, elapsedMs: number): void {
    const g = this.graphics
    const { width, height } = piece.size!
    const left = piece.x - width / 2
    const safe = piece.cue === 'safe' || piece.cue === 'dark'
    const color = safe ? SAFE : WARN
    const pulse = 0.7 + 0.3 * Math.sin(elapsedMs / 60)
    const glow = safe ? 18 : Math.min(GLOW_MAX, height)
    const band = glow / GLOW_BANDS
    if (piece.cue === 'arrows') {
      g.fillStyle(color, 0.16 * pulse).fillRect(left, piece.y - height, width, height)
      g.fillStyle(color, 0.8 * pulse).fillRect(left, piece.y - 1, width, 1).fillRect(left, piece.y - height, width, 1)
      const step = piece.flipX ? -5 : 5
      const mid = piece.y - height / 2
      const slide = ((elapsedMs / 18) % 32) * Math.sign(step)
      g.lineStyle(2, color, 0.9 * pulse)
      for (let x = left + 16; x < left + width; x += 32) {
        const tip = x + slide
        if (tip < left + 6 || tip > left + width - 6) continue
        g.lineBetween(tip - step, mid - 4, tip, mid).lineBetween(tip, mid, tip - step, mid + 4)
      }
      return
    }
    for (let i = 0; i < GLOW_BANDS; i += 1) {
      g.fillStyle(color, 0.3 * pulse * (1 - i / GLOW_BANDS)).fillRect(left, piece.y - band * (i + 1), width, band)
    }
    g.fillStyle(color, pulse).fillRect(left, piece.y - 2, width, 2)
    if (!safe) return
    const y = piece.y - 26 + 3 * Math.sin(elapsedMs / 110)
    g.lineStyle(2, color, 1)
    g.lineBetween(piece.x - 6, y - 5, piece.x, y).lineBetween(piece.x, y, piece.x + 6, y - 5)
  }

  /** Lightning down the lane, redrawn from the frame number so a paused game holds still. */
  private drawBolts(piece: HazardPiece, elapsedMs: number): void {
    const g = this.graphics
    const { width, height } = piece.size!
    const left = piece.x - width / 2
    const beat = Math.floor(elapsedMs / 50)
    const count = Math.max(2, Math.round(width / 34))
    for (let i = 0; i < GLOW_BANDS; i += 1) {
      const band = height / GLOW_BANDS
      g.fillStyle(0xfff27a, 0.2 * (1 - i / GLOW_BANDS)).fillRect(left, piece.y - band * (i + 1), width, band)
    }
    g.fillStyle(DANGER, 1).fillRect(left, piece.y - 2, width, 2)
    for (let i = 0; i < count; i += 1) {
      const centre = left + ((i + 0.5) * width) / count
      const points: Array<{ x: number; y: number }> = []
      for (let n = 0; n <= 8; n += 1) {
        const jitter = (((beat * 7 + i * 13 + n * 29) % 17) / 16 - 0.5) * Math.min(22, width / count)
        points.push({ x: centre + jitter, y: piece.y - height + (height * n) / 8 })
      }
      g.lineStyle(4, 0xffd23e, 0.55).strokePoints(points)
      g.lineStyle(1, 0xffffff, 1).strokePoints(points)
    }
  }

  /** A long thin crescent: bright edge ahead, frost trailing behind. */
  private drawBlade(piece: HazardPiece): void {
    const g = this.graphics
    const { width, height } = piece.size!
    const ahead = piece.flipX ? -1 : 1
    const tip = piece.x + (ahead * width) / 2
    const tail = piece.x - (ahead * width) / 2
    const top = piece.y - height
    const mid = piece.y - height / 2
    g.fillStyle(0x8fd8ff, 0.3).fillTriangle(tip, mid, tail - ahead * 26, top - 2, tail - ahead * 26, piece.y + 2)
    g.fillStyle(0xbfeaff, 1).fillTriangle(tip, mid, tail, top, tail, piece.y)
    g.fillStyle(0xffffff, 1).fillTriangle(tip, mid, tail + ahead * 12, mid - 2, tail + ahead * 12, mid + 2)
  }

  /** Omega's falling command wave: a red bar with a white core and ticks running along it. */
  private drawBeam(piece: HazardPiece, elapsedMs: number): void {
    const g = this.graphics
    const { width, height } = piece.size!
    const left = piece.x - width / 2
    const top = piece.y - height
    g.fillStyle(0x7a1fd0, 0.35).fillRect(left, top - 14, width, 14)
    g.fillStyle(0xd8203a, 0.9).fillRect(left, top, width, height)
    g.fillStyle(0xff8a7a, 1).fillRect(left, top + 4, width, height - 8)
    g.fillStyle(0xffffff, 1).fillRect(left, top + height / 2 - 2, width, 4)
    g.fillStyle(0x7a1fd0, 1)
    for (let x = (elapsedMs / 12) % 24; x < width - 3; x += 24) g.fillRect(left + x, top + 1, 3, height - 2)
  }

  /** A bright front edge and fading speed lines, so a fast body stands out from a background of its own colour. */
  private drawRush(piece: HazardPiece): void {
    const g = this.graphics
    const { width, height } = piece.size!
    const facing = piece.flipX ? -1 : 1
    const front = piece.x + facing * width / 2
    const mid = piece.y - height / 2
    g.lineStyle(2, 0xffffff, 0.95)
    g.lineBetween(front - facing * 7, piece.y - height, front, mid).lineBetween(front, mid, front - facing * 7, piece.y - 1)
    for (let i = 0; i < 3; i += 1) {
      const y = piece.y - height * (0.2 + 0.3 * i)
      const back = piece.x - facing * width / 2
      g.fillStyle(0xffffff, 0.75).fillRect(Math.min(back, back - facing * 14), y, 14, 1)
      g.fillStyle(0xffffff, 0.35).fillRect(Math.min(back - facing * 14, back - facing * 34), y, 20, 1)
    }
  }
}
