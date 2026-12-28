import type { EnemyLevelMarker } from '../../enemy/types'
import type { StageHazardDefinition, HazardTiming } from '../../mechanics/hazards'
import type { RoomLockDefinition, VerticalSegmentDefinition } from '../../mechanics/roomLock'
import type { RisingLiquidDefinition } from '../../mechanics/risingLiquid'
import type { CrumbleGroupDefinition } from '../../mechanics/crumbleGroup'
import type { BreakableWallDefinition } from '../../mechanics/breakableWall'
import type { FloorGap } from '../../stage/stageGeometry'
import type { StagePlatformDefinition, LocationAnchors, StageExtensionPatch } from '../campaign'
import type { BossRoomFeatures } from '../../boss/bossRoomLayout'

/**
 * Heat Works (`pyro_maw`), the pilot stage (EVAL-P6-009; brief in `docs/design/stage-briefs.md`, segment
 * plan in prompt 02 §2.4). Twelve 448px screens before the unchanged boss room:
 *
 *   0 intro       0-448      safe landing, one slow vent, the first mine on a step
 *   1-2 teach     448-1344   first pit, a slow vent pair, then the heart room (two screens tall): the
 *                            heart tank sits on a ledge 296px from the launch ledge, so only a dash jump
 *                            reaches it; a missed jump lands on the safe floor below
 *   3-4 escalate  1344-2240  checkpoint 2 and the radio, sorting lanes with faster vents, slicers, rocket
 *                            loaders on ledges, two pits
 *   5 secret      2240-2688  the route runs over a sealed chamber; a charged shot breaks its wall (sub tank)
 *   6 midboss     2688-3648  the ante-room, then the locked catwalk room (opens once the custodian walker falls)
 *   7-9 master    3648-4544  checkpoint 3, the two-screen slag climb between two wall faces (one-way
 *                            ledges, two crumbles, vents on ledges, wall kicks the fast line, capsule
 *                            alcove at the top), then the works floor with a crumble stone over a pit
 *   10-11 preboss 4544-5376  the breather (bonus pickup, armored guard), the full-speed vent lane, the
 *                            last pit, checkpoint 4 on the landing before the boss door
 *
 * Measured on this build (2026-09-24, flat floor): a held running jump rises about 124px and covers
 * about 246px; a held dash jump covers about 336px. Every pit is under 180px; the heart gap is 296px.
 * The main ground's top is y 236; the actor ceiling is y 90 outside the two tall rooms.
 */

const FLOOR = 236
const BOTTOM = 252
const BRICK = 0x6c3520
const CATWALK = 0x8a4a26
const IRON = 0x4a2a1c

/** A raised block standing on the ground (its faces run down into the pit walls). */
function block(id: string, left: number, right: number, top: number): StagePlatformDefinition {
  return { id, x: (left + right) / 2, y: (top + BOTTOM) / 2, width: right - left, height: BOTTOM - top, type: 'solid', color: BRICK }
}

/** A one-way catwalk whose walking surface is `top`. */
function ledge(id: string, left: number, right: number, top: number): StagePlatformDefinition {
  return { id, x: (left + right) / 2, y: top + 4, width: right - left, type: 'oneWay', color: CATWALK }
}

/** A kickable wall face. */
function wall(id: string, left: number, right: number, top: number, bottom: number): StagePlatformDefinition {
  return { id, x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, type: 'wall', color: IRON }
}

const SLOW: HazardTiming = { onMs: 1000, offMs: 2200 }
const FAST: HazardTiming = { onMs: 1000, offMs: 1400 }
const CLIMB: HazardTiming = { onMs: 1000, offMs: 1600 }
const FULL_SPEED: HazardTiming = { onMs: 800, offMs: 1000 }
/** 80px at the run speed (220px/s). */
export const LANE_WAVE_STEP_MS = 364

/** A floor or ledge vent: the 16x48 flame column stands on `surfaceTop`. */
function vent(id: string, x: number, surfaceTop: number, timing: HazardTiming): StageHazardDefinition {
  return { id, kind: 'vent', x, y: surfaceTop - 24, width: 16, height: 48, damage: 2, timing }
}

/** Ground enemies spawn 51px above what they stand on and settle; fliers use their own y. */
const standingOn = (top: number) => top - 51

