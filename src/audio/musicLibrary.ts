import type { BossId } from '../bosses/types'
import type { CampaignStageId } from '../content/campaign'
import { MUSIC_LOOPS, type MusicLoop } from './musicLoops'

export type MusicCueId =
  | 'title'
  | 'stage_select'
  | 'prologue'
  | 'stage'
  | 'boss'
  | 'final'
  | 'victory'
  | 'results'
  | 'game_over'
  | 'ending'
  | 'credits'

export type MusicAssetDefinition = {
  key: string
  path: string
  volume: number
  /** Loop points from the generated table; a boss song's second phase is a region of the same file. */
  loop: MusicLoop
}

/** Which stage or boss a cue plays for. Without one, a cue falls back to its shared track below. */
export type MusicContext = { stageId?: string | null; bossId?: string | null; /** Decode now, fall silent, and start on `releaseMusic()` (the boss song holds for the WARNING). */ hold?: boolean }

/**
 * Every music file is normalized to one loudness target (-16 LUFS, scripts/audio/audio-lib.mjs), so every
 * cue plays at one volume, except the two beds below that sit under reading.
 */
export const MUSIC_VOLUME = 0.4

/** Beds that play under reading: the prologue's lines and the result cards. */
const QUIET_MUSIC_VOLUME = 0.32

const GENERATED = 'assets/audio/music/generated'

function generatedTrack(name: keyof typeof MUSIC_LOOPS, volume = MUSIC_VOLUME): MusicAssetDefinition {
  return { key: `bgm_${name}`, path: `${GENERATED}/${name}.ogg`, volume, loop: MUSIC_LOOPS[name] }
}

const STAGE_IDS: readonly CampaignStageId[] = [
  'tutorial_sentinel',
  'pyro_maw',
  'tide_reaver',
  'volt_hopper',
  'basalt_titan',
  'ferro_blade',
  'mire_wraith',
  'gale_vixen',
  'glacier_ronin',
  'omega_fortress'
]

const BOSS_IDS: readonly BossId[] = [
  'sentinel_rook',
  'pyro_maw',
  'tide_reaver',
  'volt_hopper',
  'basalt_titan',
  'ferro_blade',
  'mire_wraith',
  'gale_vixen',
  'glacier_ronin',
  'omega_core'
]

/** One song per stage (scripts/audio/compose.mjs, docs/audio/score-v2.md). */
export const STAGE_MUSIC = Object.fromEntries(STAGE_IDS.map((id) => [id, generatedTrack(`stage_${id}`)])) as Record<CampaignStageId, MusicAssetDefinition>

/** One song per boss fight; both phases are in it. */
export const BOSS_MUSIC = Object.fromEntries(BOSS_IDS.map((id) => [id, generatedTrack(`boss_${id}`)])) as Record<BossId, MusicAssetDefinition>

/** Every cue's own track. A stage, final or boss cue without a known id plays its first (or last) one. */
export const MUSIC_ASSETS: Record<MusicCueId, MusicAssetDefinition> = {
  title: generatedTrack('title'),
  stage_select: generatedTrack('stage_select'),
  prologue: generatedTrack('prologue', QUIET_MUSIC_VOLUME),
  stage: STAGE_MUSIC.tutorial_sentinel,
  boss: BOSS_MUSIC.sentinel_rook,
  final: STAGE_MUSIC.omega_fortress,
  victory: generatedTrack('victory'),
  results: generatedTrack('results', QUIET_MUSIC_VOLUME),
  game_over: generatedTrack('game_over'),
  ending: generatedTrack('ending'),
  credits: generatedTrack('credits')
}

function hasOwn<T extends object>(record: T, key: string): key is Extract<keyof T, string> {
  return Object.prototype.hasOwnProperty.call(record, key)
}

/**
 * The track a cue plays: `stage` and `final` with a stage id play that stage's song, `boss` with a boss id plays
 * that boss's song; anything else plays the cue's own track.
 */
export function resolveMusicTrack(cue: MusicCueId, context: MusicContext = {}): MusicAssetDefinition {
  const { stageId, bossId } = context
  if ((cue === 'stage' || cue === 'final') && stageId && hasOwn(STAGE_MUSIC, stageId)) return STAGE_MUSIC[stageId]
  if (cue === 'boss' && bossId && hasOwn(BOSS_MUSIC, bossId)) return BOSS_MUSIC[bossId]
  return MUSIC_ASSETS[cue]
}

/** Every music file the game can decode, once per cache key. */
export function getMusicAssetEntries(): MusicAssetDefinition[] {
  const all = [...Object.values(MUSIC_ASSETS), ...Object.values(STAGE_MUSIC), ...Object.values(BOSS_MUSIC)]
  return Array.from(new Map(all.map((entry) => [entry.key, entry])).values())
}
