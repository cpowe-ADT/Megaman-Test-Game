// The instruments (V11-13). Each voice adds one event to its bus. Noise and phases come from the event's own
// seed, never from a running generator, so the same bar rendered twice gives the same samples: that is what
// makes the loop seamless (docs/audio/score-v2.md, "Seamless loop").
import { createRng } from '../audio-lib.mjs'
import { SR, TAU, biquad, onePole, pulse, saw } from './dsp.mjs'
import { midiHz } from './theory.mjs'

const BUS_NAMES = ['kick', 'drums', 'bass', 'lead', 'amp', 'pad', 'arp', 'delay', 'reverb']

export function createBuses(samples) {
  const buses = { samples, gtrL: new Float32Array(samples), gtrR: new Float32Array(samples) }
  for (const name of BUS_NAMES) buses[name] = [new Float32Array(samples), new Float32Array(samples)]
  return buses
}

function add(buses, name, index, value, pan = 0) {
  if (index < 0 || index >= buses.samples) return
  const angle = ((pan + 1) * Math.PI) / 4
  buses[name][0][index] += value * Math.cos(angle) * 1.4142
  buses[name][1][index] += value * Math.sin(angle) * 1.4142
}

/** Attack, then decay to `sustain`, then a linear release after the gate. */
function envelope(t, gate, attack, decay, sustain, release) {
  const held = sustain + (1 - sustain) * Math.exp(-Math.min(t, gate) / decay)
  return Math.min(1, t / attack) * held * (t < gate ? 1 : Math.max(0, 1 - (t - gate) / release))
}

// ---- drums

function kick(buses, at, { v = 1, soft = false }, rng) {
  let phase = 0
  const length = SR * 0.28
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    phase += (46 + 130 * Math.exp(-t / 0.022) + (soft ? 200 : 900) * Math.exp(-t / 0.0025)) / SR
    const body = 0.8 * Math.tanh(1.6 * Math.sin(TAU * phase) * Math.exp(-t / 0.11)) * Math.min(1, (length - i) / 400)
    add(buses, 'kick', at + i, v * (body + (t < 0.004 ? (soft ? 0.08 : 0.25) * (rng() * 2 - 1) : 0)))
  }
}

function snare(buses, at, { v = 1, dark = false }, rng) {
  const band = biquad('bp', dark ? 1900 : 2700, 0.55)
  const high = biquad('hp', 900, 0.7)
  let a = 0
  let b = 0
  const length = SR * 0.3
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    const n = rng() * 2 - 1
    a += (185 + 90 * Math.exp(-t / 0.012)) / SR
    b += 332 / SR
    const x = 0.55 * Math.sin(TAU * a) * Math.exp(-t / 0.055) + 0.28 * Math.sin(TAU * b) * Math.exp(-t / 0.035) + 1.15 * high(band(n)) * Math.exp(-t / 0.085) + (t < 0.002 ? 0.6 * n : 0)
    const y = v * 0.75 * Math.tanh(1.5 * x)
    add(buses, 'drums', at + i, y)
    add(buses, 'reverb', at + i, y * 0.35)
  }
}

function rim(buses, at, { v = 1 }, rng) {
  let phase = 0
  for (let i = 0; i < SR * 0.09; i += 1) {
    const t = i / SR
    phase += 1720 / SR
    const y = v * 0.5 * (Math.sin(TAU * phase) * Math.exp(-t / 0.012) + 0.5 * Math.sin(TAU * phase * 0.53) * Math.exp(-t / 0.02) + (t < 0.0015 ? 0.5 * (rng() * 2 - 1) : 0))
    add(buses, 'drums', at + i, y, 0.2)
    add(buses, 'reverb', at + i, y * 0.6)
  }
}

