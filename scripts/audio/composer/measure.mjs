// What can be judged about a track without hearing it (V11-13): level, peaks, balance, movement, seams, stereo.
import { SR, bandPower, spectrum, toDb } from './dsp.mjs'
import { bandShares } from './mix.mjs'

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)

function rmsDb(channels, from, to) {
  let sum = 0
  for (const channel of channels) for (let i = from; i < to; i += 1) sum += channel[i] ** 2
  return toDb(sum / channels.length / Math.max(1, to - from))
}

export function levels(channels, from, to, seconds, hop = seconds / 2, sampleRate = SR) {
  const out = []
  for (let at = from; at + seconds * sampleRate <= to; at += Math.round(hop * sampleRate)) out.push(rmsDb(channels, Math.round(at), Math.round(at + seconds * sampleRate)))
  return out
}

/** `region` {from, to} in samples limits the measurement to one loop. */
export function measureChannels(channels, { from = 0, to = channels[0].length } = {}, sampleRate = SR) {
  const part = channels.map((channel) => channel.subarray(from, to))
  const n = part[0].length
  const level = rmsDb(part, 0, n)
  const dc = Math.max(...part.map((channel) => Math.abs(mean([...chunks(channel)]))))
  let lr = 0
  let ll = 0
  let rr = 0
  let peak = 0
  let clipped = 0
  for (let i = 0; i < n; i += 1) {
    const l = part[0][i]
    const r = part.at(-1)[i]
    lr += l * r
    ll += l * l
    rr += r * r
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    if (Math.abs(l) >= 0.999 || Math.abs(r) >= 0.999) clipped += 1
  }
  const three = levels(part, 0, n, 3, 1.5, sampleRate)
  const one = levels(part, 0, n, 1, 0.5, sampleRate)
  const power = spectrum(part)
  const total = bandPower(power, 20, sampleRate / 2, sampleRate)
  return {
    seconds: n / sampleRate,
    rmsDb: level,
    peakDb: 20 * Math.log10(Math.max(peak, 1e-9)),
    clipped,
    dcDb: 20 * Math.log10(Math.max(dc, 1e-9)) - level,
    range3s: three.length ? Math.max(...three) - Math.min(...three) : 0,
    quietest1s: one.length ? Math.min(...one) : level,
    bands: bandShares(part, sampleRate),
    above2k: toDb(bandPower(power, 2000, sampleRate / 2, sampleRate) / total),
    above6k: toDb(bandPower(power, 6000, sampleRate / 2, sampleRate) / total),
    correlation: lr / Math.sqrt(Math.max(1e-12, ll * rr)),
    // How much quieter a mono speaker plays it than the two channels' power says.
    monoLossDb: toDb((ll + rr + 2 * lr) / 4 / ((ll + rr) / 2))
  }
}

function* chunks(channel, size = 4096) {
  for (let from = 0; from < channel.length; from += size) {
    let sum = 0
    const to = Math.min(channel.length, from + size)
    for (let i = from; i < to; i += 1) sum += channel[i]
    yield sum / (to - from)
  }
}

/** Thirty third-octave-ish bands, dB relative to the total: the spec's phase-two comparison. */
function fineBands(channels) {
  const power = spectrum(channels)
  const total = bandPower(power, 40, 16000)
  const out = []
  for (let k = 0; k < 29; k += 1) out.push(toDb(bandPower(power, 40 * 2 ** (k * 0.3), 40 * 2 ** (k * 0.3 + 0.3)) / total))
  return out
}

export function spectralDistance(channels, a, b) {
  const cut = ({ from, to }) => channels.map((channel) => channel.subarray(from, to))
  const A = fineBands(cut(a))
  const B = fineBands(cut(b))
  return mean(A.map((value, index) => Math.abs(value - B[index])))
}

/** Loudest minus quietest section, from the mean level of each eight-bar block of the loop. */
export function sectionRange(channels, { loopStart, loopEnd, bar }, bars = 4) {
  const values = []
  for (let at = loopStart; at + bar * bars <= loopEnd + 1; at += bar * bars) values.push(rmsDb(channels, at, Math.min(at + bar * bars, channels[0].length)))
  return { values, range: Math.max(...values) - Math.min(...values) }
}
