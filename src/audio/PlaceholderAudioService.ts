import type Phaser from 'phaser'
import { Settings, VOLUME_STEPS, type SettingsData } from '../systems/Settings'
import { getMusicAssetEntries, resolveMusicTrack, type MusicAssetDefinition, type MusicContext, type MusicCueId, type ResolvedMusicTrack } from './musicLibrary'
import { LoopVoice } from './LoopVoice'
import { MusicTrackLoader } from './MusicTrackLoader'
import { musicKeysToEvict } from './musicResidency'
import { SFX_ASSETS, resolveSfxKey, type SfxAssetKey } from './sfxLibrary'

/** Development builds (and smoke, which runs the dev server) throw on an SFX key with no sound. */
const STRICT_SFX_KEYS = Boolean(import.meta.env?.DEV)
/** Boss phase changes crossfade between the boss track and its phase-two track over this long. */
export const MUSIC_PHASE_CROSSFADE_MS = 600
/** A failed stage-music fetch/decode (13a: a build served mid-rebuild) retries once after this long,
 * instead of waiting for the next keypress to unlock() and try again. */
export const MUSIC_LOAD_RETRY_MS = 2000

type MusicSound = Phaser.Sound.BaseSound & { setVolume?: (value: number) => unknown; seek?: number }

/** Playback rate of the charge hum per level: one octave from level 1 to a full charge. */
export const CHARGE_HOLD_RATES = { 1: 1, 2: 1.26, 3: 1.587, 4: 2 } as const

/** Exported for tests (tests/music-service.test.ts); the game uses the `AudioService` singleton. */
export class PlaceholderAudioService {
  private context?: AudioContext
  private enabled = true
  private unlocked = false
  private currentMusic?: Phaser.Sound.BaseSound
  private currentMusicCue?: MusicCueId
  private requestedMusicCue?: MusicCueId
  private currentTrack?: ResolvedMusicTrack
  private requestedTrack?: ResolvedMusicTrack
  private fadingMusic?: Phaser.Sound.BaseSound
  private musicPhase: 1 | 2 = 1
  private musicScene?: Phaser.Scene
  private musicGame?: Phaser.Game
  private game?: Phaser.Game
  private readonly musicLoader = new MusicTrackLoader()
  private readonly chargeVoice = new LoopVoice(
    () => this.ensureContext(),
    () => (this.game?.sound as Partial<Phaser.Sound.WebAudioSoundManager> | undefined)?.destination
  )
  private musicVolumeScale = 1
  private sfxVolumeScale = 1
  private musicVolumeStep = VOLUME_STEPS
  private sfxVolumeStep = VOLUME_STEPS
  private currentMusicBaseVolume = 1

  constructor() {
    this.applySettings(Settings.get())
    Settings.onChange((settings) => this.applySettings(settings))
  }

  /** Reads the device volume steps; live music follows immediately. */
  applySettings(settings: Pick<SettingsData, 'musicVolume' | 'sfxVolume'>): void {
    this.musicVolumeStep = settings.musicVolume
    this.sfxVolumeStep = settings.sfxVolume
    this.musicVolumeScale = settings.musicVolume / VOLUME_STEPS
    this.sfxVolumeScale = settings.sfxVolume / VOLUME_STEPS
    const music = this.currentMusic as (Phaser.Sound.BaseSound & { setVolume?: (value: number) => unknown }) | undefined
    music?.setVolume?.(this.currentMusicBaseVolume * this.musicVolumeScale)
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
    } else if (context.state === 'suspended') {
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

    if (this.musicScene) {
      try {
        const phaserContext = (this.musicScene.sound as Phaser.Sound.WebAudioSoundManager | undefined)?.context
        if (phaserContext?.state === 'suspended') {
          void phaserContext.resume().catch(() => {
            // Ignore browser audio resume failures and fall back to requested state tracking.
          })
        }
      } catch {
        // Ignore Phaser audio backend resume failures.
      }
    }

    if (this.unlocked) {
      this.startRequestedMusic()
    }
  }

