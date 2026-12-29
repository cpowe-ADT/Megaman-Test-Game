// The second-generation composer (V11-13, docs/audio/score-v2.md): the hook rules, the song forms and the
// render rules that make a loop seamless, checked on the score data and on one short render.
import test from 'node:test'
import assert from 'node:assert/strict'

const load = (path: string): Promise<any> => import(path)
const theory = await load('../scripts/audio/composer/theory.mjs')
const scores = await load('../scripts/audio/composer/scores.mjs')
const arrange = await load('../scripts/audio/composer/arrange.mjs')
const grooves = await load('../scripts/audio/composer/grooves.mjs')
const render = await load('../scripts/audio/composer/render.mjs')
const mix = await load('../scripts/audio/composer/mix.mjs')
const dsp = await load('../scripts/audio/composer/dsp.mjs')

const songs = (arrange.trackList() as any[]).flatMap((track) => track.build(track.seed).map((song: any) => ({ track, song })))

test('every written phrase fills its bars, stays in range and lands on chord tones', () => {
  for (const phrase of scores.writtenPhrases()) {
    const name = `${phrase.track} ${phrase.part}`
    const { notes, barSteps } = theory.parsePhrase(phrase.key, phrase.line)
    assert.ok(barSteps.every((steps: number) => steps === 16), `${name}: bars of ${barSteps}`)
    const stats = theory.melodyStats(notes)
    assert.ok(stats.low >= 57 && stats.high <= 86, `${name}: MIDI ${stats.low}-${stats.high}`)
    assert.ok(stats.repeated <= 0.31, `${name}: ${stats.repeated} repeated notes`)
    if (phrase.part === 'A' || phrase.part === 'X') {
      assert.ok(stats.range >= 10, `${name}: only ${stats.range} semitones`)
      assert.ok(stats.leaps >= 1, `${name}: no leap of a fourth`)
      assert.ok(stats.offbeat >= 0.19, `${name}: ${stats.offbeat} off the beat`)
    }
    assert.deepEqual(theory.dissonances(phrase.key, notes, (bar: number) => phrase.chords[bar % phrase.chords.length]), [], `${name}: a strong beat clashes`)
    for (const chord of phrase.chords) assert.ok(theory.hasPerfectFifth(phrase.key, chord), `${name}: power chords on a diminished ${chord}`)
  }
})

test('every arranged line lands on chord tones too: harmonies, doubles and answers', () => {
  for (const { song } of songs) {
    for (const note of song.leadNotes) {
      if (note.role === 'run' || note.step % 8 !== 0) continue
      assert.ok(theory.isChordTone(note.key, note.chord, note.midi), `${song.id}: ${note.role} ${note.midi} at step ${note.step} over ${note.chord}`)
    }
  }
})

test('loops are whole eight-bar phrases, stage loops last 60 to 90 seconds, and neighbours differ', () => {
  for (const { track, song } of songs) {
    if (!song.oneShot) assert.equal(song.loopBars % 8, 0, `${song.id}: ${song.loopBars} bars`)
    if (track.kind === 'stage') {
      const { start, end } = arrange.loopPoints(song)
      const seconds = (end - start) / dsp.SR
      assert.ok(seconds >= 60 && seconds <= 90, `${song.id}: ${seconds}s`)
      for (let index = 1; index < song.signatures.length; index += 1) {
        const [before, after] = [song.signatures[index - 1], song.signatures[index]]
        assert.notEqual(before.part + before.lead, after.part + after.lead, `${song.id}: ${before.kind} and ${after.kind} share one arrangement`)
      }
    }
  }
  const stageGrooves = Object.values(grooves.STAGE_GROOVES).map((groove: any) => JSON.stringify(groove.A))
  assert.equal(new Set(stageGrooves).size, stageGrooves.length, 'two stages share a groove')
})

test('the tail repeats the loop event for event, with the same seeds', () => {
  for (const { song } of songs) {
    if (song.oneShot) continue
    const from = song.introBars * 16
    const loop = song.loopBars * 16
    const strip = (offset: number) => song.events.filter((event: any) => event.step >= from + offset && event.step < from + offset + song.tailBars * 16).map((event: any) => JSON.stringify({ ...event, step: event.step - offset })).sort()
    assert.deepEqual(strip(loop), strip(0), song.id)
  }
})

test('oscillators carry no DC offset at any pulse width', () => {
  for (const duty of [0.125, 0.25, 0.36, 0.5]) {
    const step = 220 / dsp.SR
    let phase = 0
    let sum = 0
    for (let i = 0; i < dsp.SR; i += 1) {
      phase = (phase + step) % 1
      sum += dsp.pulse(phase, step, duty)
    }
    assert.ok(Math.abs(sum / dsp.SR) < 0.002, `duty ${duty}: ${sum / dsp.SR}`)
  }
})

test('a render is deterministic, seamless at its loop points and free of DC', () => {
  const track = (arrange.trackList() as any[]).find((entry) => entry.id === 'game_over')
  const first = render.renderTrack(track)
  const second = render.renderTrack(track)
  assert.deepEqual(first.channels[0].slice(0, 200000), second.channels[0].slice(0, 200000))
  const both = mix.limit(first.channels, 0.1, 0, first.channels[0].length)
  assert.ok(render.seamDb(both, first.regions[0]) <= -50, `seam ${render.seamDb(both, first.regions[0])} dB`)
  const channel: Float32Array = first.channels[0]
  const mean = channel.reduce((sum, value) => sum + value, 0) / channel.length
  assert.ok(Math.abs(mean) < 0.01, `DC ${mean} at unit RMS`)
})

test('the renderer knows every voice, patch and drum lane the grooves name', () => {
  const patches = new Set(['pulse', 'sync', 'soft', 'brass', 'hollow', 'bell', 'clav'])
  for (const { song } of songs) for (const event of song.events) if (event.voice === 'lead') assert.ok(patches.has(event.patch), `${song.id}: patch '${event.patch}'`)
  assert.equal(scores.PHASE_TWO_SEMITONES, 2)
})