function enemy(id: string, typeKey: EnemyLevelMarker['typeKey'], x: number, y: number, patrol?: [number, number]): EnemyLevelMarker {
  return { id, typeKey, x, y, patrolMinX: patrol?.[0], patrolMaxX: patrol?.[1] }
}

const checkpoint = (id: string, x: number, triggerX: number, radioSequenceId?: string) => ({
  id,
  x,
  y: 40,
  triggerX,
  ...(radioSequenceId ? { radioSequenceId } : {})
})

export const HEAT_WORKS_ROUTE_WIDTH = 12 * 448
/** The mini-boss (`custodian_walker`, EVAL-P6-005): the catwalk gate opens once it falls. */
export const HEAT_WORKS_MIDBOSS_MARKERS = ['pyro_mid_custodian']

export const HEAT_WORKS_CHECKPOINTS = [
  checkpoint('pyro_start', 44, 0),
  checkpoint('pyro_mid_a', 1392, 1376, 'pyro_maw_radio'),
  checkpoint('pyro_mid_b', 3680, 3664),
  checkpoint('pyro_boss_gate', 5296, 5264)
]

export const HEAT_WORKS_FLOOR_GAPS: FloorGap[] = [
  { x: 512, width: 64 },
  { x: 1440, width: 80 },
  { x: 1760, width: 96 },
  { x: 4224, width: 176 },
  { x: 5184, width: 64 }
]

export const HEAT_WORKS_HAZARDS: StageHazardDefinition[] = [
  vent('pyro_vent_intro', 320, FLOOR, SLOW),
  vent('pyro_vent_teach_1', 656, FLOOR, SLOW),
  vent('pyro_vent_teach_2', 736, FLOOR, SLOW),
  vent('pyro_vent_sort_1', 1632, FLOOR, FAST),
  vent('pyro_vent_sort_2', 1936, 204, FAST),
  vent('pyro_vent_sort_3', 2032, FLOOR, FAST),
  vent('pyro_vent_sort_4', 2096, FLOOR, FAST),
  vent('pyro_vent_climb_1', 3936, 152, CLIMB),
  vent('pyro_vent_climb_2', 4048, -68, CLIMB),
  // V11-14: the lane's vents fire in a wave that travels right at running speed (80px every 364ms), so the fire is
  // surfed, not waited out in one gap: each vent starts 364ms after the one to its left.
  ...[4864, 4944, 5024, 5104].map((x, index) => vent(`pyro_vent_lane_${index + 1}`, x, FLOOR, { ...FULL_SPEED, phaseMs: -LANE_WAVE_STEP_MS * index }))
]

export const HEAT_WORKS_PLATFORMS: StagePlatformDefinition[] = [
  // Intro and teach.
  block('pyro_intro_step', 352, 512, 204),
  block('pyro_teach_deck', 784, 960, 196),
  // The heart: a step and a launch ledge 296px short of the heart ledge. Both ledges sit 152px over the
  // floor (a held jump rises about 127), so from below the heart is seen, never reached.
  ledge('pyro_heart_step', 840, 896, 140),
  ledge('pyro_heart_launch', 904, 960, 84),
  ledge('pyro_heart_ledge', 1256, 1312, 84),
  // Escalate: sorting lanes between loader ledges.
  block('pyro_sort_ledge_a', 1664, 1760, 188),
  block('pyro_sort_ledge_b', 1856, 1952, 204),
  block('pyro_sort_ledge_c', 2176, 2240, 180),
  // Secret: the route runs on the chamber roof; the breakable wall is its left side.
  { id: 'pyro_secret_roof', x: 2424, y: 174, width: 272, height: 12, type: 'solid', color: BRICK },
  block('pyro_secret_bulkhead', 2560, 2640, 168),
  // Mid-boss ante-room and the catwalk room.
  block('pyro_ante_deck', 2720, 2864, 204),
  ledge('pyro_ante_catwalk', 2760, 2840, 156),
  block('pyro_catwalk_step', 3280, 3344, 204),
  ledge('pyro_catwalk_a', 3424, 3504, 180),
  ledge('pyro_catwalk_b', 3560, 3640, 180),
  // Master: the climb (walls, one-way ledges, the capsule alcove), then the works floor.
  wall('pyro_climb_wall_left', 3736, 3752, -252, 140),
  wall('pyro_climb_wall_right', 4080, 4096, -150, BOTTOM),
  ledge('pyro_climb_1', 3768, 3832, 196),
  ledge('pyro_climb_2', 3872, 3952, 152),
  ledge('pyro_climb_3', 3984, 4064, 108),
  ledge('pyro_climb_4', 3872, 3936, 64),
  ledge('pyro_climb_7', 3984, 4064, -68),
  ledge('pyro_climb_8', 3872, 3936, -112),
  ledge('pyro_climb_9', 3984, 4064, -150),
  ledge('pyro_climb_alcove', 3752, 3800, -196),
  block('pyro_works_landing', 4096, 4224, 188),
  block('pyro_works_deck', 4448, 4608, 196)
]

