# What the proofs found

This is about commit 06d04f9 (1c148e3 in main), all 346 components, 24 December 2026. The numbers belong to that state and do not follow later changes. [Proofs](PROCESS.md#proofs) says how to run the tool and what an answer means.

**What "proved" means here.** It holds for every allowed input in exact real numbers. That is not floating point. Lists have 1 to 3 elements, or up to 12 where a component needs more. It is about our formulas and not about whether we read the text rightly. "Not proved" says nothing, neither good nor bad.

These proofs are about the components alone. That a program follows one of them is another question: [a proof in Lean](../fast/proof/README.md) answers it for the hourly heat balance and the need of the fast engine.

## In short

- 28845 questions: 27957 proved, 84 findings, 44 counterexamples, 760 not proved. 241 of the 346 components have no open question.
- **Two faults of ours**, one in chosen formulas and one in an option that is not chosen. No result changes with the first correction, except that a refusal goes away.
- **No new gap or contradiction in the printed text.** The printed cases that no input reaches were all in our readings already.
- **Six inputs that `domain` allowed and that cannot exist.**
- **All of them are corrected since.** The text below says how. Still open are the options that give no result.

| Question | Proved | Finding | Counterexample | Not proved |
| --- | ---: | ---: | ---: | ---: |
| an allowed input exists | 340 | 6 | 0 | 0 |
| each division, root, logarithm and row of a table has a result | 2369 | 0 | 26 | 50 |
| a balance has one solution | 4 | 0 | 0 | 4 |
| an allowed input reaches each branch | 9989 | 23 | 0 | 88 |
| a case that holds only where two sides are equal | 0 | 4 | 0 | 0 |
| each condition refuses something | 2503 | 50 | 0 | 26 |
| each option can be calculated | 6464 | 1 | 0 | 3 |
| the `when` of a property is true for some input | 2481 | 0 | 0 | 4 |
| each property holds | 3807 | 0 | 18 | 585 |
| **All** | **27957** | **84** | **44** | **760** |

Of the operations, balances and properties, 4549 are proved for every combination of options and 1631 for the chosen options only. A property often describes the chosen option, so the second number is no list of faults.

Not proved: Z3 did not decide: 366, time of the component was over: 251, the example of Z3 does not fail with thspec: 113, with lists this short its `when` is never true: 22, not translated: 8.

## (a) Faults of ours

### 1. active-supply-air-of-an-air-handling-unit: 0 / 0 without a need

Unit of type 4, no need for heat or cold, and the air at its nominal temperature brings exactly as much as in the first calculation. Then `P_sys_max` is 0 and `tau` = 0 / 0 (Eqs. 587 and 593, pp. 390 and 391). The option `whole-hour` of the reading `air-that-does-not-help` is meant for this and tests with `<` and `>`, so it leaves out the equal case.

**Corrected in 0.1.1:** `<=` and `>=` in `depasse` of that option. With a need, both sides equal gives `tau` = 1 either way. `tau` is now proved for all options.

### 2. source-electricity-by-use: electricity disappears with an option that is not chosen

`hot-water-in-an-hour-with-cooling: by-time` gives cooling the part `1 - Rat_ecs` and hot water the part `Rat_ecs`. But all three options of the later reading `hours-in-which-it-counts` set `part_aux_ecs` again, with 0 in an hour with cooling. So the part of hot water is lost and the parts add up to less than 1. In 104 of 379 random inputs the parts differ from those of the chosen option, for instance 0.27 instead of 1 in all.

**Corrected in 0.1.7:** a quantity of its own, `part_ecs_froid`: `0 * Rat_ecs`, and `Rat_ecs` with `by-time`. The four formulas of `part_aux_ecs` use it in place of 0 for an hour with cooling. In random inputs with `by-time` the parts add up to 1 again, and a test case keeps it so. The chosen option gives the same as before.

## (b) Gaps and contradictions in the printed text

None that is new. The tool found these again by itself, and each has its reading:

| Component | Page | What it found |
| --- | --- | --- |
| ceiling-fans | 1001 | a night after 22 h **and** before 6 h, which never comes (`night-that-never-comes`) |
| flows-of-an-air-handling-unit | 367, 371 | a temperature compared with itself, Eqs. 427 and 449 (`direction-of-the-temperature`) |
| solar-air-flow-search | 1777 | 100 m³/h below 6.8 K, for a fan that only runs above 15 K |
| refrigeration-tank-draw | 1847 | the volume when the top is exactly as warm as the water that returns (`top-as-warm-as-the-water-that-returns`) |

## (c) Inputs that `domain` allowed and that cannot exist

| Component | What was allowed | Corrected with |
| --- | --- | --- |
| zone-air-balance | Fans blow in more than they draw out, and the zone has no leak and no inlet through which it can leave. Or the other way round. No inside pressure exists. The reading `zone-without-leaks` refuses such a zone, but `P_low` or `P_high` divides by 0 before that | A condition: the zone leaks, or an inlet lets the difference out or in. It refuses nothing that was calculated before. **This one can occur in a project**, so a clear sentence is worth more than a division by zero |
| gas-absorption-heat-pump-power-tables | A negative `Paux_1` to `Paux_5` if the electricity was not measured: `Paux_i > 0 or elec_mesuree == 0` lets it pass | `Paux_i > 0 or (elec_mesuree == 0 and Paux_i == 0)`, as the meaning of the input says. The counterexample is gone. The property itself is not decided in the time |
| natural-draught-in-a-duct | A negative `dP_1` for a fixed vent, which does not use it. The leaks at `dP_1` are calculated all the same: a root of a negative number | `dP_1 >= 0` to `dP_6 >= 0`, for every vent |
| balanced-ventilation-with-a-heat-pump | `T_air_souffle` below absolute zero | `T_air_souffle > -T_0` |
| season-running-sums | Sums of yesterday (`MG_dh_fr_1`, `Nb_h_occ_somme_fr_1`) that contradict the days in the list. Two properties then fail | The two properties now say: if yesterday's sum is that of its days. They are proved for the chosen options. A condition would need a margin for rounding. The input stays allowed |
| tank-draw-through-an-exchanger-with-a-separate-backup | `theta_entree_ech` higher than Eq. 1892 gives. The property "a larger demand never means less water or less for the heater" then fails | The property has the `when` of its neighbour now, "if theta_entree_ech is that of Eq. 1892", and is proved for all options. The input stays allowed |

## Counterexamples without a fault

**Only the margin for rounding.** `domain` allows a sum that is 1 billionth too large, and a property says "equal". Exact numbers see that billionth. Nothing to change, or `when` or a margin in the property: cold-from-making-hot-water, flue-heat-exchanger-of-a-stove, gas-absorption-heat-pump-in-an-hour, generation-totals, grey-water-recovery-of-several-groups, heat-of-several-heaters, tank-draw-for-heating-through-an-exchanger, tank-temperature-at-the-exchanger, yearly-production-of-a-generation.

One of them deserves a look: in tank-draw-for-heating-through-an-exchanger that margin leads to a division by zero (`duree`), if the heat of the pass before is a billionth larger than the demand while the exchanger passes nothing.

**A row of a table that does not exist.** The table refuses, and a reason in `domain` or the meaning of the input says so: cooling-machine-on-water-table, cooling-machine-performance-table, extract-air-heat-pump-performance-table, gas-absorption-heat-pump-at-full-load, gas-absorption-heat-pump-gue-table, gas-absorption-heat-pump-power-tables, gas-engine-heat-pump-at-full-load, gas-engine-heat-pump-gue-table, gas-engine-heat-pump-power-tables, heat-pump-performance-table, rooms-and-lamps-of-other-uses, waste-water-of-dwellings.

## Options that give no result and do not say so

These are not chosen, so no result depends on them. With an allowed input they divide by zero, and `says` or `effect` does not mention it. Options with `as-printed` are left out: their reading is about that very gap. **Open:** one sentence with each, when somebody works on the component.

- active-supply-air-of-an-air-handling-unit, `mean-of-the-rooms: by-the-air-drawn-out`: no air drawn out
- balanced-ventilation-with-a-heat-pump, `unit-that-only-heats: as-drawn`: no air in the hour
- cogeneration-unit, `who-bears-the-fuel: by-its-part-of-the-load`: no load. `figure-of-the-correction: better` together with `exactly-at-a-limit: already`
- compact-unit-air-for-hot-water, `hours-with-outdoor-air: hot-water-only`: no extracted air
- gas-radiator and warm-air-heater, `reduction-in-points: points`: a tested efficiency of 10 % or less
- imaginary-hall, `mean-by-mass: by-heat`: only for a humidity far below 0, which cannot exist
- light-of-common-parts, `area-of-the-year: zone`: a zone without an area
- stale-air-of-an-air-unit, `divisor-of-the-humidity: out-of-the-groups`: no air out of the groups
- variable-tank-refill, `setpoint-of-the-water: both`: cold water as warm as the setpoint
- heat-pump-in-an-hour, long-heat-storage and solar-air-flow-search: combinations of two to four options that are not chosen

## Findings that need no change

- **Conditions that the others imply** (50). Most say in words what a table or a neighbour already refuses, such as `count(group) >= 1`. They help the reader. They stay.
- **Cases that hold only where two sides are equal:** `delta_theta_cond` in cooling-tower-water and heat-pump-water-source is 0 for a rejected heat of exactly 0, and the leak in zone-air-balance is 0 without a difference in pressure. Both are right.
- **Branches that nothing reaches.** A repeated test (`N_amont == 1` twice in heat-pump-at-full-load), four of the six columns of heat-pump-water-heater-data that never hold the pivot, and cases that need a list longer than those of the proof (long-heat-storage, running-mean-outdoor-temperature).
- **Nothing could be asked** of adaptive-comfort-period, greenhouse-gas-of-energy, occupancy-for-shutters, season-day-totals, shading-by-horizon, weekly-occupied-hours: they need more than 12 elements, such as the hours of a day.

## How far the tool can be trusted

**It must prove nothing false.** 28 untrue sentences are in its tests, and none comes out as proved. Its translation was compared with thspec.py for two random inputs of each component: 660 accepted, none rejected, 31 not decided, 1 not translated.

Two weaknesses came out of our own check and are repaired, each with a test. An exponent that differs between two calculations was taken from the first. And a property whose `when` can never be true with short lists counted as proved. The components that the second can touch were calculated again.

**It must find faults.** 98 errors were planted in copies, one at a time. "No longer proved" means that a proof disappeared without a counterexample.

| Planted error | Planted | Found | No longer proved | Missed |
| --- | ---: | ---: | ---: | ---: |
| a gap between `<` and `<=` | 11 | 11 | | |
| limits in the wrong order | 11 | 11 | | |
| a branch that nothing reaches | 11 | 11 | | |
| a guard removed | 11 | 10 | | 1 |
| plus for minus | 11 | 10 | | 1 |
| `require` the wrong way round | 11 | 9 | 1 | 1 |
| another number in a formula | 5 | 4 | | 1 |
| `require` with `>=` for `>` | 11 | 6 | 1 | 4 |
| `<=` for `<` in a formula | 5 | 3 | | 2 |
| a `require` removed | 11 | 4 | 2 | 5 |
| **All** | **98** | **79** | **4** | **15** |

The missed ones are mostly conditions whose absence breaks nothing that the component states: no operation fails and no property speaks about it. **So a wrong number or a missing condition that no property mentions stays invisible.** The sets were run before the second repair, which only makes the tool stricter.

## Not done

- Each component had 150 seconds, and cooling-machine-of-a-ventilation-unit, grey-water-recovery, heat-pump-of-a-ventilation-unit 700 seconds. A longer limit may decide more.
- Nothing about whole chains of components: each one is asked alone, with every input that its own `domain` allows.
- Rounding of floating point, and the reading of the official text.

## Components with open questions

The number is that of the questions without an answer. In all others every question that could be asked is decided.

grey-water-recovery 86, zone-air-balance 49, window-factors 40, balanced-ventilation-with-recirculated-air 36, window-airflow 26, heat-pump-of-a-ventilation-unit 25, natural-draught-in-a-duct 24, cogeneration-unit 22, sun-and-sky-on-a-surface 20, shading-by-masks 18, heat-pump-performance-table 17, natural-and-hybrid-ventilation 16, cooling-machine-of-a-ventilation-unit 15, extract-air-heat-pump-performance-table 15, water-balance-with-drying 15, balanced-ventilation-with-a-heat-pump 14, balanced-ventilation-of-a-dwelling 13, gas-engine-heat-pump-at-full-load 13, ceiling-fans 11, solar-air-flow-search 11, winter-and-occupation-means 11, cooling-machine-on-water-table 10, gas-absorption-heat-pump-at-full-load 9, outdoor-temperatures-of-the-year 9, solar-loop 9, gas-absorption-heat-pump-gue-table 8, season-running-sums 8, cooling-machine-performance-table 7, solar-inverter 7, co2-heat-pump-performance-table 6, gas-absorption-heat-pump-power-tables 6, heat-pump-at-full-load 6, long-heat-storage 6, two-part-store-zones 6, cooling-tower-water 5, exchanger-of-an-air-unit 5, gas-engine-heat-pump-gue-table 5, gas-engine-heat-pump-power-tables 5, heating-and-cooling-need 5, hot-water-substation-of-a-dwelling 5, solar-panels 5, zone-wind-leaks 5, ground-temperature-of-the-month 4, lifts 4, rooms-and-lamps-of-other-uses 4, supply-fan 4, tank-warmed-through-pipes 4, tanks-in-homes-on-a-mixed-network 4, unheated-space-factor-default 4, waste-water-of-dwellings 4, winter-treatment-of-an-air-unit 4, boiler-performance 3, cooling-coils-of-the-emitters 3, energy-by-use-and-kind 3, evaporative-cooler-of-an-air-unit 3, extract-air-heat-pump-at-full-load 3, extract-fan 3, heating-through-heat-modules 3, running-mean-outdoor-temperature 3, shutter-closing 3, tank-draw-through-a-coil 3, tank-draw-through-a-coil-with-a-separate-backup 3, water-heater-on-heating-water-performance-table 3, artificial-lighting-of-other-uses 2, combustion-boiler 2, envelope-of-a-zone 2, heat-modules-for-heating-and-hot-water 2, heat-pump-ground-water-exchanger 2, monthly-needs-of-a-group 2, noise-class-of-a-window 2, solar-heat-pump-performance-table 2, stale-air-of-an-air-unit 2, tank-temperature-at-the-exchanger 2, tank-zones 2, wood-by-heater-and-fuel 2, air-inlets 1, cep-of-a-building 1, cold-store-losses 1, cold-store-zones 1, default-hot-water-of-a-building 1, equivalent-cooling-emitter-of-a-group 1, equivalent-emitter-of-a-group 1, escalators 1, exchanger-for-cooling-with-the-ground 1, exchanger-for-hot-water 1, extract-ventilation-of-a-dwelling 1, flow-of-hot-water-draws 1, gas-water-heater 1, grey-water-recovery-of-several-groups 1, ground-duct 1, group-exchanges 1, hot-water-table-of-a-hybrid-heat-pump 1, loop-of-unglazed-collectors 1, low-pressure-extract-fan 1, opaque-walls 1, recovered-losses 1, refrigeration-tank-losses 1, restart-of-heating 1, solar-air-heating-need 1, supply-ducts-of-an-air-unit 1, tank-losses 1, thermal-bridges 1, waste-water-heat-pump-performance-table 1, window-heat-and-light 1, yearly-energy-of-a-generation 1.
