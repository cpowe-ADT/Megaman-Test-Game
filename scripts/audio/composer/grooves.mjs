// Who plays what, per track and section (V11-13). Drum lanes are 16 characters, one per sixteenth: `x` full,
// `o` medium, `-` ghost, `.` rest. Bass and guitar lines are `letter.length` tokens over the bar's chord: bass
// r root, o octave, f fifth, s seventh; guitar R open chord, m muted, H open an octave up; `_` rests.
// Lanes: k kick, s snare, g ghost snare, r rim, c clap, h closed hat, O open hat, d ride, t toms (H M L).
const BACK = '....x.......x...'
const HALF = '........x.......'
const EIGHTHS = 'x.o.x.o.x.o.x.o.'
const SIXTEENTHS = 'xo-oxo-oxo-oxo-o'
const QUARTERS = 'x...x...x...x...'
const OFFBEATS = '..x...x...x...x.'
const SOFT_HATS = '..o...o...o...o.'

const up = { rate: 1, shape: [0, 1, 2, 3, 4, 3, 2, 1] }
const roll = { rate: 1, shape: [0, 2, 1, 3, 2, 4, 3, 1] }
const eighth = { rate: 2, shape: [0, 1, 2, 3, 2, 1, 2, 1] }
const glass = { rate: 2, shape: [2, 4, 3, 5, 4, 3, 1, 3], tone: 'glass' }

