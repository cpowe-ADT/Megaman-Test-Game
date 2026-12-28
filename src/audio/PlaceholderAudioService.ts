import type Phaser from 'phaser'
import { Settings, VOLUME_STEPS, type SettingsData } from '../systems/Settings'
import { getMusicAssetEntries, resolveMusicTrack, type MusicAssetDefinition, type MusicContext, type MusicCueId } from './musicLibrary'
import { LoopVoice } from './LoopVoice'
import { MusicPlayer } from './MusicPlayer'
import type { MusicDuckState } from './musicPlayback'
import { MusicTrackLoader } from './MusicTrackLoader'
import { musicKeysToEvict } from './musicResidency'
import { SFX_ASSETS, resolveSfxKey, sfxAliasRate, type SfxAssetKey } from './sfxLibrary'
import { SfxVoices, panForX, variedRate } from './sfxVoices'

/** Development builds (and smoke, which runs the dev server) throw on an SFX key with no sound. */
const STRICT_SFX_KEYS = Boolean(import.meta.env?.DEV)
/** A failed stage-music fetch/decode (13a: a build served mid-rebuild) retries once after this long,
 * instead of waiting for the next keypress to unlock() and try again. */
export const MUSIC_LOAD_RETRY_MS = 2000
/** Tries after the first failed load; asking for the song again tries once more. */
export const MUSIC_LOAD_RETRIES = 3

/** Playback rate of the charge hum per level: one octave from level 1 to a full charge. */
export const CHARGE_HOLD_RATES = { 1: 1, 2: 1.26, 3: 1.587, 4: 2 } as const

/** `x`: where the sound is in the world (it pans); `rate`: its pitch. */
export type SfxOptions = { x?: number; rate?: number }

/** What the game asked for: a cue, its track, and the context time its first note waits for. */
type MusicRequest = { cue: MusicCueId; track: MusicAssetDefinition; hold?: boolean; /** A phase change that came while the song was loading. */ phase?: 1 | 2 }

/** Exported for tests (tests/music-service.test.ts); the game uses the `AudioService` singleton. */
export class PlaceholderAudioService {
  private context?: AudioContext
  private enabled = true
  private unlocked = false
  private requested?: MusicRequest
  /** Failed loads per track since its last good one. */
  private readonly failedLoads = new Map<string, number>()
  private current?: MusicRequest
  private musicScene?: Phaser.Scene
  private game?: Phaser.Game
  private readonly musicLoader = new MusicTrackLoader()
  private readonly output = () => (this.game?.sound as Partial<Phaser.Sound.WebAudioSoundManager> | undefined)?.destination
  private readonly player = new MusicPlayer(() => this.ensureContext(), this.output)
  private readonly chargeVoice = new LoopVoice(() => this.ensureContext(), this.output)
  private readonly sfxVoices = new SfxVoices()
  private musicVolumeScale = 1
  private sfxVolumeScale = 1
  private musicVolumeStep = VOLUME_STEPS
  private sfxVolumeStep = VOLUME_STEPS

  constructor() {
    this.player.onEnded = () => this.onOneShotEnded()
    this.applySettings(Settings.get())
    Settings.onChange((settings) => this.applySettings(settings))
  }

  /** Reads the device volume steps; live music follows immediately. */
  applySettings(settings: Pick<SettingsData, 'musicVolume' | 'sfxVolume'>): void {
    this.musicVolumeStep = settings.musicVolume
    this.sfxVolumeStep = settings.sfxVolume
    this.musicVolumeScale = settings.musicVolume / VOLUME_STEPS
    this.sfxVolumeScale = settings.sfxVolume / VOLUME_STEPS
    if (this.current) this.player.setVolume(this.current.track.volume * this.musicVolumeScale)
  }

  /**
   * Shares Phaser's AudioContext and sound manager: every sound plays through the game, so no scene has to
   * own the audio, and one audio render thread runs for the whole session.
   */
  attachGame(game: Phaser.Game): void {
    this.game = game
  }

  unlock(): void {
    const context = this.ensureContext()
    if (!context) {
      this.unlocked = true
    } else if (context.state !== 'running' && context.state !== 'closed') {
      // `suspended`, and iOS's `interrupted` after a call or an alarm.
      void context.resume().then(() => {
        this.unlocked = context.state === 'running'
        if (this.unlocked) {
          this.startRequestedMusic()
        }
      }).catch(() => {
        this.unlocked = false
      })
      return
    } else {
      this.unlocked = context.state === 'running'
    }

    if (this.unlocked) {
      this.startRequestedMusic()
    }
  }