  playSfx(key: string): void {
    if (!this.enabled || !key) {
      return
    }

    const normalized = resolveSfxKey(key, STRICT_SFX_KEYS)
    if (!normalized) {
      return
    }

    this.playLoadedSfx(normalized)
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
   * Plays a cue's track. `context` picks the stage's or boss's own track (musicLibrary.resolveMusicTrack);
   * without it the cue plays its shared track.
   */
  playMusic(scene: Phaser.Scene, cue: MusicCueId, context?: MusicContext): void {
    this.musicScene = scene
    this.musicGame = scene.game
    this.requestedMusicCue = cue
    this.requestedTrack = resolveMusicTrack(cue, context)
    // Decode now even while audio is locked, so the track is ready the moment the player unlocks it.
    this.ensureMusicLoaded(this.requestedTrack)
    if (!this.unlocked) {
      return
    }
    this.startRequestedMusic()
  }

  stopMusic(): void {
    this.requestedMusicCue = undefined
    this.currentMusicCue = undefined
    this.requestedTrack = undefined
    this.currentTrack = undefined
    this.musicPhase = 1
    this.releaseSound(this.fadingMusic)
    this.fadingMusic = undefined
    if (!this.currentMusic) {
      return
    }
    this.releaseSound(this.currentMusic)
    this.currentMusic = undefined
  }

  /**
   * The boss phase change: crossfades (MUSIC_PHASE_CROSSFADE_MS) from the boss track to its phase-two track
   * at the same point in the song, or back for phase 1. No-op when the playing track has no phase-two track.
   */
  setMusicPhase(phase: 1 | 2): void {
    const track = this.currentTrack
    const scene = this.musicScene
    const current = this.currentMusic as MusicSound | undefined
    if (!track?.phaseTwo || !scene || !current || this.musicPhase === phase) {
      return
    }
    const target: MusicAssetDefinition = phase === 2 ? track.phaseTwo : track
    if (!scene.cache.audio.exists(target.key)) {
      return
    }
    const duration = Number(current.duration) || 0
    const seek = duration > 0 ? (Number(current.seek) || 0) % duration : 0
    let next: MusicSound
    try {
      next = scene.sound.add(target.key, { loop: true, volume: 0 }) as MusicSound
      next.play({ seek, loop: true, volume: 0 })
    } catch {
      return
    }
    this.musicPhase = phase
    this.releaseSound(this.fadingMusic)
    this.fadingMusic = current
    this.currentMusic = next
    const fromVolume = this.currentMusicBaseVolume * this.musicVolumeScale
    this.currentMusicBaseVolume = target.volume
    const finish = () => {
      if (this.fadingMusic === current) {
        this.fadingMusic = undefined
      }
      this.releaseSound(current)
      next.setVolume?.(this.currentMusicBaseVolume * this.musicVolumeScale)
    }
    const tweens = (scene as Partial<Phaser.Scene>).tweens
    if (!tweens) {
      finish()
      return
    }
    tweens.addCounter({
      from: 0,
      to: 1,
      duration: MUSIC_PHASE_CROSSFADE_MS,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0
        current.setVolume?.(fromVolume * (1 - t))
        next.setVolume?.(this.currentMusicBaseVolume * this.musicVolumeScale * t)
      },
      onComplete: finish
    })
  }

  private releaseSound(sound: Phaser.Sound.BaseSound | undefined): void {
    if (!sound) {
      return
    }
    try {
      sound.stop()
      sound.destroy()
    } catch {
      // Ignore Phaser sound teardown failures during scene transitions.
    }
  }

  onSceneShutdown(scene: Phaser.Scene): void {
    if (this.musicScene === scene) {
      this.musicScene = undefined
      this.stopMusic()
    }
  }

  getDebugState(): {
    enabled: boolean
    unlocked: boolean
    musicCue: MusicCueId | null
    musicPlayingCue: MusicCueId | null
    musicLoading: boolean
    residentMusicKeys: string[]
    musicVolume: number
    sfxVolume: number
  } {
    return {
      enabled: this.enabled,
      unlocked: this.unlocked,
      // The cue the game asked for; while its track decodes the previous one may still be playing.
      musicCue: this.requestedMusicCue ?? this.currentMusicCue ?? null,
      musicPlayingCue: this.currentMusicCue ?? null,
      musicLoading: this.musicLoader.isLoading(),
      residentMusicKeys: this.residentMusicKeys(),
      musicVolume: this.musicVolumeStep,
      sfxVolume: this.sfxVolumeStep
    }
  }

  private residentMusicKeys(): string[] {
    const game = this.musicGame
    if (!game) {
      return []
    }
    return getMusicAssetEntries()
      .map((entry) => entry.key)
      .filter((key) => game.cache.audio.exists(key))
  }

