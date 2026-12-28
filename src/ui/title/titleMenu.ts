/** Title rows. One list (V11-08): which rows show, where the cursor opens, and the question before a run is dropped. Pure. */
export type TitleRowId = 'continue' | 'new_game' | 'options' | 'controls' | 'keep_run' | 'abandon_run'
export type TitleRow = Readonly<{ id: TitleRowId; label: string; detail?: string }>
export type TitleMode = 'menu' | 'abandon'

export type TitleMenuInput = Readonly<{
  /** The active pilot has started a campaign (an Options visit alone writes a save, so a save key is not enough). */
  started: boolean
  wardensCleared: number
  wardenTerm: string
  playTimeMs: number
}>

export const ABANDON_QUESTION = 'LEAVE THE SAVED MISSION?'

export function titlePlayTime(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  return `${Math.floor(minutes / 60)}H ${String(minutes % 60).padStart(2, '0')}M`
}

export function titleRows(mode: TitleMode, input: TitleMenuInput): TitleRow[] {
  if (mode === 'abandon') return [{ id: 'keep_run', label: 'KEEP IT' }, { id: 'abandon_run', label: 'LEAVE IT' }]
  const rows: TitleRow[] = [
    { id: 'new_game', label: 'NEW GAME' },
    { id: 'options', label: 'OPTIONS' },
    { id: 'controls', label: 'CONTROLS' }
  ]
  if (!input.started) return rows
  const detail = `${input.wardenTerm} ${input.wardensCleared}/8  ${titlePlayTime(input.playTimeMs)}`.toUpperCase()
  return [{ id: 'continue', label: 'CONTINUE', detail }, ...rows]
}

/** Cancel on the Title only ever asks (and only when a mission is saved) or takes the question back. */
export function titleCancel(mode: TitleMode, hasActiveRun: boolean): TitleMode {
  return mode === 'menu' && hasActiveRun ? 'abandon' : 'menu'
}