  playSfx(key: string, options: SfxOptions = {}): void {
    if (!this.enabled || !key) {
      return
    }

    const normalized = resolveSfxKey(key, STRICT_SFX_KEYS)
    if (!normalized) {
      return
    }

    this.playLoadedSfx(normalized, { ...options, rate: (options.rate ?? 1) * sfxAliasRate(key) })
  }

  /**
   * The charge hum: one seamless loop that rises an octave over the four levels. `VfxSfxRouter` calls it every
   * frame with the held level (0 stops it); when those calls stop (pause, dialogue), it fades out by itself.
   */
  setChargeHold(level: 0 | 1 | 2 | 3 | 4): void {
    const audio = this.game?.cache.audio
    if (level === 0 || !this.enabled || !audio?.exists('charge_hold')) {
      if (this.chargeVoice.playing) this.chargeVoice.stop()
      return
    }
    const asset = SFX_ASSETS.charge_hold
    this.chargeVoice.hold(audio.get('charge_hold') as AudioBuffer, asset.loop ?? { start: 0, end: 0 }, asset.volume * this.sfxVolumeScale, CHARGE_HOLD_RATES[level])
  }

  stopAll(): void {
    this.stopMusic()
    this.chargeVoice.stop()
  }

  /**
   * Plays a cue's track. `context` picks the stage's or boss's own track (musicLibrary.resolveMusicTrack) and
   * may hold the first note back until `releaseMusic`. The previous track plays on until this one is decoded.
   */
  playMusic(scene: Phaser.Scene, cue: MusicCueId, context: MusicContext = {}): void {
    this.musicScene = scene
    this.game ??= scene.game
    const track = resolveMusicTrack(cue, context)
    this.requested = { cue, track, hold: context.hold }
    if (context.hold) {
      this.current = undefined
      this.player.stop()
    }
    // Decode now even while audio is locked, so the track is ready the moment the player unlocks it.
    this.ensureMusicLoaded(track)
    if (this.unlocked) this.startRequestedMusic()
  }

  /** Starts a held song. The caller times it on the scene's clock, which stops in the pause menu; a stop since then wins. */
  releaseMusic(): void {
    if (!this.requested?.hold) return
    this.requested.hold = false
    if (this.unlocked) this.startRequestedMusic()
  }

  stopMusic(): void {
    this.requested = undefined
    this.current = undefined
    this.player.stop()
  }

  /**
   * The boss phase change: on the song's next bar line it jumps to its phase-two half (or back for phase 1).
   * Returns the wait in seconds, or null when the playing song has no second phase or is already in it.
   */
  setMusicPhase(phase: 1 | 2): number | null {
    if (this.requested && this.player.key !== this.requested.track.key) {
      // The boss song is still loading: it starts, then changes at its first bar line.
      this.requested.phase = phase
      return null
    }
    return this.player.switchPhase(phase)
  }

  /** Dialogue and the pause menu hold the music down while they are open. */
  setMusicDuck(state: MusicDuckState, on: boolean): void {
    this.player.setDuck(state, on)
  }

  onSceneShutdown(scene: Phaser.Scene): void {
    if (this.musicScene === scene) {
      this.musicScene = undefined
      this.stopMusic()
      this.player.setDuck('dialogue', false)
      this.player.setDuck('pause', false)
    }
  }

  getDebugState(): {
    enabled: boolean
    unlocked: boolean
    musicCue: MusicCueId | null
    musicPlayingCue: MusicCueId | null
    musicPlayingKey: string | null
    musicPhase: 1 | 2
    musicDucks: MusicDuckState[]
    musicLoading: boolean
    residentMusicKeys: string[]
    musicVolume: number
    sfxVolume: number
  } {
    return {
      enabled: this.enabled,
      unlocked: this.unlocked,
      // The cue the game asked for; while its track decodes the previous one may still be playing.
      musicCue: this.requested?.cue ?? null,
      musicPlayingCue: this.current?.cue ?? null,
      musicPlayingKey: this.player.key,
      musicPhase: this.player.phase,
      musicDucks: this.player.duckStates,
      musicLoading: this.musicLoader.isLoading(),
      residentMusicKeys: this.residentMusicKeys(),
      musicVolume: this.musicVolumeStep,
      sfxVolume: this.sfxVolumeStep
    }
  }

  private residentMusicKeys(): string[] {
    const game = this.game
    if (!game) return []
    return getMusicAssetEntries()
      .map((entry) => entry.key)
      .filter((key) => game.cache.audio.exists(key))
  }

