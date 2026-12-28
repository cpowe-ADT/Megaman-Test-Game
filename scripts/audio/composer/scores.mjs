// The score data of every track (V11-13): keys, tempos, chords and hand-written hooks. All original work for
// this game; docs/audio/score-v2.md explains the rules. `A2nd` is the changed last bar of the hook's second
// pass, with its chord `turn`, so a section never ends the way it began. Grooves are in grooves.mjs.

/** The leitmotif (1 5 8 7 5): the title states it, the ending turns it major, the fortress inverts it. */
const TITLE_A = '1.3 5.3 8.6 7.2 5.2 | 6.3 8.3 10.6 9.2 8.2 | 10.3 9.3 7.6 5.2 7.2 | 9.8 11.4 9.4'
const TITLE_B = '11.6 10.2 8.8 | 9.6 8.2 7.8 | 10.6 9.2 7.8 | 9.8 #7.6 r.2'

export const STAGE_SCORES = {
  tutorial_sentinel: {
    tonic: 62, scale: 'mixolydian', bpm: 140, form: 40, mood: 'drill hangar, bright rock that leaps up a fourth',
    A: '5.3 8.3 5.2 3.2 4.2 5.4 | 4.3 7.3 4.2 2.4 r.2 1.2 | 4.3 6.3 4.2 8.4 9.2 8.2 | 9.6 #7.2 5.6 r.2', chordsA: ['1', '7', '4', '5+'],
    A2nd: '9.4 10.4 9.4 #7.2 r.2', turn: '5+',
    B: '11.6 10.2 8.8 | 10.6 8.2 5.8 | 9.6 11.2 9.4 7.4 | 9.12 r.4', chordsB: ['4', '1', '7', '5+']
  },
  pyro_maw: {
    tonic: 64, scale: 'phrygian', bpm: 154, form: 40, mood: 'smelter, metal gallop on the flat second',
    A: '1.2 1.1 1.1 3.4 5.4 4.2 3.2 | 2.2 2.1 2.1 4.4 6.6 5.2 | 8.3 7.3 5.2 5.4 3.2 4.2 | 4.3 2.3 4.2 2.6 r.2', chordsA: ['1', '2', '1', '7'],
    A2nd: '6.4 5.2 4.2 2.6 r.2', turn: '2',
    B: '8.6 10.2 8.4 6.4 | 9.6 11.2 9.4 7.4 | 10.4 9.2 8.2 5.8 | 6.6 4.2 2.8', chordsB: ['6', '7', '1', '2']
  },
  tide_reaver: {
    tonic: 60, scale: 'dorian', bpm: 124, form: 40, mood: 'reservoir, half-time with long falling sighs',
    A: '10.6 9.2 8.6 5.2 | 6.6 8.2 11.4 10.2 9.2 | 9.6 8.2 7.6 9.2 | 8.4 5.2 8.2 10.8', chordsA: ['1', '4', '7', '1'],
    A2nd: '9.4 11.4 9.6 r.2', turn: '7',
    B: '12.8 10.4 7.4 | 11.8 9.8 | 8.4 11.4 10.2 8.2 6.4 | 8.12 r.4', chordsB: ['3', '7', '4', '1']
  },
  volt_hopper: {
    tonic: 66, scale: 'aeolian', bpm: 170, form: 48, mood: 'capacitor rooftops, stutter and jump over four on the floor',
    A: '8.2 r.1 8.1 7.2 8.2 10.3 8.3 5.2 | 6.2 r.1 6.1 8.2 10.2 12.3 10.3 8.2 | 10.2 r.1 10.1 9.2 7.2 9.3 7.3 5.2 | 9.3 11.3 9.2 7.4 r.4', chordsA: ['1', '6', '3', '7'],
    A2nd: '9.4 8.2 9.2 #7.6 r.2', turn: '5+',
    B: '8.4 11.4 10.4 8.4 | 9.4 11.4 9.8 | 10.4 12.4 10.6 9.2 | 9.8 #7.6 r.2', chordsB: ['4', '7', '3', '5+']
  },
  basalt_titan: {
    tonic: 57, scale: 'aeolian', bpm: 112, form: 32, mood: 'quarry, heavy half-time that climbs from the root',
    A: '1.4 5.3 4.1 3.4 2.2 1.2 | 6.6 5.2 3.4 1.4 | 4.4 6.3 5.1 4.4 6.4 | 5.6 #7.2 9.6 r.2', chordsA: ['1', '6', '4', '5+'],
    A2nd: '9.4 8.4 #7.6 r.2', turn: '5+',
    B: '8.8 10.8 | 9.8 11.4 9.4 | 10.4 8.4 5.8 | 5.4 #7.4 9.8', chordsB: ['6', '7', '1', '5+']
  },
  ferro_blade: {
    tonic: 61, scale: 'aeolian', bpm: 150, form: 40, mood: 'foundry duel, a falling sequence in threes',
    A: '5.3 8.3 7.2 8.3 5.3 3.2 | 4.3 7.3 6.2 7.3 4.3 2.2 | 3.3 6.3 5.2 6.3 3.3 1.2 | 2.3 5.3 4.2 5.2 #7.2 9.4', chordsA: ['1', '7', '6', '5+'],
    A2nd: '9.3 #7.3 5.2 #7.2 9.4 r.2', turn: '5+',
    B: '8.3 6.3 8.2 11.6 10.2 | 10.3 8.3 10.2 12.6 r.2 | 10.3 8.3 10.2 13.6 12.2 | 12.4 9.4 #7.4 r.4', chordsB: ['4', '1', '6', '5+']
  },
  mire_wraith: {
    tonic: 59, scale: 'phrygian', bpm: 104, swing: 0.62, form: 32, mood: 'biohazard lab, sparse swing and a tritone slide',
    A: '1.3 2.1 1.4 5.4 b5.2 4.2 | 6.6 5.2 4.4 2.4 | 1.3 2.1 3.4 8.4 7.2 5.2 | 7.4 6.2 4.2 2.6 r.2', chordsA: ['1', '2', '1', '7'],
    A2nd: '6.6 4.2 2.6 r.2', turn: '2',
    B: '10.8 8.4 6.4 | 9.8 7.8 | 6.4 8.4 10.4 8.4 | 6.6 4.2 2.8', chordsB: ['6', '7', '6', '2']
  },
  gale_vixen: {
    tonic: 65, scale: 'lydian', bpm: 162, form: 48, mood: 'skybridge, soaring sixths over driving eighths',
    A: '5.6 8.2 10.6 9.2 | 11.6 10.2 9.4 6.4 | 10.6 8.2 6.4 8.4 | 9.4 12.4 9.6 r.2', chordsA: ['1', '2', '6', '5'],
    A2nd: '9.4 11.4 12.6 r.2', turn: '5',
    B: '13.6 12.2 10.8 | 12.6 10.2 7.8 | 9.4 7.4 12.8 | 11.8 9.6 r.2', chordsB: ['6', '3', '5', '2']
  },
  glacier_ronin: {
    tonic: 62, scale: 'aeolian', bpm: 120, form: 40, mood: 'frozen archive, bells and space',
    A: '8.2 9.2 10.8 5.4 | 7.2 8.2 9.8 4.4 | 6.2 7.2 8.6 10.6 | 9.8 7.4 r.4', chordsA: ['1', '7', '6', '7'],
    A2nd: '9.8 5.4 r.4', turn: '5',
    B: '10.12 8.4 | 9.12 7.4 | 8.6 5.2 10.8 | 9.12 r.4', chordsB: ['6', '7', '1', '5']
  },
  omega_fortress: {
    tonic: 62, scale: 'aeolian', bpm: 144, form: 40, mood: 'central core, a march on the leitmotif upside down',
    A: '8.3 5.3 1.6 2.2 3.2 | 6.3 3.3 1.6 3.2 6.2 | 8.3 6.3 4.6 6.2 8.2 | 9.6 #7.2 5.4 9.4', chordsA: ['1', '6', '4', '5+'],
    A2nd: '12.4 11.2 9.2 #7.6 r.2', turn: '5+',
    B: '10.6 8.2 6.8 | 11.6 9.2 7.8 | 12.6 10.2 8.8 | 9.4 #7.4 9.4 12.4', chordsB: ['6', '7', '1', '5+']
  }
}