function clap(buses, at, { v = 1 }, rng) {
  const band = biquad('bp', 1500, 0.8)
  for (let i = 0; i < SR * 0.22; i += 1) {
    const t = i / SR
    const bursts = t < 0.03 ? Math.exp(-(t % 0.01) / 0.004) : Math.exp(-(t - 0.03) / 0.07)
    const y = v * 1.1 * band(rng() * 2 - 1) * bursts
    add(buses, 'drums', at + i, y, -0.1)
    add(buses, 'reverb', at + i, y * 0.4)
  }
}

const HAT_HZ = [2.0, 3.01, 4.16, 5.43, 6.79, 8.21].map((ratio) => ratio * 800)
function hat(buses, at, { v = 1, open = false }, rng) {
  const high = biquad('hp', 7000, 0.8)
  const phases = HAT_HZ.map(() => rng())
  const decay = open ? 0.12 : 0.028
  for (let i = 0; i < SR * decay * 6; i += 1) {
    let x = 0
    for (let k = 0; k < 6; k += 1) {
      phases[k] = (phases[k] + HAT_HZ[k] / SR) % 1
      x += phases[k] < 0.5 ? 1 : -1
    }
    add(buses, 'drums', at + i, v * 0.6 * high(x / 6 + (rng() - 0.5)) * Math.exp(-i / SR / decay), 0.3)
  }
}

function ride(buses, at, { v = 1 }, rng) {
  const high = biquad('hp', 5200, 0.7)
  const phases = HAT_HZ.map(() => rng())
  for (let i = 0; i < SR * 0.7; i += 1) {
    const t = i / SR
    let x = 0
    for (let k = 0; k < 6; k += 1) {
      phases[k] = (phases[k] + (HAT_HZ[k] * 1.31) / SR) % 1
      x += Math.sin(TAU * phases[k])
    }
    add(buses, 'drums', at + i, v * 0.3 * (high(x / 3 + 0.4 * (rng() - 0.5)) * (0.4 * Math.exp(-t / 0.18) + Math.exp(-t / 0.02))), -0.3)
  }
}

function crash(buses, at, { v = 1 }, rng) {
  const high = biquad('hp', 3800, 0.7)
  for (let i = 0; i < SR * 2.2; i += 1) {
    const x = v * 0.3 * high(rng() * 2 - 1) * Math.exp(-i / SR / 0.55)
    add(buses, 'drums', at + i, x, -0.35)
    add(buses, 'reverb', at + i, x * 0.3)
  }
}

function tom(buses, at, { v = 1, hz = 130, pan = 0 }) {
  let phase = 0
  for (let i = 0; i < SR * 0.5; i += 1) {
    const t = i / SR
    phase += (hz * (1 + 0.7 * Math.exp(-t / 0.03))) / SR
    const y = v * 0.7 * Math.sin(TAU * phase) * Math.exp(-t / 0.1)
    add(buses, 'drums', at + i, y, pan)
    add(buses, 'reverb', at + i, y * 0.2)
  }
}

/** A noise swell that ends on its last sample: `up` rises into the next section. */
function riser(buses, at, { v = 1, seconds }, rng) {
  const length = Math.round(seconds * SR)
  const band = biquad('bp', 3200, 0.6)
  for (let i = 0; i < length; i += 1) {
    const x = i / length
    const y = v * 0.35 * band(rng() * 2 - 1) * x * x * Math.min(1, (length - i) / 160)
    add(buses, 'drums', at + i, y, 0.4 * Math.sin(TAU * x * 2))
    add(buses, 'reverb', at + i, y * 0.3)
  }
}

// ---- pitched