export const STAGE_GROOVES = {
  tutorial_sentinel: {
    lead: 'pulse', leadB: 'pulse', counter: 'brass', intro: 'riff', fills: ['toms', 'snare'],
    A: { d: { k: 'x.......x.x.....', s: BACK, h: EIGHTHS }, b: 'r.2 r.2 r.2 r.2 r.2 r.2 r.2 o.2', g: 'R.4 m.2 m.2 R.2 m.2 m.2 m.2' },
    A2: { d: { k: 'x.....x.x.x.....', s: BACK, g: '.......-.......-', h: EIGHTHS, O: '..............x.' }, b: 'r.2 r.2 o.2 r.2 r.2 r.2 f.2 o.2', g: 'R.6 R.2 m.2 m.2 R.4' },
    B: { d: { k: 'x.....x.x.....x.', s: BACK, d: QUARTERS, h: OFFBEATS }, b: 'r.4 r.2 r.4 r.2 f.2 o.2', g: 'R.6 R.6 R.4', pad: 1 },
    Br1: { d: { h: SOFT_HATS }, b: 'r.12 f.4', arp: eighth, pad: 1.2 },
    Br2: { d: { k: QUARTERS, h: SIXTEENTHS }, b: 'r.2 r.2 r.2 r.2 r.2 r.2 r.2 r.2', g: 'm.2 m.2 m.2 m.2 m.2 m.2 m.2 m.2', arp: up },
    A3: { d: { k: 'x.x...x.x.x...x.', s: BACK, g: '.......-.-.....-', h: SIXTEENTHS }, b: 'r.2 r.1 r.1 o.2 r.2 r.2 r.1 r.1 f.2 o.2', g: 'R.2 m.1 m.1 R.2 m.2 R.2 m.1 m.1 R.4', pad: 1 }
  },
  pyro_maw: {
    lead: 'sync', leadB: 'pulse', counter: 'sync', intro: 'riff', fills: ['toms', 'kicks'],
    A: { d: { k: 'x..xx..xx..xx..x', s: BACK, h: EIGHTHS }, b: 'r.2 r.1 r.1 r.2 r.1 r.1 r.2 r.1 r.1 r.2 r.1 o.1', g: 'R.2 m.1 m.1 m.2 m.1 m.1 m.2 m.1 m.1 R.2 m.1 m.1' },
    A2: { d: { k: 'x..x..x.x..x..x.', s: BACK, d: EIGHTHS }, b: 'r.3 r.3 r.2 r.3 r.3 o.2', g: 'R.3 R.3 m.2 R.3 R.3 m.2' },
    B: { d: { k: 'x.....x.x.....x.', s: BACK, O: QUARTERS }, b: 'r.4 r.2 r.2 r.4 o.2 f.2', g: 'R.6 R.6 R.4', pad: 1 },
    Br1: { d: { h: '....o.......o...' }, b: 'r.16', arp: roll, pad: 1.2 },
    Br2: { d: { k: 'x.x.x.x.x.x.x.x.', h: EIGHTHS }, b: 'r.1 r.1 r.2 r.1 r.1 r.2 r.1 r.1 r.2 r.1 r.1 r.2', g: 'm.1 m.1 m.2 m.1 m.1 m.2 m.1 m.1 m.2 m.1 m.1 m.2' },
    A3: { d: { k: 'xxxxxxxxxxxxxxxx', s: BACK, d: QUARTERS, h: SIXTEENTHS }, b: 'r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 r.1 o.1 o.1', g: 'R.2 m.1 m.1 R.2 m.1 m.1 R.2 m.1 m.1 R.2 m.1 m.1', pad: 1 }
  },
  tide_reaver: {
    lead: 'soft', leadB: 'soft', counter: 'bell', intro: 'arp', introBars: 2, fills: ['toms', 'break'],
    A: { d: { k: 'x.....x.........', s: HALF, h: 'x-o-x-o-x-o-x-o-' }, b: 'r.6 o.2 r.4 f.4', arp: up, pad: 0.7 },
    A2: { d: { k: 'x..x......x.....', s: HALF, g: '.......-......-.', h: 'x-o-x-o-x-o-x-o-', O: '......x.........' }, b: 'r.3 r.3 o.2 f.4 r.2 s.2', arp: roll, g: '_.8 H.8', pad: 0.7 },
    B: { d: { k: 'x.....x...x.....', s: HALF, d: EIGHTHS }, b: 'r.8 f.4 o.4', g: 'R.8 R.8', pad: 1.1 },
    Br1: { d: { r: '........o.......' }, b: 'r.16', arp: glass, pad: 1.4 },
    Br2: { d: { k: 'x...x...x...x...', h: SIXTEENTHS }, b: 'r.2 o.2 r.2 o.2 r.2 o.2 r.2 o.2', arp: up, pad: 0.8 },
    A3: { d: { k: 'x..x..x...x..x..', s: '....x.......x..-', h: SIXTEENTHS, O: '......x.......x.' }, b: 'r.3 r.3 o.2 r.3 r.3 f.2', arp: up, g: 'R.6 R.6 R.4', pad: 1 }
  },
  volt_hopper: {
    lead: 'pulse', leadDuty: 0.14, leadB: 'brass', counter: 'pulse', intro: 'arp', fills: ['snare', 'break'],
    A: { d: { k: QUARTERS, c: BACK, O: OFFBEATS }, b: '_.2 r.2 _.2 r.2 _.2 r.2 _.2 o.2', arp: roll },
    A2: { d: { k: QUARTERS, c: BACK, s: '...............o', O: OFFBEATS, h: SIXTEENTHS }, b: 'r.1 _.1 o.1 r.1 _.1 r.1 o.2 r.1 _.1 o.1 r.1 _.1 r.1 o.2', g: '_.2 m.2 _.2 m.2 _.2 m.2 _.2 m.2', arp: up },
    B: { d: { k: 'x...x...x...x.x.', s: BACK, d: OFFBEATS, h: EIGHTHS }, b: 'r.4 o.4 r.4 f.4', g: 'R.8 R.4 R.4', pad: 1 },
    Br1: { d: { O: SOFT_HATS }, b: 'r.8 o.8', arp: roll, pad: 1.2 },
    Br2: { d: { k: QUARTERS, h: SIXTEENTHS }, b: '_.2 r.2 _.2 r.2 _.2 r.2 _.2 r.2', arp: up, g: 'm.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1 m.1' },
    A3: { d: { k: QUARTERS, s: BACK, c: BACK, O: OFFBEATS, h: SIXTEENTHS }, b: 'r.1 r.1 o.1 r.1 r.1 r.1 o.1 r.1 r.1 r.1 o.1 r.1 r.1 r.1 o.1 o.1', g: 'R.4 R.4 R.4 R.4', arp: roll, pad: 0.8 },
    B2: { d: { k: 'x...x...x...x.x.', s: BACK, O: OFFBEATS, d: QUARTERS }, b: 'r.2 r.2 o.2 r.2 r.2 r.2 f.2 o.2', g: 'R.6 R.6 R.4', arp: up, pad: 1 }
  },
  basalt_titan: {
    lead: 'sync', leadB: 'brass', counter: 'brass', intro: 'drums', fills: ['toms', 'toms'],
    A: { d: { k: 'x.....x...x.....', s: HALF, h: QUARTERS, t: '..............ML' }, b: 'r.6 r.2 r.2 r.2 f.4', g: 'R.6 m.2 R.2 m.2 R.4' },
    A2: { d: { k: 'x..x..x....x....', s: HALF, d: QUARTERS, t: '....H.....M...L.' }, b: 'r.3 r.3 r.2 _.2 r.2 o.4', g: 'R.3 R.3 m.2 _.2 m.2 R.4' },
    B: { d: { k: 'x.......x..x....', s: '....x.......x...', O: QUARTERS }, b: 'r.4 o.4 r.4 f.4', g: 'R.8 R.8', pad: 1 },
    Br1: { d: { t: 'L.......M.......' }, b: 'r.16', arp: eighth, pad: 1.3 },
    Br2: { d: { k: 'x...x...x...x...', t: '..H...H...M...L.' }, b: 'r.4 r.4 r.4 r.4', g: 'm.4 m.4 m.4 m.4', pad: 0.8 },
    A3: { d: { k: 'x.x...x...x.x...', s: HALF, g: '....-.......-..-', h: EIGHTHS, d: QUARTERS, t: '..............ML' }, b: 'r.2 r.2 r.2 o.2 r.2 r.2 f.2 o.2', g: 'R.2 m.2 R.2 m.2 R.2 m.2 R.4', pad: 1 }
  },
  ferro_blade: {
    lead: 'brass', leadB: 'pulse', counter: 'pulse', intro: 'riff', slap: true, fills: ['kicks', 'snare'],
    A: { d: { k: 'x..x..x.x..x..x.', s: BACK, h: 'x.ox.ox.x.ox.ox.' }, b: 'r.3 o.3 r.2 r.3 o.3 f.2', g: 'R.3 R.3 m.2 R.3 R.3 m.2' },
    A2: { d: { k: 'x..x..x...x.x...', s: BACK, h: SIXTEENTHS, O: '..............x.' }, b: 'r.1 _.1 o.1 r.1 _.1 r.1 o.2 r.1 _.1 o.1 r.1 f.1 f.1 s.2', g: 'm.3 m.3 R.2 m.3 m.3 R.2' },
    B: { d: { k: 'x.......x.x.....', s: BACK, d: EIGHTHS }, b: 'r.4 r.4 o.4 f.4', g: 'R.8 R.4 R.4', pad: 1 },
    Br1: { d: { r: '...o..o....o..o.' }, b: 'r.3 _.5 r.3 _.5', arp: eighth, pad: 1.2 },
    Br2: { d: { k: 'x..x..x.x..x..x.', h: SIXTEENTHS }, b: 'r.3 r.3 r.2 r.3 r.3 r.2', g: 'm.3 m.3 m.2 m.3 m.3 m.2', arp: up },
    A3: { d: { k: 'x..x..x.x..x..x.', s: BACK, g: '..-......-.....-', h: SIXTEENTHS, d: 'x..x..x.x..x..x.' }, b: 'r.1 r.1 o.1 r.1 r.1 o.1 r.1 o.1 r.1 r.1 o.1 r.1 r.1 o.1 f.1 o.1', g: 'R.3 R.3 R.2 R.3 R.3 R.2', pad: 1 }
  },
  mire_wraith: {
    lead: 'hollow', leadB: 'soft', counter: 'bell', intro: 'arp', fills: ['break', 'toms'],
    A: { d: { k: 'x.........x.....', r: '....x.......x...', h: 'x...o..-x...o..-' }, b: 'r.6 _.2 r.2 _.2 s.4', pad: 0.8 },
    A2: { d: { k: 'x......x..x.....', r: '....x.......x...', g: '.......-.....-..', h: 'x.-.o.-.x.-.o.-.' }, b: 'r.4 f.2 r.2 _.2 r.2 s.4', arp: glass, pad: 0.8 },
    B: { d: { k: 'x.....x...x.....', s: HALF, d: 'x..-x..-x..-x..-' }, b: 'r.8 o.8', g: 'R.8 _.8', pad: 1.1 },
    Br1: { d: { r: '............o...' }, b: 'r.12 _.4', arp: glass, pad: 1.4 },
    Br2: { d: { k: 'x...x...x...x...', h: 'x.-.o.-.x.-.o.-.' }, b: 'r.4 r.4 r.4 r.4', arp: eighth, pad: 1 },
    A3: { d: { k: 'x..x...x..x....x', s: '....x.......x...', g: '..-....-..-....-', h: 'xo-oxo-oxo-oxo-o' }, b: 'r.4 o.2 r.2 _.2 r.2 f.2 s.2', g: 'm.4 m.4 m.4 R.4', arp: glass, pad: 1 }
  },
  gale_vixen: {
    lead: 'pulse', leadDuty: 0.36, leadDelay: 0.5, leadB: 'pulse', counter: 'soft', intro: 'riff', fills: ['snare', 'toms'],
    A: { d: { k: 'x...x...x...x...', s: BACK, O: OFFBEATS }, b: 'r.2 r.2 r.2 r.2 r.2 r.2 r.2 r.2', g: 'H.8 H.8', arp: eighth },
    A2: { d: { k: 'x.....x.x.....x.', s: BACK, O: OFFBEATS, h: SIXTEENTHS }, b: 'r.2 o.2 r.2 o.2 r.2 o.2 f.2 o.2', g: 'm.2 m.2 R.2 m.2 m.2 m.2 R.4', arp: up },
    B: { d: { k: 'x.......x.x.....', s: BACK, d: EIGHTHS }, b: 'r.6 r.2 f.4 o.4', g: 'R.8 R.8', pad: 1.1 },
    Br1: { d: { O: '......o.......o.' }, b: 'r.16', arp: up, pad: 1.4 },
    Br2: { d: { k: QUARTERS, h: SIXTEENTHS, O: OFFBEATS }, b: 'r.2 r.2 r.2 r.2 r.2 r.2 o.2 o.2', g: 'm.2 m.2 m.2 m.2 m.2 m.2 m.2 m.2', arp: up },
    A3: { d: { k: 'x.x...x.x.x...x.', s: BACK, g: '.......-.......-', O: OFFBEATS, h: EIGHTHS }, b: 'r.1 r.1 o.2 r.1 r.1 o.2 r.1 r.1 o.2 f.2 o.2', g: 'R.6 R.6 R.4', arp: eighth, pad: 1 },
    B2: { d: { k: 'x.....x.x.....x.', s: BACK, d: QUARTERS, O: OFFBEATS }, b: 'r.2 r.2 f.2 r.2 o.2 r.2 f.2 o.2', g: 'R.4 R.4 R.4 R.4', arp: up, pad: 1.1 }
  },
  glacier_ronin: {
    lead: 'bell', leadB: 'soft', counter: 'soft', intro: 'arp', introBars: 2, fills: ['break', 'toms'],
    A: { d: { k: 'x.........x.....', r: HALF, h: SOFT_HATS }, b: 'r.10 r.2 o.4', arp: glass, pad: 1 },
    A2: { d: { k: 'x......x..x.....', r: HALF, h: 'x-o-x-o-x-o-x-o-' }, b: 'r.6 o.2 r.4 f.4', arp: eighth, pad: 1 },
    B: { d: { k: 'x.....x...x.....', s: HALF, d: EIGHTHS }, b: 'r.8 r.4 o.4', g: 'R.16', pad: 1.2 },
    Br1: { d: { h: '....-.......-...' }, b: 'r.16', arp: glass, pad: 1.4 },
    Br2: { d: { k: QUARTERS, h: SIXTEENTHS }, b: 'r.4 r.4 r.4 r.4', arp: up, pad: 1 },
    A3: { d: { k: 'x.....x..xx.....', s: HALF, g: '....-........-..', h: SIXTEENTHS, O: '......x.......x.' }, b: 'r.4 o.2 r.2 r.4 f.2 o.2', g: 'R.8 R.8', arp: up, pad: 1.1 }
  },
  omega_fortress: {
    lead: 'brass', leadB: 'sync', counter: 'brass', intro: 'drums', fills: ['snare', 'kicks'],
    A: { d: { k: 'x.......x.......', s: 'x..-x-x-x..-x-xx', h: QUARTERS }, sv: 0.55, b: 'r.3 r.1 r.4 r.3 r.1 o.4', g: 'R.4 m.4 R.4 m.4' },
    A2: { d: { k: 'x.....x.x.....x.', s: BACK, g: '..-..-....-..--.', h: EIGHTHS }, b: 'r.2 r.2 r.2 r.2 f.2 f.2 o.2 o.2', g: 'R.6 m.2 R.6 m.2' },
    B: { d: { k: 'x.......x.x.....', s: BACK, O: QUARTERS }, b: 'r.4 o.4 r.4 f.4', g: 'R.8 R.8', pad: 1.1 },
    Br1: { d: { s: '-.-.-.-.-.-.-.--' }, sv: 0.5, b: 'r.16', arp: eighth, pad: 1.3 },
    Br2: { d: { k: QUARTERS, s: 'o.-oo.-oo.-oo.oo' }, sv: 0.6, b: 'r.2 r.2 r.2 r.2 r.2 r.2 r.2 r.2', g: 'm.4 m.4 m.2 m.2 m.2 m.2', arp: up },
    A3: { d: { k: 'x.xxx.xxx.xxx.xx', s: BACK, g: '..-....-..-....-', d: EIGHTHS, h: QUARTERS }, b: 'r.2 r.1 r.1 r.2 r.1 r.1 r.2 r.1 r.1 o.2 f.1 f.1', g: 'R.2 m.1 m.1 R.2 m.1 m.1 R.2 m.1 m.1 R.4', pad: 1.1 }
  }
}

