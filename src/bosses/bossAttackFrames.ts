const drawnAttacks = new Map<string, readonly string[]>([
  ['sentinel_rook', ['giga_hop', 'guard_shot', 'stomp_shock', 'rook_barrage']],
  ['ferro_blade', ['vector_slice', 'mag_disc', 'polar_snare', 'disc_storm']]
])

/** Progress is normalized within the current lifecycle stage. */
export function resolveBossAttackFrame(
  bossId: string,
  attackId: string,
  lifecycle: string,
  progress: number
): string | null {
  if (!drawnAttacks.get(bossId)?.includes(attackId)) return null

  const prefix = `${bossId}_attacks/${attackId}/`
  switch (lifecycle) {
    case 'windup':
      return prefix + (progress >= 0.6 ? '001' : '000')
    case 'active':
      return prefix + '002'
    case 'recovery':
    case 'landing':
      return prefix + '003'
    default:
      return null
  }
}
