# Boss Framework (Data-Driven)
- Status: canonical
- Owner scope: gameplay
- Last reviewed: 2026-03-06

## Files
- `src/boss/framework/types.ts`: Core contracts (`IBoss`, `IAttack`, `BossContext`, `DamageEvent`, `HitResult`, config types).
- `src/boss/framework/BossStateMachine.ts`: State graph and guarded transitions.
- `src/boss/framework/AttackModules.ts`: Timed attack lifecycle (windup -> active -> recovery).
- `src/boss/framework/BossAttackController.ts`: Attack selection, cooldowns, anti-repeat, range checks, panic choice.
- `src/boss/framework/BossDamageController.ts`: Hurtbox/hitbox damage pipeline, resistances, i-frames.
- `src/boss/framework/BossPhaseController.ts`: HP threshold phase logic and per-phase multipliers/weight overrides.
- `src/boss/framework/BossUIBinder.ts`: Boss HP -> HUD binding with smooth fill.
- `src/boss/framework/ArenaController.ts`: Intro lock and death unlock hooks (doors/music/reward).
- `src/boss/framework/BossBase.ts`: Reusable orchestration layer implementing `IBoss`.
- `src/boss/framework/bossDefinitionMapper.ts`: Maps roster blueprints into framework runtime definitions/attack patterns.
- `src/boss/config/volt_golem.json`: Sample boss data.
- `src/boss/config/index.ts`: Config registry lookup.
- `src/bosses/BossController.ts`: Phaser runtime adapter that bridges `BossBase` with scene events/sprite/physics.
- `src/scenes/Game.ts`: Integration points (boss config override, UI binder, damage pipeline and debug hooks).

## How To Add A New Boss
1. Add a new JSON in `src/boss/config/<boss_id>.json` using the same schema as `volt_golem.json`.
2. Register it in `src/boss/config/index.ts`.
3. Launch with query override: `/?bossConfig=<boss_id>&bossId=sentinel_rook`.
4. For Stage Select integration, map this config to a roster entry and pass it through scene data.

## How To Add A New Attack Type
1. Extend `BossAttackDefinition['type']` in `src/boss/framework/types.ts`.
2. Add lifecycle behavior in `src/boss/framework/AttackModules.ts` (if timing behavior differs).
3. Register a hazard in `src/boss/hazards/hazardSpawners.ts` or a shot in `src/boss/shotPlan.ts`.
4. Add/adjust tests under `src/boss/__tests__/`.

## Room signatures (V12-06)

Each roster entry calls `signatureAttack` once. Its spawn ID selects a row in
`src/boss/hazards/signatureSpawners.ts`. The attack is available in every phase.
After two other starts, the next selection takes priority over panic, deck order and cooldown.
`TimedAttackModule` preserves real combat milliseconds for these attacks at every phase speed.

At entry, `BossMotionController` locks the hero position, current anchors and arena bounds.
The same object supplies the pose and the hazard sample. The projectile controller clears old
shots and spawns the hazard immediately. Its pending entry holds the charge glow only.
`BossHazards` replaces earlier hazards, draws the sampled warning, and moves the damage zones.
Game updates hazards just before the brain, so they sample the running clock plus that frame's delta.
A break drops the snapshot. Recovery clears the zones and holds the boss in shooting range.

During a signature, ordinary boss contact deals zero. The boss's hurtbox stays available.
Room vents, rail arcs, acid beds and desperation pulses keep their timers, with overlap checks
masked through the opening. The adapter restores checks on completion, interruption or cleanup.
This prevents a second damage source inside a marked refuge. The stage art can still animate.
The floor, channels, walls, caps, ledges and conveyors remain in play.

| Attack | How to avoid it | Opening (ms) |
| --- | --- | ---: |
| Giga Hop | Step outside the 36 px landing mark before the 500 ms hop ends. The wall inset leaves only about 51 px of running after reaction. | 700 |
| Ignition Dash | Jump the 28 px flame front or stay on a 60 px pillar cap. | 700 |
| Riptide Crash | Move into the 88 px pocket beside the locked dive. Jump out of a channel if needed. | 800 |
| Storm Grid | The two installed rail centres divide the floor into three lanes. Follow the dark lane on both strikes. | 650 |
| Crustquake | Cross the crack into the 96 px refuge. The slam lands outside it. | 850 |
| Vector Slice | Bait the lit anchor and jump or retreat into the final 72 px. | 600 |
| Toxic Slide | Reach the marked 112 px outer bank as acid spreads from both channels. | 750 |
| Turbine Slice | Change height. The arrows follow the floor or the nearest of the two shaft ledges. | 700 |
| Frost Draw | Duck under 20 px of clearance. The proposed 36 px cleared both standing (22 px) and crouching (18 px). | 650 |
| Lockdown Pulse | Follow the two previewed 104 px gaps, 72 px apart. | 900 |

Storm Grid moved out of desperation. Rail Shot now carries the locked bolt and floor orb.
Serpent Stream and Lance Volley enter in phase two. The fixed-time signatures stay in the kit
when their paired moves retire or speed up.

### Fairness model

`tests/boss-signature-fairness.test.ts` samples every 60 Hz frame from rest through the opening.
It checks a continuous input sequence and a no-input run from each standing surface every 8 px,
including the gate, walls, edges and channel beds, in both directions and at every phase speed.
The model uses player body profiles, acceleration, 220 px/s running, held-jump gravity, terminal
speed, one-way landings, solid sides and ceilings, and conveyor carry. No inputs arrive for 250 ms.
It uses axis-aligned integration and scripted inputs, omitting Phaser separation tolerances,
wall adhesion, coyote time, jump cuts, combat and animation. The ice case crouches from rest.
The test covers a single signature with room damage masked as above. A separate adapter test
checks the masking, zone lifetime and cancellation with scene doubles. Live animation, input
latency and the transition back to stage hazards still need play review.

## Debug / Verification Hooks
- Runtime debug object: `window.bossDebug`
  - `bossDebug.damage(5)`
  - `bossDebug.unlockIntro()`
  - `bossDebug.hp()`
- Render text output includes boss HP/phase in `window.render_game_to_text()`.

## Grounding Contract (feet on the floor)

A boss is a Phaser Container with one sprite child. Arcade places a container body at
`container.y + offset.y - displayOriginY`, and a container's display origin is half its size, so a
body offset derived from the sprite origin alone leaves the body about 20px below the drawn feet.
The body then rests on the floor while the art floats above it. The contract:

- `src/bosses/bossBodyAlignment.ts` measures the feet row of the first idle frame (lowest opaque
  row, cached per atlas) and computes the body offset so `body.bottom === y + contactOffsetY`,
  centred on `x`. Pure functions, unit-tested in `tests/boss-body-alignment.test.ts`.
- Between attacks every boss keeps gravity on, hover bosses included. `hover_to` and `dive_to`
  attacks lift them; gravity brings them back.
- `BossController.getGroundReport()` (also `window.bossDebug.groundReport()` and
  `bossState.runtime.ground` in `render_game_to_text`) reports `feetY`, `bodyBottom`,
  `feetToBodyGap`, `grounded`, `allowGravity`, the motion intent and lifecycle phase.
  `feetToBodyGap` must be 0 whenever `grounded` is true.
- Gates: smoke scenario `39-boss-grounded` (tutorial boss settles on spawn and stays aligned
  through a fight) and `npm run test:visual-sweep`, which fails any warden whose grounded samples
  have a gap over 1px or who never touches the floor during the sample window.
- Sword hits test against the aligned body rectangle, not the container's display size.
