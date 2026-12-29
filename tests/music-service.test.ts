// The audio service's on-demand music, end to end on a fake Web Audio graph with fetches the test releases by
// hand, so cue changes can land mid-decode. Guards the wiring, not just the pure rules: deleting the late-decode
// eviction, the "previous track plays on" behaviour, the loop points or the one-shot guard fails here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { BOSS_MUSIC, MUSIC_ASSETS, STAGE_MUSIC } from '../src/audio/musicLibrary'
import { MUSIC_LOAD_RETRIES, PlaceholderAudioService } from '../src/audio/PlaceholderAudioService'
import { fakeGame } from './helpers/fakeAudio'

function serviceFor(h: ReturnType<typeof fakeGame>): PlaceholderAudioService {
  const service = new PlaceholderAudioService()
  service.attachGame(h.game)
  service.unlock()
  return service
}

test('the previous track plays on while the next cue decodes, then is evicted', async () => {
  const h = fakeGame({ holdFetches: true })
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'stage', { stageId: 'pyro_maw' })
    await h.release('stage_pyro_maw')
    assert.equal(service.getDebugState().musicPlayingCue, 'stage')

    service.playMusic(h.scene, 'boss', { bossId: 'pyro_maw' })
    const loading = service.getDebugState()
    assert.equal(loading.musicCue, 'boss', 'the requested cue is reported at once')
    assert.equal(loading.musicPlayingCue, 'stage', 'the stage track keeps playing while the boss track decodes')
    assert.equal(loading.musicLoading, true)
    assert.equal(h.sounding().length, 1)

    await h.release('boss_pyro_maw')
    const settled = service.getDebugState()
    assert.equal(settled.musicPlayingCue, 'boss')
    assert.equal(settled.musicPlayingKey, 'bgm_boss_pyro_maw')
    assert.deepEqual(settled.residentMusicKeys, ['bgm_boss_pyro_maw'], 'only the playing track stays decoded')
    assert.equal(h.sounding().length, 1, 'the stage track was told to stop')
  } finally {
    h.restore()
  }
})

test('a decode that lands after its cue moved on is evicted, not kept', async () => {
  const h = fakeGame({ holdFetches: true })
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'boss', { bossId: 'pyro_maw' })
    service.stopMusic()
    service.playMusic(h.scene, 'stage_select')
    await h.release('stage_select')
    assert.equal(service.getDebugState().musicPlayingCue, 'stage_select')
    await h.release('boss_pyro_maw')
    const state = service.getDebugState()
    assert.equal(state.musicPlayingCue, 'stage_select')
    assert.deepEqual(state.residentMusicKeys, ['bgm_stage_select'], 'the late boss decode must not stay resident')
  } finally {
    h.restore()
  }
})

test('a song loops between its own loop points, after its intro', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'stage', { stageId: 'tide_reaver' })
    await h.settle()
    const [source] = h.sounding()
    const { loop } = STAGE_MUSIC.tide_reaver
    assert.equal(source.loop, true)
    assert.deepEqual([source.loopStart, source.loopEnd, source.offset], [loop.loopStart, loop.loopEnd, 0])
    assert.ok(loop.loopStart! > 0, 'there is an intro')
    // Asking again for the song that plays does not restart it.
    service.playMusic(h.scene, 'stage', { stageId: 'tide_reaver' })
    service.unlock()
    assert.equal(h.sources.length, 1)
  } finally {
    h.restore()
  }
})

test('the boss song waits for the WARNING, and phase two starts on a bar line of the same file', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    h.context.currentTime = 10
    service.playMusic(h.scene, 'boss', { bossId: 'glacier_ronin', hold: true })
    await h.settle()
    // Held through the WARNING however long the pause menu stays open, whatever unlocks audio meanwhile.
    h.context.currentTime = 11.2
    service.unlock()
    assert.equal(h.sounding().length, 0, 'silent until released')
    service.releaseMusic()
    const first = h.sounding()[0]
    assert.ok(Math.abs(first.startedAt! - 11.2) < 1e-9)
    const { loop } = BOSS_MUSIC.glacier_ronin
    h.context.currentTime = 11.2 + 9.1
    const wait = service.setMusicPhase(2)!
    assert.ok(wait > 0 && wait <= loop.barSeconds! + 0.06, `waits ${wait}s`)
    const bars = (9.1 + wait) / loop.barSeconds!
    assert.ok(Math.abs(bars - Math.round(bars)) < 1e-3, `switches ${bars} bars in`)
    const second = h.sounding()[0]
    assert.equal(second.offset, loop.phaseTwo!.from)
    assert.deepEqual([second.loopStart, second.loopEnd], [loop.phaseTwo!.loopStart, loop.phaseTwo!.loopEnd])
    assert.equal(h.fetched.length, 1, 'both phases come from one file')
    assert.equal(service.getDebugState().musicPhase, 2)
    assert.equal(service.setMusicPhase(2), null, 'a second phase-two call is a no-op')
    // A cue without a second phase ignores the phase change.
    service.playMusic(h.scene, 'stage_select')
    await h.settle()
    assert.equal(service.setMusicPhase(2), null)
  } finally {
    h.restore()
  }
})

