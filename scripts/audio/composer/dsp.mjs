// Signal helpers for the composer: band-limited oscillators, filters and a spectrum. Every oscillator is free
// of DC by construction (a pulse of duty d carries 2d - 1, which is subtracted).
export const SR = 32000
export const TAU = Math.PI * 2

/** polyBLEP: rounds the step at phase 0 so a saw or pulse does not alias. `d` is the phase step per sample. */
export function blep(t, d) {
  if (t < d) {
    const x = t / d
    return x + x - x * x - 1
  }
  if (t > 1 - d) {
    const x = (t - 1) / d
    return x * x + x + x + 1
  }
  return 0
}

export const saw = (p, d) => 2 * p - 1 - blep(p, d)
export const pulse = (p, d, w) => (p < w ? 1 : -1) + blep(p, d) - blep((p - w + 1) % 1, d) - (2 * w - 1)

export function onePole(cutoff, sampleRate = SR) {
  const a = 1 - Math.exp((-TAU * cutoff) / sampleRate)
  let y = 0
  return (x) => (y += a * (x - y))
}

/** RBJ biquad: lp, hp, bp, pk (peak), ls (low shelf), hs (high shelf). */
export function biquad(type, freq, q = 0.707, gainDb = 0, sampleRate = SR) {
  const w = (TAU * Math.min(freq, sampleRate * 0.47)) / sampleRate
  const c = Math.cos(w)
  const s = Math.sin(w)
  const alpha = s / 2 / q
  const A = 10 ** (gainDb / 40)
  let b0, b1, b2, a0, a1, a2
  if (type === 'lp') [b0, b1, b2, a0, a1, a2] = [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha]
  else if (type === 'hp') [b0, b1, b2, a0, a1, a2] = [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha]
  else if (type === 'bp') [b0, b1, b2, a0, a1, a2] = [alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha]
  else if (type === 'pk') [b0, b1, b2, a0, a1, a2] = [1 + alpha * A, -2 * c, 1 - alpha * A, 1 + alpha / A, -2 * c, 1 - alpha / A]
  else if (type === 'ls' || type === 'hs') {
    const k = 2 * Math.sqrt(A) * alpha
    const d = type === 'ls' ? 1 : -1
    b0 = A * (A + 1 - d * (A - 1) * c + k)
    b1 = d * 2 * A * (A - 1 - d * (A + 1) * c)
    b2 = A * (A + 1 - d * (A - 1) * c - k)
    a0 = A + 1 + d * (A - 1) * c + k
    a1 = -d * 2 * (A - 1 + d * (A + 1) * c)
    a2 = A + 1 + d * (A - 1) * c - k
  } else throw new Error(`unknown filter '${type}'`)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    return y
  }
}

function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size / 2
    for (let k = 0; k < half; k += 1) {
      const c = Math.cos((-TAU * k) / size)
      const s = Math.sin((-TAU * k) / size)
      for (let i = k; i < n; i += size) {
        const q = i + half
        const r = re[q] * c - im[q] * s
        const m = re[q] * s + im[q] * c
        re[q] = re[i] - r
        im[q] = im[i] - m
        re[i] += r
        im[i] += m
      }
    }
  }
}

/** Average power spectrum of one or more channels (Hann, 4096 points, every `hop` windows). */
export function spectrum(channels, { size = 4096, hop = 2 } = {}) {
  const power = new Float64Array(size / 2)
  for (const x of channels) {
    for (let from = 0; from + size <= x.length; from += size * hop) {
      const re = new Float64Array(size)
      const im = new Float64Array(size)
      for (let i = 0; i < size; i += 1) re[i] = x[from + i] * (0.5 - 0.5 * Math.cos((TAU * i) / size))
      fft(re, im)
      for (let i = 0; i < size / 2; i += 1) power[i] += re[i] * re[i] + im[i] * im[i]
    }
  }
  return power
}

export function bandPower(power, from, to, sampleRate = SR) {
  const size = power.length * 2
  let sum = 0
  for (let i = 1; i < power.length; i += 1) {
    const hz = (i * sampleRate) / size
    if (hz >= from && hz < to) sum += power[i]
  }
  return sum
}

export const toDb = (power) => 10 * Math.log10(Math.max(power, 1e-20))
