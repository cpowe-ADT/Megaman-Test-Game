// Turns score data and grooves into a list of events (V11-13). Pure: no audio, no clock, no global random
// state. An arrangement is `intro | loop | tail`; the tail repeats the loop's first bars, so the player can jump
// from the end of the tail to the end of its first copy without a seam (see `loopPoints`).
import { createRng } from '../audio-lib.mjs'
import { BOSS_SCORES, CREDITS_ORDER, PHASE_TWO_SEMITONES, STAGE_SCORES, STORY_SCORES } from './scores.mjs'
import { BOSS_GROOVES, PHASE_TWO_KIT, PHASE_TWO_KIT_Y, STAGE_GROOVES, STORY_GROOVES } from './grooves.mjs'
import { SR } from './dsp.mjs'
import { STEPS_PER_BAR, chordRoot, chordTones, degreeMidi, degreeOver, fold, hasPerfectFifth, isChordTone, parsePhrase } from './theory.mjs'

const FORMS = {
  32: [['A', 8], ['A2', 8], ['B', 4], ['Br', 4], ['A3', 8]],
  40: [['A', 8], ['A2', 8], ['B', 8], ['Br', 8], ['A3', 8]],
  48: [['A', 8], ['A2', 8], ['B', 8], ['Br', 8], ['A3', 8], ['B2', 8]]
}
const LEVELS = { x: 1, o: 0.58, '-': 0.26 }
const GUITAR_LOW = 40
/** Bars of the loop repeated after it: long enough for echo, reverb and bells to fall 50 dB and the two ends to agree. */
export const TAIL_BARS = 2
const TOMS = { H: [180, 0.5], M: [130, 0], L: [95, -0.5] }

/** Whole samples per sixteenth, so every bar line falls on a sample. */
export const stepSamples = (bpm) => Math.round((SR * 60) / bpm / 4)

/** Seconds from the start of a bar line to `step`; `swing` (0.5 straight) delays the second half of each beat. */
export function stepSeconds(step, bpm, swing = 0.5) {
  const beat = Math.floor(step / 4)
  const inside = step - beat * 4
  const warped = inside <= 2 ? inside * swing * 2 : swing * 4 + (inside - 2) * (1 - swing) * 2
  return ((beat * 4 + warped) * stepSamples(bpm)) / SR
}

/** `key` is the scale the lines are written in, kept with each lead note for the checks. */
function writer(seed, key) {
  const events = []
  const leadNotes = []
  const human = (step, lane) => {
    const rng = createRng((Math.round(step * 16) * 2654435 + lane * 97 + seed) >>> 0)
    return { v: 1 + (rng() - 0.5) * 0.16, ms: (rng() - 0.5) * 8 }
  }
  return { key, events, leadNotes, human, push: (event) => events.push(event) }
}

const LANES = { k: 'kick', s: 'snare', g: 'snare', r: 'rim', c: 'clap', h: 'hat', O: 'hat', d: 'ride' }

function drumBar(w, bar, lanes, { level = 1, until = 16, softKit = false, sv = 1 } = {}) {
  Object.entries(lanes).forEach(([lane, pattern], index) => {
    if (pattern.length !== STEPS_PER_BAR) throw new Error(`drum lane '${lane}' has ${pattern.length} steps: '${pattern}'`)
    for (let x = 0; x < until; x += 1) {
      const mark = pattern[x]
      if (mark === '.') continue
      const step = bar * STEPS_PER_BAR + x
      const feel = w.human(step, index)
      if (lane === 't') {
        const [hz, pan] = TOMS[mark]
        w.push({ step, voice: 'tom', hz, pan, v: 0.9 * level * feel.v })
        continue
      }
      const v = LEVELS[mark] * level * feel.v * (lane === 's' ? sv : lane === 'g' ? 0.7 : 1)
      const event = { step, voice: LANES[lane], v }
      if (lane === 'O') event.open = true
      if (lane === 'h' || lane === 'O') event.shiftMs = feel.ms
      if (lane === 'k' || lane === 's') event[lane === 'k' ? 'soft' : 'dark'] = softKit
      w.push(event)
    }
  })
}

