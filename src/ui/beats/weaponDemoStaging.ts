/**
 * The weapon demo's staging (V11-16): which real frames the hero and the target use, and when each changes. Pure,
 * so it is unit-tested without a scene; `StageClearCards` reads it. Times line up with `weaponDemo.ts`'s beats and the
 * 480 ms flight the card gives each shot.
 */
import { WEAPON_DEMO_BEAT_MS } from './weaponDemo'

export const PLAYER_ATLAS_KEY = 'atlas_player_main'
export const DEMO_SHOT_FLIGHT_MS = 480
/** When each shot lands on the target, ms from the demo's start. */
export const DEMO_HIT_MS = {
  plain: WEAPON_DEMO_BEAT_MS.plain + DEMO_SHOT_FLIGHT_MS,
  charged: WEAPON_DEMO_BEAT_MS.charged + DEMO_SHOT_FLIGHT_MS
} as const
/** The hero holds the shoot frame this long after a shot leaves. */
export const DEMO_MUZZLE_MS = 260
export const DEMO_HURT_MS = 300
export const DEMO_DEATH_FRAME_MS = 120

export type HeroDemoFrames = { idle: string; shoot: string }
export type TargetDemoFrames = { atlas: string; idle: string; hurt: string; death: string[] }

/** The hero's idle and shoot frames, or null when the atlas does not have them. */
export function heroDemoFrames(names: readonly string[]): HeroDemoFrames | null {
  const idle = 'player_main/idle/000'
  const shoot = 'player_main/shoot_ground/000'
  return names.includes(idle) && names.includes(shoot) ? { idle, shoot } : null
}

/** An enemy atlas's idle, hurt and death frames, or null when one is missing. */
export function targetDemoFrames(typeKey: string, names: readonly string[]): TargetDemoFrames | null {
  const idle = `${typeKey}/idle/000`
  const hurt = `${typeKey}/hurt/000`
  const death = names.filter((name) => name.startsWith(`${typeKey}/death/`)).sort()
  return names.includes(idle) && names.includes(hurt) && death.length > 0 ? { atlas: `atlas_${typeKey}`, idle, hurt, death } : null
}

/** The first of the stage's own enemies that has the frames, so the target is one the district really fields. */
export function pickDemoTarget(
  markers: readonly { typeKey: string }[],
  framesOf: (typeKey: string) => readonly string[] | null
): TargetDemoFrames | null {
  for (const typeKey of new Set(markers.map((marker) => marker.typeKey))) {
    const names = framesOf(typeKey)
    const frames = names ? targetDemoFrames(typeKey, names) : null
    if (frames) return frames
  }
  return null
}

export function heroPoseAt(elapsedMs: number): 'idle' | 'shoot' {
  const { plain, charge, charged } = WEAPON_DEMO_BEAT_MS
  if (elapsedMs >= charge && elapsedMs < charged) return 'shoot'
  if (elapsedMs >= plain && elapsedMs < plain + DEMO_MUZZLE_MS) return 'shoot'
  if (elapsedMs >= charged && elapsedMs < charged + DEMO_MUZZLE_MS) return 'shoot'
  return 'idle'
}

export type TargetPose = { frame: 'idle' | 'hurt' | number; shakeX: number; alpha: number }

/** Idle until the plain shot lands, hurt and shaking for a beat, idle again; the charged hit takes it down through its death frames. */
export function targetPoseAt(elapsedMs: number, deathFrames: number): TargetPose {
  const sinceCharged = elapsedMs - DEMO_HIT_MS.charged
  if (sinceCharged >= 0) {
    const frame = Math.min(deathFrames - 1, Math.floor(sinceCharged / DEMO_DEATH_FRAME_MS))
    const fade = Math.min(1, Math.max(0, (sinceCharged - deathFrames * DEMO_DEATH_FRAME_MS) / 400))
    return { frame, shakeX: 0, alpha: 1 - 0.65 * fade }
  }
  const sincePlain = elapsedMs - DEMO_HIT_MS.plain
  if (sincePlain >= 0 && sincePlain < DEMO_HURT_MS) return { frame: 'hurt', shakeX: sincePlain % 80 < 40 ? 2 : -2, alpha: 1 }
  return { frame: 'idle', shakeX: 0, alpha: 1 }
}
