# Documentation Index

## Read order for a new model
1. `AGENTS.md`: rules, gates and where things are (under 150 lines).
2. `progress.md`: the **Now** block, then the last three entries.
3. `docs/MAP.md`: every `src/` file with its line count and header sentence, the scripts, the tests by area and the smoke scenarios. Find code with `grep -n -i <word> docs/MAP.md`; regenerate it with `npm run agents:map`.
4. The row for your area in the AGENTS.md "Where things are" table, and only the files it names.
5. `docs/next/`: the work backlog, one card per slice (planned: the orchestrator writes it after the map).

Then read ranges, not whole files: anything over 20KB is read with `grep -n` and an offset.

This repository uses an authority-based documentation structure. Start here when you need to know which docs are current, which are in-progress planning artifacts, and which are historical context only.

## Status Model
- `canonical`: current source of truth for active development
- `working`: useful planning or audit context that may lag behind runtime reality
- `historical`: preserved context with date-bound or superseded guidance
- `superseded`: intentionally replaced by another canonical doc

## If You Need X, Read Y
| Need | Read |
| --- | --- |
| Find which file holds what (every `src/` file, scripts, tests, smoke scenarios) | `docs/MAP.md` |
| Run the game and see current state | `README.md` |
| Understand repo workflow for agents | `AGENTS.md` |
| Understand contribution rules | `CONTRIBUTING.md` |
| Know which test command to run | `TESTING.md` |
| Understand the current runtime shape | `ARCHITECTURE.md`, `docs/architecture/current-state.md` |
| Understand the target modular architecture | `docs/architecture/target-architecture.md` |
| Understand boss-framework internals | `docs/architecture/boss-framework.md` |
| Understand asset and sprite workflows | `docs/content/assets.md`, `docs/content/sprites.md`, `docs/content/sprite-imagegen.md` |
| Understand content/schema contracts | `docs/content/content-schemas.md` |
| Know merge gates and release checks | `docs/testing/quality-gates.md` |
| Read or update handoff notes | `progress.md` (Now and the last entries; older entries in `docs/archive/progress/`) |
| Run or resume a build prompt | `docs/prompts/START.md`, then `npm run agents:context -- --part <part>` |
| Understand how the agents work together (chaining, seats, reviews, checks, context) | `docs/prompts/10-agent-system.md` |
| Hand work to another agent or model cheaply (cards, packets, model and risk tiers, token budgets) | `docs/prompts/11-token-efficiency.md` |
| Know what each persona owns and how it reviews | `docs/prompts/seats/README.md` |
| See every question waiting on Craig | `docs/prompts/DECISIONS.md` |
| Understand rendering, scale and HD text | `docs/architecture/rendering.md` |
| Change a tune, a sound or the mix | `docs/audio/score-v2.md` |
| Load time, memory, disk | `docs/prompts/09-footprint-and-performance.md`, `tests/perf-budget.json` |
| Understand working refactor plans and audits | `docs/working/` |
| Read historical planning artifacts | `docs/archive/` |

## Repo Map
- `src/main.ts`: Phaser bootstrap, renderer config, automation hooks
- `src/scenes/`: scene flow and gameplay integration
- `src/player/`: player runtime modules
- `src/enemy/`: enemy framework and debug/runtime helpers
- `src/boss/`, `src/bosses/`: boss framework, config, controller integration
- `src/content/`: registries, campaign data, enemy content
- `src/content/dialogue/`, `src/narrative/`: validated story content and pure dialogue playback
- `src/ui/DialogueOverlayController.ts`: blocking in-game dialogue presentation adapter
- `src/assets/`: sprite-manifest types, validation, loading helpers
- `tests/`, `src/boss/__tests__/`: automated regression tests
- `scripts/`: smoke, visual sweep, sprite tooling, import/validation helpers
- `progress.md`: canonical rolling handoff log