export const HEAT_WORKS_CRUMBLES: CrumbleGroupDefinition[] = [
  {
    id: 'pyro_climb_crumble',
    platforms: [
      { id: 'pyro_crumble_1', x: 3800, y: 24, width: 64 },
      { id: 'pyro_crumble_2', x: 3908, y: -20, width: 56 }
    ]
  },
  { id: 'pyro_works_crumble', platforms: [{ id: 'pyro_crumble_3', x: 4312, y: 204, width: 48 }] }
]

export const HEAT_WORKS_BREAKABLE_WALLS: BreakableWallDefinition[] = [
  { id: 'pyro_secret_wall', x: 2296, y: 208, width: 16, height: 56, hitsRequired: 3, minChargeLevel: 1 }
]

export const HEAT_WORKS_VERTICAL_SEGMENTS: VerticalSegmentDefinition[] = [
  { id: 'pyro_heart_room', x: 896, width: 448, verticalScreens: 2 },
  { id: 'pyro_climb', x: 3648, width: 448, verticalScreens: 2 }
]

/** Starts 40px under the floor (about 1.4s to cover it), 10s (V11-14, was 14s) to 20px under the exit ledge: a ledge is 44px of jump, so it presses. */
export const HEAT_WORKS_SLAG: RisingLiquidDefinition[] = [
  { id: 'pyro_slag', x: 3752, width: 328, floorY: FLOOR + 40, topY: -130, riseMs: 10000, triggerX: 3776 }
]

export const HEAT_WORKS_ROOM_LOCKS: RoomLockDefinition[] = [
  { id: 'pyro_midboss_lock', room: { x: 3200, y: 0, width: 448, height: 252 }, gateX: 3648, defeatMarkers: HEAT_WORKS_MIDBOSS_MARKERS }
]

// Part 13e (EVAL-P13-010): y sits the v2 art's frame exactly on the surface the probe found under each anchor
// (heart_tank top 84, sub_tank/pickup_bonus top 236, capsule top -196); x is unchanged.
export const HEAT_WORKS_LOCATION_ANCHORS: LocationAnchors = {
  heart_tank: { x: 1284, y: 76.5, rest: 'ground' },
  sub_tank: { x: 2500, y: 227, rest: 'ground' },
  capsule: { x: 3776, y: -204.5, rest: 'ground' },
  pickup_bonus: { x: 4680, y: 227, rest: 'ground' },
  // Part 13e (EVAL-P13-010), the Decision: one extra life per warden stage on a detour; a short side trip on
  // the main ground, verified grounded against the real stage geometry.
  extra_life: { x: 4430, y: 228, rest: 'ground' }
}

/**
 * 18 placements: the brief's five types and the mini-boss; the camera streams each in
 * a screen ahead (`markerStreaming.ts`). The custodian walker spawns while the hero is still in the ante-room (off camera),
 * waits until the hero is in the room, and patrols the floor between the catwalk step and the gate.
 */
