/** How long a smoke wait lasts. A limit in seconds means "this much of the game"; on a crowded machine the browser draws
 *  15 frames a second instead of 60 and the same seconds hold a quarter of the game. So a wait ends when its seconds are
 *  over and the game has also run nearly all the frames those seconds hold at 60 fps, or after 6 times the seconds. */
const FRAMES_PER_MS = 60 / 1000
const MIN_FRAME_SHARE = 0.9
const MAX_STRETCH = 6

export function waitBudgetSpent({ elapsedMs, frames, timeoutMs }) {
  if (elapsedMs < timeoutMs) return false
  if (frames === null || elapsedMs >= timeoutMs * MAX_STRETCH) return true
  return frames >= timeoutMs * FRAMES_PER_MS * MIN_FRAME_SHARE
}

/** Counts the frames the page's game has run since the start; null while no game answers. A reload keeps the count. */
export function createWaitBudget(page, timeoutMs) {
  const startedAt = Date.now()
  let last = null
  let frames = null
  return {
    async spent() {
      const elapsedMs = Date.now() - startedAt
      if (elapsedMs < timeoutMs) {
        if (last === null) await this.sample()
        return false
      }
      await this.sample()
      return waitBudgetSpent({ elapsedMs, frames, timeoutMs })
    },
    async sample() {
      const now = await page.evaluate(() => window.__phaserGame?.loop?.frame ?? null).catch(() => null)
      if (now === null) return
      frames = (frames ?? 0) + (last === null ? 0 : now >= last ? now - last : now)
      last = now
    },
    describe: () => `${timeoutMs}ms (waited ${Date.now() - startedAt}ms, ${frames ?? 'no'} game frames)`
  }
}