  private ensureMusicLoaded(track: MusicAssetDefinition): void {
    const game = this.game
    if (!game || game.cache.audio.exists(track.key)) return
    // Free tracks nothing will play before decoding another one.
    this.evictIdleMusic()
    void this.musicLoader.load(game, track).then((loaded) => {
      const wanted = this.requested?.track.key === track.key
      if (loaded) this.failedLoads.delete(track.key)
      if (loaded && wanted && this.unlocked) {
        this.startRequestedMusic()
        return
      }
      // The cue moved on while this track decoded (a boss dies mid-load): do not keep it resident.
      this.evictIdleMusic()
      // A load failed (13a: a build served mid-rebuild) and the cue is still wanted: try again after
      // MUSIC_LOAD_RETRY_MS, a few times, so the track can still start without the player needing to press a key.
      if (!loaded && wanted) this.scheduleMusicRetry(track)
    })
  }

  private scheduleMusicRetry(track: MusicAssetDefinition): void {
    const failures = (this.failedLoads.get(track.key) ?? 0) + 1
    this.failedLoads.set(track.key, failures)
    if (failures > MUSIC_LOAD_RETRIES) return
    this.musicScene?.time?.delayedCall(MUSIC_LOAD_RETRY_MS, () => {
      if (this.requested?.track.key === track.key) this.ensureMusicLoaded(track)
    })
  }

  private evictIdleMusic(): void {
    const game = this.game
    if (!game) return
    musicKeysToEvict(this.residentMusicKeys(), this.player.key, this.requested?.track.key).forEach((key) => this.musicLoader.evict(game, key))
  }

  /**
   * Plays through the game's sound manager, never a scene's: a scene without music of its own (the boss card,
   * Profiles from Title) used to have no sound owner and fell back to an oscillator blip (v1.1 audit, bug 1).
   */
  private playLoadedSfx(key: SfxAssetKey, options: SfxOptions): boolean {
    const game = this.game
    if (!game || !this.unlocked || !game.cache.audio.exists(key)) {
      return false
    }
    const asset = SFX_ASSETS[key]
    const seconds = (game.cache.audio.get(key) as AudioBuffer | undefined)?.duration ?? 0.3
    if (!this.sfxVoices.admit(key, (this.context?.currentTime ?? 0) * 1000, seconds)) return false
    const takes = asset.takes.filter((take) => game.cache.audio.exists(take))
    const take = takes[Math.floor(Math.random() * takes.length)]
    const camera = this.musicScene?.cameras?.main
    try {
      game.sound.play(take, {
        volume: SFX_ASSETS[take].volume * this.sfxVolumeScale,
        rate: asset.varies ? variedRate(Math.random(), options.rate) : options.rate ?? 1,
        pan: options.x !== undefined && camera ? panForX(options.x, camera.midPoint.x, camera.displayWidth) : 0
      })
      if (asset.ducksMusic) this.player.sting()
      return true
    } catch {
      return false
    }
  }

  private ensureContext(): AudioContext | undefined {
    const shared = (this.game?.sound as Partial<Phaser.Sound.WebAudioSoundManager> | undefined)?.context
    if (shared) {
      if (this.context !== shared) {
        this.context = shared
        this.unlocked = shared.state === 'running'
      }
      return shared
    }

    if (typeof window === 'undefined') return undefined
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextCtor) {
      return undefined
    }

    if (!this.context) {
      try {
        this.context = new AudioContextCtor()
        this.unlocked = this.context.state === 'running'
      } catch {
        this.context = undefined
      }
    }

    return this.context
  }

  private startRequestedMusic(): void {
    const request = this.requested
    const game = this.game
    if (!request || request.hold || !game || !this.musicScene || !this.enabled) return
    const { cue, track } = request
    if (this.player.key === track.key) {
      // The same song under a new cue plays on.
      this.current = request
      return
    }
    // The fanfare finishes before the result cards' bed starts (`onOneShotEnded` starts it).
    if (cue === 'results' && this.current?.track.loop.oneShot && this.player.playing) return
    if (!game.cache.audio.exists(track.key)) {
      // Not decoded yet: the previous track keeps playing and this cue starts when its load resolves.
      this.ensureMusicLoaded(track)
      return
    }
    const buffer = game.cache.audio.get(track.key) as AudioBuffer
    try {
      if (!this.player.play(track.key, buffer, track.loop, track.volume * this.musicVolumeScale)) return
    } catch (error) {
      console.error(`[audio] music '${track.key}' could not start`, error)
      return
    }
    this.current = request
    if (request.phase === 2) this.player.switchPhase(2)
    this.evictIdleMusic()
  }

  private onOneShotEnded(): void {
    const ended = this.current
    this.current = undefined
    // Played once: a later unlock() must not start it again.
    if (this.requested === ended) this.requested = undefined
    if (this.requested) this.startRequestedMusic()
    else this.evictIdleMusic()
  }
}

export const AudioService = new PlaceholderAudioService()
export default AudioService
