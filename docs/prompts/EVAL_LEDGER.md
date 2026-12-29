# Eval Ledger

One row per eval id. Status is `PASS`, `FAIL`, `SKIPPED (reason)`, or `PENDING`. Never rename or delete an id; add ids if a prompt needs more. Evidence is a command and its result line, plus an artifact path, plus the commit. Review rows quote Craig's reply verbatim.

Kinds: `gate` (a command with an exit code), `audit` (a script against a budget), `review` (Craig approves at a STOP).

Machine-checked by `npm run agents:check` from prompt 05 on: the status starts with one of the four words; a PASS row cites a commit git knows in its Commit cell (a short hash is fine) and has evidence. A review row's approval lives in `docs/prompts/DECISIONS.md` with Craig's reply verbatim; cite the decision id. Rows for prompts 01 to 04 and the planning and art supplements are in `docs/prompts/archive/EVAL_LEDGER-01-04.md`; they still count for entry checks. At each prompt's exit its rows move verbatim to `docs/prompts/archive/EVAL_LEDGER-<NN>.md` the same way, so this file holds only live prompts.


## Plan v2 (2026-09-22). Prompts 02 to 04 are superseded; their pending rows stay as written and are not run.

## Prompt 06: Levels, mechanics, and enemies

PASS rows P6-002, P6-003, P6-004, P6-006, P6-012, P6-014, P6-015, P6-017, P6-018, P6-019, P6-020, P6-021, P6-022 are in `docs/prompts/archive/EVAL_LEDGER-pass-06-13.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P6-001 | gate | level v2 parity | PENDING | | |
| EVAL-P6-005 | gate | mini-bosses, smoke 43, miniboss_callout wired | PENDING | 4 of 4 archetypes and 4 skins (custodian walker; relay turret nest, Ferro skin; sentry twins, Gale skin; drill serpent; walker skins Basalt and Glacier), `tests/miniboss-roster.test.ts`, smoke 43 a row per room in `miniboss_lab` (96456e6..62675c5); `npm run -s gate -- verify` on 6ac7a59 -> `PASS verify (402s)`, `Smoke test complete: 59 ran`, 0 failed (`output/smoke-runs/2026-09-25T05-33-58-145Z`); left: stage placement and callouts (12d), the large drop (12h-2), mini-boss HP resets when the hero dies; the large health drop (heal 6) replaces the small capsule on a mini-boss defeat (6db94e0, `output/evidence/12-wave3/pickups-contact.png`) |  |
| EVAL-P6-007 | gate + review | nine tilesets and backgrounds, zero placeholder skins | PENDING | | |
| EVAL-P6-008 | gate | twelve enemy families original; frame audit | PENDING | | |
| EVAL-P6-009 | gate + review | Pyro Maw pilot to budget; Craig plays | PENDING | built 2026-09-25: 12 screens, 20 placements of 5 types, 13 vents, 5 pits, 4 checkpoints, 3 secrets; 448 tests; smoke 40, 42, 49, 50 `output/smoke-runs/2026-09-25T00-08-32-926Z`; mini-boss is stand-ins until P6-005; Craig has not played it | |
| EVAL-P6-010 | gate + review | nine non-Omega stages pass audit and lint | PENDING | all eight warden stages rebuilt to the Heat Works standard through the stage registry (804c87e): Water, Medicine, Power, Public Archives, Structural Works, Transit Security, Weather (each 12 or 13 screens, its two mechanics, a defeat-locked mid-boss room with its callout, two gated secrets and the capsule, 18 or more placements, four checkpoints, a route smoke 54 to 60); the gate on 381455e -> `PASS verify (745s)`, `# pass 722`, `Smoke test complete: 69 ran`, 0 failed (`output/smoke-runs/2026-09-30T16-01-45-536Z`), sweep pass, `footprint: 22/22` (`output/evidence/12d/`); the review half is Craig's play (D-018 delegated the batch STOPs); boss rooms run in 12f wave 6 |  |
| EVAL-P6-011 | gate + review | Omega in three acts | PENDING | the Central Core in three acts (`src/content/stages/omegaFortress.ts`, `src/content/omegaArchive.ts`, `src/scenes/game/OmegaActs.ts`; save v6 with its v5 step, `tests/omega-save-migration.test.ts`); the principal-engineer review's five findings fixed (5c61cd8, 173d1d0); gate green on 481251a and in `PASS verify (982s)` on 912fa4a, 72 ran, 0 failed (`output/evidence/13-wave/verify-912fa4a.log`); supersedes EVAL-P2-007; left: the review half, Craig's play | |
| EVAL-P6-013 | gate | sweep v2 assertions; audit and lint in verify | PENDING | | |
| EVAL-P6-016 | gate + review | eight warden base sheets regenerated (idle, move, attack, hurt, death) with a grounding capture per boss | PENDING | | |

