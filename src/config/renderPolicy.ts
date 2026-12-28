/** The render policy: game-pixel size (GAME_WIDTH, GAME_HEIGHT, GAME_SIZE), strict pixel settings and the smooth or integer zoom rule. */
export const STRICT_PIXEL_RENDER_POLICY = Object.freeze({
  antialias: false,
  pixelArt: true,
  roundPixels: true,
  resolution: 1
})

export const GAME_WIDTH = 448
export const GAME_HEIGHT = 252
/**
 * Layout size in game pixels. Scene cameras zoom by the render scale (config/hdRender.ts), so
 * `scene.scale.width/height` are canvas pixels (448*scale): laying out with them put menus off
 * centre at 2x and mostly off screen at 6x. Destructure this instead.
 */
export const GAME_SIZE = Object.freeze({ width: GAME_WIDTH, height: GAME_HEIGHT })

/** The Options `Pixel scaling` choice (prompt 04 §4.3, prompt 08 §8.4). */
export type PixelScaling = 'smooth' | 'integer'
export const PIXEL_SCALING_MODES: readonly PixelScaling[] = Object.freeze(['smooth', 'integer'])
let pixelScalingSource: () => PixelScaling = () => 'smooth'
/** The settings store says where the player's choice lives; this module stays free of imports. */
export function setPixelScalingSource(source: () => PixelScaling): void {
  pixelScalingSource = source
}
export function currentPixelScaling(): PixelScaling {
  try {
    const mode = pixelScalingSource()
    return mode === 'integer' ? 'integer' : 'smooth'
  } catch {
    return 'smooth'
  }
}

/**
 * Screen size of one game pixel. `smooth` (the default) fills the window on its limiting axis at any size
 * (V11-11: whole-number zoom left a third of a 1280x720 window black); the canvas itself is still drawn at a
 * whole number of pixels per game pixel and the browser scales it (`hdRenderMath.ts`). `integer` keeps
 * `floor(min(w/448, h/252))` (at least 1) and letterboxes, for exact square pixels.
 */
export function resolveGameZoom(parentWidth: number, parentHeight: number, pixelScaling: PixelScaling = currentPixelScaling()): number {
  const raw = Math.min(parentWidth / GAME_WIDTH, parentHeight / GAME_HEIGHT)
  if (!Number.isFinite(raw) || raw <= 0) return 1
  if (pixelScaling === 'integer') return Math.max(1, Math.floor(raw))
  return Math.max(0.25, raw)
}