test('a held song that was stopped does not start when its timer comes', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'boss', { bossId: 'glacier_ronin', hold: true })
    await h.settle()
    service.stopMusic()
    service.releaseMusic()
    assert.equal(h.sounding().length, 0)
    // Released while it still decodes: it starts when it is ready.
    service.playMusic(h.scene, 'boss', { bossId: 'pyro_maw', hold: true })
    service.releaseMusic()
    await h.settle()
    assert.equal(h.sounding().length, 1)
  } finally {
    h.restore()
  }
})

test('the victory fanfare plays once, and the results bed waits for its end', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'victory')
    await h.settle()
    const fanfare = h.sounding()[0]
    assert.equal(fanfare.loop, false)
    service.playMusic(h.scene, 'results')
    await h.settle()
    assert.equal(service.getDebugState().musicPlayingCue, 'victory')
    fanfare.onended!()
    assert.equal(service.getDebugState().musicPlayingCue, 'results')

    service.playMusic(h.scene, 'victory')
    await h.settle()
    h.sounding().at(-1)!.onended!()
    service.unlock()
    assert.equal(service.getDebugState().musicCue, null, 'a key press after the fanfare must not replay it')
  } finally {
    h.restore()
  }
})

test('dialogue and pause hold the music down, and a scene that ends lets go', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'stage', { stageId: 'pyro_maw' })
    await h.settle()
    service.setMusicDuck('dialogue', true)
    service.setMusicDuck('pause', true)
    assert.deepEqual(service.getDebugState().musicDucks, ['dialogue', 'pause'])
    const lowPass = h.filters[0].frequency.calls.at(-1)!
    assert.equal(lowPass[1], 900, 'pause closes the low-pass')
    service.onSceneShutdown(h.scene)
    assert.deepEqual(service.getDebugState().musicDucks, [])
    assert.equal(service.getDebugState().musicPlayingCue, null)
  } finally {
    h.restore()
  }
})

test('title, ending and game over no longer share a track', () => {
  const keys = Object.values(MUSIC_ASSETS).map((asset) => asset.key)
  assert.equal(new Set(keys).size, keys.length, 'two cues share a track')
})

test('leaving right after a phase change silences both phases, not only the new one', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'boss', { bossId: 'glacier_ronin' })
    await h.settle()
    h.context.currentTime = 5.2
    const wait = service.setMusicPhase(2)!
    assert.ok(wait > 0.1, 'phase one still sounds until the bar line')
    h.context.currentTime = 5.25
    service.stopMusic()
    assert.equal(h.sources.length, 2)
    for (const source of h.sources) assert.ok(source.stoppedAt! < 5.25 + 0.3, `stops at ${source.stoppedAt}`)
  } finally {
    h.restore()
  }
})

test('a phase change that comes while the boss song loads is applied when it starts', async () => {
  const h = fakeGame({ holdFetches: true })
  const service = serviceFor(h)
  try {
    service.playMusic(h.scene, 'boss', { bossId: 'pyro_maw' })
    assert.equal(service.setMusicPhase(2), null)
    await h.release('boss_pyro_maw')
    assert.equal(service.getDebugState().musicPhase, 2)
  } finally {
    h.restore()
  }
})

test('a track that never loads is tried a few times, then left alone', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  const retries: (() => void)[] = []
  const scene = { ...(h.scene as object), time: { delayedCall: (_ms: number, retry: () => void) => { retries.push(retry) } } }
  const heldFetch = globalThis.fetch
  const logged = console.error
  let fetches = 0
  globalThis.fetch = (async () => { fetches += 1; return new Response(null, { status: 404 }) }) as typeof fetch
  console.error = () => {}
  try {
    service.playMusic(scene as never, 'title')
    await h.settle()
    for (let round = 0; round < 10 && retries.length > 0; round += 1) {
      retries.shift()!()
      await h.settle()
    }
    assert.equal(fetches, 1 + MUSIC_LOAD_RETRIES)
  } finally {
    console.error = logged
    globalThis.fetch = heldFetch
    h.restore()
  }
})

test('a tap wakes a context that iOS interrupted, and the asked-for song starts', async () => {
  const h = fakeGame()
  const service = serviceFor(h)
  try {
    h.context.state = 'interrupted'
    h.context.resume = async () => { h.context.state = 'running' }
    service.unlock()
    await h.settle()
    assert.equal(service.getDebugState().unlocked, true)
    service.playMusic(h.scene, 'title')
    await h.settle()
    assert.equal(h.sounding().length, 1)
  } finally {
    h.restore()
  }
})
