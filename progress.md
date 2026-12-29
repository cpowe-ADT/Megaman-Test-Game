# Progress

The rolling handoff log for every agent (Claude, Codex, ChatGPT). Read **Now** and the last three entries; nothing older is needed by default. Older entries are verbatim in `docs/archive/progress/`. Write one entry per session with the template below; `npm run agents:check` enforces this file's budget (`tests/agent-budget.json`) and `npm run agents:rotate-progress` moves the oldest entries to the archive when it grows. Live numbers (test counts, `Game.ts` lines, budgets) come from `npm run agents:facts`; do not copy them into prose where they go stale.

## Now

- **v1.2 (boss signatures, story, attack sheets) is built** on `claude/v1.2`, on top of v1.1. Next: Craig plays it. Start at `docs/prompts/handoff/15-v1.2-bosses-story-sheets.md`.
- **v1.1 is built and gated** on `claude/v1.1-overnight` (draft PR, not merged). Craig still has the score to hear; its open list is in `docs/prompts/handoff/14-v1.1-overnight.md`; the backlog is V11-18 in `docs/prompts/14-v1.1-overnight.md`.
- Branch `codex/05a-feel-hero-camera`, pushed; PR #59 to `main` (https://github.com/cpowe-ADT/Megaman-Test-Game/pull/59). Prompt 05 is COMPLETE on `04bd3b8`. CI is green on PR #59 (run 36110503227, browser gates on Ubuntu; EVAL-P12-001 PASS). Never force-push.
- The finish work order is `docs/prompts/12-finish-the-game.md` (2026-09-25, from a six-seat audit): 12a ship the branch, 12b seven mechanics, 12c mini-bosses, 12d seven warden stages, 12e Omega, 12f boss fights, 12g story, 12h audio, 12i release. Waves 1 to 4 landed (12a to 12c, 12f, 12g, 12h, 12i pad and options; green on 9dde2e9); each lane commits on its own branch and the orchestrator verifies and merges.
- v1.0 is finished on `main` (PRs #59, #60 touch mode, #61 final fixes, then the next-model handoff). Craig paused work until a markedly stronger model arrives. **Next work starts at `docs/next/README.md`**: 24 briefs from three blind seat reviews and three ready-to-run prompts (A feel and challenge, B look and sound, C first five minutes; C first). Navigate with `docs/MAP.md` (`npm run agents:map`). Craig plays over his home Wi-Fi at the Mac's LAN address on port 4180 (`ipconfig getifaddr en0`).
- Craig plays a snapshot (`output/play-build`, launch config `omega-relay-dist` on 4180) that gates never rebuild; refresh it only after a green verify. Wait loops use `pgrep -f '[n]ode scripts/smoke-test.mjs|...'` so they cannot match themselves.
- Higgsfield: the MCP draws all art (`gpt_image_2`). Its audio models are barred for standalone music and SFX, so audio is procedural or CC0 (a download needs Craig's yes). The CLI (`higgsfield auth login`) needs Craig to approve the browser page within a couple of minutes.
- Browser gates under load: lanes run smoke at once; rerun a timeout alone. Probes must kill their `vite preview` process group: a stale server on 4190 once made `perf:footprint` measure an old build.
- Craig plays at http://localhost:4180 after `npm run build`. Standing gates: `npm run verify`, `npm run test:visual-sweep`, `npm run build` then `npm run perf:footprint`.

## Entry template (1.5KB at most)

```
- YYYY-MM-DD, <prompt part or task>, <agent and model> (e.g. Codex gpt-5, Claude Opus 5.5)
  - Changed: <what, with paths; one line per area>
  - Gates: <command> -> <result line> (<artifact path>)
  - Decisions: <D-ids raised or answered at STOPs; ledger ids moved>
  - Open: <what the next session must know>
  - Tokens: <main session and agent totals from the tool's usage; over a budget in tests/agent-budget.json, say why>
```

## Log (oldest first, newest at the bottom)

- 2026-09-24, prompt 05 part 05b, phase 5.4 hero design (5.3 and 5.7 in flight), Claude Code (Fable 5.1 orchestrating and doing 5.4 through the Higgsfield MCP; seat art-director)
  - Changed: `docs/art/style-sheet.md` (palette per biome, shipped boss silhouettes, master gpt_image_2 prompt, downscale rule) and `docs/art/hero-brief.md`; turnarounds `assets/sprites/source/player/hero_turnaround_v1_2026-09-24_{a,b,c,c2}.png` with `.prompts.md` (prompts, job ids, URLs); contact sheet `output/art-review/hero-turnarounds.png`.
  - Gates: `npm run -s gate -- agents:check` -> PASS (0 errors, Game.ts 2920) (`output/gates/agents-check.log`). Art Director review `docs/prompts/reviews/2026-09-24-5.4-hero/MERGED.md` FIX: MAJOR on C (ear fins plus face plate read as Mega Man) fixed by excluding C and redrawing C2; MINOR downscale rule added.
  - Decisions: D-014 raised (pick the hero, recommended C2); EVAL-P5-005 PASS at 77a3a23.
  - Open: STOP 5.4 waits on Craig; 5.3 (EVAL-P5-004) and 5.7 (EVAL-P5-009) workers were launched before the STOP and land as their own entries; the outline hue and gradient flattening are checked at the 5.5 cut.
  - Tokens: art-director 35087 (5 calls); one Higgsfield redraw (4 images, about 4 credits); workers reported at landing.
- 2026-09-24, prompt 05 part 05b, phases 5.3 camera and 5.7 the tutorial that teaches (5.4 in the entry above), Claude Code (Fable 5.1 orchestrating; workers game-implementer on sonnet for 5.3 and opus for 5.7, three passes each; seats game-director, game-code-reviewer four times, level-designer twice, narrative-designer, qa-eval)
  - Changed: `src/scenes/game/cameraFollow.ts` (pure follow step) and `CameraDirector` writes scroll in game pixels, `camera` block in render_game_to_text, charge ring under `reducedFlashing` in `hitFeel.ts`; tutorial six screens with `roomLocks`, `wall` faces, `src/mechanics/`, `tutorial_coach` lines and lane hints, smoke 49; smoke 18 and 40 assert the lead mid-stage; smoke 20 waits for the hero to settle.
  - Gates: `npm run -s gate -- agents:check test build` -> PASS (377 tests, Game.ts 2920) (`output/gates/`); full smoke 52/52 at df941b3 (`output/smoke-runs/2026-09-24T17-28-43-801Z`); sweep pass (`output/sweep-runs/2026-09-24T17-33-03-299Z`); footprint 22/22 (`output/perf/footprint-latest.json`).
  - Decisions: D-014 open (hero pick); EVAL-P5-004 and EVAL-P5-009 PASS at df941b3.
  - Open: CI browser gates after Craig pushes; deferred to 06 (tutorial roster, secret, crumble group, lane box over the hero, `shot-wall-kick.png` shows Iona not Rook, coach ordinals live in prose); P11-007 (Codex seat path) still skipped.
  - Tokens: workers over budget: 5.3 114K/222K/315K (79, 48, 45 calls against 40) and 5.7 170K/227K/261K (61, 22, 18 against 70, 50, 30); three code-review seats over 60K (80K, 78K, 64K: diffs of 700+ lines and Phaser internals traced); qa-eval 55K SHIP (`docs/prompts/reviews/2026-09-24-05b-qa/MERGED.md`); the 40-hd-render bisect and the scenario 20 probes were done in-session (about 40 calls) instead of a fourth worker pass, with the two one-line fixes.
- 2026-09-24, prompt 05 part 05c (5.8 playtest fixes, 5.5 hero) and 06 phase 6.P (the tutorial pilot), Claude Code (Claude Opus 5.5 orchestrating; workers game-implementer on sonnet (5.5 pipeline, 6.P engine) and opus (6.P level); seats qa-eval, game-director, art-director, principal-engineer, level-designer, game-code-reviewer)
  - Changed: HUD drawn under WebGL (BakedGraphics), overlays off the floor row, no boss framing before the fight (5.8, 6.P); WREN hero from Higgsfield (96 frames, 45 groups), cutter, coverage and PNG frame audit, developer skin retired (5.5); Drill Hangar tileset, parallax and six enemy families re-skinned, tiles drawn by `src/stage/tileSkin.ts`, tutorial rebuilt without a spike pit, smoke 49 now plays into Rook's fight on real input (6.P); overhaul audit folded into 06 and 07.
  - Gates: `npm run -s gate -- agents:check test build` -> PASS (Game.ts 2920; test pass at f817ff3); `npm run sprites:validate` -> coverage 45 hero groups, audit 96 frames, 36 Python tests OK; focused smoke 49 pass (`output/smoke-runs/2026-09-24T21-56-15-979Z`), 40, 35, 8, 21 pass (engine lane). Full smoke and sweep not run: load average 35 to 280 all afternoon from other sessions, a Docker VM and Safari.
  - Decisions: D-014, D-015, D-016 decided (Craig verbatim); D-017 raised at STOP 6.P. EVAL-P5-011 PASS; P5-006, P5-007 and P6-017..019 wait on the quiet-machine full smoke and sweep and Craig's play.
  - Open: full smoke and sweep; Rook and the eight wardens still the September sheets; lock gates still flat rectangles; the tutorial secret needs a progression change (tutorial has no pickup locations); crumble platforms do not exist; Higgsfield CLI login expired twice (MCP used); 5.6 profiles parked in `output/notes/05c-5.6-draft/`.
  - Tokens: main session large (long run, many captures read). Over budget: 5.5 pipeline worker 147K/75 calls (card 60), 6.P engine worker 225K/204 calls (card 70: a throwaway capture script), 6.P level worker 127K/53; seats 39K to 65K each (principal-engineer 65K over the 60K seat budget on a 1,000-line diff). About 40 Higgsfield generations.
- 2026-09-24/25, finish plan (D-017): Pyro Maw, combat, mini-boss, fixes, finish audit, prompt 12, Claude Code (Opus 5.5 orchestrating; game-implementer lanes on opus; seats level-designer, game-director, art-director, narrative-designer, audio-director, release-engineer)
  - Changed: Heat Works rebuilt (`src/content/stages/heatWorks.ts`); mechanics library 5 of 12 with art; combat wired (`src/combat/SwordHitRouter.ts`, reflect, combo); custodian walker (`src/enemy/custodianWalker.ts`); respawn loop fixed (`keepBodyUnscaled`); view-wide parallax and per-stage boss atlases; dist no longer ships `assets/**/source`; Higgsfield art for hero combos, VFX, mechanics v1 and v2, telegraphs, four mini-bosses; `docs/prompts/12-finish-the-game.md`.
  - Gates on 265976f: `npm run -s gate -- agents:check test build` -> `0 errors`, `# pass 475`, PASS; full smoke `56 ran`, all pass (`output/smoke-runs/2026-09-25T01-12-28-556Z`); sweep complete (`output/sweep-runs/2026-09-25T01-18-47-293Z`); `footprint: 22/22 within budget` (`output/perf/footprint-latest.json`).
  - Decisions: none raised; ledger P5-006, P5-007, P6-020 to P6-022 PASS; P12-001 to P12-004 added.
  - Open: wave 1 lanes (12a, 12b, 12f) running; STOP 6.5 after them.
  - Tokens: main session well over 1M across two contexts (the finish plan, reviews and art direction); six audit seats 47K to 81K each; lanes 140K to 360K each. Over budget for a reason: the finish plan is the change the rest of the game builds on.
- 2026-09-25, prompt 12 waves 2 to 4 merged, STOP 12f raised, Claude Code (Opus 5.5 orchestrating; game-implementer lanes on opus; narrative-designer seat)
  - Changed: 12c, 12f waves 2 to 4 (phase kits, intro and death, weapons, weakness, boss bodies, thirteen hazard spawners with Higgsfield `hazards_v1` art), 12g triggers, 12h part 2 (sound sites, music per stage and boss, pickup art), 12i pad, remap and options. Merge fixes: 6ac7a59, 0d833c3, 315d219 (shots grazing the floor fly on); Linux layout fb5e1c1, d7efc20; production fetches dialogue and the enemy catalog and ships the manifest without notes (JS 514.5 to 512.6 KB; budget 520, EVAL-P12-005).
  - Gates on 9dde2e9: `PASS verify (448s)`, `# pass 650`, `Smoke test complete: 62 ran`, 0 failed; production-build smoke 8 ran, 0 failed; sweep pass; `footprint: 22/22` (`output/evidence/12-wave4/`).
  - Decisions: D-019 (STOP 12f), D-020 (touch), D-021 (fontTools), D-022 (OMEGA's 'hold') raised; D-001 to D-012 archived. PASS: P6-004, P7-001, P7-002, P7-004, P7-010, P8-001, P8-002, P8-005, P12-004, P12-005.
  - Open: STOP 12f with D-018 (Craig plays Heat Works, Pyro Maw, Tide Reaver); then 12d, 12e, 12i; CI green waits on the next PR run.
  - Tokens: main session large (four merges, three bisects, art); lanes 244K to 394K each, one seat 54K.
- 2026-09-30, prompt 12 parts 12d (stages 3 to 8), 12e, 12f wave 5, 12i beats, Claude Code (Opus 5.5 orchestrating; game-implementer lanes; principal-engineer review seat)
  - Changed: the other seven warden stages rebuilt through the stage registry (Water, Medicine, Power, Structural, Public Archives, Transit Security, Weather; route smokes 54 to 60); the weakness break (`src/boss/bossBreak.ts`), special and charged shots x2 on bosses, no see-through blink (`src/boss/hitFlash.ts`); shots update every live shot (Set.iterate returned false); air dash keeps the dash-jump carry; the beats (`src/ui/StageClearCards.ts`, `src/ui/beats/`); the Central Core in three acts with save v6 (`src/content/omegaArchive.ts`, `src/scenes/game/OmegaActs.ts`).
  - Gates: on 381455e `PASS verify (745s)`, 69 ran, 0 failed, sweep pass, `footprint: 22/22` (`output/evidence/12d/`); on f426320 `PASS verify (759s)`, `# pass 727`, 70 ran, 0 failed (`output/evidence/12i-beats/`); on 481251a `# pass 754`, 71 ran, 70 pass, 23 timed out under load and passed alone.
  - Decisions: none raised (D-018 delegates the batch STOPs; the tag stays Craig's). P6-010 and P6-011 gate green, review half Craig's play; P8-004 PASS.
  - Open: lanes in flight: boss rooms (`output/notes/lane-12f-6-arenas.md`), release pipeline (`lane-12i-release.md`), enemy behaviour (`lane-12c-enemies.md`), logo and key art (`lane-12i-keyart.md`); then difficulty (6.8), smoke tiers (6.9), campaign smoke 47, route data out of the bundle, release. Never `cd` into a lane worktree from the main session.
  - Tokens: main session large (eight stage merges, two reviews, five lane cards); lanes 300K to 420K each, one review seat 117K.
- 2026-09-30, prompt 13 (Craig's playtest notes), Claude Code (Opus 5.5 orchestrating; lanes on Sonnet 5 and Opus; four 13a investigators)
  - Changed: 13a findings (`output/notes/13a/`); 13b shots, backdrop, music retry, Glacier fix; 13c Rook and difficulty; 13d weapons, charged forms, demo; 13e pickups v2 and placement; 13g boss intro and debriefs; 13h tiers, lint, smoke 47, StageBuilder and EnemyRuntime (Game.ts 1396), the tutorial secret, enemy respawn, docs and the playtest sheet. Real bugs found by tests: the capsule body too narrow to collect, mini-boss rooms opening without a defeat, a negative frame index in Glacier.
  - Gates: on 79f07e1 `# pass 896`, full smoke 74 of 76 with both passing alone or fixed in their scripts (`output/evidence/13-final/`); sweep pass and `footprint: 22/22`, 0 page errors on 34fdf9c; smoke 47 passes twice on e24e9d3.
  - Decisions: D-023 (Craig's notes) DECIDED; D-024 STOP 13 OPEN.
  - Open: Craig's playtest; the tag; v1.1 inputs in `docs/prompts/handoff/13-polish-from-playtest.md`.
  - Tokens: main session lean after Craig asked (Sonnet lanes from 13c on); lanes 120K to 640K each, three over their call caps; the usage limit stopped two lanes mid-run.
- 2026-10-01, close-out and next-model handoff, Claude Code (Opus 5.5 orchestrating; Sonnet lanes and seats)
  - Changed: touch mode for every scene (PR #60), the jump void in tall rooms, DASH JUMP, phone full screen (PR #61); `docs/MAP.md` with `npm run agents:map` and a drift warning in agents:check; 15 stale docs to `docs/archive/legacy/`; headers on the 20 most-imported files; `docs/next/` (briefs and prompts A, B, C).
  - Gates: `PASS test`, 913 pass; agents:check 0 errors; smoke 67, 40, 49, 50, 55, 60 pass; footprint 22/22.
  - Decisions: none open; D-024 closed the release (home Wi-Fi, no tag).
  - Open: everything in `docs/next/`; the ledger's review halves wait on Craig's play.
  - Tokens: lean: one lane per fix, three read-only seats at about 70K each for the deep dive.
- 2026-12-28, prompt 14 (v1.1 overnight), Claude Code (Opus orchestrating; eight lanes in worktrees; five blind seats)
  - Changed: V11-01 to V11-17 (areas and paths in `docs/prompts/handoff/14-v1.1-overnight.md`). Old bugs found on the way: a jump pressed as a shot or enemy passed was a wall kick in open air; the pause menu held only physics, so a boss intro played on behind it.
  - Gates: `npm run verify` on 4283bda -> exit 0, `# pass 1173`, `Smoke test complete: 76 ran, 1 skipped` (`output/smoke-runs/2026-12-28T13-05-56-044Z`); sweep exit 0, `footprint: 22/22`, 47-full-campaign pass on 17d675b.
  - Decisions: D-025 (Craig delegated the run); EVAL-P14-001 to 010 PASS.
  - Open: Craig's play and ears; rumble on a real pad; charge timing; `title_menu.ogg` origin; merge, tag and deploy are Craig's.
  - Tokens: far over the lean default on purpose ("Use the tokens. Just do it.").
- 2026-12-29, prompt 15 v1.2 (bosses, story, sheets), Claude Code (orchestrating; ChatGPT lanes through the Codex CLI; seats game-director, principal-engineer, narrative-designer, art-director)
  - Changed: ten signature attacks (`src/boss/hazards/signatureSpawners.ts`, `src/scenes/game/SignatureArt.ts`), one attack clock, boss placement (`src/bosses/BossController.ts`), attack sheets, five story beats, smokes 47, 53, 60.
  - Gates: tests `# pass 1209`; sweep exit 0; `footprint: 21/22`; 47-full-campaign passes. No single green `verify` (loaded Mac): GitHub's full tier on 698555f passes 75 of 76, and the last, 62, passes 3 of 3 here when quiet; handoff 15.
  - Decisions: D-026; EVAL-P15-001 to 006 PASS.
  - Open: Craig's play; no re-review after the seat fixes; smoke 62 and `titleReadyMs` need a quiet machine.
  - Tokens: far over the lean default on purpose (D-025, D-026).