function bass(buses, at, { midi, seconds, v = 1, slap = false }, rng) {
  const hz = midiHz(midi)
  const gate = seconds * (slap ? 0.72 : 0.9)
  const low = onePole(1500)
  let phase = 0
  for (let i = 0; i < SR * (gate + 0.03); i += 1) {
    const t = i / SR
    phase += hz / SR
    const index = slap ? 6 * Math.exp(-t / 0.025) + 1.1 : 3.2 * Math.exp(-t / 0.06) + 0.9
    const x = 0.7 * Math.sin(TAU * phase + index * Math.sin(TAU * phase)) + 0.45 * Math.sin(TAU * phase) + 0.3 * low(saw(phase % 1, hz / SR)) + (slap && t < 0.002 ? 0.5 * (rng() * 2 - 1) : 0)
    add(buses, 'bass', at + i, v * 0.55 * Math.tanh(1.4 * x) * envelope(t, gate, 0.002, 0.12, 0.75, 0.03))
  }
}

/** A rhythm guitar chord: the strings are summed before the amp (mix.mjs), one take per side. */
function guitar(buses, at, { midi, seconds, mute = false, fifth = true, v = 1 }, rng) {
  const strings = fifth ? [0, 7, 12] : [0, 12]
  for (const side of [0, 1]) {
    const bus = side ? buses.gtrR : buses.gtrL
    const from = at + (side ? Math.round(SR * 0.011) : 0)
    const detune = 2 ** ((side ? 7 : -6) / 1200)
    const steps = strings.map((interval) => (midiHz(midi + interval) * detune) / SR)
    const phases = steps.map(() => rng())
    const gate = seconds * (mute ? 0.55 : 0.97)
    const low = onePole(mute ? 1300 : 5200)
    for (let i = 0; i < SR * (gate + 0.02) && from + i < buses.samples; i += 1) {
      const t = i / SR
      let x = 0
      for (let k = 0; k < strings.length; k += 1) {
        phases[k] = (phases[k] + steps[k]) % 1
        x += saw(phases[k], steps[k]) * (strings[k] === 7 ? 0.8 : 1)
      }
      const decay = mute ? Math.exp(-t / 0.07) : 0.85 + 0.15 * Math.exp(-t / 0.2)
      if (from + i >= 0) bus[from + i] += v * low(x / strings.length) * Math.min(1, t / 0.002) * decay * (t < gate ? 1 : Math.max(0, 1 - (t - gate) / 0.02))
    }
  }
}

/** Shared lead pitch: a scoop into held notes reached by a leap, and a vibrato that starts late. */
function leadPitch(note, t) {
  const glide = note.glideFrom === undefined ? 0 : (note.glideFrom - note.midi) * Math.exp(-t / (note.glideSeconds ?? 0.018))
  const vibrato = t > 0.16 ? Math.min(1, (t - 0.16) / 0.18) * (note.vibrato ?? 0.28) * Math.sin(TAU * 5.6 * t) : 0
  return midiHz(note.midi + glide + vibrato)
}

function sendLead(buses, index, y, note) {
  const pan = note.pan ?? 0
  add(buses, 'lead', index, y, pan)
  add(buses, 'delay', index, y * (note.delay ?? 0.38))
  add(buses, 'reverb', index, y * (note.reverb ?? 0.16))
}

