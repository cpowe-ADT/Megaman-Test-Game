// The mix (V11-13): guitar amps, ping-pong delay, reverb, kick sidechain, a corrective master EQ, glue
// compression and a soft limiter. Everything is feed-forward or decays within the loop's one or two tail bars.
import { SR, bandPower, biquad, onePole, spectrum, toDb } from './dsp.mjs'

export const BANDS = [[20, 80], [80, 250], [250, 1000], [1000, 4000], [4000, 8000], [8000, 16000]]
/** Middle of the spec's target share of total power per band, dB (section 8). */
export const BAND_TARGETS = [-8.5, -5.5, -4, -7.5, -14, -19]
const DEFAULT_GAINS = { kick: 0.62, drums: 0.66, bass: 0.5, gtr: 1.45, lead: 1.55, amp: 1.5, pad: 1.2, arp: 1.25, reverb: 0.8 }

function rhythmAmp(input, output, gain) {
  const chain = [biquad('hp', 130), biquad('pk', 750, 0.8, 4)]
  const dc = biquad('hp', 80)
  const cab = [biquad('pk', 2600, 1.1, 5), biquad('lp', 4600, 0.8), biquad('lp', 5200, 0.7)]
  for (let i = 0; i < input.length; i += 1) {
    let x = Math.tanh(9 * chain[1](chain[0](input[i])) + 0.15)
    x = Math.tanh(2.2 * dc(x))
    output[i] += cab[2](cab[1](cab[0](x))) * gain
  }
}

function leadAmp(buses) {
  const pre = biquad('hp', 160)
  const mid = biquad('pk', 900, 0.8, 3)
  const dc = biquad('hp', 90)
  const cab = [biquad('pk', 2400, 0.9, 4), biquad('lp', 5000, 0.8), biquad('lp', 5600, 0.7)]
  const input = buses.amp[0]
  for (let i = 0; i < buses.samples; i += 1) {
    const x = Math.tanh(1.8 * dc(Math.tanh(6 * mid(pre(input[i])) + 0.1)))
    const y = cab[2](cab[1](cab[0](x))) * 0.2
    buses.lead[0][i] += y
    buses.lead[1][i] += y
    buses.delay[0][i] += y * 0.32
    buses.delay[1][i] += y * 0.32
    buses.reverb[0][i] += y * 0.16
    buses.reverb[1][i] += y * 0.16
  }
}

function delay(buses, stepSamples, { feedback = 0.36, level = 0.8 } = {}) {
  const n = buses.samples
  const D = 3 * stepSamples
  const left = new Float32Array(n)
  const right = new Float32Array(n)
  const lowL = onePole(3200)
  const lowR = onePole(3200)
  for (let i = 0; i < n; i += 1) {
    const input = (buses.delay[0][i] + buses.delay[1][i]) / 2
    left[i] = input + (i >= D ? feedback * lowL(right[i - D]) : 0)
    right[i] = i >= D ? 0.95 * lowR(left[i - D]) : 0
    if (i >= D) buses.lead[0][i] += left[i - D] * level
    buses.lead[1][i] += right[i] * level
  }
}

function reverb(buses, decay = 0.78) {
  for (const side of [0, 1]) {
    const scale = SR / 44100
    const combs = [1116, 1188, 1277, 1356].map((size) => ({ line: new Float32Array(Math.round((size + side * 23) * scale)), at: 0, low: onePole(4500) }))
    const passes = [556, 225].map((size) => ({ line: new Float32Array(Math.round(size * scale)), at: 0 }))
    const high = biquad('hp', 250)
    const bus = buses.reverb[side]
    for (let i = 0; i < buses.samples; i += 1) {
      const x = high(bus[i])
      let y = 0
      for (const comb of combs) {
        const out = comb.line[comb.at]
        comb.line[comb.at] = x + decay * comb.low(out)
        comb.at = (comb.at + 1) % comb.line.length
        y += out
      }
      y /= 4
      for (const pass of passes) {
        const out = pass.line[pass.at]
        pass.line[pass.at] = y + out * 0.5
        y = out - y * 0.5
        pass.at = (pass.at + 1) % pass.line.length
      }
      bus[i] = y
    }
  }
}

function applyEq(channels, gains) {
  const filters = () => [biquad('ls', 70, 0.7, gains[0]), biquad('pk', 140, 0.8, gains[1]), biquad('pk', 500, 0.7, gains[2]), biquad('pk', 2000, 0.7, gains[3]), biquad('pk', 5600, 1, gains[4]), biquad('hs', 8600, 0.7, gains[5])]
  for (const channel of channels) {
    const chain = filters()
    for (let i = 0; i < channel.length; i += 1) {
      let x = channel[i]
      for (const filter of chain) x = filter(x)
      channel[i] = x
    }
  }
}

export function bandShares(channels, sampleRate = SR) {
  const power = spectrum(channels)
  const total = bandPower(power, 20, 16000, sampleRate)
  return BANDS.map(([from, to]) => toDb(bandPower(power, from, to, sampleRate) / total))
}

/** Bounded corrections that bring the band shares toward the targets, solved on the mix itself. */
function correctiveEq(channels, limit, targets) {
  if (limit <= 0) return BANDS.map(() => 0)
  const gains = BANDS.map(() => 0)
  for (let pass = 0; pass < 4; pass += 1) {
    const trial = channels.map((channel) => channel.slice())
    applyEq(trial, gains)
    const shares = bandShares(trial)
    shares.forEach((share, index) => {
      gains[index] = Math.max(-limit, Math.min(limit, gains[index] + 0.7 * (targets[index] - share)))
    })
  }
  applyEq(channels, gains)
  return gains
}