## Prompt 07: Bosses, weapons, and story

PASS rows P7-006 are in `docs/prompts/archive/EVAL_LEDGER-pass-06-13.md`.

PASS rows P7-001, P7-002, P7-004, P7-008, P7-010 are in `docs/prompts/archive/EVAL_LEDGER-pass-07-08-12.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P7-003 | gate + review | intro and death presentation; smoke 44 | PENDING | gate green on 6ac7a59 (6233a5e, merge fix 6ac7a59): WARNING 1000 ms, name card 1200 ms, bar fill 18 ticks over 900 ms, death hit-stop 20 frames, 8 bursts, boss gone at 1533 ms, dialogue at 2433 ms; smoke 44 in `output/smoke-runs/2026-09-25T05-33-58-145Z`; review waits on Craig's play | |
| EVAL-P7-005 | gate + review | all ten fights; 44 across the sweep | PENDING | all eight warden boss rooms built as stage data (227c436 to c883075; `src/boss/bossRoomLayout.ts`, `tests/boss-room-layout.test.ts`, smoke 39 with a channel room and the Gale shaft); the sweep passes every fight (`2026-09-30T17-03-54-444Z`, 10 of 10); left: Craig plays the fights |  |
| EVAL-P7-007 | gate + review | every sequence id consumed; Craig reads the script | PENDING | text pass A1-A6 and the panel text conditions done (verb stems 24/24, Central Core, Iona contractions; `tests/story-text-pass.test.ts`); left: item 12 needs a validator change, Craig reads the script, the new triggers (P7-009); item 12 done (e020edb: OMEGA answers Iona at milestone 4, the validator accepts it); the narrative seat's major on that line's verb 'hold' goes to Craig with the script read (`docs/prompts/reviews/2026-09-25-12g-story-lines/`) |  |
| EVAL-P7-009 | gate + review | seven new dialogue triggers with fixtures, coverage, consumers and smoke assertions; water margin pilot | PENDING | items 8 to 13 as before; item 14, the Water District pilot: after the checkpoint intrusion the shaft's low-water line sits one notch higher (`lowYFlagged` 186, `src/mechanics/waterLevelGate.ts`, `tests/tide-reaver-stage.test.ts`, smoke 55) (75da664); `PASS verify`, 74 ran, 0 failed on b70afe5 (`output/evidence/13-wave/verify-b70afe5.log`); left: Craig's review |  |

## Prompt 08: Audio, presentation, and release

PASS rows P8-006, P8-007, P8-008, P8-011 are in `docs/prompts/archive/EVAL_LEDGER-pass-06-13.md`.

PASS rows P8-001, P8-002, P8-004, P8-005 are in `docs/prompts/archive/EVAL_LEDGER-pass-07-08-12.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P8-003 | gate + review | pixel font; four screens | PENDING | the pixel font (17a83ba to d745442) and the four screens: logo, loading screen, Title attract, Stage Select district previews and flip, eight story panels, Reduced Flashing (a3290f0; `tests/keyart-screens.test.ts`); `PASS verify (856s)` 74 ran on 94ec04b and the sweep complete; left: Craig looks at the four screens |  |
| EVAL-P8-009 | review | Craig's playtest sheet | PENDING | `docs/playtest/v1.0-checklist.md`: every stage, boss, weapon, beat and menu with a box and what good looks like (6ec168f); left: Craig plays with it (STOP 13) |  |
| EVAL-P8-010 | gate | live URL after the tag | PENDING | | |

