/** Where the HUD rails sit and what their cells show (V11-10): pure game-pixel maths for `HUD.ts`, no Phaser. */
export type HudRect = { x: number; y: number; width: number; height: number }

/** A vertical rail: the frame, then `cells` cells of `cell` size every `pitch` px; the bottom cell is the last point lost. */
export type HudRail = { frame: HudRect; cell: { width: number; height: number }; pitch: number; cells: number }

export type HudLayout = {
  emblem: HudRect
  weaponIcon: HudRect
  heroLabel: { x: number; y: number }
  weaponLabel: { x: number; y: number }
  health: HudRail
  energy: HudRail
  bossPortrait: HudRect
  /** Right-aligned beside the portrait. */
  bossLabel: { x: number; y: number }
  /** Right-aligned under the boss name: the phase, the attack or the hit result, two lines at most. */
  statusLabel: { x: number; y: number }
  boss: HudRail
}

/** Over the world, its gates and tall art (all under depth 10); under the pause cover (900), toasts (3000) and dialogue (20000). */
export const HUD_DEPTH = 880
/** The most health cells a rail draws: the hero's largest maximum. Past it a cell is a share, not a point. */
export const HEALTH_CELLS_MAX = 24
export const ENERGY_CELLS = 14
export const BOSS_CELLS = 28
/** Lost cells stay white this long, then drain one cell at a time. */
export const TRAIL_HOLD_MS = 200
export const TRAIL_DRAIN_MS_PER_CELL = 40
/** Rails and labels drop to this alpha while the hero stands behind them. */
export const HUD_FADED_ALPHA = 0.3

/** Frame thickness plus padding on each side of the cells. */
const RAIL_INSET = 2

function rail(x: number, y: number, cell: { width: number; height: number }, pitch: number, cells: number): HudRail {
  const height = cells * pitch - (pitch - cell.height) + RAIL_INSET * 2
  return { frame: { x, y, width: cell.width + RAIL_INSET * 2, height }, cell, pitch, cells }
}

/** One cell is one hit point up to `HEALTH_CELLS_MAX`. */
export function healthCellCount(maxHp: number): number {
  return Math.min(HEALTH_CELLS_MAX, Math.max(1, Math.round(maxHp) || 1))
}

export function getHudLayout(viewWidth: number, maxHp = 8): HudLayout {
  return {
    emblem: { x: 8, y: 8, width: 12, height: 12 },
    weaponIcon: { x: 22, y: 8, width: 12, height: 12 },
    heroLabel: { x: 38, y: 7 },
    weaponLabel: { x: 38, y: 17 },
    health: rail(8, 22, { width: 8, height: 3 }, 4, healthCellCount(maxHp)),
    energy: rail(24, 22, { width: 4, height: 3 }, 4, ENERGY_CELLS),
    bossPortrait: { x: viewWidth - 24, y: 6, width: 16, height: 16 },
    bossLabel: { x: viewWidth - 28, y: 7 },
    statusLabel: { x: viewWidth - 28, y: 18 },
    boss: rail(viewWidth - 20, 24, { width: 8, height: 2 }, 3, BOSS_CELLS)
  }
}

/** Top-left of cell `index`, counted from the bottom of the rail. */
export function railCellOrigin(target: HudRail, index: number): { x: number; y: number } {
  return {
    x: target.frame.x + RAIL_INSET,
    y: target.frame.y + target.frame.height - RAIL_INSET - target.cell.height - index * target.pitch
  }
}

/** Lit cells: a share of the maximum, rounded up, so the last sliver of health still shows a cell. */
export function litCells(value: number, max: number, cells: number): number {
  if (!(max > 0) || !(value > 0)) return 0
  // The epsilon keeps 3 of 24 at three cells when the division lands a hair over.
  return Math.min(cells, Math.max(1, Math.ceil((value / max) * cells - 1e-6)))
}

export type HealthTone = 'good' | 'warn' | 'danger'

/** Amber at half, red at a quarter. */
export function healthTone(value: number, max: number): HealthTone {
  const share = max > 0 ? value / max : 0
  return share <= 0.25 ? 'danger' : share <= 0.5 ? 'warn' : 'good'
}

/** The white cells a hit leaves behind: held, then drained; a heal or a reset catches up at once. */
export class RailTrail {
  private shown = 0
  private holdMs = 0
  private drainMs = 0

  /** Cells the trail reaches (never fewer than `lit`). */
  tick(deltaMs: number, lit: number): number {
    if (lit >= this.shown) return this.reset(lit)
    if (this.holdMs < TRAIL_HOLD_MS) {
      this.holdMs += deltaMs
      return this.shown
    }
    this.drainMs += deltaMs
    const drained = Math.floor(this.drainMs / TRAIL_DRAIN_MS_PER_CELL)
    this.drainMs -= drained * TRAIL_DRAIN_MS_PER_CELL
    this.shown = Math.max(lit, this.shown - drained)
    return this.shown
  }

  reset(lit: number): number {
    this.shown = lit
    this.holdMs = 0
    this.drainMs = 0
    return lit
  }
}

export function rectsOverlap(a: HudRect, b: HudRect, pad = 0): boolean {
  return a.x - pad < b.x + b.width && a.x + a.width + pad > b.x && a.y - pad < b.y + b.height && a.y + a.height + pad > b.y
}

/** Alpha one frame later: full with nothing behind the group, `HUD_FADED_ALPHA` with the hero there; about 150 ms either way. */
export function nextHudAlpha(alpha: number, covered: boolean, deltaMs: number): number {
  const step = Math.max(0, deltaMs) / 200
  return covered ? Math.max(HUD_FADED_ALPHA, alpha - step) : Math.min(1, alpha + step)
}