/** Sums the buses to a stereo master before loudness. `options.gains` overrides per track, `eqLimit` bounds the EQ. */
export function mixDown(buses, stepSamples, { gains = {}, eqLimit = 5, targets = BAND_TARGETS, duck = 0.32, delayLevel = 0.8, leadDb = LEAD_PRESENCE_DB } = {}) {
  const G = { ...DEFAULT_GAINS, ...gains }
  const n = buses.samples
  const guitars = [new Float32Array(n), new Float32Array(n)]
  // Left and right takes, each leaking 8% to the other side so a mono speaker keeps both.
  const takes = [new Float32Array(n), new Float32Array(n)]
  rhythmAmp(buses.gtrL, takes[0], 0.24)
  rhythmAmp(buses.gtrR, takes[1], 0.24)
  for (let i = 0; i < n; i += 1) {
    guitars[0][i] = takes[0][i] * 0.99 + takes[1][i] * 0.12
    guitars[1][i] = takes[1][i] * 0.99 + takes[0][i] * 0.12
  }
  leadAmp(buses)
  delay(buses, stepSamples, { level: delayLevel })
  reverb(buses)
  // Every lead patch is set to one level against its own backing, so a bell and a distorted guitar both carry the tune.
  const balanceDb = presenceDb(buses.lead) - presenceDb(guitars, G.gtr, buses.pad, G.pad, buses.arp, G.arp, buses.bass, G.bass, buses.drums, G.drums)
  const leadGain = Number.isFinite(balanceDb) ? 10 ** ((leadDb - balanceDb) / 20) : G.lead
  const out = [new Float32Array(n), new Float32Array(n)]
  let kickEnv = 0
  const release = Math.exp(-1 / (0.09 * SR))
  for (let i = 0; i < n; i += 1) {
    const k = Math.abs(buses.kick[0][i])
    kickEnv = k > kickEnv ? kickEnv + 0.3 * (k - kickEnv) : kickEnv * release
    const ducked = 1 - duck * Math.min(1, kickEnv)
    for (const c of [0, 1]) {
      out[c][i] =
        buses.kick[c][i] * G.kick +
        buses.drums[c][i] * G.drums +
        ducked * (buses.bass[c][i] * G.bass + guitars[c][i] * G.gtr + buses.pad[c][i] * G.pad + buses.arp[c][i] * G.arp) +
        buses.lead[c][i] * leadGain +
        buses.reverb[c][i] * G.reverb
    }
  }
  const highs = [0, 1].flatMap((c) => [[c, biquad('hp', 42)]])
  for (const [c, high] of highs) for (let i = 0; i < n; i += 1) out[c][i] = high(out[c][i])
  const eq = correctiveEq(out, eqLimit, targets)
  glue(out)
  return { channels: out, eq, balanceDb, leadGain }
}

/** Level of the lead against everything behind it, in the 400 Hz to 5 kHz band where a melody is heard. */
export const LEAD_PRESENCE_DB = 0

/** Mean level (dB) of a sum of buses in the presence band, over the 50 ms blocks where the first bus sounds. */
function presenceDb(first, ...rest) {
  const pairs = [[first, typeof rest[0] === 'number' ? rest.shift() : 1]]
  while (rest.length) pairs.push([rest.shift(), rest.shift()])
  const n = first[0].length
  const block = Math.round(SR * 0.05)
  const high = [biquad('hp', 400), biquad('hp', 400)]
  const low = [biquad('lp', 5000), biquad('lp', 5000)]
  const powers = []
  let sum = 0
  for (let i = 0; i < n; i += 1) {
    for (const c of [0, 1]) {
      let x = 0
      for (const [bus, gain] of pairs) x += bus[c][i] * gain
      sum += low[c](high[c](x)) ** 2
    }
    if ((i + 1) % block === 0) {
      powers.push(sum)
      sum = 0
    }
  }
  const loudest = Math.max(...powers)
  const active = powers.filter((power) => power > loudest * 0.01)
  return toDb(active.reduce((total, power) => total + power, 0) / active.length / block / 2)
}

/** 2:1 above a threshold set from the mix's own level, 12 ms attack, 140 ms release. */
function glue(channels) {
  const n = channels[0].length
  let energy = 0
  for (let i = 0; i < n; i += 1) energy += channels[0][i] ** 2 + channels[1][i] ** 2
  const threshold = Math.sqrt(energy / n / 2) * 1.5
  let env = 0
  for (let i = 0; i < n; i += 1) {
    const peak = Math.max(Math.abs(channels[0][i]), Math.abs(channels[1][i]))
    env += (peak - env) / ((peak > env ? 0.012 : 0.14) * SR)
    const over = env / threshold
    const gain = over > 1 ? over ** -0.5 : 1
    channels[0][i] *= gain
    channels[1][i] *= gain
  }
}

/** Interleaved samples at `gain`, soft-limited above half scale so Vorbis overshoot stays under -1 dBTP. */
export function limit(channels, gain, from, to, ceiling = 0.72) {
  const out = new Float32Array((to - from) * 2)
  for (let i = from; i < to; i += 1) {
    for (const c of [0, 1]) {
      const value = channels[c][i] * gain
      const size = Math.abs(value)
      out[(i - from) * 2 + c] = size < 0.5 ? value : Math.sign(value) * (0.5 + (ceiling - 0.5) * Math.tanh((size - 0.5) / (ceiling - 0.5)))
    }
  }
  return out
}
