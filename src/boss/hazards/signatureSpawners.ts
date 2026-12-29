import { BOSS_ROOM_VIEWPORT_WIDTH as WIDTH } from '../../content/stageArenaLayout'
import { GALE_VIXEN_BOSS_ROOM } from '../../content/stages/galeVixen'
import { MIRE_WRAITH_BOSS_ROOM, MIRE_WRAITH_ROUTE_WIDTH } from '../../content/stages/mireWraith'
import { VOLT_HOPPER_BOSS_ROOM, VOLT_HOPPER_ROUTE_WIDTH } from '../../content/stages/voltHopper'
import type { BossHazard, HazardFrame, HazardPiece, HazardSpec } from './hazardSpawners'

const channels = MIRE_WRAITH_BOSS_ROOM.channels!.map(({ x, width }) => [x - MIRE_WRAITH_ROUTE_WIDTH, x - MIRE_WRAITH_ROUTE_WIDTH + width])
const rails = VOLT_HOPPER_BOSS_ROOM.mechanics!.timedRailGroups![0].rails.map(({ x }) => x - VOLT_HOPPER_ROUTE_WIDTH)
const ledges = GALE_VIXEN_BOSS_ROOM.platforms!.filter((p) => p.type === 'oneWay').map((p) => p.y - (p.height ?? 8) / 2)
const travelMs = (distance: number, speed: number) => (distance * 1000) / speed

/** Combat milliseconds, including the tell and opening. Phase speed changes the other attacks only. */
export const SIGNATURES = {
  giga_hop: { tell: 700, active: 140, opening: 700, damage: 1, width: 36, height: 34, inset: 28, lift: 86 },
  ignition_dash: { tell: 600, get active() { return travelMs(WIDTH + this.width, this.speed) }, opening: 700, damage: 2, width: 32, height: 28, speed: 180 },
  riptide_crash: { tell: 650, get active() { return this.dive + this.splash }, opening: 800, damage: 2, dive: 280, splash: 300, lift: 120, width: 40, gap: 88, height: 160 },
  storm_grid: { tell: 750, get active() { return this.strike * 2 + this.retell }, opening: 650, damage: 2, strike: 220, /** The second dark lane can be a lane and a half away: 470 ms on foot. */ retell: 950, height: 158, switchRange: 48 },
  crustquake: { tell: 650, active: 420, opening: 850, damage: 2, gap: 96, offset: 64, height: 160, lift: 78, rise: 180 },
  vector_slice: { tell: 550, active: 1100, opening: 600, damage: 2, width: 32, height: 30, speed: 300, stop: 72 },
  toxic_slide: { tell: 650, get active() { return travelMs(channels[0][0], this.speed) + this.hold }, opening: 750, damage: 2, speed: 60, gap: 112, height: 12, hold: 300 },
  turbine_slice: { tell: 600, get active() { return travelMs(WIDTH + this.width, this.speed) }, opening: 700, damage: 2, width: 44, height: 36, speed: 220 },
  frost_draw: { tell: 550, get active() { return travelMs(WIDTH + this.width, this.speed) }, opening: 650, damage: 2, width: 64, height: 8, speed: 260, clearance: 20 },
  lockdown_pulse: { tell: 800, get active() { return this.delay + travelMs(this.drop + this.height, this.speed) }, opening: 900, damage: 2, gap: 104, shift: 56, delay: 900, speed: 200, drop: 96, height: 20 }
} as const

export type SignatureId = keyof typeof SIGNATURES

export function isSignature(id?: string): id is SignatureId {
  return !!id && Object.prototype.hasOwnProperty.call(SIGNATURES, id)
}

export function signatureAttack(id: SignatureId) {
  const { tell, active } = SIGNATURES[id]
  return { telegraph: { telegraphMs: tell, warningFx: 'glow', anchor: 'self' } as const, executeMs: active, spawns: [id] }
}

export type SignaturePose = { x: number; lift: number; facing?: 1 | -1 }
type Plan = {
  pose?: (t: number) => SignaturePose
  pieces(t: number): HazardPiece[]
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))
const unit = (n: number) => clamp(n, 0, 1)
const arc = (p: number) => 4 * p * (1 - p)
const mix = (a: number, b: number, p: number) => a + (b - a) * unit(p)

