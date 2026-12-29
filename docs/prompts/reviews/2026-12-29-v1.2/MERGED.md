# v1.2 seat review, merged (2026-12-29)

Four blind seats read commit d6a60d6. All four said FIX, none said BLOCK. Fixes are in c3da7a1. This file summarises the four reports; they were returned in the session, not saved separately.

| Seat | Severity | Finding | Answer |
| --- | --- | --- | --- |
| principal-engineer | MAJOR | A landing owed by the last attack could finish a new signature, which then ran with no warning or art (seen by trace on Volt Hopper) | Fixed: a new attack clears the owed landing (`src/bosses/BossController.ts`). No unit test: the controller needs a scene |
| principal-engineer | MAJOR | A plain hit took the boss out of its attack state, so the drawn pose vanished and Vector Slice hurt from an idle pose | Fixed in `BossStateMachine.ts`, `BossBase.ts` and the pose choice; tested in `tests/boss-break.test.ts` |
| principal-engineer | MINOR | A signature could start in mid-hop and snap the boss to the floor | Fixed: signatures need the ground |
| principal-engineer | MINOR | Last-stand pulses looked hot while harmless | Fixed: greyed while muted |
| game-director | MAJOR | The safe pocket between rock or water walls is hard to see | Fixed: the pocket's floor is lit from the first frame of the tell |
| game-director | MAJOR | Omega's second wave beat a 450 ms reaction | Fixed: the gap moves 56 px, not 72. The seat's other idea, a shorter delay, would have made it harder |
| game-director | MINOR | Frost Draw had the shortest tell (480 ms) | Raised to 550 |
| game-director | MINOR | Turbine Slice and Frost Draw share the arrow warning | Left: one is jumped and one is ducked, and the lane's height shows which |
| art-director | MAJOR | Ferro, Gale and Mire melt into their backgrounds in the strike; Frost Draw's wind-up is quiet | Bright front edge and speed lines on fast strikes, a lit top on the acid, a longer Frost Draw tell. No new blade glint |
| art-director | MINOR | `docs/content/sprite-imagegen.md` does not name the ChatGPT path | Added |
| narrative-designer | MAJOR | Three lines confuse a first-time player (Ferro's count, Ward Seven, the flights) | Rewritten, with four MINOR lines |

The art seat judged reduced strips and stills, not motion. After the fixes a simulated player with 250, 350 and 450 ms reactions cleared all ten signatures from six spots each; one Medicine trial of 180 never triggered the attack.