export const STORY_GROOVES = {
  title: {
    lead: 'pulse', leadB: 'pulse', counter: 'brass', intro: 'pad', introBars: 2, fills: ['toms', 'snare'], sections: [['A', 8], ['B', 8], ['Br', 4], ['A3', 4]],
    A: STAGE_GROOVES.tutorial_sentinel.A,
    B: STAGE_GROOVES.tutorial_sentinel.B,
    Br1: STAGE_GROOVES.tutorial_sentinel.Br1,
    Br2: STAGE_GROOVES.tutorial_sentinel.Br2,
    A3: { d: { k: 'x.x...x.x.x...x.', s: BACK, h: SIXTEENTHS, O: '..............x.' }, b: 'r.2 r.2 o.2 r.2 r.2 r.2 f.2 o.2', g: 'R.6 R.2 R.4 R.4', arp: up, pad: 1.1 }
  },
  stage_select: {
    lead: 'clav', leadB: 'clav', counter: 'clav', intro: 'bass', introBars: 2, slap: true, fills: ['break', 'snare'], sections: [['A', 8], ['A2', 8], ['B', 8]],
    A: { d: { k: 'x.....x..x......', s: BACK, g: '.......-.-.....-', h: SIXTEENTHS }, b: 'r.3 r.1 _.2 o.1 r.1 _.2 r.2 s.2 o.2' },
    A2: { d: { k: 'x.....x..x....x.', s: BACK, g: '..-....-.-.....-', h: SIXTEENTHS, O: '..............x.' }, b: 'r.3 r.1 _.2 o.1 r.1 f.2 r.2 s.2 o.2', pad: 0.9, arp: { ...eighth, v: 0.7 } },
    B: { d: { k: 'x..x......x.....', s: BACK, g: '.......-.......-', d: EIGHTHS }, b: 'r.1 _.1 o.1 r.1 _.1 s.1 o.2 r.1 _.1 f.1 s.1 _.1 o.1 s.1 f.1', stabs: '..x..x....x..x..', pad: 0.7 }
  },
  prologue: {
    lead: 'bell', leadB: 'soft', counter: 'soft', intro: 'none', introBars: 0, fills: [], sections: [['A', 4], ['B', 8], ['A3', 4]], quiet: true,
    A: { d: {}, b: 'r.16', pad: 1.3 },
    B: { d: {}, b: 'r.4 r.4 r.4 r.4', pad: 1.4, arp: { ...glass, v: 0.7 } },
    A3: { d: {}, b: 'r.8 f.8', pad: 1.5, arp: { ...glass, v: 0.8 } }
  },
  game_over: {
    lead: 'bell', leadB: 'bell', counter: 'soft', intro: 'none', introBars: 0, fills: [], sections: [['A', 8]], quiet: true,
    A: { d: {}, b: 'r.8 f.8', pad: 1.1 }, passTwoArp: { ...glass, v: 0.7 }
  },
  results: {
    lead: 'clav', leadB: 'clav', counter: 'clav', intro: 'none', introBars: 0, slap: true, fills: ['break'], sections: [['A', 8]],
    A: { d: { k: 'x.....x..x......', r: BACK, h: 'x-o-x-o-x-o-x-o-' }, b: 'r.3 r.1 _.2 o.1 r.1 _.2 r.2 f.2 o.2', pad: 0.9 }, passTwoArp: { ...eighth, v: 0.6 }
  },
  ending: {
    lead: 'soft', leadB: 'soft', counter: 'bell', intro: 'pad', introBars: 2, fills: ['toms', 'break'], sections: [['A', 8], ['B', 4], ['A3', 4]],
    A: { d: { k: 'x.........x.....', s: BACK, h: 'x-o-x-o-x-o-x-o-' }, softKit: true, sv: 0.5, b: 'r.8 f.4 o.4', arp: { ...glass, v: 0.8 }, pad: 1.1 },
    B: { d: { k: 'x.....x...x.....', s: BACK, d: EIGHTHS }, sv: 0.7, b: 'r.6 r.2 r.4 f.4', g: 'R.8 R.8', pad: 1.2 },
    A3: { d: { k: 'x.....x.x.x.....', s: BACK, O: OFFBEATS, h: SIXTEENTHS }, b: 'r.4 r.2 o.2 r.4 f.2 o.2', g: 'R.6 R.6 R.4', arp: up, pad: 1.2 }
  },
  credits: {
    lead: 'pulse', leadB: 'brass', counter: 'brass', intro: 'drums', introBars: 2, fills: ['toms', 'snare', 'kicks', 'break'], sections: [],
    A: STAGE_GROOVES.tutorial_sentinel.A2, B: STAGE_GROOVES.tutorial_sentinel.B, A3: STAGE_GROOVES.tutorial_sentinel.A3
  }
}

