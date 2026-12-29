/** What hangs in each district's upper sky, over the painted skyline: a moon, stars, and drifting cloud or smoke. Pure maths, no Phaser. */
import { GAME_WIDTH } from '../config/renderPolicy'

export type SkyRun = Readonly<{ x: number; y: number; width: number }>
export type SkyDressing = Readonly<{
  /** The light everything is mixed towards. */
  light: number
  moon?: Readonly<{ x: number; y: number; radius: number; mix: number }>
  stars: number
  clouds: number
  /** Share of `light` in the brightest cloud; 0 is the sky itself. */
  cloudMix: number
  /** Drift, px per second. */
  drift: number
}>

/** Nothing in the sky reaches below this row, where the painted skylines begin. */
export const SKY_DRESSING_BOTTOM = 74
export const SKY_CLOUDS_MAX = 7
/** How much of the camera's scroll the sky follows: less than the farthest painted layer (0.08). */
export const SKY_PARALLAX = 0.03

const DRESSING: Readonly<Record<string, SkyDressing>> = {
  tutorial_sentinel: { light: 0x9fc4ff, moon: { x: 292, y: 40, radius: 9, mix: 0.42 }, stars: 34, clouds: 3, cloudMix: 0.1, drift: 1.5 },
  pyro_maw: { light: 0xff7a3c, stars: 0, clouds: 7, cloudMix: 0.17, drift: 4 },
  tide_reaver: { light: 0x8fd0ff, moon: { x: 300, y: 42, radius: 15, mix: 0.4 }, stars: 0, clouds: 7, cloudMix: 0.14, drift: 3 },
  volt_hopper: { light: 0xb8c0ff, moon: { x: 250, y: 38, radius: 11, mix: 0.45 }, stars: 40, clouds: 3, cloudMix: 0.1, drift: 1.5 },
  basalt_titan: { light: 0xe0b070, moon: { x: 286, y: 44, radius: 17, mix: 0.24 }, stars: 0, clouds: 6, cloudMix: 0.12, drift: 2 },
  ferro_blade: { light: 0xb0b6d8, moon: { x: 236, y: 40, radius: 12, mix: 0.3 }, stars: 12, clouds: 6, cloudMix: 0.12, drift: 5 },
  mire_wraith: { light: 0xa8f0a0, moon: { x: 296, y: 44, radius: 18, mix: 0.3 }, stars: 0, clouds: 6, cloudMix: 0.12, drift: 1.5 },
  gale_vixen: { light: 0xcfe4ff, moon: { x: 272, y: 36, radius: 12, mix: 0.4 }, stars: 0, clouds: 7, cloudMix: 0.17, drift: 12 },
  glacier_ronin: { light: 0xa8dcff, moon: { x: 304, y: 34, radius: 12, mix: 0.5 }, stars: 44, clouds: 2, cloudMix: 0.09, drift: 1 },
  omega_fortress: { light: 0xc070ff, moon: { x: 280, y: 42, radius: 20, mix: 0.26 }, stars: 18, clouds: 5, cloudMix: 0.13, drift: 2.5 }
}

/** The stage's sky, or null for a stage without one (the mechanics lab). */
export function skyDressingFor(stageId: string): SkyDressing | null {
  return DRESSING[stageId] ?? null
}

/** A steady value in [0, 1) for one thing's `channel`. */
function seeded(index: number, channel: number): number {
  const value = Math.sin((index + 1) * 91.7 + channel * 217.3) * 43758.5453
  return value - Math.floor(value)
}

/** One run of pixels per row of a disc centred on 0,0. */
export function discRuns(radius: number): SkyRun[] {
  return Array.from({ length: radius * 2 }, (_, row) => {
    const y = row - radius
    const half = Math.round(Math.sqrt(Math.max(0, radius * radius - (y + 0.5) ** 2)))
    return { x: -half, y, width: half * 2 }
  }).filter((run) => run.width > 0)
}

/** Stars as single pixels with a brightness, thinner towards the skyline. */
export function skyStars(count: number): Array<{ x: number; y: number; mix: number }> {
  return Array.from({ length: count }, (_, index) => ({
    x: Math.floor(seeded(index, 0) * GAME_WIDTH),
    y: Math.floor(seeded(index, 1) ** 1.5 * (SKY_DRESSING_BOTTOM - 4)),
    mix: 0.18 + seeded(index, 2) * 0.42
  }))
}

export type SkyCloud = Readonly<{ x: number; y: number; width: number; height: number; speed: number; shade: number; runs: SkyRun[] }>

/** Flat-bottomed banks in stepped rows, widest at the base: the shape the painted skylines use. */
export function skyClouds(count: number): SkyCloud[] {
  return Array.from({ length: Math.min(count, SKY_CLOUDS_MAX) }, (_, index) => {
    const width = 70 + Math.round(seeded(index, 3) * 90)
    const height = 5 + Math.round(seeded(index, 4) * 5)
    const y = 8 + Math.round(((index + seeded(index, 5) * 0.6) / count) * (SKY_DRESSING_BOTTOM - 20))
    const runs: SkyRun[] = []
    for (let row = 0; row < height; row += 1) {
      const rise = (height - 1 - row) / height
      const left = Math.round(width * (rise * (0.2 + seeded(index * 11 + row, 6) * 0.22)))
      const right = Math.round(width * (rise * (0.2 + seeded(index * 11 + row, 7) * 0.22)))
      runs.push({ x: left, y: row, width: Math.max(6, width - left - right) })
    }
    // Loose wisps past each end of the base.
    runs.push({ x: -9, y: height - 1, width: 6 }, { x: width + 4, y: height - 2, width: 8 })
    return { x: Math.round(seeded(index, 8) * GAME_WIDTH), y, width, height, speed: 0.6 + seeded(index, 9) * 0.8, shade: 0.55 + seeded(index, 10) * 0.45, runs }
  })
}

/** Where a cloud's left end sits on screen: it leaves one side whole and comes back on the other. */
export function skyCloudX(cloud: SkyCloud, drift: number, timeMs: number, scrollX: number): number {
  const lap = GAME_WIDTH + cloud.width + 40
  const at = cloud.x - (drift * cloud.speed * timeMs) / 1000 - scrollX * SKY_PARALLAX * (0.6 + cloud.shade * 0.4)
  return Math.round((((at % lap) + lap) % lap) - cloud.width - 20)
}
