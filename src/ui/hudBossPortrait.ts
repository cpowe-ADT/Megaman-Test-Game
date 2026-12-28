import { portraitForSpeaker } from './dialoguePortraits'

/** Part 12i (EVAL-P8-003): which portrait heads the boss rail. Pure. */

/** The HUD's boss label ('PYRO MAW', 'Sentinel ROOK') names the speaker id; returns its portrait frame, or null. */
export function bossPortraitFrameForLabel(label: string | null | undefined): string | null {
  const id = String(label ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return id ? portraitForSpeaker(id) : null
}
