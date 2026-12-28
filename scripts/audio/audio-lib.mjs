// Shared helpers for the audio scripts (sfx-synth, compose, measure-music, check-credits): a seeded PRNG,
// a 16-bit PCM WAV writer, and ffmpeg wrappers for loudness, decoding and Vorbis encoding.
// One loudness target and one loop-seam rule live here so every script measures the same way.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** Integrated loudness every music track is normalized to (ffmpeg loudnorm / EBU R128), and the allowed error. */
export const MUSIC_LOUDNESS_TARGET_LUFS = -16
export const MUSIC_LOUDNESS_TOLERANCE_LU = 1
/** Loudest true peak a music track may reach after normalization. */
export const MUSIC_TRUE_PEAK_MAX_DBTP = -1
/** Loop step: RMS level of the window before a loop's end against the window before its start, in dB. */
export const LOOP_SEAM_WINDOW_MS = 250
export const LOOP_SEAM_MAX_DB = 1
/** A stage song loops for 60 to 90 seconds (V11-13). */
export const STAGE_LOOP_MIN_SECONDS = 60
export const STAGE_LOOP_MAX_SECONDS = 90

/** mulberry32: a small deterministic PRNG; the same seed always gives the same sound. */
export function createRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function ensureDir(path) {
  mkdirSync(dirname(path), { recursive: true })
}

/** Writes mono float samples (-1..1) as 16-bit PCM WAV. */
export function writeWav(path, samples, sampleRate) {
  const bytes = Buffer.alloc(44 + samples.length * 2)
  bytes.write('RIFF', 0, 'ascii')
  bytes.writeUInt32LE(36 + samples.length * 2, 4)
  bytes.write('WAVE', 8, 'ascii')
  bytes.write('fmt ', 12, 'ascii')
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(sampleRate, 24)
  bytes.writeUInt32LE(sampleRate * 2, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36, 'ascii')
  bytes.writeUInt32LE(samples.length * 2, 40)
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index]))
    bytes.writeInt16LE(Math.round(value * 32767), 44 + index * 2)
  }
  ensureDir(path)
  writeFileSync(path, bytes)
}

function ffmpeg(args, input) {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], {
    input,
    maxBuffer: 512 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe']
  })
}

/** Encodes float samples (interleaved when `channels` is 2) straight to Ogg Vorbis (VBR quality `quality`, -1..10, or an average `bitrate`), with an optional gain. */
export function encodeOgg(path, samples, sampleRate, { quality = 2, gainDb = 0, outRate = sampleRate, channels = 1, bitrate } = {}) {
  ensureDir(path)
  const pcm = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)
  const filters = gainDb === 0 ? [] : ['-af', `volume=${gainDb.toFixed(3)}dB`]
  // bitexact: a fixed Ogg serial and no encoder version tag, so the same samples always give the same bytes.
  ffmpeg(
    ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(sampleRate), '-ac', String(channels), '-i', 'pipe:0', ...filters, '-ar', String(outRate), '-ac', String(channels), '-c:a', 'libvorbis', ...(bitrate ? ['-b:a', bitrate] : ['-q:a', String(quality)]), '-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1', path],
    pcm
  )
}

/** Integrated loudness (LUFS), true peak (dBTP) and loudness range of a file or of raw float samples. */
export function measureLoudness(source, sampleRate, channels = 1) {
  const args = ['-nostats']
  let input
  if (typeof source === 'string') {
    args.push('-i', source)
  } else {
    args.push('-f', 'f32le', '-ar', String(sampleRate), '-ac', String(channels), '-i', 'pipe:0')
    input = Buffer.from(source.buffer, source.byteOffset, source.byteLength)
  }
  args.push('-af', `loudnorm=I=${MUSIC_LOUDNESS_TARGET_LUFS}:TP=${MUSIC_TRUE_PEAK_MAX_DBTP}:LRA=11:print_format=json`, '-f', 'null', '-')
  // loudnorm prints its measurement as JSON on stderr.
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { input, maxBuffer: 64 * 1024 * 1024 })
  const stderr = String(result.stderr ?? '')
  if (result.status !== 0 || !stderr.includes('input_i')) {
    throw new Error(`ffmpeg loudnorm failed for ${typeof source === 'string' ? source : 'samples'}: ${stderr.slice(-400)}`)
  }
  const json = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1))
  return { integratedLufs: Number(json.input_i), truePeakDbtp: Number(json.input_tp), rangeLu: Number(json.input_lra) }
}