const LEADS = {
  /** L1 pulse-saw: the bright lead. */
  pulse(buses, at, note) {
    const gate = note.seconds * 0.96
    const low = biquad('lp', note.cut ?? 5200, 0.8)
    let a = 0
    let b = 0.33
    let c = 0
    for (let i = 0; i < SR * (gate + 0.04); i += 1) {
      const t = i / SR
      const d = leadPitch(note, t) / SR
      a = (a + d) % 1
      b = (b + d * 1.0046) % 1
      c = (c + d / 2) % 1
      const width = (note.duty ?? 0.28) + 0.1 * Math.sin(TAU * 0.7 * t)
      const x = 0.55 * pulse(a, d, width) + 0.45 * saw(b, d * 1.0046) + 0.12 * pulse(c, d / 2, 0.5)
      sendLead(buses, at + i, note.v * 0.34 * Math.tanh(1.3 * low(x)) * envelope(t, gate, 0.004, 0.13, 0.72, 0.04), note)
    }
  },
  /** L2 sync guitar: a saw and a hard-synced saw into the lead amp. */
  sync(buses, at, note) {
    const gate = note.seconds * 0.97
    let a = 0
    let b = 0
    for (let i = 0; i < SR * (gate + 0.05); i += 1) {
      const t = i / SR
      const d = leadPitch(note, t) / SR
      const ratio = 1 + 0.5 * Math.exp(-t / 0.06)
      a += d
      b += d * ratio
      if (a >= 1) {
        a -= 1
        b = a * ratio
      }
      const y = note.v * (0.6 * saw(a, d) + 0.4 * saw(b % 1, d * ratio)) * envelope(t, gate, 0.004, 0.25, 0.85, 0.05)
      add(buses, 'amp', at + i, y, 0)
    }
  },
  /** L3 soft FM: a round two-operator voice with a slow chorus. */
  soft(buses, at, note) {
    const gate = note.seconds * 0.98
    let a = 0
    let b = 0
    for (let i = 0; i < SR * (gate + 0.12); i += 1) {
      const t = i / SR
      const d = leadPitch(note, t) / SR
      const chorus = 2 ** ((6 * Math.sin(TAU * 0.6 * t + 1)) / 1200)
      a += d
      b += d * chorus * 1.003
      const index = 0.6 + 1 * Math.exp(-t / 0.22)
      const x = 0.55 * Math.sin(TAU * a + index * Math.sin(TAU * a)) + 0.45 * Math.sin(TAU * b + index * Math.sin(TAU * b)) + 0.12 * Math.sin(TAU * 2 * a) * Math.exp(-t / 0.3)
      sendLead(buses, at + i, note.v * 0.4 * x * envelope(t, gate, 0.012, 0.3, 0.8, 0.12), note)
    }
  },
  /** L4 brass-saw: three saws whose filter opens in 50 ms. */
  brass(buses, at, note) {
    const gate = note.seconds * 0.94
    const phases = [0, 0.37, 0.71]
    const ratios = [-9, 0, 9].map((cents) => 2 ** (cents / 1200))
    let low1 = 0
    let low2 = 0
    for (let i = 0; i < SR * (gate + 0.05); i += 1) {
      const t = i / SR
      const d = leadPitch(note, t) / SR
      let x = 0
      for (let k = 0; k < 3; k += 1) {
        phases[k] = (phases[k] + d * ratios[k]) % 1
        x += saw(phases[k], d * ratios[k])
      }
      const cutoff = 900 + 3300 * (1 - Math.exp(-t / 0.03)) * (0.7 + 0.3 * Math.exp(-t / 0.3))
      const k = 1 - Math.exp((-TAU * cutoff) / SR)
      low1 += k * (x / 2 - low1)
      low2 += k * (low1 - low2)
      sendLead(buses, at + i, note.v * 0.5 * Math.tanh(1.6 * low2) * envelope(t, gate, 0.008, 0.2, 0.78, 0.05), note)
    }
  },
  /** L5 hollow: a square and the twelfth, dark, sliding into every note. */
  hollow(buses, at, note) {
    const gate = note.seconds * 0.97
    const low = biquad('lp', 1800, 0.9)
    let a = 0
    for (let i = 0; i < SR * (gate + 0.08); i += 1) {
      const t = i / SR
      const d = leadPitch(note, t) / SR
      a += d
      const x = 0.6 * pulse(a % 1, d, 0.5) + 0.35 * Math.sin(TAU * a * 3)
      sendLead(buses, at + i, note.v * 0.46 * Math.tanh(1.2 * low(x)) * envelope(t, gate, 0.012, 0.3, 0.8, 0.08), note)
    }
  },
  /** L6 FM bell: rings past its gate. */
  bell(buses, at, note) {
    const seconds = Math.min(2.6, Math.max(note.seconds, 1.4))
    let a = 0
    for (let i = 0; i < SR * seconds; i += 1) {
      const t = i / SR
      a += midiHz(note.midi) / SR
      const x = Math.sin(TAU * a + 2.5 * Math.exp(-t / 0.3) * Math.sin(TAU * a * 3.5)) + 0.35 * Math.sin(TAU * a * 2.005) * Math.exp(-t / 0.5)
      const y = note.v * 0.42 * x * Math.min(1, t / 0.003) * Math.exp(-t / 0.75) * Math.min(1, (seconds - t) / 0.1)
      sendLead(buses, at + i, y, { ...note, reverb: note.reverb ?? 0.35 })
    }
  },
  /** FM clavinet: short and plucked, for the menus. */
  clav(buses, at, note) {
    const gate = Math.min(note.seconds * 0.8, 0.45)
    let a = 0
    for (let i = 0; i < SR * (gate + 0.03); i += 1) {
      const t = i / SR
      const d = midiHz(note.midi) / SR
      a += d
      const index = 3.4 * Math.exp(-t / 0.05) + 0.7
      const x = 0.7 * Math.sin(TAU * a + index * Math.sin(TAU * a * 2)) + 0.4 * pulse(a % 1, d, 0.18) * Math.exp(-t / 0.08)
      sendLead(buses, at + i, note.v * 0.44 * x * envelope(t, gate, 0.002, 0.14, 0.25, 0.03), { ...note, delay: note.delay ?? 0.2 })
    }
  }
}

