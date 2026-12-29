/** The second boss atlas (V12-08): four drawn poses per attack, named `<boss>_attacks/<attack>/000-003`. */
const drawnAttacks = new Map<string, readonly string[]>([
  ['sentinel_rook', ['giga_hop', 'guard_shot', 'stomp_shock', 'rook_barrage']],
  ['ferro_blade', ['vector_slice', 'mag_disc', 'polar_snare', 'disc_storm']],
  ['pyro_maw', ['serpent_stream', 'ignition_dash', 'blaze_lob', 'magma_geyser', 'signature']],
  ['tide_reaver', ['jet_levitate', 'lance_volley', 'riptide_crash', 'maelstrom']],
  ['volt_hopper', ['capacitor_charge', 'rail_shot', 'impulse_dash', 'storm_grid']],
  ['basalt_titan', ['fault_punch', 'basalt_barrage', 'crustquake', 'tectonic_rift', 'signature']],
  ['mire_wraith', ['toxic_slide', 'glob_lob', 'toxic_bloom', 'miasma_flood', 'signature']],
  ['gale_vixen', ['turbine_slice', 'aero_volley', 'cyclone_lift', 'tempest']],
  ['glacier_ronin', ['glacier_slide', 'frost_draw', 'shard_rain', 'absolute_zero']],
  ['omega_core', ['directive_volley', 'lockdown_pulse', 'core_ram', 'override_cascade', 'final_directive', 'signature']]
])

export function bossAttackAtlasKey(bossId: string): string {
  return `atlas_${bossId}_attacks`
}

/** The row a signature is drawn on: its own gesture where the sheet has one, else the attack's row. */
export function signatureRow(bossId: string, attackId: string): string {
  return drawnAttacks.get(bossId)?.includes('signature') ? 'signature' : attackId
}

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