## Prompt 09: Footprint and performance

Complete; rows moved verbatim to `docs/prompts/archive/EVAL_LEDGER-09.md` on 2026-09-24.

## Prompt 10: The agent system

PASS rows P10-001 to P10-008 are in `docs/prompts/archive/EVAL_LEDGER-10.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P10-009 | review | (10b) retro at each prompt exit proposes at most one rule change as a DECISIONS row | PENDING | `npm run agents:retro -- --prompt 10` -> `output/retro/10.md: 9 ledger rows, 3 score rows, 2 decisions, 3 progress entries`; the first docs-steward retro proposal runs at 05's exit (with P11-008) | |

## Prompt 11: Token efficiency

Rows P11-001 to P11-008 (005, 007 and 008 PENDING; outside prompt 12's exit gate) are in `docs/prompts/archive/EVAL_LEDGER-11.md`.

## Prompt 12: Finish the game

PASS rows P12-001, P12-002, P12-003, P12-004 are in `docs/prompts/archive/EVAL_LEDGER-pass-07-08-12.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P12-005 | audit | the JS budget holds the finish features: `jsGzipKB` 510 -> 520 -> 545 (a raise needs this row) | PENDING | wave 4 (boss bodies, twelve spawners, pad and remap) measured 514.5 KB after the dialogue left the bundle (e71e3ec, -10 KB); the enemy catalog and manifest notes followed (-2.2 KB), leaving 512.3 KB; the rest is new code, so 520 (+2%) until part 12d loads stage data per stage, then the ceiling comes back down; `footprint: 22/22 within budget, 0 page errors` on 9dde2e9, `static.jsGzipKB 512.6 / 520` (`output/evidence/12-wave4/footprint-9dde2e9.json`); then the seven rebuilt stages carried it to 525.3 KB on 0ed1739 (Transit Security; about 3 KB of route data per stage, Weather and the Central Core still to come): 545 for now, and part 12i moves each stage's route data out of the bundle to load with its stage (as the dialogue and enemy catalog do), then lowers the ceiling; PASS when footprint is 22/22 on the verified head; 2026-09-30 prompt 13: `jsGzipKB` 545 -> 550 and `distTotalMB` 9.5 -> 9.8 for the charged weapon art, the pickup v2 atlas, the boss intro and the weapon demo (the 13d lane measured 546.4 KB and 9.59 MB); 13h moves the stage route data out of the bundle and lowers both |  |

## Prompt 13: Polish from the playtest (D-023)

