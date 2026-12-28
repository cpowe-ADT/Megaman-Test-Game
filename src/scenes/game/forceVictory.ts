/** Debug clear. What `bossDebug.forceVictory` needs from the game scene. */
export type ForcedVictoryHost = {
  bossBeats?: { forcedClear: boolean; presentation: { finishDeathNow(): void } }
  onBossDefeated(): void
  dialogueOverlay?: { skip(): void }
}

/** Ends the boss at once. Marked as forced before the defeat runs, because the defeat is what records the clear. */
export function forceVictory(host: ForcedVictoryHost): void {
  if (host.bossBeats) host.bossBeats.forcedClear = true
  host.onBossDefeated()
  host.bossBeats?.presentation.finishDeathNow()
  host.dialogueOverlay?.skip()
}