/** The last half bar of a section. */
function fill(w, bar, kind, level = 1) {
  const at = bar * STEPS_PER_BAR
  const hit = (x, voice, v, extra) => w.push({ step: at + x, voice, v: v * level, ...extra })
  if (kind === 'toms') {
    hit(8, 'kick', 1)
    hit(10, 'snare', 0.7)
    ;[[12, 'H'], [13, 'H'], [14, 'M'], [15, 'L']].forEach(([x, name]) => hit(x, 'tom', 1, { hz: TOMS[name][0], pan: TOMS[name][1] }))
  } else if (kind === 'snare') {
    hit(8, 'kick', 1)
    ;[8, 10, 12, 13, 14, 15].forEach((x, i) => hit(x, 'snare', 0.45 + i * 0.1))
  } else if (kind === 'kicks') {
    ;[8, 9, 11, 12, 14].forEach((x) => hit(x, 'kick', 0.9))
    ;[10, 13, 15].forEach((x) => hit(x, 'snare', 0.85))
  } else if (kind === 'break') {
    hit(8, 'kick', 1)
    hit(8, 'snare', 0.9)
    hit(14, 'snare', 0.5)
    hit(15, 'snare', 0.7)
  }
}

const tokens = (line) => line.split(' ').map((token) => ({ name: token.split('.')[0], len: Number(token.split('.')[1]) }))

function bassBar(w, key, bar, chord, line, { slap = false, v = 1 } = {}) {
  const root = fold(degreeMidi(key, chordRoot(chord)), GUITAR_LOW) - 12
  const at = (offset) => root + degreeOver(key, chord, chordRoot(chord) + offset) - degreeMidi(key, chordRoot(chord))
  let x = 0
  for (const { name, len } of tokens(line)) {
    if (name !== '_') {
      const midi = name === 'r' ? root : name === 'o' ? root + 12 : name === 'f' ? at(4) : at(6)
      const step = bar * STEPS_PER_BAR + x
      w.push({ step, len, voice: 'bass', midi, slap, v: v * (x % 4 === 0 ? 1 : 0.86) * w.human(step, 20).v })
    }
    x += len
  }
  if (x !== STEPS_PER_BAR) throw new Error(`bass line is ${x} steps: '${line}'`)
}

function guitarBar(w, key, bar, chord, line, v = 1) {
  const root = fold(degreeMidi(key, chordRoot(chord)), GUITAR_LOW)
  const fifth = hasPerfectFifth(key, chord)
  let x = 0
  for (const { name, len } of tokens(line)) {
    if (name !== '_') w.push({ step: bar * STEPS_PER_BAR + x, len, voice: 'guitar', midi: name === 'H' ? root + 12 : root, mute: name === 'm', fifth, v: v * (name === 'm' ? 0.9 : 1) })
    x += len
  }
  if (x !== STEPS_PER_BAR) throw new Error(`guitar line is ${x} steps: '${line}'`)
}

const arpTone = (tones, index) => tones[index % 3] + 12 * Math.floor(index / 3)

function arpBar(w, key, bar, chord, { rate, shape, tone, v = 1 }, level = 1) {
  const root = fold(degreeMidi(key, chordRoot(chord)), 55)
  const tones = chordTones(key, chord).map((midi, _i, all) => root + midi - all[0])
  for (let x = 0, i = 0; x < STEPS_PER_BAR; x += rate, i += 1) {
    w.push({ step: bar * STEPS_PER_BAR + x, len: rate, voice: 'arp', midi: arpTone(tones, shape[i % shape.length]), tone, pan: i % 2 ? 0.45 : -0.45, v: v * level * (x % 4 === 0 ? 1 : 0.8) })
  }
}

function padBar(w, key, bar, chord, v) {
  w.push({ step: bar * STEPS_PER_BAR, len: STEPS_PER_BAR, voice: 'pad', midis: chordTones(key, chord).map((midi) => fold(midi, 57)), v })
}