PASS rows P13-001, P13-002, P13-003, P13-004, P13-005, P13-007, P13-010, touch-v2 are in `docs/prompts/archive/EVAL_LEDGER-pass-06-13.md`.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P13-006 | gate + review | Rook tuned: 30 to 40 s to kill; Craig plays | PENDING | Rook 60 HP, contact and hop damage 1, wind-ups 400/700 (phase two 300/560), stomp 520, phase two at 40% x1.1, desperation at 15% x1.15; 37.5 s to kill against Pyro Maw's 75 (4c1e44f, `tests/boss-roster.test.ts`); `PASS verify`, 74 ran, 0 failed on b70afe5 (`output/evidence/13-wave/verify-b70afe5.log`); left: Craig plays it |  |
| EVAL-P13-008 | gate + review | a charged form per weapon with its art | PENDING | a charged form per weapon (its own projectile, double cost, x3 on bosses, the aura in the weapon colour), `weapons_charged_v1` from Higgsfield, credited; `PASS test`, 896 pass, and the full smoke 74 of 76 on 79f07e1 with 50 passing alone and 33b fixed in the script (e24e9d3) (`output/evidence/13-final/verify-79f07e1.log`); left: Craig plays them |  |
| EVAL-P13-009 | gate + review | pickup art v2 from Higgsfield, credited | PENDING | pickups v2 from Higgsfield at native size (distinct health and energy shapes, helmet extra life, lettered sub tank, amber capsule, gold bonus), credited in `free-source-attribution.v1.json`; `PASS test`, 896 pass, and the full smoke 74 of 76 on 79f07e1 with 50 passing alone and 33b fixed in the script (e24e9d3) (`output/evidence/13-final/verify-79f07e1.log`); left: Craig looks |  |
| EVAL-P13-011 | review | blind art review of the new art and top-of-segment captures | PENDING | the art audit found every district drawn (`output/notes/13a/13a-art-audit.md`); the sweep passes all ten stages on 34fdf9c (`output/evidence/13-final/sweep.log`); left: the look of the new art is Craig's playtest |  |
| EVAL-P13-012 | gate + review | boss intro on entering a stage | PENDING | `BossIntro` scene: the intro pose at 2x, the typed name, district and element, a procedural sting (37347f8, `tests/boss-intro-logic.test.ts`, smoke 45); `PASS test`, 896 pass, and the full smoke 74 of 76 on 79f07e1 with 50 passing alone and 33b fixed in the script (e24e9d3) (`output/evidence/13-final/verify-79f07e1.log`); left: Craig plays it |  |
| EVAL-P13-013 | gate + review | weapon demo after the WEAPON GET card | PENDING | the weapon demo after WEAPON GET: plain then charged shot at a dummy, typed name and use, 4.6 s, Enter skips, a procedural `weapon_get` sting (8a78d4f, `tests/weapon-demo.test.ts`); `PASS test`, 896 pass, and the full smoke 74 of 76 on 79f07e1 with 50 passing alone and 33b fixed in the script (e24e9d3) (`output/evidence/13-final/verify-79f07e1.log`); left: Craig plays it |  |
| EVAL-P13-014 | gate + review | return lines after every warden clear | PENDING | a debrief of two or three lines on every warden return, before milestones, order-independent (37347f8, `tests/district-debrief.test.ts`); `PASS test`, 896 pass, and the full smoke 74 of 76 on 79f07e1 with 50 passing alone and 33b fixed in the script (e24e9d3) (`output/evidence/13-final/verify-79f07e1.log`); left: Craig reads them |  |

## Prompt 14: v1.1 (D-025)

Evidence paths are in the lane worktrees' `output/`; the exit run on the merged branch is P14-009.