/** The preview and the live rectangle share coordinates. All coordinates here are bottom-centred. */
function strip(x: number, y: number, width: number, height: number, live: boolean, cue: HazardPiece['cue'] = 'danger'): HazardPiece {
  return {
    x, y, anchor: 'bottom', visible: width > 0 && height > 0, frame: 0, alpha: live ? 0.92 : 0.36,
    scale: 1, flipX: false, body: live ? { width, height } : null, size: { width, height }, cue
  }
}

function walls(s: HazardSpec, centre: number, gap: number, height: number, live: boolean, y = s.floorY) {
  const left = centre - gap / 2
  const right = centre + gap / 2
  return [
    strip((s.minX + left) / 2, y, left - s.minX, height, live),
    strip((s.maxX + right) / 2, y, s.maxX - right, height, live)
  ]
}

/** The lit floor of the pocket: where to stand, shown from the first frame of the tell until the strike ends. */
function refugeMark(s: HazardSpec, centre: number, gap: number) {
  return strip(centre, s.floorY, gap, 5, false, 'safe')
}

function crossing(s: HazardSpec, c: typeof SIGNATURES['ignition_dash' | 'turbine_slice' | 'frost_draw'], y: number): Plan {
  const start = s.facing > 0 ? s.minX - c.width / 2 : s.maxX + c.width / 2
  return {
    pieces(t) {
      const x = start + s.facing * c.speed * (t - c.tell) / 1000
      const piece = t < c.tell
        ? strip((s.minX + s.maxX) / 2, y, WIDTH, c.height, false, 'arrows')
        : strip(x, y, c.width, c.height, true)
      piece.flipX = s.facing < 0
      return [piece]
    }
  }
}

