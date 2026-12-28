/**
 * Retry memory. What this session has already shown on the stage being played (V11-09), so a retry gets to the playing: the same
 * stage entered again skips its cards, and a boss met before gets the short intro. Kept in memory only: a reload, a
 * different stage, a clear or a visit to the Title starts fresh. Pure.
 */
export class StageVisitLog {
  private stageId: string | null = null
  private readonly bossesMet = new Set<string>()

  /** Whether entering `stageId` now would be a retry of the stage last entered. */
  isRetry(stageId: string): boolean {
    return this.stageId === stageId
  }

  /** Records a stage entry; true when it is a retry. */
  enter(stageId: string): boolean {
    if (this.isRetry(stageId)) return true
    this.reset()
    this.stageId = stageId
    return false
  }

  /** Records a boss room opening; true when this boss's full intro already played on this stage. */
  meetBoss(bossId: string): boolean {
    if (this.bossesMet.has(bossId)) return true
    this.bossesMet.add(bossId)
    return false
  }

  reset(): void {
    this.stageId = null
    this.bossesMet.clear()
  }
}

export const stageVisits = new StageVisitLog()