export const STORY_SCORES = {
  title: {
    tonic: 62, scale: 'aeolian', bpm: 132, mood: 'anthem: the leitmotif in full',
    A: TITLE_A, chordsA: ['1', '6', '3', '7'], A2nd: '9.6 8.2 #7.6 r.2', turn: '5+', B: TITLE_B, chordsB: ['4', '7', '3', '5+']
  },
  stage_select: {
    tonic: 57, scale: 'dorian', bpm: 118, mood: 'route console funk, led by the bass',
    A: '5.2 r.1 5.1 7.2 8.4 7.2 5.4 | 6.2 r.1 6.1 8.2 9.4 8.2 6.4 | 10.2 r.1 10.1 9.2 8.4 7.2 5.4 | 6.6 4.2 r.8', chordsA: ['1', '4', '1', '4'],
    A2nd: '8.4 6.4 r.8', turn: '4', chordsB: ['3', '7', '4', '1']
  },
  prologue: {
    tonic: 62, scale: 'aeolian', bpm: 84, mood: 'the leitmotif, slow, without drums',
    A: '1.6 5.6 8.4 | 6.6 8.6 10.4 | 9.6 7.6 5.4 | 9.8 r.8', chordsA: ['1', '6', '3', '5+'], A2nd: '9.8 #7.4 r.4', turn: '5+',
    // The title's B at half speed: eight bars over four chords.
    B: '11.12 10.4 | 8.16 | 9.12 8.4 | 7.16 | 10.12 9.4 | 7.16 | 9.16 | #7.12 r.4', chordsB: ['4', '4', '7', '7', '3', '3', '5+', '5+']
  },
  game_over: {
    tonic: 57, scale: 'aeolian', bpm: 88, mood: 'a fall to the root, and one step back up',
    A: '5.6 4.2 3.4 1.4 | 4.6 3.2 1.4 6.4 | 3.6 1.2 6.4 5.4 | 5.4 #7.4 5.8', chordsA: ['1', '4', '6', '5+'], A2nd: '5.4 #7.4 9.6 r.2', turn: '5+'
  },
  victory: {
    tonic: 62, scale: 'aeolian', bpm: 150, mood: 'fanfare that borrows the flat sixth and seventh',
    A: '5.1 5.1 5.2 8.4 #10.4 9.2 8.2 | 8.3 6.3 8.2 10.6 9.2 | 9.3 7.3 9.2 11.6 12.2 | 12.2 #10.2 8.12', chordsA: ['1+', '6', '7', '1+']
  },
  results: {
    tonic: 62, scale: 'major', bpm: 118, mood: 'a quiet bed for the result cards',
    A: '5.2 3.2 5.4 8.6 r.2 | 6.2 4.2 6.4 8.6 r.2 | 5.2 3.2 5.4 10.6 r.2 | 9.4 7.4 5.6 r.2', chordsA: ['1', '4', '1', '5'],
    A2nd: '9.4 7.4 9.6 r.2', turn: '5'
  },
  ending: {
    tonic: 62, scale: 'major', bpm: 96, mood: 'the leitmotif in major',
    A: '1.3 5.3 8.6 7.2 5.2 | 9.3 7.3 5.6 7.2 9.2 | 10.3 8.3 6.6 8.2 10.2 | 11.6 10.2 8.8', chordsA: ['1', '5', '6', '4'],
    A2nd: '9.6 7.2 5.6 r.2', turn: '5',
    B: '11.6 10.2 8.8 | 9.6 8.2 7.8 | 10.6 9.2 7.8 | 8.8 6.6 r.2', chordsB: ['4', '5', '3', '6']
  },
  credits: { tonic: 64, scale: 'aeolian', bpm: 140, mood: 'every Warden\'s hook between two statements of the leitmotif' }
}

