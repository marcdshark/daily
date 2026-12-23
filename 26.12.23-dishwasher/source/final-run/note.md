# The final search, written and run by Claude Opus 5.6

Machine as given in `../run/machine.mjs` (Bosch SMS40E12EU). Simulation, scorer and search are new code: `dish.mjs`, `search.mjs`. Drawn jets, one turn, 192 cells across a face, 5,760 arm steps.

| Load | Hit by water | On screen | Other builder's run |
|---|---|---|---|
| Winner | 63.196% | 63% | 61.614% (another load) |
| Facing the centre | 36.074% | 36% | 36.013% |
| Alternating | 35.979% | 36% | 35.924% |
| Angled in | 30.899% | 31% | 21.656% |
| In a circle | 23.325% | 23% | 17.836% |

- Wall, in the order tried: 45.8, 49.8, 59.2, 46.4, 57.7, 22.0, 43.2, 54.1, 39.8, 51.0, 53.9%.
- Margin: 27.1 points over the best published load, 4.0 over the best wall load.
- 120,000 loads scored, 115,670 distinct. All of them stand; no two poses of one size and lean are within 4 mm and 3 degrees of each other. Another 265,104 were thrown out because plates touched.
- Time: 21 s to the end of the search, 39 s with exports, 5 of 10 cores.
- Rounding: on a grid twice as fine both ways, the five are 63.234, 36.083, 36.007, 30.899 and 23.320%. All round the same.

## The two checks (ticket 02)

- **Jet angles**, 20 random sets, 10 mirrored: the winner beats that set's best published load in 19 of 20. Middle margin 16.5 points, worst -9.4 (set 4, clockwise: 25.0% against 34.5% for Alternating). Middle sets: 57.3 against 41.2% (Facing the centre), 50.4 against 33.6% (Angled in).
- **Without the upper nozzle**: winner 60.0%, Facing the centre 35.8%, Alternating 35.7%, Angled in 30.9%, In a circle 20.3%. The winner stays.
- Assumed tilts and 6 degrees either way, plates shifted up to 3 mm: ahead in 75 of 75 pairs.

## Against the other builder's work

- `check.mjs`, copied unchanged into `verify/`: 16 exports and 490 sample loads, 0 failures.
- My scorer on the other builder's exports (winner, four published, wall-04): the same score and the same hit step in every cell.
- Facing the centre and Alternating: same positions. The 0.06 point difference is my finer arm step.
- Angled in and In a circle differ because of what counts as standing. The other run accepts any wire within 3 mm, behind the plate too. Mine lets the plate tip and swivel until two wires touch it on the side it leans to, one each side of its middle. Angled in stood upright at 23 degrees there; at rest it leans and turns to 17. The circle is a different set of plates.
- By my rule 4 of the 12 plates in the other run's winner never come to rest. `held.mjs` checks all 6,072 plates exported here: all held, none touching.

## Assumed

- Everything `changes.md` lists for the machine: every jet angle, spin direction, prong size and spacing, arm height, wire layout, the one upper nozzle.
- **Jet width**: the given machine has 3 degrees each side of the axis, so a round jet is 6 degrees across, not "3 degrees wide" as `changes.md` says. With jets half as wide: winner 36.1%, Facing the centre 18.7%, Alternating 18.6%, Angled in 15.9%, In a circle 12.6%.
- The plate's foot stays where it was put: no sliding or rolling. Flat plates. No splash, run-off or time. No row folded.
- Line loads lean the way that scores better, dirty side down. The other way: Facing the centre and Alternating 22.0%, Angled in 19.7%.

## In a circle

Closest standing version found: every plate within 15 degrees of facing the middle, up to 7 cm off a true oval, two plates inside the ring. Three earlier drawings scored 26 to 30%; this one was chosen for closeness, not score. It was never the best published load.

## The winner from above

Loose and uneven, yes. 1 of 12 plates is within 17 degrees of the slot direction (5 of 12 in the other run). Eight stand 19 to 39 degrees off it, three more than that.

## Use

- `node search.mjs 6000`, `node checks.mjs`, `node held.mjs`, `node verify/check.mjs`. Same code, same result.
