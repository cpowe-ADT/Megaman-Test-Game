# v1.1 seat reviews, 2026-12-28

Five blind seats on the merged branch. No seat returned a BLOCK. Seats judged code, measurements and captures; nobody played by hand or listened.

| Seat | Finding | Outcome |
| --- | --- | --- |
| Art director | Upper sky empty in every district | Fixed, fc13786 |
| Art director | Hero lost against blue | Not reproduced at full size; the seat opened three captures |
| Art director | Small bosses, spike tint, Stage Select padding, enemies slightly dark | Left (MINOR) |
| Game director | Charge at 250/500/800/1100 ms, and a hit drops a kept charge one level | Not taken: 350/600/850/1100 and a full keep come from the audit's genre comparison. Craig's call by feel |
| Game director | Saber hits 1 and 2 may feel thin | Left for Craig's play |
| Level designer | Core climb: swap wait floods with 0.4 s to spare; surface near the high lane | Fixed, ffa3ccd: rise 20 s, top -118 |
| Level designer | Core lift can be skipped | Kept: compulsory, it drowned everyone who missed it (0 of 9 simulated climbs) |
| Level designer | Archives scraper, Weather hopper, Medicine drone stand at a pit or a jump | Fixed, ffa3ccd |
| Level designer | Tide shaft waits 6 s | Tried and reverted, 2154777: 55-tide-route's ride up the water failed |
| Level designer | Structural rocks in pairs, Medicine's first acid before checkpoint 2, Weather gunner over spikes, Transit eye by a pit, Heat Works rise | Left (MINOR) |
| Narrative designer | Iona states as fact what she asks you to prove | Fixed, c364d0f |
| Narrative designer | Cracked-wall hint too long; wall-jump hint names no button | Fixed, c364d0f |
| Narrative designer | The prologue already says WREN and OMEGA share a program | Left: Craig's taste |
| Audio director | Boss song starts under the pause menu | Fixed, c364d0f; tracing it found that the menu held only physics, fixed in 2e4e252 |
| Audio director | `title_menu.ogg` has no recorded origin | Open: unused and not shipped; delete or credit |
| Audio director | Effects may sit above the music; three loop seams are not sample-exact | Left: needs ears |

Code reviews ran inside each lane (feel, enemies, saves three times, audio, story); their fixes are the commits marked "review" in `git log`.
