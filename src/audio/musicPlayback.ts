import type { MusicLoop } from './musicLoops'

/**
 * Where a looping song is, and when its next bar starts (V11-13). Pure: `MusicPlayer` feeds it context time and
 * schedules what comes back. A file is `intro | loop | tail`: playback runs from 0 to `loopEnd`, then jumps back
 * to `loopStart`, where the audio is identical. Boss files hold a second region for phase two.
 */

/** Phase changes are scheduled at least this far ahead, so the bar line is never already past. */
export const PHASE_SWITCH_LEAD_SECONDS = 0.06

export type LoopRegionSeconds = { loopStart: number; loopEnd: number }

export function phaseRegion(loop: MusicLoop, phase: 1 | 2): LoopRegionSeconds | null {
  if (phase === 2) return loop.phaseTwo ? { loopStart: loop.phaseTwo.loopStart, loopEnd: loop.phaseTwo.loopEnd } : null
  return loop.loopStart !== undefined && loop.loopEnd !== undefined ? { loopStart: loop.loopStart, loopEnd: loop.loopEnd } : null
}

/** Where a phase starts playing in the file: phase one with its intro, phase two at its own first bar. */
export function phaseEntry(loop: MusicLoop, phase: 1 | 2): number {
  return phase === 2 ? loop.phaseTwo?.from ?? 0 : 0
}

/** File position after `elapsed` seconds of playback that began at `offset`. */
export function loopPosition(region: LoopRegionSeconds | null, offset: number, elapsed: number): number {
  const position = offset + Math.max(0, elapsed)
  if (!region || position < region.loopEnd) return position
  const length = region.loopEnd - region.loopStart
  return region.loopStart + ((position - region.loopStart) % length)
}

/** Seconds from `position` to the next bar line at least `lead` seconds away. Bars are counted from `loopStart`. */
export function secondsToNextBar(region: LoopRegionSeconds, barSeconds: number, position: number, lead = PHASE_SWITCH_LEAD_SECONDS): number {
  const bars = Math.ceil((position + lead - region.loopStart) / barSeconds - 1e-6)
  return region.loopStart + bars * barSeconds - position
}

export type MusicDuckState = 'dialogue' | 'pause'
/** How far each state pulls the music down, dB, and the low-pass it puts on it (Hz; null leaves it open). */
export const MUSIC_DUCKS: Record<MusicDuckState, { db: number; lowPassHz: number | null }> = {
  dialogue: { db: -4, lowPassHz: null },
  pause: { db: -6, lowPassHz: 900 }
}
export const MUSIC_OPEN_HZ = 16000

export const dbToGain = (db: number): number => 10 ** (db / 20)

/** States do not add up: the deepest one wins, and the lowest filter. */
export function duckTarget(states: Iterable<MusicDuckState>): { gain: number; lowPassHz: number } {
  let db = 0
  let lowPassHz = MUSIC_OPEN_HZ
  for (const state of states) {
    db = Math.min(db, MUSIC_DUCKS[state].db)
    lowPassHz = Math.min(lowPassHz, MUSIC_DUCKS[state].lowPassHz ?? MUSIC_OPEN_HZ)
  }
  return { gain: dbToGain(db), lowPassHz }
}
