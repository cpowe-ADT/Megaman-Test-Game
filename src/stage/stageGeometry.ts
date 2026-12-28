/**
 * Stage geometry the scene only draws (EVAL-P6-009, Heat Works): floor gaps split the one main ground
 * strip into spans, and a stage's world reaches above the first screen when it authors a tall room.
 * Pure; `Game.buildStage` and `scenes/game/StageBackdrop.ts` are the Phaser edges.
 */

/** A pit in the main ground: left edge and width, world px. */
export type FloorGap = { x: number; width: number }
/** A piece of the main ground between pits: left edge and width, world px. */
export type GroundSpan = { x: number; width: number }

/** Main ground strip height (its top is the floor at `screenHeight - 16`). */
export const MAIN_GROUND_HEIGHT = 16

/** The main ground minus its gaps: clipped to the world, overlapping gaps merged, empty spans dropped. */
export function splitMainGround(worldWidth: number, gaps: readonly FloorGap[] = []): GroundSpan[] {
  const cuts = gaps
    .map((gap) => ({ start: Math.max(0, gap.x), end: Math.min(worldWidth, gap.x + gap.width) }))
    .filter((cut) => cut.end > cut.start)
    .sort((a, b) => a.start - b.start)
  const spans: GroundSpan[] = []
  let cursor = 0
  for (const cut of cuts) {
    if (cut.start > cursor) spans.push({ x: cursor, width: cut.start - cursor })
    cursor = Math.max(cursor, cut.end)
  }
  if (cursor < worldWidth) spans.push({ x: cursor, width: worldWidth - cursor })
  return spans
}

/** The main ground as platform definitions: one solid strip per span; the first keeps the old id. */
export function mainGroundPlatforms(stageId: string, worldWidth: number, screenHeight: number, gaps: readonly FloorGap[] = []) {
  return splitMainGround(worldWidth, gaps).map((span, index) => ({
    id: index === 0 ? `${stageId}_main_ground` : `${stageId}_main_ground_${index + 1}`,
    x: span.x + span.width / 2,
    y: screenHeight - MAIN_GROUND_HEIGHT / 2,
    width: span.width,
    height: MAIN_GROUND_HEIGHT,
    type: 'solid' as const,
    color: 0x1a2230,
    tileKind: 'ground' as const
  }))
}

/**
 * Top of the stage's world, game px: 0 for a one-screen-tall stage, and the top of its tallest room
 * (a `verticalScreens` segment or a room lock taller than the screen) otherwise, so the backdrop covers
 * everything the camera can scroll to.
 */
export function stageVerticalTop(
  arena: { verticalSegments?: readonly { verticalScreens: number }[]; roomLocks?: readonly { room: { y: number } }[] },
  screenHeight: number
): number {
  const segmentTops = (arena.verticalSegments ?? []).map((segment) => screenHeight - Math.max(1, Math.floor(segment.verticalScreens)) * screenHeight)
  const lockTops = (arena.roomLocks ?? []).map((lock) => lock.room.y)
  return Math.min(0, ...segmentTops, ...lockTops)
}

/** A piece of a parallax layer: world y, height and texture offset; `storey` 0 is the first screen, 1 and up repeat it above. */
export type BackdropSpan = { y: number; height: number; tileY: number; storey: number }

/**
 * The world-y spans a parallax layer tiles across (`StageBackdrop`, EVAL-P13-003): the first-screen copy
 * from the layer's authored y down to the floor and, in a room taller than one screen, a copy per storey
 * above it. A storey is the whole picture, `horizonY` (the farthest layer's top) down to the floor, so
 * the layers keep their places against each other all the way up.
 */
export function backdropLayerSpans(layerY: number, top: number, height: number, horizonY: number): BackdropSpan[] {
  const spans: BackdropSpan[] = [{ y: layerY, height: Math.max(16, height - layerY), tileY: 0, storey: 0 }]
  const period = height - horizonY
  for (let storey = 1; period > 0 && height - storey * period > top; storey += 1) {
    const artTop = layerY - storey * period
    const y = Math.max(top, artTop)
    const bottom = height - storey * period
    if (bottom > y) spans.push({ y, height: bottom - y, tileY: y - artTop, storey })
  }
  return spans
}

/** The farthest layer's top: the skyline's picture starts here and flat sky fills the rows above it. */
export function backdropHorizonY(layers: readonly { y: number }[]): number {
  return layers.length > 0 ? Math.min(...layers.map((layer) => layer.y)) : 0
}

/** Camera climb, game px, over which the storeys above fade in. */
export const STOREY_FADE_IN_PX = 48

/**
 * Alpha of the storeys above the first screen. At rest they are off: the rows over the skyline are open
 * sky, not the feet of the next copy. They fade in as a tall room's camera climbs, so a climb never runs
 * into a blank band ("graphics disappear at the top of the stage", 13b.2).
 */
export function upperStoreyAlpha(scrollY: number): number {
  return Math.min(1, Math.max(0, -scrollY / STOREY_FADE_IN_PX))
}

const SKY_BAND_PX = 12
/** The top of the frame is this much darker than the sky at the skyline, which also seats the HUD. */
const SKY_TOP_SHADE = 0.35

/** Flat steps of sky from the frame's top (darkest) down to the skyline, where the last step is the art's own sky colour. */
export function skyBands(horizonY: number, skyColor: number): Array<{ y: number; height: number; color: number }> {
  const count = Math.ceil(Math.max(0, horizonY) / SKY_BAND_PX)
  return Array.from({ length: count }, (_, index) => ({
    y: index * SKY_BAND_PX,
    height: Math.min(SKY_BAND_PX, horizonY - index * SKY_BAND_PX),
    color: blendOpaqueColor(skyColor, 0x000000, SKY_TOP_SHADE * (1 - (index + 1) / count))
  }))
}

/** A texture colour as the renderer shows it under a multiply tint. */
export function tintColor(color: number, tint = 0xffffff): number {
  const channel = (shift: number) => Math.round((((color >> shift) & 0xff) * ((tint >> shift) & 0xff)) / 255)
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

/** The highest world-y these spans reach: for "the backdrop covers the camera's full vertical bounds". */
export function backdropCoverageTop(spans: readonly { y: number }[]): number {
  return Math.min(...spans.map((span) => span.y))
}

/** The camera's reachable vertical scroll, world px: from the stage's tallest room top down to the first screen (0). */
export function cameraScrollRange(top: number): { min: number; max: number } {
  return { min: Math.min(0, top), max: 0 }
}

/**
 * Alpha-composites `overlay` over `base` (both 0xRRGGBB) at `alpha` and returns an opaque 0xRRGGBB result.
 * Phaser's Canvas and WebGL renderers round a live alpha fill a channel or two apart, which 40-hd-render
 * reads as a 1x/2x pixel mismatch; blending once, here, and filling opaque removes the renderer from it.
 */
export function blendOpaqueColor(base: number, overlay: number, alpha: number): number {
  const mix = (shift: number) =>
    Math.round(((base >> shift) & 0xff) * (1 - alpha) + ((overlay >> shift) & 0xff) * alpha)
  return (mix(16) << 16) | (mix(8) << 8) | mix(0)
}
