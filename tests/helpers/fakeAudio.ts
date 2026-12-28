/** A Web Audio graph and Phaser game that record what the audio code asked of them (V11-13). */
export type FakeSource = {
  buffer: unknown
  loop: boolean
  loopStart: number
  loopEnd: number
  startedAt: number | null
  offset: number
  stoppedAt: number | null
  onended: (() => void) | null
}

export function fakeAudioContext() {
  const sources: FakeSource[] = []
  const param = (value = 1) => {
    const calls: [string, number, number][] = []
    return {
      value,
      calls,
      setValueAtTime(target: number, at: number) { calls.push(['set', target, at]) },
      setTargetAtTime(target: number, at: number) { calls.push(['target', target, at]) },
      linearRampToValueAtTime(target: number, at: number) { calls.push(['ramp', target, at]) },
      cancelScheduledValues(at: number) { calls.push(['cancel', 0, at]) }
    }
  }
  const gains: { gain: ReturnType<typeof param> }[] = []
  const filters: { frequency: ReturnType<typeof param> }[] = []
  const context = {
    state: 'running',
    currentTime: 0,
    resume: async () => {},
    decodeAudioData: async (bytes: ArrayBuffer) => ({ length: bytes.byteLength, numberOfChannels: 2 }),
    createBufferSource() {
      const source = {
        buffer: null, loop: false, loopStart: 0, loopEnd: 0, startedAt: null as number | null, offset: 0, stoppedAt: null as number | null, onended: null,
        playbackRate: param(), connect() {}, disconnect() {},
        start(at: number, offset = 0) { this.startedAt = at; this.offset = offset },
        stop(at: number) { this.stoppedAt = at }
      }
      sources.push(source)
      return source
    },
    createGain() { const node = { gain: param(), connect() {}, disconnect() {} }; gains.push(node); return node },
    createBiquadFilter() { const node = { type: '', frequency: param(), connect() {}, disconnect() {} }; filters.push(node); return node }
  }
  return { context, sources, gains, filters }
}

/** A game with an audio cache, a sound manager and a scene; `fetch` is replaced until `restore`. */
export function fakeGame(options: { holdFetches?: boolean } = {}) {
  const audio = fakeAudioContext()
  const cache = new Map<string, unknown>()
  const played: { key: string; config: Record<string, number> }[] = []
  const game = {
    cache: { audio: { exists: (key: string) => cache.has(key), get: (key: string) => cache.get(key), add: (key: string, value: unknown) => cache.set(key, value), remove: (key: string) => cache.delete(key) } },
    sound: { context: audio.context, destination: {}, removeByKey: () => {}, play: (key: string, config: Record<string, number>) => { played.push({ key, config }) } }
  }
  const scene = { game, cache: game.cache, sound: game.sound }
  const fetched: string[] = []
  const pending = new Map<string, () => void>()
  const originalFetch = globalThis.fetch
  globalThis.fetch = ((url: string) => {
    fetched.push(String(url))
    if (!options.holdFetches) return Promise.resolve(new Response(new Uint8Array(8)))
    return new Promise<Response>((resolve) => pending.set(String(url), () => resolve(new Response(new Uint8Array(8)))))
  }) as typeof fetch
  const settle = async () => {
    for (let tick = 0; tick < 10; tick += 1) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  const release = async (fragment: string) => {
    const url = [...pending.keys()].find((key) => key.includes(fragment))
    if (!url) throw new Error(`no fetch for ${fragment} is pending`)
    pending.get(url)!()
    pending.delete(url)
    await settle()
  }
  /** The sources that are still sounding: started and not told to stop. */
  const sounding = () => audio.sources.filter((source) => source.startedAt !== null && source.stoppedAt === null)
  return { ...audio, game: game as never, scene: scene as never, cache, played, fetched, settle, release, sounding, restore: () => { globalThis.fetch = originalFetch } }
}