function lead(buses, at, note, rng) {
  LEADS[note.patch](buses, at, { v: 1, ...note }, rng)
}

function arp(buses, at, { midi, seconds, v = 1, pan = 0, tone = 'pluck' }) {
  const gate = seconds * 0.9
  const hz = midiHz(midi)
  const d = hz / SR
  const decay = tone === 'glass' ? 0.22 : 0.09
  const low = onePole(tone === 'glass' ? 6000 : 3800)
  let a = 0
  for (let i = 0; i < SR * (gate + decay); i += 1) {
    const t = i / SR
    a += d
    const x = tone === 'glass' ? Math.sin(TAU * a + 1.6 * Math.exp(-t / 0.08) * Math.sin(TAU * a * 4)) : pulse(a % 1, d, 0.25)
    const y = v * 0.2 * low(x) * Math.min(1, t / 0.002) * Math.exp(-t / decay) * Math.min(1, (gate + decay - t) / 0.02)
    add(buses, 'arp', at + i, y, pan)
    add(buses, 'delay', at + i, y * 0.35)
    add(buses, 'reverb', at + i, y * 0.2)
  }
}

function pad(buses, at, { midis, seconds, v = 1, cut = 1500 }, rng) {
  midis.forEach((midi) => {
    ;[-9, 0, 9].forEach((cents, k) => {
      const d = midiHz(midi + cents / 100) / SR
      const low = biquad('lp', cut, 0.7)
      let phase = rng()
      for (let i = 0; i < SR * (seconds + 0.35); i += 1) {
        const t = i / SR
        phase = (phase + d) % 1
        const env = Math.min(1, t / 0.18) * (t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / 0.35))
        const y = v * 0.05 * low(saw(phase, d)) * env
        add(buses, 'pad', at + i, y, (k - 1) * 0.7)
        add(buses, 'reverb', at + i, y * 0.3)
      }
    })
  })
}

export const VOICES = { kick, snare, rim, clap, hat, ride, crash, tom, riser, bass, guitar, lead, arp, pad }
const VOICE_SALT = Object.fromEntries(Object.keys(VOICES).map((name, index) => [name, index + 1]))

/** Renders one event. `seedStep` is its place in the loop, so a repeat of the loop repeats the noise too. */
export function playEvent(buses, at, event, seedStep, trackSeed) {
  const salt = VOICE_SALT[event.voice] * 7919 + Math.round((event.midi ?? event.hz ?? 0) * 13)
  const rng = createRng((Math.round(seedStep * 131) + salt + trackSeed * 104729) >>> 0)
  VOICES[event.voice](buses, at, event, rng)
}
