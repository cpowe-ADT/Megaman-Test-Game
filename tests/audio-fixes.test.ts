// The v1.1 audio bugs (V11-13, docs/audio/score-v2.md): sounds that fell back to an oscillator blip on scenes
// without music, refused shots that sounded like real ones, a charge "loop" that was one 58 ms tick, a low-HP
// alarm under the music, and build scripts that needed a working ffprobe.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHARGE_HOLD_RATES, PlaceholderAudioService } from '../src/audio/PlaceholderAudioService'
import { LOOP_HOLD_SECONDS, LoopVoice } from '../src/audio/LoopVoice'
import { PlayerShotGate, resolveShotSfx, shotRefusalReason } from '../src/audio/shotSfx'
import { SFX_ASSETS } from '../src/audio/sfxLibrary'
import { LOW_HP_BEEP_SFX } from '../src/ui/beats/lowHp'

type ParamCall = { kind: string; value?: number; at: number }

function fakeContext() {
  const calls: ParamCall[] = []
  const sources: { started: boolean; stoppedAt: number | null; loop: boolean; loopStart: number; loopEnd: number }[] = []
  const param = (kind: string) => ({
    value: 0,
    setTargetAtTime(value: number, at: number) { calls.push({ kind, value, at }) },
    cancelScheduledValues(at: number) { calls.push({ kind: `${kind}:cancel`, at }) }
  })
  const context = {
    state: 'running',
    currentTime: 0,
    createOscillator() { throw new Error('an oscillator was asked for: the beep fallback is back') },
    createBufferSource() {
      const source = {
        buffer: null, loop: false, loopStart: 0, loopEnd: 0, started: false, stoppedAt: null as number | null, onended: null,
        playbackRate: param('rate'), connect() {}, start() { this.started = true }, stop(at: number) { this.stoppedAt = at }
      }
      sources.push(source)
      return source
    },
    createGain: () => ({ gain: param('gain'), connect() {}, disconnect() {} })
  }
  return { context, calls, sources }
}

test('a sound plays its file after the scene that owned the music shut down, never an oscillator', () => {
  const played: string[] = []
  const { context } = fakeContext()
  const cache = new Set(['boss_intro_sting'])
  const game = { cache: { audio: { exists: (key: string) => cache.has(key), get: () => ({ duration: 0.1 }) } }, sound: { context, play: (key: string) => played.push(key) } }
  const scene = { game, cache: game.cache, sound: game.sound }
  const service = new PlaceholderAudioService()
  service.attachGame(game as never)
  service.unlock()
  service.playSfx('boss_intro_sting')
  service.onSceneShutdown(scene as never)
  context.currentTime = 1
  service.playSfx('boss_intro_sting')
  assert.deepEqual(played, ['boss_intro_sting', 'boss_intro_sting'])
  // A sound whose file did not load is silent, not a beep (createOscillator throws in this context).
  service.playSfx('ui_confirm')
  assert.equal(played.length, 2)
})

test('a refused shot has no shot sound and no muzzle flash; an empty weapon clicks', () => {
  const gate = new PlayerShotGate()
  assert.equal(gate.resolve('shot_basic')?.key, 'shot_basic', 'no runtime noted anything: the key plays')
  assert.equal(gate.refused(), false)
  gate.note({ accepted: false, weaponId: 'Buster', chargeLevel: 0, reason: shotRefusalReason('Buster') })
  assert.equal(gate.refused(), true)
  assert.equal(gate.resolve('shot_basic'), null, 'the three-shot limit is silent')
  gate.note({ accepted: false, weaponId: 'FlameSerpent', chargeLevel: 0, reason: shotRefusalReason('FlameSerpent') })
  assert.equal(gate.resolve('shot_basic')?.key, 'weapon_empty')
  gate.note({ accepted: true, weaponId: 'Buster', chargeLevel: 3 })
  assert.equal(gate.refused(), false)
  assert.deepEqual(gate.resolve('shot_charge_lv3'), { key: 'shot_charge_lv3', rate: 1 })
  assert.deepEqual(resolveShotSfx('shot_basic', null), { key: 'shot_basic', rate: 1 })
})