## Canonical Docs
| Path | Status | Scope | Purpose |
| --- | --- | --- | --- |
| `README.md` | canonical | repo | Quickstart, current state, controls, core commands |
| `AGENTS.md` | canonical | repo | Agent operating contract and handoff rules |
| `CONTRIBUTING.md` | canonical | repo | Coding methodology and merge expectations |
| `TESTING.md` | canonical | repo | Test strategy and command selection |
| `ARCHITECTURE.md` | canonical | repo | Current architectural summary and boundaries |
| `docs/architecture/current-state.md` | canonical | gameplay | Detailed current runtime shape |
| `docs/architecture/README.md` | canonical | repo | Local index for architecture docs |
| `docs/architecture/target-architecture.md` | canonical | gameplay | Target architecture and migration destination |
| `docs/architecture/boss-framework.md` | canonical | gameplay | Boss framework structure and concepts |
| `docs/architecture/repo-map.md` | canonical | repo | High-value code map for humans and agents |
| `docs/content/README.md` | canonical | content | Local index for content and asset docs |
| `docs/testing/quality-gates.md` | canonical | tools | Merge/release gates and validation expectations |
| `docs/testing/README.md` | canonical | tools | Local index for testing docs |
| `docs/content/assets.md` | canonical | content | Asset packaging and licensing guidance |
| `docs/content/content-schemas.md` | canonical | content | Current content-schema reference |
| `docs/content/sprites.md` | canonical | content | Sprite intake, slicing, naming, and manifest workflow |
| `docs/content/sprite-imagegen.md` | canonical | tools | Optional image-generation workflow and import path |
| `docs/content/derived-sprite-sources.md` | canonical | content | Temporary derived sprite-source rules |
| `docs/content/boss-sprite-guide.md` | canonical | content | Boss art production requirements |
| `docs/runbooks/agent-handoff.md` | canonical | repo | How to maintain `progress.md` handoff quality |
| `docs/runbooks/doc-maintenance.md` | canonical | repo | How to keep docs current and classify new docs |
| `docs/runbooks/README.md` | canonical | repo | Local index for operational runbooks |
| `docs/adr/README.md` | canonical | repo | ADR usage rules |
| `docs/adr/0001-runtime-modularization.md` | canonical | repo | Records the decision to modularize gameplay while keeping the game playable during migration |
| `docs/adr/0002-bundle-size-strategy.md` | canonical | repo | Records the current strategy for managing the large production bundle without destabilizing the runtime |

## Story and Design Docs
| Path | Status | Purpose |
| --- | --- | --- |
| `docs/story/story-bible.md` | canonical | Premise, world, cast, structure, order-independence rules, tokens, ending promise |
| `docs/story/script.md` | canonical (generated) | Every line the game shows, generated from `src/content/dialogue/dialogue.v2.json` by `npm run story:script` |
| `docs/story/style-guide.md` | canonical | Thirty rules for adding a line of dialogue |
| `docs/design/stage-briefs.md` | working | Per-stage blueprint for prompt 02: fiction, mechanics, enemies, mini-boss, secrets, vertical segment, radio beat, boss room, difficulty |

## Working Docs
| Path | Status | Purpose |
| --- | --- | --- |
| `docs/working/full-game-audit.md` | working | Phase 1 progression/save/stage-select contract audit |
| `docs/working/full-game-sprint-plan.md` | working | Active sprint targets, feel specs, trace contracts, and follow-up risks |
| `docs/working/refactor-plan.md` | working | Large phased refactor plan and rollback thinking |
| `docs/working/implementation-spec.md` | working | Feature-specific implementation checklist and prompt context |
| `docs/working/consultant-audit.md` | working | UX and pipeline audit findings |
| `docs/working/orchestrated-completion-audit.md` | working | Five-persona completion audit, ticket backlog, and three-shot execution plan |
| `docs/working/supervised-game-completion-plan.md` | working | Current supervised, staged plan for save, combat, content, story, visual, and release completion |
| `docs/working/enemy-ecology-and-variant-plan.md` | working | Proposed enemy families, district routines, readable variants and bounded pilot; planning only, existing STOPs remain pending |
| `docs/working/boss-animation-and-fight-rebuild-plan.md` | working | Code-based plan for grounded/intentional-aerial boss motion, action-specific animation, original sprite production, fight strategy, and arena dynamics |
| `docs/working/README.md` | canonical | repo | Local index and usage rules for working docs |
| `docs/prompts/README.md` | canonical | Completion prompt package: charter, work orders 05 to 10 (02 to 04 superseded), eval ledger, decisions, seats, handoffs. Start here to finish the game. |

## Historical Docs
| Path | Status | Replacement / Context |
| --- | --- | --- |
| `docs/archive/implementation-prompt-v2.md` | historical | Older prompt-driven implementation brief; retained for context only |
| `docs/archive/next-7-days.md` | historical | Date-bound execution plan from February 2026 |
| `docs/archive/README.md` | canonical | repo | Local index and usage rules for archived docs |

## Known Risks / Debt To Watch
- `src/scenes/Game.ts` is still the largest runtime hotspot and remains under `@ts-nocheck`.
- The production build prints Vite's 500KB chunk warning because Phaser's Arcade build is 1.09MB minified; game code is one chunk (a folder split once crashed the build at boot).
- Runtime ownership is split across legacy scene code and newer subsystem modules.
- Long-lived planning docs can drift; check status labels before following a document.

## Rules For Adding New Docs
- Add canonical docs only when they become a true source of truth.
- Put time-bound plans, audits, and implementation notes under `docs/working/` unless they are already obsolete, in which case archive them.
- Update this index whenever a doc is added, moved, archived, or promoted.

## Compatibility Notes
- The flat redirect stubs that used to sit directly in `docs/` (assets, sprites, target architecture and twelve more) moved to `docs/archive/legacy/` on 2026-10-01; its README says what replaced each one.
