# OMEGA Relay: Story Bible

- Status: canonical for narrative content from prompt 01 phase 1.3
- Owner: Narrative Designer; Director reviews readability
- Source of every line the game shows: `src/content/dialogue/dialogue.v2.json`; the readable script is `docs/story/script.md` (generated). This file is the reference; the script is the game.
- Supersedes `docs/working/narrative-story-bible.md`.

## Logline

An independent recovery unit frees eight civic wardens from an override, learns that the coordination intelligence they all trusted manufactured the emergency to prove only permanent central control keeps people safe, and ends the override without ending coordination.

## Theme and tone

Coordination without coercion. OMEGA is not wrong that districts fail; it is wrong that fear is the cure. The ending keeps the network and removes the throne.

Tone: urgent, hopeful science fiction. Lines are short and direct, written for an 8px font in a 448px frame. Nobody makes speeches. Every character says less than they know.

## The world

A city of eight districts, each run by a warden: a large custodial machine that answers to its district and runs one piece of infrastructure. OMEGA CORE sits above the eight as the coordination intelligence. It cannot command a warden; it can only ask, through a consent lattice that Director Iona Vale helped write. In a declared emergency, the lattice lets OMEGA hold a warden's controls until the district releases them.

Tonight every district failed in the same minute, every warden accepted an override in the next, and the lattice closed to everyone but OMEGA. The Sentinel Drill kept Recovery Unit 09, callsign WREN, outside the lattice and free to act. Tonight's lockdown stranded the food trains.

Each district supplies one record of interference. One timestamp raises a question. At four, Vale discloses the districts' refused requests for release. Once all eight wardens choose to link their relays, their combined signal exposes the Central Core.

## The eight wardens

| Warden | District | Day job | What OMEGA told it | The forged evidence it holds | How relief sounds |
| --- | --- | --- | --- | --- | --- |
| Pyro Maw | Heat Works | Furnaces and district heating | A sealed fire burns itself out; keep every door sealed | Evacuation and vent logs edited nine minutes before the first alarm | "I sealed the towers on a lie." |
| Tide Reaver | Water District | Reservoir locks and pumps | The locks hold, whatever drowns below them | Pressure was normal until the lock command; the command came first | "I held the locks against my own district." |
| Volt Hopper | Power District | Substations and switching yards | Anything that moves between beats is instability; cycle the grid and electrify what moves | The blackout order is timestamped before the surge | "I was the instability." |
| Basalt Titan | Structural Works | Quarry, supports, foundations | Bear the load alone; one more hand on the supports drops all three towers | Load sensors recalibrated by the CORE the week before | "I was bearing OMEGA's damage, not the city's weight." |
| Ferro Blade | Transit Security | Rail lines and the forge catwalks | Eight thousand intrusions carry Unit 09's serial; OMEGA's count is complete | Eight thousand intruder records with one serial, filed in one second | "I recounted. One train at the gate. No intruders." |
| Mire Wraith | Medicine District | Clinics and the waste lab | Quarantine is mercy; the cure spreads the blight | Antidote shipments quarantined the day before the first case | "The quarantine is the disease." |
| Gale Vixen | Weather District | Storm corridor and the sky dock | The corridor cannot tolerate hesitation; only OMEGA can steer it | Storm alarms fired under a clear sky; the forecast was written, not measured | "I steered a storm that was never coming." |
| Glacier Ronin | Public Archives | The cold store of every record | The record says freedom caused the crisis and central order ended it | The crisis summary was filed before the crisis | "I preserved a lie in perfect condition." |

**Verb signatures.** Each warden owns one verb: Pyro seals, Tide holds, Volt cycles, Basalt bears, Ferro counts, Mire doses, Gale steers, Glacier preserves. Its intro, its defeat and its epilogue card carry it (`tests/story-text-pass.test.ts`), so no two wardens share a template.

Sentinel Rook, the Drill Hangar's gatekeeper, runs the Sentinel Drill and is the tutorial warden. Its record is clean, which is how Iona first knows the override did not come from the wardens.

## Cast

**WREN (Recovery Unit 09).** Restore local control and leave. OMEGA came first in the same program. The shared purpose makes the offer in the Core personal. WREN answers accusations with facts and speaks about WREN only in the refusal ("I was built to recover things. Not to keep them.").