test('the charge hum is one held loop that rises per level and fades by itself when nobody renews it', () => {
  const { context, calls, sources } = fakeContext()
  const voice = new LoopVoice(() => context as never, () => ({}) as never)
  const region = SFX_ASSETS.charge_hold.loop!
  voice.hold({} as never, region, 0.2, CHARGE_HOLD_RATES[1])
  assert.equal(sources.length, 1)
  assert.equal(sources[0].loop, true)
  assert.deepEqual([sources[0].loopStart, sources[0].loopEnd], [region.start, region.end])
  const fade = calls.filter((call) => call.kind === 'gain').at(-1)!
  assert.deepEqual([fade.value, fade.at], [0, LOOP_HOLD_SECONDS], 'the fade-out is already booked')
  context.currentTime = 0.2
  voice.hold({} as never, region, 0.2, CHARGE_HOLD_RATES[4])
  assert.equal(sources.length, 1, 'a level change retunes the same loop')
  assert.equal(voice.currentRate, 2)
  voice.stop()
  assert.equal(voice.playing, false)
  assert.ok(sources[0].stoppedAt! > 0.2)
  assert.ok(CHARGE_HOLD_RATES[1] < CHARGE_HOLD_RATES[2] && CHARGE_HOLD_RATES[2] < CHARGE_HOLD_RATES[3] && CHARGE_HOLD_RATES[3] < CHARGE_HOLD_RATES[4])
})

test('the charge hum file repeats without a seam', async () => {
  const { probeBytes } = (await import('../scripts/audio/audio-lib.mjs' as string)) as { probeBytes(bytes: Buffer): { sampleRate: number; samples: number } }
  const bytes = readFileSync(SFX_ASSETS.charge_hold.path)
  const { sampleRate, samples } = probeBytes(bytes)
  const { start, end } = SFX_ASSETS.charge_hold.loop!
  const from = Math.round(start * sampleRate)
  const to = Math.round(end * sampleRate)
  assert.ok(to < samples, 'the file is padded past its loop end')
  const at = (index: number) => bytes.readInt16LE(44 + index * 2) / 32767
  let difference = 0
  let energy = 0
  for (let index = -200; index < 200; index += 1) {
    difference += (at(from + index) - at(to + index)) ** 2
    energy += at(from + index) ** 2
  }
  assert.ok(10 * Math.log10(difference / energy) < -40, 'the samples around the loop start and end differ')
})

test('the low-HP alarm has its own sound, louder than the menu tick', () => {
  assert.equal(LOW_HP_BEEP_SFX, 'low_hp')
  assert.ok(SFX_ASSETS.ui_move.volume >= 0.35, 'the menu tick sat about 9 dB under the music at 0.18')
})

test('probe reads Ogg and WAV headers without ffprobe', async () => {
  const { probe } = (await import('../scripts/audio/audio-lib.mjs' as string)) as { probe(path: string): { codec: string; channels: number; sampleRate: number; seconds: number; bytes: number } }
  const ogg = probe('assets/audio/sfx/generated/boss_warning.ogg')
  assert.equal(ogg.codec, 'vorbis')
  assert.equal(ogg.channels, 1)
  assert.equal(ogg.sampleRate, 44100)
  assert.ok(Math.abs(ogg.seconds - 0.91) < 0.05, `${ogg.seconds}s`)
  const wav = probe('assets/audio/sfx/generated/charge_hold.wav')
  assert.equal(wav.codec, 'pcm')
  assert.ok(Math.abs(wav.seconds - 0.6) < 0.001)
  assert.ok(!readFileSync('scripts/audio/audio-lib.mjs', 'utf8').includes("execFileSync('ffprobe'"))
})
