/**
 * A held, seamless sound (the charge hum, an ambient bed) on the Web Audio graph: one looping buffer source
 * through a gain. `hold` is a dead-man's switch: a caller that runs every frame renews it, and a caller that
 * stops running (pause, dialogue, hit-stop, a dead scene) lets the sound fade by itself.
 */
export const LOOP_HOLD_SECONDS = 0.25
const LOOP_RENEW_SECONDS = 0.1
const LOOP_FADE_SECONDS = 0.03

export type LoopRegion = { start: number; end: number }

export class LoopVoice {
  private source?: AudioBufferSourceNode
  private gain?: GainNode
  private renewedAt = -1
  private rate = 1
  private volume = 0

  constructor(
    private readonly context: () => AudioContext | undefined,
    private readonly destination: () => AudioNode | undefined
  ) {}

  get playing(): boolean {
    return Boolean(this.source)
  }

  get currentRate(): number {
    return this.rate
  }

  /** Starts the loop or keeps it alive for LOOP_HOLD_SECONDS more; `Infinity` holds until `stop`. */
  hold(buffer: AudioBuffer, region: LoopRegion, volume: number, rate = 1, holdSeconds = LOOP_HOLD_SECONDS): void {
    const context = this.context()
    const destination = this.destination()
    if (!context || !destination || context.state !== 'running') return
    const now = context.currentTime
    const fresh = !this.source
    if (!this.source || !this.gain) {
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopStart = region.start
      source.loopEnd = region.end
      const gain = context.createGain()
      gain.gain.value = 0
      source.connect(gain)
      gain.connect(destination)
      source.start(now, region.start)
      this.source = source
      this.gain = gain
    }
    if (rate !== this.rate || fresh) {
      this.source.playbackRate.setTargetAtTime(rate, now, fresh ? 0.001 : LOOP_FADE_SECONDS)
      this.rate = rate
    }
    if (!fresh && volume === this.volume && now - this.renewedAt < LOOP_RENEW_SECONDS) return
    this.volume = volume
    this.renewedAt = now
    const level = this.gain.gain
    level.cancelScheduledValues(now)
    level.setTargetAtTime(volume, now, LOOP_FADE_SECONDS)
    if (Number.isFinite(holdSeconds)) level.setTargetAtTime(0, now + holdSeconds, LOOP_FADE_SECONDS)
  }

  stop(): void {
    const { source, gain } = this
    this.source = undefined
    this.gain = undefined
    this.renewedAt = -1
    const context = this.context()
    if (!source || !gain || !context) return
    const now = context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, LOOP_FADE_SECONDS / 2)
    source.onended = () => gain.disconnect()
    try {
      source.stop(now + LOOP_FADE_SECONDS * 4)
    } catch {
      gain.disconnect()
    }
  }
}
