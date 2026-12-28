// Loop-point and bar-line maths (V11-13). No audio, no scene.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { MUSIC_LOOPS, type MusicLoop } from '../src/audio/musicLoops'
import { MUSIC_OPEN_HZ, PHASE_SWITCH_LEAD_SECONDS, duckTarget, loopPosition, phaseEntry, phaseRegion, secondsToNextBar } from '../src/audio/musicPlayback'

const region = { loopStart: 10, loopEnd: 70 }

test('playback runs through the intro, then wraps from the loop end to the loop start', () => {
  assert.equal(loopPosition(region, 0, 5), 5)
  assert.equal(loopPosition(region, 0, 69.5), 69.5)
  assert.equal(loopPosition(region, 0, 70), 10)
  assert.equal(loopPosition(region, 0, 71 + 60 * 3), 11, 'three more rounds land on the same place')
  assert.equal(loopPosition(null, 0, 99), 99, 'a one-shot never wraps')
  assert.equal(loopPosition(region, 0, -1), 0, 'a delayed start has not moved yet')
})

test('the next bar line is counted from the loop start and is never too close to schedule', () => {
  assert.ok(Math.abs(secondsToNextBar(region, 2, 10.5) - 1.5) < 1e-9)
  assert.ok(Math.abs(secondsToNextBar(region, 2, 3) - 1) < 1e-9, 'bars before the loop start line up too')
  assert.ok(Math.abs(secondsToNextBar(region, 2, 11.99) - 2.01) < 1e-9, 'a bar line 10 ms away is skipped')
  for (let position = 0; position < 70; position += 0.37) {
    const wait = secondsToNextBar(region, 1.6, position)
    assert.ok(wait >= PHASE_SWITCH_LEAD_SECONDS - 1e-6 && wait <= 1.6 + PHASE_SWITCH_LEAD_SECONDS)
  }
})

test('the deepest duck wins and the filter opens again', () => {
  assert.deepEqual(duckTarget([]), { gain: 1, lowPassHz: MUSIC_OPEN_HZ })
  assert.ok(Math.abs(duckTarget(['dialogue']).gain - 0.631) < 0.001)
  assert.deepEqual(duckTarget(['dialogue', 'pause']), duckTarget(['pause']))
})

test('the generated loop table matches the manifest, and every loop fits its file', () => {
  const manifest = JSON.parse(readFileSync('assets/audio/music/generated/music-manifest.json', 'utf8')) as { tracks: Record<string, { file: string; seconds: number; loopStart?: number; loopEnd?: number; loopBars: number; barSeconds: number; oneShot?: boolean; phaseTwo?: { from: number; loopStart: number; loopEnd: number } }> }
  assert.deepEqual(Object.keys(MUSIC_LOOPS).sort(), Object.keys(manifest.tracks).sort())
  for (const [id, entry] of Object.entries(manifest.tracks)) {
    const loop: MusicLoop = MUSIC_LOOPS[id as keyof typeof MUSIC_LOOPS]
    assert.ok(existsSync(entry.file), entry.file)
    if (entry.oneShot) {
      assert.equal(loop.oneShot, true)
      continue
    }
    const points = (from: typeof entry | MusicLoop) => [from.loopStart, from.loopEnd, from.barSeconds, from.phaseTwo?.from, from.phaseTwo?.loopStart, from.phaseTwo?.loopEnd]
    points(loop).forEach((value, index) => assert.ok(value === points(entry)[index] || Math.abs(value! - points(entry)[index]!) < 1e-6, `${id}: point ${index} is ${value}, the file has ${points(entry)[index]}`))
    for (const phase of [1, 2] as const) {
      const region = phaseRegion(loop, phase)
      if (!region) continue
      assert.ok(region.loopEnd < entry.seconds, `${id}: the loop ends after the file`)
      assert.ok(phaseEntry(loop, phase) < region.loopStart)
      const bars = (region.loopEnd - region.loopStart) / entry.barSeconds
      assert.ok(Math.abs(bars - entry.loopBars) < 1e-3, `${id}: ${bars} bars`)
    }
  }
})