/** Boss kits: phase one per boss family, phase two always double time. `lead` names the lead patch. */
const drive = { k: 'x.....x.x.....x.', s: BACK, h: EIGHTHS }
const driveY = { k: 'x.x...x.x.....x.', s: BACK, d: QUARTERS, O: OFFBEATS }
export const BOSS_GROOVES = {
  sentinel_rook: { lead: 'pulse', kit: drive, kitY: driveY },
  pyro_maw: { lead: 'sync', kit: { k: 'x..xx..xx..xx..x', s: BACK, h: EIGHTHS }, kitY: { k: 'xx.xxx.xxx.xxx.x', s: BACK, d: QUARTERS } },
  tide_reaver: { lead: 'soft', kit: { k: 'x..x..x.x..x..x.', s: BACK, h: 'x-o-x-o-x-o-x-o-' }, kitY: driveY },
  volt_hopper: { lead: 'pulse', duty: 0.14, kit: { k: QUARTERS, s: BACK, O: OFFBEATS }, kitY: { k: 'x...x...x...x.x.', s: BACK, c: BACK, O: OFFBEATS, h: SIXTEENTHS } },
  basalt_titan: { lead: 'sync', kit: { k: 'x.....x...x.....', s: HALF, h: QUARTERS, t: '..............ML' }, kitY: { k: 'x.x...x...x.x...', s: HALF, O: QUARTERS } },
  ferro_blade: { lead: 'brass', slap: true, kit: { k: 'x..x..x.x..x..x.', s: BACK, h: SIXTEENTHS }, kitY: { k: 'x..x..x.x.x.x.x.', s: BACK, d: 'x..x..x.x..x..x.' } },
  mire_wraith: { lead: 'hollow', kit: { k: 'x.....x...x.....', s: BACK, h: 'x.-.o.-.x.-.o.-.' }, kitY: { k: 'x..x...x..x....x', s: BACK, d: QUARTERS } },
  gale_vixen: { lead: 'pulse', duty: 0.36, kit: { k: 'x...x...x...x...', s: BACK, O: OFFBEATS }, kitY: driveY },
  glacier_ronin: { lead: 'brass', kit: { k: 'x.......x..x....', s: BACK, r: '..o...o...o...o.', h: SOFT_HATS }, kitY: driveY },
  omega_core: { lead: 'brass', kit: { k: 'x.xx..x.x.xx..x.', s: BACK, h: EIGHTHS }, kitY: { k: 'x.xxx.xxx.xxx.xx', s: BACK, d: QUARTERS, O: OFFBEATS } }
}
export const PHASE_TWO_KIT = { k: 'x..xx..xx..xx..x', s: '..x...x...x...x.', d: QUARTERS, h: SIXTEENTHS }
export const PHASE_TWO_KIT_Y = { k: 'xxxxxxxxxxxxxxxx', s: '..x...x...x...x.', d: QUARTERS, O: QUARTERS }
