/** Automation config: reads the ?automation=1 query and story and boss-intro flags into the AUTOMATION object scenes consult. */
export type AutomationConfig = {
  enabled: boolean
  /** Story surfaces (prologue, stage card, briefing, radio, milestones, ending pages) play. `?storyIntro=off` disables them for automation. */
  storyIntro: boolean
  /** The pre-stage boss card (part 13g) is skipped under automation by default; `?bossIntro=on` asks a smoke to see it. */
  bossIntro: boolean
  /** Weather, vignette and scene fades (V11-11): on in play, off under automation unless `?fx=on` asks. They never carry game state. */
  cosmetics: boolean
}

function readBool(raw: string | boolean | undefined, fallback: boolean): boolean {
  if (typeof raw === 'boolean') {
    return raw
  }
  if (typeof raw !== 'string' || raw.length === 0) {
    return fallback
  }

  const value = raw.trim().toLowerCase()
  if (value === '1' || value === 'true' || value === 'yes' || value === 'on') {
    return true
  }
  if (value === '0' || value === 'false' || value === 'no' || value === 'off') {
    return false
  }
  return fallback
}

function readQueryFlag(search: string | undefined): boolean {
  if (!search) {
    return false
  }
  const params = new URLSearchParams(search)
  return params.get('automation') === '1'
}

function readStoryIntro(search: string | undefined): boolean {
  if (!search) return true
  return readBool(new URLSearchParams(search).get('storyIntro') ?? undefined, true)
}

/** Unlike `storyIntro`, this defaults off: a smoke opts in with `?bossIntro=on` instead of opting out. */
function readBossIntro(search: string | undefined): boolean {
  if (!search) return false
  return readBool(new URLSearchParams(search).get('bossIntro') ?? undefined, false)
}

export function resolveAutomationConfig(
  env: Record<string, string | boolean | undefined> = (import.meta.env ?? {}) as Record<
    string,
    string | boolean | undefined
  >,
  search = typeof window !== 'undefined' ? window.location.search : ''
): AutomationConfig {
  const enabled = readQueryFlag(search) || readBool(env.VITE_AUTOMATION, false) || readBool(env.VITE_SMOKE, false)
  return {
    enabled,
    storyIntro: readStoryIntro(search),
    bossIntro: readBossIntro(search),
    cosmetics: readBool(new URLSearchParams(search ?? '').get('fx') ?? undefined, !enabled)
  }
}

export const AUTOMATION = resolveAutomationConfig()