| Id | Kind | What passes | Status | Evidence | Commit |
| --- | --- | --- | --- | --- | --- |
| EVAL-P14-001 | gate + review | V11-01 to V11-04: movement, charge, core bugs, last life, rumble | PASS | smokes 13d, 13f, 59, 67 in P14-009; lane code reviews; Game Director `docs/prompts/reviews/2026-12-28-v1.1/MERGED.md` | 2e4e252 |
| EVAL-P14-002 | gate + review | V11-05, V11-06: enemies that work, placements retuned, all routes green | PASS | `tests/enemy-beats.test.ts`, `tests/enemy-placement.test.ts`; stage routes in P14-009; lane code review | 131b6d6 |
| EVAL-P14-003 | gate + review | V11-07 to V11-09: save backup, records, menus, fewer presses; two save reviews | PASS | three save reviews, fixes to f56c279; menu and save smokes -> pass (`output/smoke-runs/2026-12-28T12-45-46-122Z`) | f56c279 |
| EVAL-P14-004 | gate + review | V11-10, V11-11: HUD rails, checkpoint pill, weather, window fill, fades | PASS | P14-009 smokes and sweep; Art Director `docs/prompts/reviews/2026-12-28-v1.1/MERGED.md` | fc13786 |
| EVAL-P14-005 | gate + review | V11-12: hero lift, backdrops, wind and water, Omega re-cut | PASS | P14-009 smokes and sweep; Art Director `docs/prompts/reviews/2026-12-28-v1.1/MERGED.md` | fc13786 |
| EVAL-P14-006 | gate + review | V11-13: composer v2, a song per screen, sound set v2; budgets raised with reasons | PASS | smoke 66 and footprint in P14-009; Audio Director `docs/prompts/reviews/2026-12-28-v1.1/MERGED.md` (measured, not heard: Craig listens) | c364d0f |
| EVAL-P14-007 | gate + review | V11-14 to V11-16: levels, lift, hints and story | PASS | stage tests, content:lint, smokes 49 to 61; Level and Narrative Designers `docs/prompts/reviews/2026-12-28-v1.1/MERGED.md` | 21547773dd |
| EVAL-P14-008 | gate | browser gates stop on a taken port; 13f covers the touch overlay again | PASS | `tests/port-guard.test.ts`; 13f, 50, 23, 40 pass (`output/smoke-runs/2026-12-28T08-23-56-715Z`) | 362895e |
| EVAL-P14-009 | gate | exit: `verify`, sweep and `perf:footprint` on the merged branch | PASS | exit 0, `# pass 1173`, `Smoke test complete: 76 ran, 1 skipped` (`output/smoke-runs/2026-12-28T13-05-56-044Z`); sweep exit 0 (`output/sweep-runs/2026-12-28T12-57-14-662Z`); `footprint: 22/22`; 47-full-campaign passes (`output/smoke-runs/2026-12-28T12-59-10-723Z`), last three on 17d675b | 4283bda |
| EVAL-P14-010 | audit | budgets raised for the score (D-025): dist 9.8 -> 17 MB (28 songs of 60 to 90 s, not 32 s loops), boot audio 16 -> 20, stage audio 16 -> 28; boss audio lowered 64 -> 40 | PASS | lane F: dist 16.19, boot 19.34, stage 24.66 (Mire about 27.5 by calculation), boss 20.57; `jsGzipKB` settled 552 -> 570 (564.7 measured: enemies, menus, skies, levels); `footprint: 22/22` (`output/perf/footprint-latest.json`) | 21547773dd |
| EVAL-P15-001 | gate | V12-01 to V12-05: one attack clock, honest warnings, difficulty scales boss health | PASS | `tests/boss-projectile-controller.test.ts`, `tests/boss-break.test.ts`, `tests/boss-roster.test.ts`; `# pass 1209`, `# fail 0` | 6114301bb62f |
| EVAL-P15-002 | gate + review | V12-06: one signature per boss, warned, dodgeable, on the floor | PASS | smoke 53 plays all ten from the landing frame, floor gap 0 (`output/smoke-runs/2026-12-29T19-52-58-385Z`); the old code fails it by 8 px; a simulated player at 250, 350 and 450 ms clears all ten; `docs/prompts/reviews/2026-12-29-v1.2/MERGED.md` | a69c868 |
| EVAL-P15-003 | gate + review | V12-07: five beats, seventeen lines | PASS | content:lint 0 failures; Narrative Designer in `docs/prompts/reviews/2026-12-29-v1.2/MERGED.md` | c3da7a1 |
| EVAL-P15-004 | gate + review | V12-08: a drawn pose per boss attack, loaded with the boss | PASS | `sprites:validate` OK, 36 Python tests; smoke 53 sees each `atlas_<boss>_attacks`; sheets 1.19 to 0.44 MB, pixels compared (`scripts/sprites/pack_png.py`) | 1342ec9 |
| EVAL-P15-005 | gate | V12-09: PR 63's checks run on the pinned runner; smokes 47 and 60 no longer race the clock | PASS | PR 63: 3 passing, 1 skipped; 60 passes 3 of 3; 47-full-campaign passes (`output/smoke-runs/2026-12-29T19-45-43-471Z`) | 1342ec9 |
| EVAL-P15-006 | audit | `jsGzipKB` 570 -> 575 (D-026) for the ten signature attacks | PASS | 571.4 measured (`output/perf/footprint-latest.json`); dist 16.7 of 17 MB; `footprint: 21/22`: only `titleReadyMs` is over, by machine load (an older build on the same Mac reads 2584 and 3191 ms, v1.2 2570 and 2761) | 1342ec9 |