const plans: Record<SignatureId, (s: HazardSpec) => Plan> = {
  giga_hop(s) {
    const c = SIGNATURES.giga_hop
    const x = clamp(s.heroX, s.minX + c.inset, s.maxX - c.inset)
    return {
      pose: (t) => ({ x: mix(s.originX, x, t / c.tell), lift: c.lift * arc(unit(t / c.tell)) }),
      pieces: (t) => [{ ...strip(x, s.floorY, c.width, c.height, t >= c.tell), marker: t < c.tell }]
    }
  },
  ignition_dash: (s) => crossing(s, SIGNATURES.ignition_dash, s.floorY),
  riptide_crash(s) {
    const c = SIGNATURES.riptide_crash
    const x = clamp(s.heroX, s.minX + c.width, s.maxX - c.width)
    const side = x < (s.minX + s.maxX) / 2 ? 1 : -1
    const pocket = x + side * (c.width + c.gap) / 2
    const lift = (t: number) => c.lift * unit(t * 2 / c.tell) * (1 - unit((t - c.tell) / c.dive))
    return {
      pose: (t) => ({ x: mix(s.originX, x, t * 1.5 / c.tell), lift: lift(t) }),
      pieces: (t) => [
        ...walls(s, pocket, c.gap, c.height, t >= c.tell + c.dive),
        strip(x, s.floorY - (t < c.tell ? 0 : lift(t)), c.width, t < c.tell ? c.lift : c.width, t >= c.tell && t < c.tell + c.dive),
        refugeMark(s, pocket, c.gap)
      ]
    }
  },
  storm_grid(s) {
    const c = SIGNATURES.storm_grid
    const edges = [s.minX, ...rails.map((x) => x + s.minX), s.maxX]
    const outer = s.heroX < (s.minX + s.maxX) / 2 ? 0 : 2
    const edge = edges[outer === 0 ? 1 : 2]
    const start = s.heroX < edges[1] || s.heroX > edges[2] ? outer : 1
    const first = Math.abs(s.heroX - edge) <= c.switchRange ? (start === 1 ? outer : 1) : start
    return {
      pieces(t) {
        const round = c.tell + c.strike
        const dark = t < round ? first : first === 1 ? outer : 1
        const live = t < round ? t >= c.tell : t >= round + c.retell
        return edges.slice(1).map((end, i) => {
          const x = (end + edges[i]) / 2
          return i === dark ? strip(x, s.floorY, end - edges[i], 4, false, 'dark')
            : strip(x, s.floorY, end - edges[i], c.height, live)
        })
      }
    }
  },
  crustquake(s) {
    const c = SIGNATURES.crustquake
    const side = s.heroX < (s.minX + s.maxX) / 2 ? 1 : -1
    const refuge = s.heroX + side * c.offset
    const slam = refuge + side * (c.gap / 2 + c.offset)
    return {
      pose: (t) => ({ x: mix(s.originX, slam, t / c.tell), lift: c.lift * arc(unit(t / c.tell)) }),
      pieces: (t) => [
        ...walls(s, refuge, c.gap, t < c.tell ? 10 : c.height * unit((t - c.tell) / c.rise), t >= c.tell),
        refugeMark(s, refuge, c.gap)
      ]
    }
  },
  vector_slice(s) {
    const c = SIGNATURES.vector_slice
    const anchor = s.anchorX ?? (s.heroX < (s.minX + s.maxX) / 2 ? s.maxX - c.stop : s.minX + c.stop)
    const facing = s.heroX < anchor ? -1 : 1
    const end = facing > 0 ? s.maxX - c.stop - c.width / 2 : s.minX + c.stop + c.width / 2
    const x = (t: number) => mix(anchor, end, (t - c.tell) / travelMs(Math.abs(end - anchor), c.speed))
    return {
      pose: (t) => ({ x: t < c.tell ? s.originX : x(t), lift: 0, facing }),
      pieces: (t) => [
        { ...strip(x(t), s.floorY, c.width, c.height, t >= c.tell), marker: t < c.tell, flipX: facing < 0 },
        { ...strip((anchor + end) / 2, s.floorY - c.height / 2, Math.abs(end - anchor), 4, false, 'arrows'), visible: t < c.tell, flipX: facing < 0 }
      ]
    }
  },
  toxic_slide(s) {
    const c = SIGNATURES.toxic_slide
    const left = s.heroX < (s.minX + s.maxX) / 2
    const lo = s.minX + (left ? c.gap : 0)
    const hi = s.maxX - (left ? 0 : c.gap)
    return {
      pieces(t) {
        const reach = c.speed * Math.max(0, t - c.tell) / 1000
        const pools = channels.map(([a, b]) => {
          const start = Math.max(lo, s.minX + a - reach)
          const end = Math.min(hi, s.minX + b + reach)
          return strip((start + end) / 2, s.floorY, end - start, c.height, t >= c.tell)
        })
        return [...pools, strip(left ? s.minX + c.gap / 2 : s.maxX - c.gap / 2, s.floorY, c.gap, 5, false, 'safe')]
      }
    }
  },
  turbine_slice(s) {
    const y = [s.floorY, ...ledges].reduce((best, y) =>
      Math.abs(y - (s.heroY ?? s.floorY)) < Math.abs(best - (s.heroY ?? s.floorY)) ? y : best)
    return crossing(s, SIGNATURES.turbine_slice, y)
  },
  frost_draw: (s) => crossing(s, SIGNATURES.frost_draw, s.floorY - SIGNATURES.frost_draw.clearance),
  lockdown_pulse(s) {
    const c = SIGNATURES.lockdown_pulse
    const direction = s.heroX < (s.minX + s.maxX) / 2 ? 1 : -1
    const first = s.heroX + direction * c.shift
    return {
      pieces: (t) => [...[0, 1].flatMap((i) => {
        const local = t - c.tell - i * c.delay
        const preview = s.floorY - c.drop * (i + 1)
        const y = local < 0 ? mix(preview, s.floorY - c.drop, (t - c.tell) / c.delay)
          : s.floorY - c.drop + c.speed * local / 1000
        const gap = first + i * direction * c.shift
        const row = walls(s, gap, c.gap, c.height, local >= 0, y)
        return row.map((piece) => ({ ...piece, visible: piece.visible && y < s.floorY + c.height }))
      }), refugeMark(s, first + (t < c.tell + travelMs(c.drop + c.height, c.speed) ? 0 : direction * c.shift), c.gap)]
    }
  }
}

/** A single immutable aim snapshot supplies the motion controller, preview and Arcade zones. */
export function spawnSignature(spec: HazardSpec): BossHazard {
  if (!isSignature(spec.id)) throw new Error('Expected a signature hazard')
  const id = spec.id
  const { tell, active, opening, damage } = SIGNATURES[id]
  const plan = plans[id](spec)
  return {
    id, damage,
    pose: plan.pose ?? (() => ({ x: spec.originX, lift: 0 })),
    sample(t): HazardFrame {
      const done = t >= tell + active + opening
      const phase = done ? 'done' : t >= tell + active ? 'recovery' : t >= tell ? 'active' : 'windup'
      const pieces = t < tell + active ? plan.pieces(t) : []
      for (const piece of pieces) piece.frame = Math.floor(t / 90) % 4
      return { phase, pieces, done, pullX: 0 }
    }
  }
}