/** Writes a parsed line as lead events; `role` is `lead`, `harmony`, `double` or `counter` for the checks. */
function playLine(w, notes, fromBar, chordAt, voice, role = 'lead') {
  let previous = null
  for (const note of notes) {
    const step = fromBar * STEPS_PER_BAR + note.step
    const event = { step, len: note.len, voice: 'lead', midi: note.midi, v: 1, ...voice }
    const joined = previous && previous.step + previous.len === note.step
    if (joined && voice.patch === 'hollow') {
      event.glideFrom = previous.midi
      event.glideSeconds = 0.06
    } else if (joined && Math.abs(note.midi - previous.midi) >= 3 && note.len >= 3) event.glideFrom = note.midi - 2
    w.push(event)
    w.leadNotes.push({ role, step, len: note.len, midi: note.midi, key: { tonic: w.key.tonic, scale: w.key.scale }, chord: chordAt(fromBar + Math.floor(note.step / STEPS_PER_BAR)) })
    previous = note
  }
}

/** The hook with a diatonic third below each note, or the sixth where the third would leave the chord on a strong beat. */
export function harmonyBelow(key, notes, chordAt) {
  return notes.map((note) => {
    const chord = chordAt(Math.floor(note.step / STEPS_PER_BAR))
    const degree = Number(String(note.degree).replace(/[#b]/, ''))
    const candidates = [2, 5, 3].map((below) => degreeOver(key, chord, degree - below))
    const strong = note.step % 8 === 0
    const midi = candidates.find((value) => !strong || isChordTone(key, chord, value)) ?? candidates[0]
    return { step: note.step, len: note.len, midi }
  })
}

/** An answer in the hook's gaps: chord tones in eighths wherever the hook rests or holds for six sixteenths or more. */
export function answerLine(key, notes, chordAt, bars) {
  const out = []
  const onsets = notes.map((note) => note.step)
  for (let index = 0; index < onsets.length; index += 1) {
    const from = onsets[index] + 2
    const to = onsets[index + 1] ?? bars * STEPS_PER_BAR
    if (to - onsets[index] < 6) continue
    const start = from + (from % 2)
    let i = 0
    for (let step = start; step + 2 <= to && i < 4; step += 2, i += 1) {
      const tones = chordTones(key, chordAt(Math.floor(step / STEPS_PER_BAR)))
      const root = fold(tones[0], 57)
      out.push({ step, len: 2, midi: root + [0, 1, 2, 1].map((tone) => tones[tone] - tones[0])[i] })
    }
  }
  return out
}

const shiftLine = (notes, semitones) => notes.map((note) => ({ ...note, midi: note.midi + semitones }))

/** Hook statement `pass` (0 or 1) of an A section: the second one takes the changed last bar. */
function hookPass(score, pass) {
  if (!score.A2nd || pass === 0) return { notes: parsePhrase(score, score.A).notes, chords: score.chordsA }
  const line = [...score.A.split('|').slice(0, 3), score.A2nd].join('|')
  return { notes: parsePhrase(score, line).notes, chords: [...score.chordsA.slice(0, 3), score.turn] }
}

/** Sixteenth runs over the bridge's second half: chord arpeggios, then a climb through the scale. */
function bridgeRun(w, key, fromBar, chords, voice) {
  const shapes = [[0, 1, 2, 1], [2, 1, 0, 1], [0, 2, 1, 2]]
  chords.forEach((chord, index) => {
    const root = fold(degreeMidi(key, chordRoot(chord)), 62)
    const base = chordRoot(chord)
    const notes = []
    for (let x = 0; x < STEPS_PER_BAR; x += 1) {
      if (index === chords.length - 1) {
        const climb = [0, 1, 2, 3, 2, 3, 4, 5, 4, 5, 6, 7, 7, 7, 7, 7][x]
        if (x > 12) continue
        notes.push({ step: index * 16 + x, len: x === 12 ? 4 : 1, midi: root + degreeOver(key, chord, base + climb) - degreeMidi(key, base) })
      } else {
        const tone = shapes[index % shapes.length][x % 4] + (x >= 8 ? 1 : 0)
        const tones = chordTones(key, chord)
        notes.push({ step: index * 16 + x, len: 1, midi: root + arpTone(tones.map((midi) => midi - tones[0]), tone) })
      }
    }
    playLine(w, notes.map((note) => ({ ...note })), fromBar, (bar) => chords[bar - fromBar], { ...voice, v: 0.7 }, 'run')
  })
}

function snareBuild(w, bar) {
  for (let x = 0; x < STEPS_PER_BAR; x += x < 8 ? 2 : 1) w.push({ step: bar * STEPS_PER_BAR + x, voice: 'snare', v: 0.22 + x * 0.045 })
}

/** Backing for one bar of a section. */
function backing(w, key, bar, chord, part, { slap, lastBar, fillKind, level = 1 }) {
  drumBar(w, bar, part.d, { level, until: lastBar && fillKind ? 8 : 16, softKit: part.softKit, sv: part.sv ?? 1 })
  if (lastBar && fillKind) fill(w, bar, fillKind, level * (part.softKit ? 0.6 : 1))
  if (part.b) bassBar(w, key, bar, chord, part.b, { slap })
  if (part.g) guitarBar(w, key, bar, chord, part.g)
  if (part.arp) arpBar(w, key, bar, chord, part.arp)
  if (part.pad) padBar(w, key, bar, chord, part.pad)
}

function intro(w, score, groove, bars) {
  const part = groove.A
  const chords = score.chordsA
  if (bars === 0) return
  if (groove.intro !== 'pad') w.push({ step: 0, voice: 'crash', v: 0.9 })
  for (let bar = 0; bar < bars; bar += 1) {
    const chord = chords[bars === 2 ? (bar === 0 ? 0 : 3) : bar % 4]
    const late = bar >= bars / 2
    const last = bar === bars - 1
    if (groove.intro === 'riff') {
      drumBar(w, bar, late ? part.d : { k: 'x...x...x...x...', h: 'x...x...x...x...' }, { until: last ? 8 : 16 })
      if (part.g) guitarBar(w, score, bar, chord, part.g)
      if (late) bassBar(w, score, bar, chord, part.b, { slap: groove.slap })
    } else if (groove.intro === 'arp') {
      if (part.arp) arpBar(w, score, bar, chord, part.arp, late ? 1 : 0.8)
      padBar(w, score, bar, chord, 1.1)
      if (late) {
        drumBar(w, bar, { h: part.d.h ?? part.d.O, k: 'x.......x.......' }, { until: last ? 8 : 16 })
        bassBar(w, score, bar, chord, 'r.8 r.8')
      }
    } else if (groove.intro === 'drums') {
      drumBar(w, bar, part.d, { until: last ? 8 : 16, sv: part.sv ?? 1 })
      if (late) {
        if (part.g) guitarBar(w, score, bar, chord, part.g)
        bassBar(w, score, bar, chord, part.b)
      }
    } else if (groove.intro === 'bass') {
      drumBar(w, bar, { h: part.d.h, k: part.d.k }, { until: last ? 8 : 16 })
      bassBar(w, score, bar, chord, part.b, { slap: true })
    } else {
      padBar(w, score, bar, chord, 1.4)
      bassBar(w, score, bar, chord, 'r.16')
      if (part.arp) arpBar(w, score, bar, chord, part.arp, 0.8)
    }
    if (last) {
      fill(w, bar, groove.fills[0] ?? 'none', part.softKit ? 0.6 : 1)
      w.push({ step: bar * 16, len: 16, voice: 'riser', v: 0.8 })
    }
  }
}

function sectionParts(score, groove, sections, introBars) {
  const list = []
  let bar = introBars
  sections.forEach(([kind, bars], index) => {
    list.push({ kind, bars, bar, index })
    bar += bars
  })
  return list
}

/** Arranges a stage or menu song. */
export function arrangeSong(id, score, groove, seed) {
  const introBars = groove.introBars ?? (score.bpm < 115 ? 2 : 4)
  const sections = groove.sections ?? FORMS[score.form]
  const w = writer(seed, score)
  const parts = sectionParts(score, groove, sections, introBars)
  const loopBars = sections.reduce((sum, [, bars]) => sum + bars, 0)
  intro(w, score, groove, introBars)
  const main = { patch: groove.lead, duty: groove.leadDuty, delay: groove.leadDelay }
  const second = { patch: groove.leadB }
  const signatures = []
  for (const { kind, bars, bar: from, index } of parts) {
    const fillKind = groove.fills.length ? groove.fills[index % groove.fills.length] : undefined
    if (kind !== 'Br' && !groove.quiet) w.push({ step: from * 16, voice: 'crash', v: kind === 'A3' ? 1 : 0.8 })
    if (kind === 'Br') {
      const soft = bars / 2
      const chords = [...score.chordsA, ...score.chordsB].slice(0, bars)
      for (let b = 0; b < bars; b += 1) {
        const chord = bars === 8 ? (b < 4 ? score.chordsA[b] : b === 7 ? score.turn : score.chordsB[b - 4]) : b === 3 ? score.turn : score.chordsA[b]
        chords[b] = chord
        const part = b < soft ? groove.Br1 : groove.Br2
        backing(w, score, from + b, chord, part, { slap: groove.slap, level: b < soft ? 0.7 : 0.9 })
        if (b === bars - 1) {
          snareBuild(w, from + b)
          w.push({ step: (from + b) * 16, len: 16, voice: 'riser', v: 1 })
        }
      }
      bridgeRun(w, score, from + soft, chords.slice(soft), { patch: groove.lead === 'bell' ? 'soft' : groove.lead, duty: groove.leadDuty })
      signatures.push({ kind, part: `${JSON.stringify(groove.Br1)}${JSON.stringify(groove.Br2)}`, lead: 'run' })
      continue
    }
    const isB = kind === 'B' || kind === 'B2'
    const part = groove[kind] ?? groove.B
    const phraseBars = isB && score.B ? parsePhrase(score, score.B).bars : 4
    const passes = Math.max(1, bars / phraseBars)
    for (let pass = 0; pass < passes; pass += 1) {
      const at = from + pass * phraseBars
      const finalPass = bars === 4 ? kind === 'A3' : pass === passes - 1
      const phrase = isB ? (score.B ? { notes: parsePhrase(score, score.B).notes, chords: score.chordsB } : { notes: null, chords: score.chordsB }) : hookPass(score, finalPass ? 1 : 0)
      const chordAt = (bar) => phrase.chords[(bar - at) % phrase.chords.length]
      for (let b = 0; b < phraseBars; b += 1) {
        const backingPart = pass === 1 && groove.passTwoArp ? { ...part, arp: groove.passTwoArp } : part
        backing(w, score, at + b, phrase.chords[b % phrase.chords.length], backingPart, { slap: groove.slap, lastBar: at + b === from + bars - 1, fillKind })
        if (part.stabs) stabBar(w, score, at + b, phrase.chords[b], part.stabs)
      }
      if (!phrase.notes) continue
      const localChord = (bar) => phrase.chords[bar % phrase.chords.length]
      const voice = isB ? second : main
      const loud = kind === 'A3' ? 1.08 : 1
      playLine(w, phrase.notes, at, chordAt, { ...voice, v: loud })
      if (kind === 'A2' && pass === 0) playLine(w, harmonyBelow(score, phrase.notes, localChord), at, chordAt, { patch: harmonyPatch(main.patch), v: 0.45, pan: -0.4, delay: 0.1 }, 'harmony')
      if (kind === 'A2' && pass > 0) playLine(w, answerLine(score, phrase.notes, localChord, phraseBars), at, chordAt, { patch: groove.counter, v: 0.6, pan: 0.4, delay: 0.3 }, 'counter')
      if (kind === 'B2' || (kind === 'B' && pass === 1)) playLine(w, harmonyBelow(score, phrase.notes, localChord), at, chordAt, { patch: harmonyPatch(second.patch), v: 0.42, pan: 0.4, delay: 0.1 }, 'harmony')
      if (kind === 'A3' && (finalPass || bars === 4)) playLine(w, shiftLine(phrase.notes, phrase.notes.some((note) => note.midi + 12 > 90) ? -12 : 12), at, chordAt, { patch: harmonyPatch(main.patch), v: 0.3, pan: 0.5, delay: 0.2 }, 'double')
    }
    signatures.push({ kind, part: JSON.stringify(part), lead: isB ? groove.leadB : groove.lead })
  }
  return finish(id, w, { score, introBars, loopBars, signatures, seed })
}

/** The amp is one shared bus: a second guitar line in it would intermodulate, so doubles use the clean lead. */
const harmonyPatch = (patch) => (patch === 'sync' ? 'pulse' : patch === 'bell' ? 'soft' : patch)

function stabBar(w, key, bar, chord, pattern) {
  const tones = chordTones(key, chord, true).map((midi) => fold(midi, 62))
  ;[...pattern].forEach((mark, x) => {
    if (mark === '.') return
    tones.slice(1).forEach((midi, index) => w.push({ step: bar * 16 + x, len: 2, voice: 'lead', patch: 'clav', midi, v: 0.42, pan: (index - 1) * 0.35, delay: 0.12 }))
  })
}

function finish(id, w, { score, introBars, loopBars, signatures, seed, oneShot = false }) {
  const tail = oneShot ? 0 : TAIL_BARS
  const introSteps = introBars * STEPS_PER_BAR
  const loopSteps = loopBars * STEPS_PER_BAR
  // One bar more than the tail, so the audio runs on past the loop end (a decoder's last block stays clean).
  const again = w.events.filter((event) => event.step >= introSteps && event.step < introSteps + (tail + 1) * STEPS_PER_BAR).map((event) => ({ ...event, step: event.step + loopSteps }))
  const events = [...w.events, ...(oneShot ? [] : again)].map((event) => ({ ...event, seedStep: event.step < introSteps ? event.step - 100000 : (event.step - introSteps) % loopSteps }))
  return { id, bpm: score.bpm, swing: score.swing ?? 0.5, key: { tonic: score.tonic, scale: score.scale }, introBars, loopBars, tailBars: tail, oneShot, events, leadNotes: w.leadNotes, signatures, seed }
}

// ---- bosses

/** One bar of the boss riff on guitar and bass, moved to the bar's chord. */
function riffBar(w, key, bar, chord, riff, { double = false, slap = false, guitar = true } = {}) {
  const shift = chordRoot(chord) - 1
  const root = fold(degreeMidi(key, chordRoot(chord)), GUITAR_LOW)
  const { notes } = parsePhrase(key, riff)
  for (const note of notes) {
    const degree = Number(note.degree.replace(/[#b]/, ''))
    // Accidentals belong to the tonic bar; moved to another chord the riff stays in the scale.
    const midi = root + (shift === 0 ? note.midi - key.tonic : degreeOver(key, chord, degree + shift) - degreeMidi(key, chordRoot(chord)))
    const step = bar * STEPS_PER_BAR + note.step
    const natural = !/[#b]/.test(note.degree)
    const fifth = natural && hasPerfectFifth(key, String(degree + shift)) && !(chord.endsWith('+') && (degree - 1) % 7 === 2)
    if (double) {
      for (let x = 0; x < note.len; x += 1) w.push({ step: step + x, len: 1, voice: 'guitar', midi: x === 0 ? midi : root, mute: x > 0, fifth: x === 0 ? fifth : true, v: x === 0 ? 1 : 0.8 })
    } else if (guitar) w.push({ step, len: note.len, voice: 'guitar', midi, mute: note.len === 1 && natural && degree === 1, fifth, v: 1 })
    if (double) for (let x = 0; x < note.len; x += 1) w.push({ step: step + x, len: 1, voice: 'bass', midi: (x === 0 ? midi : root) - 12, slap, v: x === 0 ? 1 : 0.75 })
    else w.push({ step, len: note.len, voice: 'bass', midi: midi - 12, slap, v: 1 })
  }
}

const SOFT_PULSE = 'o...o...o...o...'

/** One phase of a boss song: riff | X | Y | X, four bars each. Phase two is higher, double time and harmonised. */
export function arrangeBoss(id, phase, seed) {
  const base = BOSS_SCORES[id]
  const groove = BOSS_GROOVES[id]
  const two = phase === 2
  const score = two ? { ...base, tonic: base.tonic + PHASE_TWO_SEMITONES } : base
  const w = writer(seed + phase, score)
  const introBars = two ? 0 : 2
  const voice = { patch: groove.lead, duty: groove.duty }
  if (!two) {
    w.push({ step: 0, voice: 'crash', v: 1 })
    riffBar(w, score, 0, '1', score.riff, { slap: groove.slap })
    riffBar(w, score, 1, '1', score.riff, { slap: groove.slap })
    drumBar(w, 0, { k: 'x...x...x...x...' })
    drumBar(w, 1, { k: 'x...x...x...x...', h: 'x.x.x.x.x.x.x.x.' }, { until: 8 })
    fill(w, 1, 'snare')
  }
  const X = parsePhrase(score, score.X).notes
  const Y = parsePhrase(score, score.Y).notes
  const parts = [['R', null, score.chordsY], ['X', X, score.chordsX], ['Y', Y, score.chordsY], ['X2', X, score.chordsX]]
  const signatures = []
  parts.forEach(([kind, notes, chords], index) => {
    const from = introBars + index * 4
    const isY = kind === 'Y'
    const kit = two ? (isY ? PHASE_TWO_KIT_Y : PHASE_TWO_KIT) : isY ? groove.kitY : groove.kit
    w.push({ step: from * 16, voice: 'crash', v: two || isY ? 1 : 0.8 })
    chords.forEach((chord, b) => {
      const bar = from + b
      // Phase one opens each round with two bars of the riff on bass alone over a pulse, so the band's entry lands.
      const bare = !two && kind === 'R' && b < 2
      drumBar(w, bar, bare ? { h: SOFT_PULSE } : kit, { until: b === 3 ? 8 : 16 })
      if (b === 3) fill(w, bar, ['snare', 'toms', 'kicks', 'toms'][index])
      if (isY) {
        guitarBar(w, score, bar, chord, two ? 'R.2 m.1 m.1 R.2 m.1 m.1 R.2 m.1 m.1 R.4' : 'R.6 R.6 R.4')
        bassBar(w, score, bar, chord, two ? 'r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 o.1 r.1 r.1 r.1 f.1 r.1 o.1 o.1' : 'r.2 r.2 o.2 r.2 r.2 r.2 f.2 o.2', { slap: groove.slap })
      } else riffBar(w, score, bar, chord, score.riff, { double: two, slap: groove.slap, guitar: !bare })
      if (two || isY) padBar(w, score, bar, chord, two ? 0.9 : 1)
    })
    signatures.push({ kind, part: JSON.stringify([kit, isY]), lead: notes ? groove.lead : 'none' })
    if (!notes) return
    const chordAt = (bar) => chords[bar - from]
    const local = (bar) => chords[bar]
    playLine(w, notes, from, chordAt, { ...voice, v: isY ? 1.05 : 1 })
    if (two || kind === 'X2') playLine(w, harmonyBelow(score, notes, local), from, chordAt, { patch: harmonyPatch(voice.patch), v: two ? 0.6 : 0.42, pan: -0.4, delay: 0.1 }, 'harmony')
    if (two) playLine(w, shiftLine(notes, notes.some((note) => note.midi + 12 > 92) ? -12 : 12), from, chordAt, { patch: 'pulse', v: 0.42, pan: 0.45, delay: 0.2 }, 'double')
  })
  return finish(`boss_${id}`, w, { score, introBars, loopBars: 16, signatures, seed: seed + phase })
}

// ---- one-offs

/** The four-bar victory fanfare: band hits under the hook's rhythm, then a held chord. */
export function arrangeVictory(seed) {
  const score = STORY_SCORES.victory
  const w = writer(seed, score)
  const { notes } = parsePhrase(score, score.A)
  const chordAt = (bar) => score.chordsA[bar] ?? '1+'
  playLine(w, notes, 0, chordAt, { patch: 'brass', v: 1.05 })
  playLine(w, notes, 0, chordAt, { patch: 'pulse', v: 0.55, pan: 0.3 }, 'double')
  playLine(w, harmonyBelow(score, notes, chordAt), 0, chordAt, { patch: 'brass', v: 0.5, pan: -0.4, delay: 0.1 }, 'harmony')
  score.chordsA.forEach((chord, bar) => {
    padBar(w, score, bar, chord, 1.1)
    w.push({ step: bar * 16, voice: 'crash', v: 0.9 })
    if (bar < 3) {
      guitarBar(w, score, bar, chord, bar === 0 ? 'm.1 m.1 R.2 R.4 R.4 R.4' : 'R.6 R.2 R.8')
      bassBar(w, score, bar, chord, 'r.2 r.2 r.2 r.2 r.2 r.2 o.2 o.2')
      drumBar(w, bar, { k: 'x.....x.x.x.....', s: BACKBEAT, h: 'x.o.x.o.x.o.x.o.' }, { until: bar === 2 ? 8 : 16 })
    } else {
      guitarBar(w, score, bar, chord, 'R.16')
      bassBar(w, score, bar, chord, 'r.16')
      drumBar(w, bar, { k: 'x.x.............', s: '..x.............' })
    }
  })
  fill(w, 2, 'snare')
  return finish('victory', w, { score, introBars: 0, loopBars: 4, signatures: [], seed, oneShot: true })
}
const BACKBEAT = '....x.......x...'

/** Forty bars: the leitmotif, every Warden's hook in its own scale and groove, and the leitmotif in major. */
export function arrangeCredits(seed) {
  const base = STORY_SCORES.credits
  const own = STORY_GROOVES.credits
  const w = writer(seed, base)
  const at = (score, scale = score.scale) => ({ ...score, tonic: base.tonic, scale, bpm: base.bpm, swing: undefined })
  const title = at(STORY_SCORES.title)
  intro(w, title, own, 2)
  const quotes = [
    { score: title, groove: own.A, patch: 'pulse' },
    ...CREDITS_ORDER.map((id, index) => ({ score: at(STAGE_SCORES[id]), groove: STAGE_GROOVES[id][index % 2 ? 'A3' : 'A2'], patch: STAGE_GROOVES[id].lead, duty: STAGE_GROOVES[id].leadDuty, slap: STAGE_GROOVES[id].slap })),
    { score: at(STORY_SCORES.ending, 'major'), groove: own.A3, patch: 'pulse', final: true }
  ]
  const signatures = []
  quotes.forEach(({ score, groove, patch, duty, slap, final }, index) => {
    const from = 2 + index * 4
    const phrase = hookPass(score, final ? 1 : 0)
    w.key = score
    const chordAt = (bar) => phrase.chords[bar - from]
    w.push({ step: from * 16, voice: 'crash', v: 0.9 })
    phrase.chords.forEach((chord, b) => backing(w, score, from + b, chord, groove, { slap, lastBar: b === 3, fillKind: own.fills[index % own.fills.length] }))
    playLine(w, phrase.notes, from, chordAt, { patch, duty })
    if (final || index === 0) playLine(w, harmonyBelow(score, phrase.notes, (bar) => phrase.chords[bar]), from, chordAt, { patch: 'pulse', v: 0.42, pan: -0.4, delay: 0.1 }, 'harmony')
    signatures.push({ kind: `quote${index}`, part: JSON.stringify(groove), lead: patch })
  })
  return finish('credits', w, { score: { ...title, bpm: base.bpm }, introBars: 2, loopBars: quotes.length * 4, signatures, seed })
}

/** Every track the game ships, in render order. Seeds only drive humanising and noise, never a melody. */
export function trackList() {
  const tracks = Object.keys(STAGE_SCORES).map((owner, index) => ({ id: `stage_${owner}`, kind: 'stage', owner, seed: 2101 + index, build: (seed) => [arrangeSong(`stage_${owner}`, STAGE_SCORES[owner], STAGE_GROOVES[owner], seed)] }))
  Object.keys(BOSS_SCORES).forEach((owner, index) => tracks.push({ id: `boss_${owner}`, kind: 'boss', owner, seed: 2201 + index * 10, build: (seed) => [arrangeBoss(owner, 1, seed), arrangeBoss(owner, 2, seed)] }))
  const story = ['title', 'stage_select', 'prologue', 'game_over', 'victory', 'results', 'ending', 'credits']
  story.forEach((id, index) => tracks.push({
    id, kind: id === 'victory' ? 'one_shot' : 'story', owner: id, seed: 2301 + index,
    build: (seed) => [id === 'victory' ? arrangeVictory(seed) : id === 'credits' ? arrangeCredits(seed) : arrangeSong(id, STORY_SCORES[id], STORY_GROOVES[id], seed)]
  }))
  return tracks
}

/** Loop region of an arrangement in samples from its own start: both points sit after the same tail bars. */
export function loopPoints(song) {
  const bar = stepSamples(song.bpm) * STEPS_PER_BAR
  const start = (song.introBars + song.tailBars) * bar
  return { start, end: start + song.loopBars * bar, bar }
}
