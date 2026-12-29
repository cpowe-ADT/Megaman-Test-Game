import type { AttackPattern } from '../bosses/types'
import type { BossAttackDefinition } from './framework/types'
import { resolveHazardSpawn, type BossHazardId } from './hazards/hazardSpawners'
import { LANCE_VOLLEY, lanceVolleyCount, serpentStreamSweep } from './pilotAttacks'

export type BossSpawn =
  | { kind: 'shot'; id: string; angle: number; atMs: number }
  | { kind: 'hazard'; id: BossHazardId; angle?: number }
  | { kind: 'bolt'; x: number }

export function buildBossSpreadAngles(count: number, spread: number): number[] {
  const clampedCount = Math.max(1, Math.min(7, Math.round(count)))
  if (clampedCount === 1) return [0]
  return Array.from({ length: clampedCount }, (_, index) => -spread / 2 + (index / (clampedCount - 1)) * spread)
}

const sampleAttackSpawns: Record<string, string[]> = {
  shock_punch: ['melee_punch'],
  spark_shot: ['arc_shards'],
  ground_slam: ['ground_slam_hazard']
}

/** Lock trajectories and shot offsets once, at wind-up. Angles are absolute, in world space. */
export function planBossSpawns(
  attack: Pick<AttackPattern, 'state' | 'spawns'> & Partial<Pick<AttackPattern, 'executeMs'>>,
  data: Partial<BossAttackDefinition> | undefined,
  direction: 1 | -1,
  phaseIndex: number,
  heroX: number | undefined
): BossSpawn[] {
  const ids = sampleAttackSpawns[data?.id ?? ''] ??
    (attack.spawns?.length ? attack.spawns : attack.state === 'shoot' ? ['slow_bullet'] : [])
  const base = direction === -1 ? Math.PI : 0
  const plan: BossSpawn[] = []
  for (const id of ids) {
    const hazard = resolveHazardSpawn(id)
    if (hazard) {
      // Only the disc travels out horizontally from the muzzle.
      plan.push({ kind: 'hazard', id: hazard, angle: hazard === 'mag_disc' ? base : undefined })
    } else if (id === 'vertical_bolt') {
      if (heroX != null) plan.push({ kind: 'bolt', x: heroX })
    } else if (id === 'flame_cone') {
      const sweep = serpentStreamSweep(data?.activeTime ?? attack.executeMs ?? 900, data?.shotTiming?.streamIntervalMs)
      for (const { atMs, angle } of sweep) plan.push({ kind: 'shot', id, angle: base + angle * direction, atMs })
    } else if (id === 'water_lance') {
      const interval = data?.shotTiming?.volleyIntervalMs ?? LANCE_VOLLEY.intervalMs
      for (let index = 0; index < lanceVolleyCount(phaseIndex); index += 1) {
        plan.push({ kind: 'shot', id, angle: base, atMs: index * interval })
      }
    } else {
      const offsets = ['arc_shards', 'freeze_cone', 'dart_spread', 'boulder_radial'].includes(id)
        ? buildBossSpreadAngles(data?.params?.count ?? 3, data?.params?.spread ?? 0.32)
        : [0]
      for (const offset of offsets) plan.push({ kind: 'shot', id, angle: base + offset, atMs: 0 })
    }
  }
  return plan
}
