// Pitch and phrase helpers for the second-generation composer (V11-13). A phrase is written as
// `degree.length` tokens: degree 1 is the tonic, 8 the octave, `r` a rest, `#`/`b` an accidental, the length in
// sixteenths, `|` a bar line. A chord is the scale degree of its root; `+` raises its third.
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10]
}

export const STEPS_PER_BAR = 16

/** MIDI note of a degree token (`5`, `#7`, `b2`) above `tonic`. Degree 0 and below run down the scale. */
export function degreeMidi(key, token) {
  const match = /^([#b]?)(-?\d+)$/.exec(String(token))
  if (!match) throw new Error(`bad degree '${token}'`)
  const index = Number(match[2]) - 1
  const octave = Math.floor(index / 7)
  return key.tonic + SCALES[key.scale][index - octave * 7] + 12 * octave + (match[1] === '#' ? 1 : match[1] === 'b' ? -1 : 0)
}

export function parsePhrase(key, line) {
  const bars = line.split('|').map((bar) => bar.trim().split(/\s+/))
  const notes = []
  const barSteps = []
  let step = 0
  for (const bar of bars) {
    const from = step
    for (const token of bar) {
      const [degree, length] = token.split('.')
      const steps = Number(length)
      if (!(steps > 0)) throw new Error(`bad token '${token}' in '${line}'`)
      if (degree !== 'r') notes.push({ step, len: steps, degree, midi: degreeMidi(key, degree) })
      step += steps
    }
    barSteps.push(step - from)
  }
  return { notes, steps: step, bars: bars.length, barSteps }
}

export const chordRoot = (chord) => Number.parseInt(chord, 10)
const raised = (chord) => String(chord).endsWith('+')

/** Root, third, fifth (and seventh) of a chord as MIDI notes in the scale, third raised for `+`. */
export function chordTones(key, chord, seventh = false) {
  const root = chordRoot(chord)
  return [root, root + 2, root + 4, ...(seventh ? [root + 6] : [])].map((degree, index) => degreeMidi(key, degree) + (raised(chord) && index === 1 ? 1 : 0))
}

/** A scale degree played over a chord: the chord's raised third replaces the natural one, so no line clashes with it. */
export function degreeOver(key, chord, degree) {
  const third = (((chordRoot(chord) + 1) % 7) + 7) % 7
  const natural = (((degree - 1) % 7) + 7) % 7 === third
  return degreeMidi(key, degree) + (raised(chord) && natural ? 1 : 0)
}

export const mod12 = (midi) => ((midi % 12) + 12) % 12

export function isChordTone(key, chord, midi) {
  return chordTones(key, chord, true).some((tone) => mod12(tone) === mod12(midi))
}

/** Whether the chord's fifth is perfect: a power chord on a diminished root would clash with the scale. */
export function hasPerfectFifth(key, chord) {
  const [root, , fifth] = chordTones(key, chord)
  return mod12(fifth - root) === 7
}

/** Moves a note by octaves into [low, low + 12). */
export function fold(midi, low) {
  return low + mod12(midi - low)
}

export const midiHz = (midi) => 440 * 2 ** ((midi - 69) / 12)

/** The strong-beat rule: a note on beat 1 or 3 is a chord tone, or resolves by step to the next note. */
export function dissonances(key, notes, chordAt) {
  const bad = []
  notes.forEach((note, index) => {
    if (note.step % 8 !== 0 || isChordTone(key, chordAt(Math.floor(note.step / STEPS_PER_BAR)), note.midi)) return
    const next = notes[index + 1]
    const resolves = next && Math.abs(next.midi - note.midi) <= 2 && isChordTone(key, chordAt(Math.floor(next.step / STEPS_PER_BAR)), next.midi)
    bad.push({ step: note.step, midi: note.midi, resolves: Boolean(resolves) })
  })
  return bad
}

/** Interval statistics of a line (the spec's section 5 rules). */
export function melodyStats(notes) {
  const midi = notes.map((note) => note.midi)
  const moves = midi.slice(1).map((value, index) => Math.abs(value - midi[index]))
  const share = (count) => (moves.length ? count / moves.length : 0)
  return {
    notes: notes.length,
    low: Math.min(...midi),
    high: Math.max(...midi),
    range: Math.max(...midi) - Math.min(...midi),
    repeated: share(moves.filter((move) => move === 0).length),
    steps: share(moves.filter((move) => move > 0 && move <= 2).length),
    leaps: moves.filter((move) => move >= 5).length,
    leapShare: share(moves.filter((move) => move >= 5).length),
    offbeat: notes.filter((note) => note.step % 4 !== 0).length / Math.max(1, notes.length),
    meanPitch: midi.reduce((sum, value) => sum + value, 0) / Math.max(1, midi.length),
    meanLength: notes.reduce((sum, note) => sum + note.len, 0) / Math.max(1, notes.length)
  }
}
