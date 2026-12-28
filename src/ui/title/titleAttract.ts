import { getCampaignStage } from '../../content/campaign'

/**
 * The Title's attract cycle (part 12i, EVAL-P8-003; V11-08). The drawn key art opens it and holds while someone is
 * likely to be choosing; left alone, three districts pass behind the menu and the key art returns. Pure: the Title's
 * backdrop asks it what to draw, which district to load one beat ahead, and which layers to drop once a beat is over.
 */
export const TITLE_KEYART = Object.freeze({ id: 'title_keyart', key: 'title_keyart', path: 'assets/ui/title/title_keyart.png' })
/** The key art, then Heat Works, the Water District and the Public Archives. */
export const ATTRACT_BEAT_IDS: readonly string[] = [TITLE_KEYART.id, 'pyro_maw', 'tide_reaver', 'glacier_ronin']
export const ATTRACT_KEYART_MS = 12_000
export const ATTRACT_DISTRICT_MS = 5_000
export const ATTRACT_CYCLE_MS = ATTRACT_KEYART_MS + ATTRACT_DISTRICT_MS * (ATTRACT_BEAT_IDS.length - 1)
export const ATTRACT_FADE_MS = 900
/** A district's layers load this long before its beat, so the cross-fade never waits on the network. */
export const ATTRACT_LOAD_AHEAD_MS = 2_000

export type AttractFrame = {
  /** The beat on screen; 0 is the key art. */
  beat: number
  stageId: string
  /** The beat it fades in over; equal to `beat` when nothing is fading. */
  previous: number
  /** 0..1: the beat's opacity over the previous one. */
  fade: number
  /** Beats whose art must be loaded now: the key art, the beat, the one fading out, the next one when it is close. */
  resident: string[]
}

export function attractFrame(elapsedMs: number): AttractFrame {
  const count = ATTRACT_BEAT_IDS.length
  const clamped = Math.max(0, elapsedMs)
  const t = clamped % ATTRACT_CYCLE_MS
  const beat = t < ATTRACT_KEYART_MS ? 0 : Math.min(count - 1, 1 + Math.floor((t - ATTRACT_KEYART_MS) / ATTRACT_DISTRICT_MS))
  const within = beat === 0 ? t : t - ATTRACT_KEYART_MS - (beat - 1) * ATTRACT_DISTRICT_MS
  const length = beat === 0 ? ATTRACT_KEYART_MS : ATTRACT_DISTRICT_MS
  // The very first beat has nothing to fade in over.
  const fading = clamped >= ATTRACT_KEYART_MS && within < ATTRACT_FADE_MS
  const previous = fading ? (beat + count - 1) % count : beat
  const resident = new Set<string>([ATTRACT_BEAT_IDS[0], ATTRACT_BEAT_IDS[beat], ATTRACT_BEAT_IDS[previous]])
  if (within >= length - ATTRACT_LOAD_AHEAD_MS) resident.add(ATTRACT_BEAT_IDS[(beat + 1) % count])
  return { beat, stageId: ATTRACT_BEAT_IDS[beat], previous, fade: fading ? within / ATTRACT_FADE_MS : 1, resident: [...resident] }
}

/** A beat's texture keys: the key art's own, or a district's parallax (`src/content/stageBackgroundCatalog.ts`). */
export function attractLayerKeys(beatId: string): string[] {
  if (beatId === TITLE_KEYART.id) return [TITLE_KEYART.key]
  return (getCampaignStage(beatId).arena.background?.layers ?? []).map((layer) => layer.key)
}

/** Loaded attract art no resident beat draws: the Title drops it once its beat has faded out. */
export function attractKeysToEvict(loadedKeys: readonly string[], elapsedMs: number): string[] {
  const keep = new Set(attractFrame(elapsedMs).resident.flatMap(attractLayerKeys))
  const attract = new Set(ATTRACT_BEAT_IDS.flatMap(attractLayerKeys))
  return loadedKeys.filter((key) => attract.has(key) && !keep.has(key))
}

/** How much of the rooftop hero shows: only over the districts, since the key art has its own. */
export function rooftopAlpha(frame: AttractFrame): number {
  if (frame.beat === 0) return frame.previous === 0 ? 0 : 1 - frame.fade
  return frame.previous === 0 ? frame.fade : 1
}

/** The cursor: on 650 ms, dim 350 ms (1 Hz). Under Reduced Flashing it is a slow 2 s swell between 55% and full. */
export function cursorAlpha(elapsedMs: number, reducedFlashing: boolean): number {
  const t = Math.max(0, elapsedMs)
  if (reducedFlashing) return 0.775 + 0.225 * Math.cos((t / 2000) * Math.PI * 2)
  return t % 1000 < 650 ? 1 : 0.35
}