  private ensureMusicLoaded(track: ResolvedMusicTrack): void {
    const game = this.musicGame
    const missing = trackAssets(track).filter((asset) => !game?.cache.audio.exists(asset.key))
    if (!game || missing.length === 0) {
      return
    }
    // Free tracks nothing will play before decoding another one.
    this.evictIdleMusic()
    void Promise.all(missing.map((asset) => this.musicLoader.load(game, asset))).then((loaded) => {
      if (loaded.every(Boolean) && this.unlocked && this.requestedTrack?.key === track.key) {
        this.startRequestedMusic()
      } else {
        // The cue moved on while this track decoded (a boss dies mid-load): do not keep it resident.
        this.evictIdleMusic()
        // A load failed (13a: a build served mid-rebuild) and the cue is still wanted: one retry after
        // MUSIC_LOAD_RETRY_MS, so the track can still start without the player needing to press a key.
        if (!loaded.every(Boolean) && this.requestedTrack?.key === track.key) {
          this.scheduleMusicRetry(track)
        }
      }
    })
  }

  private scheduleMusicRetry(track: ResolvedMusicTrack): void {
    const scene = this.musicScene
    if (!scene?.time) {
      return
    }
    scene.time.delayedCall(MUSIC_LOAD_RETRY_MS, () => {
      if (this.requestedTrack?.key === track.key) {
        this.ensureMusicLoaded(track)
      }
    })
  }

  private evictIdleMusic(): void {
    const game = this.musicGame
    if (!game) {
      return
    }
    const playingKey = this.currentMusic?.key ?? null
    const requestedKey = this.requestedTrack?.key ?? null
    const alsoKeep = [this.fadingMusic?.key, this.currentTrack?.key, this.currentTrack?.phaseTwo?.key, this.requestedTrack?.phaseTwo?.key]
    musicKeysToEvict(this.residentMusicKeys(), playingKey, requestedKey, alsoKeep).forEach((key) => this.musicLoader.evict(game, key))
  }

  /**
   * Plays through the game's sound manager, never a scene's: a scene without music of its own (the boss card,
   * Profiles from Title) used to have no sound owner and fell back to an oscillator blip (v1.1 audit, bug 1).
   */
  private playLoadedSfx(key: SfxAssetKey): boolean {
    const game = this.game ?? this.musicGame
    if (!game || !this.unlocked || !game.cache.audio.exists(key)) {
      return false
    }
    const asset = SFX_ASSETS[key]
    try {
      game.sound.play(asset.key, { volume: asset.volume * this.sfxVolumeScale })
      return true
    } catch {
      return false
    }
  }

  private ensureContext(): AudioContext | undefined {
    if (typeof window === 'undefined') {
      return undefined
    }

    const shared = ((this.game ?? this.musicGame)?.sound as Partial<Phaser.Sound.WebAudioSoundManager> | undefined)?.context
    if (shared) {
      if (this.context !== shared) {
        this.context = shared
        this.unlocked = shared.state === 'running'
      }
      return shared
    }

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
    const cue = this.requestedMusicCue
    const asset = this.requestedTrack
    const scene = this.musicScene
    if (!cue || !asset || !scene || !this.enabled) {
      return
    }
    if (trackAssets(asset).some((entry) => !scene.cache.audio.exists(entry.key))) {
      // Not decoded yet: the previous track keeps playing and this cue starts when its load resolves.
      this.musicGame = scene.game
      this.ensureMusicLoaded(asset)
      return
    }

    if (this.currentMusicCue === cue && this.currentTrack?.key === asset.key && this.currentMusic?.isPlaying) {
      return
    }

    this.stopMusic()
    this.requestedMusicCue = cue
    this.requestedTrack = asset
    this.currentMusicCue = cue
    this.currentTrack = asset

    try {
      this.currentMusicBaseVolume = asset.volume
      const sound = scene.sound.add(asset.key, {
        loop: true,
        volume: asset.volume * this.musicVolumeScale
      })
      this.currentMusic = sound
      sound.play()
    } catch {
      this.currentMusic = undefined
    }
    this.evictIdleMusic()
  }
}

export const AudioService = new PlaceholderAudioService()
export default AudioService

/** The files a track needs decoded before it starts: the track, and a boss track's phase-two partner. */
function trackAssets(track: ResolvedMusicTrack): MusicAssetDefinition[] {
  return track.phaseTwo ? [track, track.phaseTwo] : [track]
}