/** Four bars each, every quote on the medley's own tonic but in its stage's scale. */
export const CREDITS_ORDER = ['pyro_maw', 'tide_reaver', 'volt_hopper', 'basalt_titan', 'ferro_blade', 'mire_wraith', 'gale_vixen', 'glacier_ronin']

/**
 * Bosses: a one-bar riff, and two four-bar lead lines built from the boss's own stage hook. `X` sits on
 * `chordsX` (bars 5-8 and 13-16 of the loop), `Y` on `chordsY` (bars 9-12); bars 1-4 are the riff alone on `chordsY`.
 */
const MINOR = { chordsX: ['1', '1', '4', '5+'], chordsY: ['1', '1', '6', '7'] }
const PHRYGIAN = { chordsX: ['1', '1', '2', '7'], chordsY: ['1', '1', '6', '7'] }
const DORIAN = { chordsX: ['1', '1', '4', '5+'], chordsY: ['1', '1', '3', '7'] }

export const BOSS_SCORES = {
  sentinel_rook: {
    tonic: 62, scale: 'aeolian', bpm: 150, ...MINOR, mood: 'gatekeeper duel', riff: '1.2 1.1 1.1 1.2 3.2 1.2 1.1 1.1 4.2 3.2',
    X: '5.3 8.3 5.2 3.2 4.2 5.4 | 5.3 8.3 9.2 10.2 8.2 5.4 | 4.3 8.3 10.2 11.2 8.2 6.4 | 9.6 8.2 #7.6 r.2',
    Y: '10.6 9.2 8.4 5.4 | 8.4 10.4 12.6 10.2 | 13.6 12.2 10.4 8.4 | 11.6 9.2 7.6 r.2'
  },
  pyro_maw: {
    tonic: 64, scale: 'phrygian', bpm: 164, ...PHRYGIAN, mood: 'infernal engine', riff: '1.1 1.1 2.2 1.1 1.1 4.2 1.1 1.1 5.2 4.2 2.2',
    X: '1.2 1.1 1.1 3.4 5.4 4.2 3.2 | 1.2 1.1 1.1 3.4 8.4 7.2 5.2 | 6.2 6.1 6.1 9.4 6.4 5.2 4.2 | 4.4 2.4 7.6 r.2',
    Y: '8.6 10.2 8.4 5.4 | 8.6 9.2 10.4 12.4 | 13.6 12.2 10.4 8.4 | 11.6 9.2 7.6 r.2'
  },
  tide_reaver: {
    tonic: 60, scale: 'aeolian', bpm: 156, ...MINOR, mood: 'abyssal hunter', riff: '1.3 1.3 3.2 1.3 1.3 #7.2',
    X: '10.6 9.2 8.6 5.2 | 10.6 11.2 12.4 8.4 | 11.6 10.2 8.6 6.2 | 9.6 8.2 #7.6 r.2',
    Y: '5.3 8.3 10.2 12.6 10.2 | 8.3 10.3 12.2 15.4 12.4 | 13.6 12.2 10.4 8.4 | 11.6 9.2 7.6 r.2'
  },
  volt_hopper: {
    tonic: 66, scale: 'aeolian', bpm: 176, ...MINOR, mood: 'kinetic capacitor', riff: '1.1 8.1 1.1 8.1 1.1 7.1 1.1 7.1 6.1 1.1 6.1 1.1 7.2 5.2',
    X: '8.2 r.1 8.1 7.2 8.2 10.3 8.3 5.2 | 8.2 r.1 8.1 7.2 8.2 12.3 10.3 8.2 | 11.2 r.1 11.1 10.2 11.2 8.3 6.3 4.2 | 9.3 8.3 9.2 #7.6 r.2',
    Y: '10.6 8.2 12.4 10.4 | 8.4 5.4 10.6 8.2 | 6.3 8.3 10.2 8.4 6.4 | 7.3 9.3 11.2 9.6 r.2'
  },
  basalt_titan: {
    tonic: 57, scale: 'phrygian', bpm: 140, ...PHRYGIAN, halfTime: true, mood: 'seismic warden', riff: '1.6 r.2 2.4 1.2 b5.2',
    X: '1.4 5.3 4.1 3.4 2.2 1.2 | 1.4 5.3 6.1 5.4 3.4 | 6.4 4.3 5.1 6.4 2.4 | 4.6 2.2 7.6 r.2',
    Y: '8.8 5.8 | 10.6 9.2 8.8 | 8.4 6.4 10.8 | 9.6 11.2 7.6 r.2'
  },
  ferro_blade: {
    tonic: 61, scale: 'aeolian', bpm: 168, ...MINOR, mood: 'vector duelist', riff: '1.2 5.1 5.1 8.2 5.2 #7.2 5.1 5.1 4.2 3.2',
    X: '5.3 8.3 7.2 8.3 5.3 3.2 | 5.3 8.3 9.2 10.3 8.3 5.2 | 6.3 8.3 10.2 11.3 8.3 6.2 | 9.3 #7.3 5.2 9.6 r.2',
    Y: '10.3 8.3 10.2 12.6 10.2 | 10.3 8.3 10.2 15.6 12.2 | 13.3 10.3 12.2 13.6 10.2 | 11.3 9.3 8.2 7.6 r.2'
  },
  mire_wraith: {
    tonic: 59, scale: 'phrygian', bpm: 146, swing: 0.6, ...PHRYGIAN, mood: 'nebulous corruptor', riff: '1.4 b5.2 4.2 1.4 2.2 1.2',
    X: '1.3 2.1 1.4 5.4 b5.2 4.2 | 1.3 2.1 1.4 8.4 7.2 5.2 | 6.3 7.1 6.4 9.4 8.2 6.2 | 7.6 6.2 4.6 r.2',
    Y: '10.6 9.2 8.8 | 8.4 b5.4 5.6 r.2 | 10.6 8.2 6.8 | 9.6 8.2 7.6 r.2'
  },
  gale_vixen: {
    tonic: 65, scale: 'dorian', bpm: 172, ...DORIAN, mood: 'sonic saboteur', riff: '1.2 1.2 5.1 5.1 1.2 7.2 7.2 4.2 5.2',
    X: '5.6 8.2 10.6 9.2 | 8.6 10.2 12.6 10.2 | 11.6 10.2 13.4 11.4 | 12.6 11.2 9.6 r.2',
    Y: '10.6 12.2 8.8 | 8.6 10.2 12.8 | 12.6 10.2 7.8 | 11.6 9.2 7.6 r.2'
  },
  glacier_ronin: {
    tonic: 62, scale: 'aeolian', bpm: 152, ...MINOR, mood: 'cryo swordmaster', riff: '1.3 1.1 6.4 1.3 1.1 7.4',
    X: '8.2 9.2 10.8 5.4 | 8.2 9.2 12.8 10.4 | 11.2 10.2 8.8 6.4 | 9.6 8.2 #7.6 r.2',
    Y: '12.6 10.2 8.8 | 10.6 12.2 15.8 | 13.6 12.2 10.8 | 11.6 9.2 7.6 r.2'
  },
  omega_core: {
    tonic: 62, scale: 'aeolian', bpm: 160, ...MINOR, mood: 'central directive: the leitmotif as a riff', riff: '1.3 5.3 8.2 #7.2 5.2 b2.2 1.2',
    X: '1.3 5.3 8.6 7.2 5.2 | 1.3 5.3 10.6 9.2 8.2 | 4.3 8.3 11.6 10.2 8.2 | 9.6 8.2 #7.6 r.2',
    Y: '12.6 10.2 8.8 | 12.6 13.2 12.4 10.4 | 13.6 12.2 10.8 | 11.6 12.2 9.6 r.2'
  }
}

/** Phase two sits this many semitones above phase one. */
export const PHASE_TWO_SEMITONES = 2

/** Every written phrase with its chords, for the rule checks and the measurement report. */
export function writtenPhrases() {
  const out = []
  const add = (track, part, score, line, chords) => out.push({ track, part, key: { tonic: score.tonic, scale: score.scale }, line, chords })
  for (const [id, score] of Object.entries({ ...prefix('stage_', STAGE_SCORES), ...STORY_SCORES })) {
    if (score.A) add(id, 'A', score, score.A, score.chordsA)
    if (score.A2nd) add(id, 'A2nd', score, score.A2nd, [score.turn])
    if (score.B) add(id, 'B', score, score.B, score.chordsB)
  }
  for (const [id, score] of Object.entries(BOSS_SCORES)) {
    add(`boss_${id}`, 'X', score, score.X, score.chordsX)
    add(`boss_${id}`, 'Y', score, score.Y, score.chordsY)
  }
  return out
}

function prefix(head, record) {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [head + key, value]))
}
