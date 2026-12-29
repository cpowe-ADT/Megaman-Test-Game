/**
 * Pure math for HD rendering (no Phaser import so unit tests can load it). See hdRender.ts.
 */
import { resolveGameZoom } from './renderPolicy'

export interface RenderScale {
  /** CSS pixels per game pixel: the exact fit (`smooth`) or a whole number (`integer`). */
  zoom: number
  /** Device pixel ratio actually used (1 under automation). */
  dpr: number
  /** Canvas pixels per game pixel, always whole: zoom * dpr rounded up (down when within 2%), at most MAX_RENDER_SCALE. */
  scale: number
  /** CSS zoom for the canvas so it covers 448*zoom by 252*zoom CSS pixels: zoom/scale. */
  cssZoom: number
}

/**
 * Largest canvas pixels per game pixel. Uncapped, a 2560x1440 window on a 2x display rendered a
 * 4480x2520 canvas (45MB per buffer, and every Text at resolution 10). At 6 the canvas is at most
 * 2688x1512 (16MB) and the browser scales it up with nearest-neighbour, or smoothly when a
 * game pixel is not a whole number of device pixels (`canvasNeedsSmoothing`).
 */
export const MAX_RENDER_SCALE = 6

export function resolveRenderScale(
  parentWidth: number,
  parentHeight: number,
  devicePixelRatio: number,
  forceDprOne = false
): RenderScale {
  const zoom = resolveGameZoom(parentWidth, parentHeight)
  const rawDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1
  const dpr = forceDprOne ? 1 : Math.min(3, Math.max(1, rawDpr))
  const exact = zoom * dpr
  const nearest = Math.round(exact)
  // Rounding up draws at least the screen's detail and lets the browser scale down: every game pixel is the
  // same size on the canvas, where a fractional camera zoom would make some rows a pixel taller than others.
  const whole = nearest >= 1 && Math.abs(exact - nearest) < 0.02 ? nearest : Math.max(1, Math.ceil(exact))
  const scale = Math.min(MAX_RENDER_SCALE, whole)
  return { zoom, dpr, scale, cssZoom: zoom / scale }
}

/**
 * Whether the browser should interpolate the canvas. Nearest-neighbour is exact while a game pixel covers a
 * whole number of device pixels; at any other size it drops or doubles rows, so the canvas is smoothed, which
 * at two or more canvas pixels per game pixel only softens the edges by a fraction of a device pixel.
 */
export function canvasNeedsSmoothing(view: RenderScale): boolean {
  const devicePixels = view.zoom * view.dpr
  return Math.abs(devicePixels - Math.round(devicePixels)) > 0.001
}

/** Scroll value that keeps a top-left-origin camera inside its bounds. */
export function clampScroll(value: number, boundsStart: number, boundsSize: number, displaySize: number): number {
  const min = boundsStart
  const max = Math.max(min, boundsStart + boundsSize - displaySize)
  if (value < min) return min
  if (value > max) return max
  return value
}

/** Scroll value that centres `center` in a top-left-origin camera. */
export function centerScroll(center: number, displaySize: number): number {
  return center - displaySize / 2
}

/** World rectangle a top-left-origin camera shows. */
export function worldViewFor(scrollX: number, scrollY: number, width: number, height: number, zoomX: number, zoomY: number) {
  return { x: scrollX, y: scrollY, width: width / zoomX, height: height / zoomY }
}