export const HEAT_WORKS_ENEMIES: EnemyLevelMarker[] = [
  enemy('pyro_intro_mine', 'enemy_mine_bot', 440, standingOn(204)),
  enemy('pyro_teach_slicer', 'enemy_slicer_bot', 620, standingOn(FLOOR), [596, 636]),
  enemy('pyro_teach_rocket', 'enemy_rocket_bot', 874, standingOn(196), [860, 888]),
  enemy('pyro_heart_drone', 'enemy_drone', 1120, 150),
  enemy('pyro_heart_mine', 'enemy_mine_bot', 1228, standingOn(FLOOR), [1216, 1240]),
  enemy('pyro_sort_slicer_a', 'enemy_slicer_bot', 1600, standingOn(FLOOR), [1540, 1650]),
  enemy('pyro_sort_rocket_a', 'enemy_rocket_bot', 1720, standingOn(188)),
  enemy('pyro_sort_slicer_b', 'enemy_slicer_bot', 2000, standingOn(FLOOR), [1964, 2016]),
  enemy('pyro_sort_mine', 'enemy_mine_bot', 2136, standingOn(FLOOR), [2104, 2168]),
  enemy('pyro_sort_rocket_b', 'enemy_rocket_bot', 2212, standingOn(180)),
  enemy('pyro_secret_drone', 'enemy_drone', 2520, 120),
  enemy('pyro_ante_slicer', 'enemy_slicer_bot', 2790, standingOn(204), [2736, 2848]),
  enemy('pyro_mid_custodian', 'custodian_walker', 3560, standingOn(FLOOR), [3372, 3624]),
  enemy('pyro_climb_drone', 'enemy_drone', 3920, -40),
  enemy('pyro_climb_mine', 'enemy_mine_bot', 4000, standingOn(-68)),
  enemy('pyro_works_drone', 'enemy_drone', 4320, 150),
  enemy('pyro_works_rocket', 'enemy_rocket_bot', 4560, standingOn(196)),
  enemy('pyro_pre_armored', 'enemy_armored_bot', 4760, standingOn(FLOOR), [4700, 4800])
]

/**
 * The boss room (12f wave 6, EVAL-P7-005; the brief's `pillars`): two vents on the combat profile's inner lanes
 * (`lane_vents` 0.38 and 0.62, where desperation's four vents fire too), half a cycle apart, and a pillar either
 * side of them: a one-way cap 60px up on a drawn post (not solid), so Ignition Dash runs through the pillars and
 * the hero clears it from a cap. The entry, the boss spawn and the outer lanes stay open floor.
 */
const PYRO_ROOM_X = HEAT_WORKS_ROUTE_WIDTH
const PILLAR_TOP = FLOOR - 60
const pillar = (id: string, x: number): StagePlatformDefinition[] => [
  { id: `${id}_post`, x, y: (PILLAR_TOP + FLOOR) / 2 + 4, width: 16, height: FLOOR - PILLAR_TOP - 8, type: 'passThrough', color: 0x4a2a1c },
  { id: `${id}_cap`, x, y: PILLAR_TOP + 4, width: 36, height: 8, type: 'oneWay', color: 0x8a4a28 }
]
export const HEAT_WORKS_BOSS_ROOM: BossRoomFeatures = {
  layout: 'pillars',
  platforms: [...pillar('pyro_boss_pillar_1', PYRO_ROOM_X + 132), ...pillar('pyro_boss_pillar_2', PYRO_ROOM_X + 316)],
  hazards: [
    vent('pyro_boss_vent_1', PYRO_ROOM_X + 176, FLOOR, { onMs: 1000, offMs: 1600, phaseMs: 0 }),
    vent('pyro_boss_vent_2', PYRO_ROOM_X + 272, FLOOR, { onMs: 1000, offMs: 1600, phaseMs: 1300 })
  ]
}

/** The whole Heat Works route as one patch, registered in `src/content/stages/index.ts`. */
export const HEAT_WORKS_PATCH: StageExtensionPatch = {
  width: HEAT_WORKS_ROUTE_WIDTH,
  bossSpawnX: HEAT_WORKS_ROUTE_WIDTH - 84,
  bossRoom: HEAT_WORKS_BOSS_ROOM,
  checkpoints: HEAT_WORKS_CHECKPOINTS,
  hazards: HEAT_WORKS_HAZARDS,
  midPlatforms: HEAT_WORKS_PLATFORMS,
  enemyMarkers: HEAT_WORKS_ENEMIES,
  roomLocks: HEAT_WORKS_ROOM_LOCKS,
  arena: {
    floorGaps: HEAT_WORKS_FLOOR_GAPS,
    locationAnchors: HEAT_WORKS_LOCATION_ANCHORS,
    verticalSegments: HEAT_WORKS_VERTICAL_SEGMENTS,
    risingLiquids: HEAT_WORKS_SLAG,
    crumbleGroups: HEAT_WORKS_CRUMBLES,
    breakableWalls: HEAT_WORKS_BREAKABLE_WALLS
  }
}