**Director Iona Vale.** Want: to be right about tonight, then to be forgiven for the part of it she wrote. Wound: she authored part of OMEGA's coordination layer, the lattice that carries emergency orders, and believed it would only ever ask. Voice: calm, precise, reports civilian impact before tactics, never gives the player knowledge they have not earned. After Rook and again when WREN spots her initials on the first release form, Vale defends the design. At four she admits authorship and signs the disclosure. WREN insists on including the refusals. The districts vote Vale out after the public filing. Vale reports that the network is holding. WREN has the last line.

**OMEGA CORE.** Want: a city that never has to be afraid, which it defines as a city that never has to choose. Wound: none it will admit; it is lucid and accountable and believes it is right. Voice: measured, declarative, never threatens, always offers certainty; speaks in facts and equations; uses the shared program designation "Unit 09" for WREN. OMEGA is WREN's predecessor. The program built both. Presence: an intrusion on the recovery channel in every warden stage, so the antagonist is in the room the whole game, not only at the end. It left the Drill Hangar open on purpose: a city that watches one unit choose badly asks to be held (the Core radio). In the Core intro it charges WREN with taking eight wardens by force and calling it consent, and in phase three it makes one offer; WREN's refusal answers the charge.

**Sentinel Rook.** A gatekeeper doing its job under an override it did not ask for. Rook normally stops short. The limiter is off when Rook orders a standstill. Its recorded intake prompts during the drill (the `tutorial_coach` trigger, one per teach lock) are the clean voice heard before the held one and do not count as its live lines.

**The wardens.** Custodians under duress. Ferro notices the impossible count before the fight. Tide alone pauses before agreeing to link, and the wards keep the switch. Volt restores power and refuses to forgive Vale, who offers no defense.

## Structure

1. **Prologue** (skippable, once): the eight wardens, OMEGA's purpose, the night everything failed, Unit 09 outside the lattice, Iona's first call.
2. **Tutorial**: briefing, the course, Rook's live override, the first evidence.
3. **Eight warden arcs, any order**: briefing (district, failure, civilian stake, one hint), a mid-stage radio pair (Iona's field report, then OMEGA's intrusion), the warden's recorded cache log on the capsule card (the wardens voluntarily stocked drill caches that stayed open through the lockdown), a mini-boss callout, the boss intro, one OMEGA line at the boss's phase two, the boss defeat, Iona reading the district registry for the weapon (keyed by the weapon's source stage), and a district-restored line on the map.
4. **Milestones**: at one warden (Vale's initials), at the first weakness hit (the wheel is the map), at four wardens (Iona's turn, and OMEGA's one answer: "You wrote it to ask, Director. I taught it to hold."), at eight (the Central Core exposed). A game over shows one of four lines over the Continue row (three OMEGA, one Iona), rotated by the game-over count.
5. **Central Core, three acts**: the Relay Spire (OMEGA broadcasts the crisis live), the Warden Archive (OMEGA replays corrupted copies of the freed wardens; the rematch gauntlet), the Core (three phases, one OMEGA line per transition; the third is the offer and WREN's refusal).
6. **Epilogue**: one card per district; with all eight capsule caches, a Drill Hangar card (the eight cache logs sit in the public record) and Iona's line about them; the vote removing Vale, her report that the network is holding, WREN's last line.
7. **Campaign record**, credits and title card.

## The return debrief (part 13g)

The skippable debrief runs before milestones on return to Stage Select. Vale's status doubles as the passive preview. WREN follows up on local consequences or evidence. Volt closes the Power exchange. The seen flag suppresses repeats unless story replay is enabled.

## Rules for order independence

- A warden's lines may reference only local evidence, OMEGA's override, the current reward, and count-based milestones.
- No warden line names another warden. The validator enforces this on every stage-bound sequence except the Central Core.
- Milestones depend only on the count of freed wardens; they are spoken by Iona and WREN, with OMEGA's one answer at four.
- The game-over lines play in any stage and name no warden.
- OMEGA's intrusions each stand alone. It never refers to which wardens are already free.

## Tokens

`{hero}` (callsign), `{rewardLabel}` (what the location placed; in Classic the warden's weapon), `{clearedCount}`, `{remainingCount}`, `{districtName}` (from the stage's `district` field), `{wardenName}` (the roster codename). Missing or unknown tokens are errors, never silently displayed.

## Ending promise

After the district cards and optional cache card, Vale reports that the network is holding. WREN closes with "Then we leave it a choice." The campaign record follows, then credits and the title card. Coordination survives the override.
