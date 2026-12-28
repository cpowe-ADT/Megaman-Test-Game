import type { MusicLoop } from './musicLoops'
import { MUSIC_OPEN_HZ, dbToGain, duckTarget, loopPosition, phaseEntry, phaseRegion, secondsToNextBar, type MusicDuckState } from './musicPlayback'

/** A track that stops fades this long; the next one starts at full level (its own downbeat is the attack). */
export const MUSIC_FADE_OUT_SECONDS = 0.25
/** A sting over the music: down fast, held, then back. */
export const STING_DUCK_DB = -3
export const STING_DUCK_SECONDS = 0.2

type Voice = {
  key: string
  loop: MusicLoop
  source: AudioBufferSourceNode
  gain: GainNode
  phase: 1 | 2
  startedAt: number
  offset: number
}

/**
 * Plays one song at a time with sample-accurate loop points, which Phaser's sounds do not have: a buffer source
 * looping `loopStart..loopEnd` after its intro. Every song runs through one chain (state duck, sting duck,
 * low-pass, volume) into Phaser's own output node, so mute, blur and the shared context behave as before.
 */
export class MusicPlayer {
  private voice?: Voice
  /** The phase that still sounds until the bar line its successor starts on. */
  private readonly leaving = new Set<Voice>()
  private chain?: { context: AudioContext; input: GainNode; sting: GainNode; filter: BiquadFilterNode; volume: GainNode }
  private volume = 1
  private readonly ducks = new Set<MusicDuckState>()
  /** Called when a one-shot (the victory fanfare) reaches its end by itself. */
  onEnded?: (key: string) => void

  constructor(
    private readonly context: () => AudioContext | undefined,
    private readonly destination: () => AudioNode | undefined
  ) {}

  get playing(): boolean {
    return Boolean(this.voice)
  }

  get key(): string | null {
    return this.voice?.key ?? null
  }

  get phase(): 1 | 2 {
    return this.voice?.phase ?? 1
  }

  get duckStates(): MusicDuckState[] {
    return [...this.ducks]
  }

  /** Position in the file, seconds; null when nothing plays. */
  position(): number | null {
    const context = this.context()
    if (!this.voice || !context) return null
    const { loop, phase, offset, startedAt } = this.voice
    return loopPosition(phaseRegion(loop, phase), offset, context.currentTime - startedAt)
  }

  /** Starts a song now or at context time `at`; whatever plays fades out from now. */
  play(key: string, buffer: AudioBuffer, loop: MusicLoop, volume: number, at?: number): boolean {
    const context = this.context()
    this.volume = volume // before the chain exists, so the first song never opens at full level
    const chain = this.ensureChain()
    if (!context || !chain) return false
    this.stop()
    this.setVolume(volume)
    const when = Math.max(context.currentTime, at ?? 0)
    this.voice = this.startVoice(context, chain.input, key, buffer, loop, 1, when, 0)
    return true
  }

  stop(fadeSeconds = MUSIC_FADE_OUT_SECONDS): void {
    const voice = this.voice
    this.voice = undefined
    const now = this.context()?.currentTime ?? 0
    if (voice) this.release(voice, now, fadeSeconds)
    this.leaving.forEach((outgoing) => this.release(outgoing, now, fadeSeconds))
    this.leaving.clear()
  }

  /** Jumps to the other phase of a boss song on the next bar line. Returns the wait in seconds, or null. */
  switchPhase(phase: 1 | 2): number | null {
    const context = this.context()
    const chain = this.ensureChain()
    const voice = this.voice
    const position = this.position()
    if (!context || !chain || !voice || position === null || voice.phase === phase) return null
    const current = phaseRegion(voice.loop, voice.phase)
    const barSeconds = voice.loop.barSeconds
    const buffer = voice.source.buffer
    if (!current || !phaseRegion(voice.loop, phase) || !barSeconds || !buffer) return null
    // A song still waiting for its delayed start switches at its first bar.
    const wait = context.currentTime < voice.startedAt ? voice.startedAt - context.currentTime : secondsToNextBar(current, barSeconds, position)
    const when = context.currentTime + wait
    this.voice = this.startVoice(context, chain.input, voice.key, buffer, voice.loop, phase, when, phaseEntry(voice.loop, phase))
    this.leaving.add(voice)
    this.release(voice, when, 0.01)
    return wait
  }

  setVolume(volume: number): void {
    this.volume = volume
    const context = this.context()
    if (this.chain && context) this.chain.volume.gain.setTargetAtTime(volume, context.currentTime, 0.01)
  }

  /** Dialogue and pause hold the music down until they clear it. */
  setDuck(state: MusicDuckState, on: boolean): void {
    if (on === this.ducks.has(state)) return
    if (on) this.ducks.add(state)
    else this.ducks.delete(state)
    this.applyDucks()
  }

  /** A hit, an explosion or an alarm pushes the music down for a moment. */
  sting(): void {
    const context = this.context()
    if (!this.chain || !this.voice || !context) return
    const gain = this.chain.sting.gain
    const now = context.currentTime
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(dbToGain(STING_DUCK_DB), now, 0.01)
    gain.setTargetAtTime(1, now + STING_DUCK_SECONDS, 0.08)
  }

  private startVoice(context: AudioContext, input: AudioNode, key: string, buffer: AudioBuffer, loop: MusicLoop, phase: 1 | 2, when: number, offset: number): Voice {
    const source = context.createBufferSource()
    source.buffer = buffer
    const region = phaseRegion(loop, phase)
    if (region && !loop.oneShot) {
      source.loop = true
      source.loopStart = region.loopStart
      source.loopEnd = region.loopEnd
    }
    const gain = context.createGain()
    source.connect(gain)
    gain.connect(input)
    source.start(when, offset)
    const voice: Voice = { key, loop, source, gain, phase, startedAt: when, offset }
    source.onended = () => {
      gain.disconnect()
      this.leaving.delete(voice)
      if (this.voice !== voice) return
      this.voice = undefined
      this.onEnded?.(key)
    }
    return voice
  }

  private release(voice: Voice, when: number, fadeSeconds: number): void {
    try {
      voice.gain.gain.cancelScheduledValues(when)
      voice.gain.gain.setValueAtTime(1, when)
      voice.gain.gain.linearRampToValueAtTime(0, when + fadeSeconds)
      voice.source.stop(when + fadeSeconds + 0.01)
    } catch {
      // A source whose context closed has nothing left to stop.
      voice.gain.disconnect()
    }
  }

  private applyDucks(): void {
    const context = this.context()
    if (!this.chain || !context) return
    const { gain, lowPassHz } = duckTarget(this.ducks)
    this.chain.input.gain.setTargetAtTime(gain, context.currentTime, 0.06)
    this.chain.filter.frequency.setTargetAtTime(lowPassHz, context.currentTime, 0.06)
  }

  private ensureChain() {
    const context = this.context()
    const destination = this.destination()
    if (!context || !destination || typeof context.createBufferSource !== 'function') return undefined
    if (this.chain?.context === context) return this.chain
    const input = context.createGain()
    const sting = context.createGain()
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = MUSIC_OPEN_HZ
    const volume = context.createGain()
    volume.gain.value = this.volume
    input.connect(sting)
    sting.connect(filter)
    filter.connect(volume)
    volume.connect(destination)
    this.chain = { context, input, sting, filter, volume }
    this.applyDucks()
    return this.chain
  }
}