/** Decodes any audio file to mono float samples at `sampleRate` (what a browser AudioContext would hold, summed to mono). */
export function decodeMono(path, sampleRate = 48000) {
  const bytes = ffmpeg(['-v', 'error', '-i', path, '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1'])
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

/** Decodes any audio file to [left, right] float samples at `sampleRate`. */
export function decodeStereo(path, sampleRate) {
  const bytes = ffmpeg(['-v', 'error', '-i', path, '-ac', '2', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1'])
  const both = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const out = [new Float32Array(both.length / 2), new Float32Array(both.length / 2)]
  for (let index = 0; index < out[0].length; index += 1) {
    out[0][index] = both[index * 2]
    out[1][index] = both[index * 2 + 1]
  }
  return out
}

/**
 * Channels, sample rate, duration and size of an Ogg Vorbis or PCM WAV file, read from its own bytes: ffprobe
 * is missing or broken on some machines (this Mac's Homebrew build), and the headers hold all of it.
 */
export function probe(path) {
  const bytes = readFileSync(path)
  return { ...probeBytes(bytes), bytes: bytes.length }
}

export function probeBytes(bytes) {
  if (bytes.toString('latin1', 0, 4) === 'RIFF') {
    let offset = 12
    let format
    while (offset + 8 <= bytes.length) {
      const id = bytes.toString('latin1', offset, offset + 4)
      const size = bytes.readUInt32LE(offset + 4)
      if (id === 'fmt ') format = { channels: bytes.readUInt16LE(offset + 10), sampleRate: bytes.readUInt32LE(offset + 12), block: bytes.readUInt16LE(offset + 20) }
      if (id === 'data' && format) return { codec: 'pcm', channels: format.channels, sampleRate: format.sampleRate, samples: size / format.block, seconds: size / format.block / format.sampleRate }
      offset += 8 + size + (size % 2)
    }
    throw new Error('WAV without fmt and data chunks')
  }
  const head = bytes.indexOf(Buffer.from('\x01vorbis', 'latin1'))
  const lastPage = bytes.lastIndexOf('OggS', undefined, 'latin1')
  if (head < 0 || lastPage < 0) throw new Error('not an Ogg Vorbis or WAV file')
  const channels = bytes[head + 11]
  const sampleRate = bytes.readUInt32LE(head + 12)
  // The last page's granule position is the number of samples in the stream.
  const samples = Number(bytes.readBigInt64LE(lastPage + 6))
  return { codec: 'vorbis', channels, sampleRate, samples, seconds: samples / sampleRate }
}

export function rms(samples, from, to) {
  let sum = 0
  for (let index = from; index < to; index += 1) sum += samples[index] * samples[index]
  return Math.sqrt(sum / Math.max(1, to - from))
}

/**
 * How far the level steps where playback jumps from `loopEnd` back to `loopStart` (seconds): the RMS of the
 * window before each point, in dB (both floored at -60dBFS). The two windows should hold the same audio.
 */
export function loopPointSeamDb(samples, sampleRate, loopStart, loopEnd, windowMs = LOOP_SEAM_WINDOW_MS) {
  const size = Math.round((sampleRate * windowMs) / 1000)
  const level = (seconds) => Math.max(10 ** (-60 / 20), rms(samples, Math.round(seconds * sampleRate) - size, Math.round(seconds * sampleRate)))
  return Math.abs(20 * Math.log10(level(loopEnd) / level(loopStart)))
}

export function peakDb(samples) {
  let peak = 0
  for (let index = 0; index < samples.length; index += 1) peak = Math.max(peak, Math.abs(samples[index]))
  return 20 * Math.log10(Math.max(peak, 1e-9))
}

/** Scales samples in place so the loudest one sits at `targetDb` dBFS. */
export function normalizePeak(samples, targetDb) {
  let peak = 0
  for (let index = 0; index < samples.length; index += 1) peak = Math.max(peak, Math.abs(samples[index]))
  if (peak <= 0) return samples
  const scale = 10 ** (targetDb / 20) / peak
  for (let index = 0; index < samples.length; index += 1) samples[index] *= scale
  return samples
}

export function round(value, places = 2) {
  const factor = 10 ** places
  return Math.round(value * factor) / factor
}
