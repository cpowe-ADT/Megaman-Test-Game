// Renders arrangements to one mastered stereo buffer with its loop points (V11-13).
import { MUSIC_LOUDNESS_TARGET_LUFS } from '../audio-lib.mjs'
import { loopPoints, stepSeconds } from './arrange.mjs'
import { SR } from './dsp.mjs'
import { limit, mixDown } from './mix.mjs'
import { createBuses, playEvent } from './voices.mjs'

/** Audio kept after a loop's end, so no decoder edge or interpolation touches the loop point. */
export const POST_ROLL = Math.round(SR * 0.1)

const MIX = {
  prologue: { eqLimit: 2.5, gains: { pad: 1.5 } },
  game_over: { eqLimit: 2.5, gains: { pad: 1.2 } },
  ending: { eqLimit: 4 },
  results: { eqLimit: 4 }
}
/** Phase two is mixed brighter and leaner than phase one, so the change is heard as well as felt. */
const PHASE_TWO_TARGETS = [-11, -7.5, -4.5, -4.5, -10.5, -15.5]
const PHASE_ONE_TARGETS = [-7, -4.8, -4.2, -8.5, -15.5, -20.5]

function renderOne(song, options) {
  const { end } = loopPoints(song)
  const step = Math.round((SR * 60) / song.bpm / 4)
  const length = song.oneShot ? song.loopBars * 16 * step + SR * 1.6 : end + POST_ROLL
  const buses = createBuses(Math.ceil(length) + SR)
  for (const event of song.events) {
    const from = stepSeconds(event.step, song.bpm, song.swing)
    const seconds = event.len ? stepSeconds(event.step + event.len, song.bpm, song.swing) - from : undefined
    playEvent(buses, Math.round(from * SR + ((event.shiftMs ?? 0) * SR) / 1000), { ...event, seconds }, event.seedStep, song.seed)
  }
  const { channels, eq, balanceDb, leadGain } = mixDown(buses, step, options)
  if (process.env.COMPOSE_DEBUG) console.error(song.id, 'lead patch gain', leadGain.toFixed(2), 'raw balance', balanceDb.toFixed(1))
  if (song.oneShot) {
    // Ring out, then a fade over the last 0.8 s.
    const total = Math.ceil(length)
    for (const channel of channels) for (let i = 0; i < total; i += 1) channel[i] *= Math.min(1, (total - i) / (SR * 0.8)) ** 2
  }
  return { channels: channels.map((channel) => channel.subarray(0, Math.ceil(length))), eq }
}

/** Renders a track's songs back to back: a boss file holds both phases, each with its own loop region. */
export function renderTrack(track) {
  const songs = track.build(track.seed)
  const parts = songs.map((song, index) => {
    const targets = songs.length === 1 ? undefined : index === 0 ? PHASE_ONE_TARGETS : PHASE_TWO_TARGETS
    return { song, ...renderOne(song, { ...(targets ? { targets, eqLimit: 6 } : {}), ...(MIX[track.id] ?? {}) }) }
  })
  const total = parts.reduce((sum, part) => sum + part.channels[0].length, 0)
  const channels = [new Float32Array(total), new Float32Array(total)]
  const regions = []
  let at = 0
  for (const part of parts) {
    // Phases start at the same RMS; the shared master gain then sets the loudness.
    const level = rms(part.channels)
    for (const c of [0, 1]) for (let i = 0; i < part.channels[c].length; i += 1) channels[c][at + i] = part.channels[c][i] / level
    const { start, end, bar } = loopPoints(part.song)
    regions.push({ from: at, loopStart: at + start, loopEnd: at + end, bar })
    at += part.channels[0].length
  }
  return { songs, channels, regions, eq: parts.map((part) => part.eq.map((gain) => Math.round(gain * 10) / 10)) }
}

function rms(channels) {
  let sum = 0
  for (const channel of channels) for (let i = 0; i < channel.length; i += 1) sum += channel[i] ** 2
  return Math.sqrt(sum / channels.length / channels[0].length)
}

/** Interleaved stereo at the loudness target, found with `measure(samples) -> LUFS`. */
export function masterToTarget(channels, measure, ceiling = 0.72) {
  let gain = 0.12
  let samples
  for (let pass = 0; pass < 4; pass += 1) {
    samples = limit(channels, gain, 0, channels[0].length, ceiling)
    const lufs = measure(samples)
    if (Math.abs(lufs - MUSIC_LOUDNESS_TARGET_LUFS) < 0.1) break
    gain *= 10 ** ((MUSIC_LOUDNESS_TARGET_LUFS - lufs) / 20)
  }
  return { samples, gain }
}

/** Residual of the loop seam in dB: the 100 ms before the loop end against the 100 ms before its start. */
export function seamDb(samples, { loopStart, loopEnd }, window = SR / 10) {
  let difference = 0
  let energy = 0
  for (let i = -window; i < window / 4; i += 1) {
    for (const c of [0, 1]) {
      const a = samples[(loopStart + i) * 2 + c]
      const b = samples[(loopEnd + i) * 2 + c]
      difference += (a - b) ** 2
      energy += a * a
    }
  }
  return 10 * Math.log10(Math.max(difference, 1e-20) / Math.max(energy, 1e-20))
}
