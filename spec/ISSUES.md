# Problems in the official text

Places where Annexe III, as printed, contradicts itself, leaves something out, or can be read in more than one way. What the specification does there is our choice, not an official answer, unless the status says otherwise.

This file is written by `tools/issues.py` from the `readings` of the components that have a row in [STATUS.md](STATUS.md). Change the component, not this file. The reasons and the formulas of every option are in the component.

| Kind | Meaning | Found |
| --- | --- | --- |
| Errors | Followed as printed, the formulas give a result that cannot be right, such as heat that disappears | 118 |
| Contradictions | Two places in the text disagree | 501 |
| Gaps | The text does not say what to do, or leaves something undefined | 670 |
| Unclear wording | A name or a sign can be misread, and the rest of the text settles it | 317 |

## Errors

### Does air that goes from a group to the hall count in the sum of water?

[Air that enters a group](components/air-entering-a-group.yaml), `water-of-air-that-leaves` · The general line of Eq. 174, p. 159, against its other two lines and Eq. 173

- `as-printed`: Yes. The general line has no condition, so this air counts as negative, with the humidity of the hall. If this group is the hall, with that of the group that takes the air.
- `only-what-enters` **(chosen)**: No. Only air that enters brings water.

In 2012: Eqs. 285 and 286, p. 195, are the same.

Status: Settled by the other lines. No official correction known.

### Does the division by 1000 give the electricity in Wh?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `unit-of-the-consumption` · Eq. 789 and the formulas below it, p. 500, against Table 77, p. 477

- `as-printed`: Divide, and take the number as Wh. The lamps then use a thousandth of their power. A lit home of 100 m² uses 0.09 Wh in a dark hour, and its lamps give off 0.09 Wh of heat.
- `watt-hours` **(chosen)**: Do not divide. The number is in Wh for the hour, that is the average power in W.
- `kilowatt-hours`: Divide, and take C_ECL_GR in kWh. The two heats must then be multiplied by 1000 before Eqs. 346 to 348 add them to powers in W. The electricity and the heat are those of watt-hours, in another unit. A name has one unit here, so this option has no formula.

In 2012: Eq. 860, p. 491, has the factor 1/1000, and Table 74, p. 484, gives the electricity in kWh, which agree. It gives the heats in Wh, although p. 502 makes them half of that number without a factor. The 2020 table changed kWh to Wh and the formula kept the division.

Status: No official answer known for 2020. The previous official text prints the same formula with a result in kWh. Its power per m² was higher, 1.4 W/m² (p. 501).

### Is the sum of the three parts of the daylight divided by the floor area once more?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `division-by-the-area` · The sentence that introduces Einat(2), p. 484, against the formulas around it

- `once` **(chosen)**: Each part is already divided by the area. Einat_2 is their sum, which is the formula in bold with K1vn, K2vn and K3vn.
- `twice`: The sentence writes 1/Aeclnat2 × (the three parts). That gives lux per m², so its units do not close and it cannot be calculated here.

In 2012: Eq. 857, p. 489, is another formula for the daylight. It divides by the area once.

Status: Units and algebra.

### How warm is the stale air behind the exchanger if the two flows are not equal?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `unequal-flows` · Eq. 513, p. 380, next to Eq. 512, and Eq. 506, p. 379

- `as-printed` **(chosen)**: It loses as many kelvins as the fresh air gains.
- `same-heat`: It loses as much heat as the fresh air gains. The threshold for frost follows from that too.

In 2012: Eq. 676, p. 416, is the same for an exchanger with a fixed efficiency. For the detailed method Eq. 675 does weigh the two flows. A remark on p. 415 refers the efficiency on temperatures to the flow of fresh air, which speaks for the second option.

Status: Shown from the equations. No official correction known.

### Is the flow of the extracted air for the heat pump negative?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `sign-of-the-extracted-air` · Eq. 456, p. 372, against Eqs. 1453 and 1454, p. 929

- `as-printed`: Yes, like every flow that leaves.
- `positive` **(chosen)**: No. Take the size of the flow.

Status: Shown from the equations. No official correction known.

### Are the points of a month found from the needs of that month or of the whole year?

[Bbio of a group of rooms](components/bbio-of-a-group.yaml), `yearly-needs-in-the-monthly-points` · Eqs. 2385 and 2386, pp. 1359–1360

- `as-printed`: From the needs of the year. All months then have the same points, and their sum counts the year twelve times.
- `of-the-month` **(chosen)**: From the needs of that month.
- `of-the-year-once`: The left side should be the points of the year, and Eq. 2386 is one sum too many. The year is then the same as with of-the-month, but no equation gives the points of a month. Not calculated here.

In 2012: Eqs. 93 and 94, p. 109, weigh the needs of the month and then add the twelve months. Eqs. 210 and 211, p. 166, do the same for a zone.

Status: Shown from the equations and from Annexe II. The previous official text prints the monthly needs.

### How do the needs of several groups become that of the zone or the building?

[Bbio of a zone or of the building](components/bbio-of-a-zone-or-building.yaml), `sum-of-needs-per-square-metre` · The paragraphs for each zone and for each building, p. 1360, and p. 1355

- `as-printed`: Add the needs per square metre of the groups.
- `energy-over-area` **(chosen)**: Add the energy of the groups and divide it by their area together.

In 2012: Eqs. 87, 89 and 91, pp. 108–109, add the energy of all groups and divide it by the area of the building. Eqs. 204, 206 and 208, pp. 165–166, do the same for a zone.

Status: Shown from the equations. The previous official text prints it.

### What is the temperature of the extracted air before the fan?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `temperature-of-the-extracted-air` · Eq. 376, p. 324, with Table 55, p. 322

- `as-printed`: Eq. 376 repeats Eq. 375, the power of the supply fan. Nothing then defines Textr1, so Eq. 377 cannot be calculated.
- `air-of-the-group` **(chosen)**: That of the air in the group at the end of the previous hour, θi,fin.

In 2012: Eq. 515, p. 367, under the same sentence, prints Textr1 = θi,fin of the group.

Status: Read in the sheet and in the previous official text. No official correction known.

### Which flow does Eq. 382 take?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `flow-in-H_vent` · Eq. 382, p. 325, with Table 55, pp. 322–323, and Eqs. 655 and 672, pp. 408 and 410

- `as-printed`: The volume flow in m³/h. Times J/(kg·K) this does not give W/K, the unit in Table 55. Not calculated here, because a formula with the wrong unit cannot be written in this format. The result would be about 3,000 times too high.
- `mass-flow` **(chosen)**: The mass flow of the supplied air in kg/s.
- `mass-flow-extracted`: The mass flow of the extracted air in kg/s.
- `volume-with-0.34`: The volume flow, with the 0.34 of Eqs. 377 and 379 in the place of Cpa.

In 2012: Eq. 521, p. 368, is the same. The table on p. 365 does not have the mass flow.

Status: No official answer known. It does not touch the Bbio, because H_vent is only reported.

### Is the default efficiency a percentage or a number below 1?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `percent-or-fraction` · Eqs. 1072 and 1073, p. 701, against Table 114, pp. 695–696, and Eqs. 1078, 1079 and 1087, pp. 703 and 705

- `percent` **(chosen)**: A percentage. Do not divide by 100. A gas boiler of 22 kW has 85.9 %.
- `as-printed`: A number below 1. The same boiler has 0.859.

In 2012: Eqs. 1186 and 1187, p. 700, give percent, without the 100. They are on PCI, so they have no PCSI either.

Status: No official answer known. The table and three equations agree.

### Is c5 in the default loss a percentage?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `default-loss-while-idle` · Eq. 1074 and Table 118, p. 701

- `percent` **(chosen)**: Yes. Divide by 100. A boiler of 22 kW loses 256 W while idle.
- `as-printed`: No, as the equation stands. The same boiler loses 25.6 kW while idle, more than it can give.
- `law-of-2012`: Take the default of the 2012 method, P_ngen × (E + F × log P_ngen) / 100. It is 223 W for this boiler if it has a fan (E = 1.75, F = −0.55). Not calculated here, because it needs to know whether there is a fan.

In 2012: Eq. 1190, p. 702, is the same formula for wood boilers, with c5 / 100, and its table gives c5 in %. For gas and oil Eq. 1188, p. 700, and Table 122, p. 701, hold the other law.

Status: No official answer known. The 2012 text agrees on the percentage.

### By what is the temperature of each group weighted?

[What an unheated space sees of the heated rooms beside it](components/buffer-space-heated-side.yaml), `weight-of-a-group` · Eq. 108, p. 123

- `total`: By the total conductance, as printed. The fraction then reduces to the sum of the temperatures.
- `own` **(chosen)**: By the conductance of the group itself, so that the result is an average.

In 2012: Eq. 147, p. 136, prints the conductance of the group.

Status: No official answer known. The print of 2012 and the heat flow agree.

### When does the night value of the effect count?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `night-that-never-comes` · Eq. 1661, p. 1001, against Eqs. 1652 and 1653, p. 999

- `as-printed`: When hlég is above 22 and at most 6. No number is both, so never.
- `after-22-or-before-6` **(chosen)**: When hlég is above 22 or at most 6.

Status: Algebra, with Eq. 1652. No other meaning found.

### How warm is the water that enters the tank of a flat when hot water is drawn?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `water-that-enters-the-flats` · Eq. 2073, p. 1204, with Eqs. 1794, p. 1105, 2075, p. 1205, 2078, p. 1206, and 2080, p. 1208

- `as-the-loop` **(chosen)**: As warm as the loop, as printed. tank-draw refuses this if the loop is at 53 °C or more.
- `cold-water`: As cold as the mains. The heat of the loop then comes only as Q_fou_unit.
- `each-in-its-place`: Cold water for the volume drawn (tank-draw), and water from the loop for the temperatures after it (tank-zones), as Eq. 1774 (p. 1094) does for water that waste water has warmed. Not calculated here, because it needs two temperatures.
- `as-the-loop-and-taken-from-the-tank`: As warm as the loop, and the heat of that water above the mains is also taken from the central tank. Not calculated here, because no page prints it. The draw fails on hot days as with as-the-loop.

In 2012: The same sentence and equation (Eq. 1669, p. 1089).

Status: No official answer known.

### In which unit are the energies that are added?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `watt-hours-or-kilowatt-hours` · Eqs. 2462 and 2463, p. 1375, against Table 332, pp. 1366–1368

- `as-printed`: As the equations stand, without a factor. The numbers are then watt-hours.
- `kilowatt-hours` **(chosen)**: Divide by 1000.

In 2012: Eqs. 1766 and 1767, p. 1172, print the factor 1000 for other yearly energies per m². Page 1146 says that needs are in Wh/m² inside the calculation and are shown in kWh/m².

Status: Settled by Table 332 and Annexe II.

### What does the global rate of self-use of a cogeneration unit add up?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `global-self-use-of-cogeneration` · Eq. 2455, p. 1375, against Table 332, pp. 1366 and 1367, and Eqs. 2539 to 2541, p. 1395

- `as-printed`: The fuel of the building in Wh and the electricity of the zone in kWh/m². Not calculated here.
- `same-unit-and-area` **(chosen)**: Both for the building, in kWh/m². Not calculated here.

Status: Shown from the units. The level and the area are settled by p. 1395.

### What is the energy of the wood burnt in one kind of stove or boiler?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `wood-by-kind-of-stove` · Eq. 2444, p. 1374, and Eq. 2476, pp. 1376 and 1377

- `as-printed`: The sum over the generators of their energy in one hour, in Wh. Not calculated here.
- `as-the-other-energies` **(chosen)**: Add the hours of the year and divide by the area, as for every other energy. Give each kind of stove and fuel as an amount of its own, and O_Cef_imp holds the result.

Status: Shown from the equations. The share of each zone has no official answer known.

### Which two electric powers does a boiler between part load and full load lie between?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `electricity-when-modulating` · Eq. 1096, p. 706, against Eqs. 1093, 1095 and 1097, pp. 705–706

- `part-load-to-full-load` **(chosen)**: Waux_int and Waux_nom.
- `as-printed`: Wveille and Waux_min, as in Eq. 1093.
- `standby-to-full-load`: Wveille and Waux_nom. The value at full load is right then, but the electricity still falls back to standby just above part load.
- `one-line-from-standby`: Wveille and Waux_nom, by the load, over both ranges. This is the formula of the other combustion heaters (Eq. 1137, p. 721).

In 2012: Eq. 1148, p. 692, is the formula of the last option.

Status: No official answer known.

### What is left over with several equal boilers, the demand less the heat of one or of all?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `rest-of-several-boilers` · Eqs. 1085 and 1103, pp. 704 and 706, with R_dim on p. 708

- `heat-of-all` **(chosen)**: Of all.
- `as-printed`: Of one, and the result is then multiplied by their number, as p. 708 asks for every energy.
- `heat-of-one`: Of one, and the result is not multiplied.

In 2012: Eqs. 1182 and 1184, p. 698, multiply the heat first and then take it off the demand.

Status: No official answer known. The 2012 text agrees.

### Does half of a gap that is too warm count, or the whole gap?

[How far a group is too cold or too warm in one hour](components/comfort-gaps.yaml), `factor-of-the-warm-gap` · Eq. 61, p. 77, against Eq. 60 and Table 7, p. 73

- `as-printed` **(chosen)**: Half. All four lines of Eq. 61 multiply by (i + 1)/2 with the indicator for cold, which is 0 in a warm hour.
- `whole-gap`: The whole. Each line takes the indicator of its own limit, which is 1 when it is too warm.

In 2012: Eq. 53, p. 76, prints the same factor in all four lines.

Status: No official answer known. Two editions print it.

### Is half of the design difference added or subtracted?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `mean-temperature-of-the-water` · Eq. 818, p. 527

- `halfway` **(chosen)**: The coil has the temperature halfway between the departure and the return. When a network cools, the water comes back warmer than it left, so add half of the size of the difference to the departure, or subtract it from the return.
- `as-printed`: Subtract half of the difference in both cases, with the sign that it is given.
- `signed-as-in-2012`: Subtract it from the departure and add it to the return. This is halfway too if the difference is departure less return, which is negative for cooling.

In 2012: Eq. 881, p. 524, subtracts for the departure and adds for the return. With a negative difference both lines give the mean.

Status: No official answer known for 2020. The previous official text prints the sign that makes both lines agree.

### By which area is the lump sum of a group multiplied before the groups of a building are added?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `area-in-the-sum-for-the-building` · Eq. 2496, p. 1385, against Eq. 2495, p. 1385

- `as-printed`: By the area of its zone.
- `area-of-the-group` **(chosen)**: By its own area, as Eq. 2495 does for a zone.

In 2012: Nothing comparable was found.

Status: Shown from the equations and settled by p. 1384.

### Do the limits and the unit in Table 334 hold?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `limits-in-the-table-of-symbols` · Table 334, p. 1382, against Table 335, pp. 1383–1384, and Eqs. 2494 to 2496, p. 1385

- `as-printed`: The coefficient is at least 0.09 and at most 0.016. The lump sum is in kWh/m² per degree-hour, and at most 97.2. Not calculated, because no number is at least 0.09 and at most 0.016.
- `not-used` **(chosen)**: The values are those of Table 335, the lump sum is in kWh/m² for the year, and nothing is limited to 97.2.

In 2012: Nothing comparable was found.

Status: Shown from the equations and Table 335.

### Which cell gets the coefficient of 32 °C for a machine that cools the air of the rooms?

[Performance of an electric cooling machine at full load, for all pairs of temperatures](components/cooling-machine-performance-table.yaml), `cell-at-32-degrees` · The second line of Eq. 1265, p. 797, against the words above it and Figure 133, p. 796

- `row-at-32` **(chosen)**: The cell at 32 °C inside in the column of the pivot, (3,4). The cell that the equation names is filled from its own row, like all others.
- `as-printed`: The cell (4,3), at 37 °C inside and 25 °C outside. No line fills (3,4), so without entered values the whole row at 32 °C stays 0.

In 2012: The equation prints the same numbers (p. 771), but there the column comes first. (4,3) was then column 4 and row 3, the right cell. Its other cells were turned round for 2020.

Status: Shown from the page itself. No official correction known.

### Does a cascade begin with the whole demand or only with what was left over from the hour before?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `name-in-the-first-step` · Eqs. 1029 and 1030, p. 678, against Figure 108, p. 654

- `whole-demand` **(chosen)**: With the whole demand, with what was left over.
- `what-was-left`: With what was left over, because the page prints the name Qrep. This is not calculated here.

In 2012: Eq. 1072, p. 658, prints Qreq_tot_ar.

Status: No official answer known. The 2012 text agrees.

### What is the next heater of a cascade asked for?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `what-the-next-heater-is-asked` · The lines Rreq = Rrest, pp. 678 and 680, against Figure 108, p. 654

- `what-is-left` **(chosen)**: What the heater before it could not give.
- `whole-demand-again`: The whole demand again. The page sets Rreq, a name that nothing uses, so Qreq keeps its value.

In 2012: Pages 658, 660 and 661 print Qreq = Qrest.

Status: No official answer known. The 2012 text agrees.

### In which unit is the energy of the year?

[Electricity of furniture and appliances](components/electricity-of-appliances.yaml), `watt-hours-or-kilowatt-hours` · Eq. 95, p. 96, against Table 12, p. 95

- `as-printed`: As the equation stands, without a factor. The number is then in watt-hours.
- `kilowatt-hours` **(chosen)**: Divide by 1000.

Status: Shown from the units. No official answer known.

### By which area is the energy of the year divided?

[Electricity of furniture and appliances](components/electricity-of-appliances.yaml), `area-of-the-year` · Eq. 95, p. 96, against Table 12, p. 95

- `as-printed`: By none. The result is then the energy of the whole zone.
- `zone` **(chosen)**: By the reference area of the zone.
- `building`: By the reference area of the building, as Eq. 794 (p. 503) does for the light of halls and stairs. The values of all zones then add up to that of the building.
- `useful-area-of-the-rooms`: By the sum of the areas of its rooms. For homes that is the useful area, while the reference area is the living area. Not calculated here.

Status: The missing area is shown from the unit. No official answer known on which one. It changes only this result, not the balance of the building.

### Is the electricity for heating, cooling and hot water added once or six times?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `electricity-six-times` · Eqs. 2501 to 2503, p. 1390

- `as-printed`: Six times. The sums run over the six kinds of energy, but the term is always the one of electricity.
- `once` **(chosen)**: Once. The sum over the kinds of energy does not belong there.
- `whole-line`: Add all kinds of energy, as Eq. 2500 does.

In 2012: Eqs. 308 to 310, p. 224, print the double sum for all kinds of energy, as Eq. 2500 does. There is no equation for the electricity alone.

Status: The printed result is impossible. No official answer known.

### Which windows are counted for the north, the west and the east?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `south-in-every-direction` · Eqs. 2396 to 2398, p. 1361

- `as-printed`: Those that face south, in all four equations.
- `own-direction` **(chosen)**: Those that face that way.

In 2012: Eqs. 181 to 183, p. 161, print the area of each direction.

Status: Shown from the equations. The previous official text prints it.

### What does the second line of Eq. 2388 define?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `ratio-of-the-opaque-walls` · Eq. 2388, p. 1360, whose second line is the same as that of Eq. 2389

- `as-printed` **(chosen)**: The vertical walls per m² of floor, which Eq. 2389 defines once more. There is no ratio of all opaque walls.
- `all-opaque-walls`: All opaque walls per m² of floor. To calculate it, divide A_op_zn by SREF_zn.

In 2012: Eq. 184, p. 161, gives the area of all opaque walls and no ratio. Eqs. 185 to 187 divide by another floor area, SHON_RT.

Status: The repetition is shown. No official answer known on what was meant.

### Which mass do the escalators carry in this hour?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `mass-of-an-hour` · Eqs. 2319 and 2321, pp. 1315 and 1316, with Eq. 2320 and the line above it

- `as-printed`: The mass of a mean hour times the share of this hour in the year, M / 8760 · T(h).
- `share-of-the-year` **(chosen)**: The mass of the year times that share.

Status: Algebra, with the lines around Eq. 2320. No official answer known.

### Over what is the power of the fan divided?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `division-over-the-groups` · Eq. 642, p. 407

- `over-the-systems`: As printed, the sum runs over s, the systems of one group. With one system every group then gets the whole power of the fan.
- `over-the-groups` **(chosen)**: The sum runs over the groups of the system, so that each gets its share of the flow.

In 2012: Eq. 761, p. 435, is the same.

Status: Shown from the equation. No official correction known.

### Is the flow of the extracted air for the heat pump negative?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `sign-of-the-extracted-air` · Eqs. 654 and 655, p. 408, against Eqs. 1453 and 1454, p. 929

- `as-printed`: Yes, like every flow that leaves (p. 136). H_vent is then negative too.
- `positive` **(chosen)**: No. Take the size of the flow.

In 2012: Eqs. 773 and 774, p. 436, are the same.

Status: Shown from the equations. No official correction known.

### Over what is the power of the fan divided?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `division-over-the-groups` · Eq. 644, p. 407

- `over-the-systems`: As printed, the sum runs over s, the systems of one group. With one system every group then gets the whole power of the fan.
- `over-the-groups` **(chosen)**: The sum runs over the groups of the system, so that each gets its share of the flow.

In 2012: Eq. 763, p. 435, is the same.

Status: Shown from the equation. No official correction known.

### Is H_vent of Eq. 672 in W/K?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `seconds-in-H_vent` · Eq. 672, p. 410, against Table 64, p. 405, and Eqs. 654 and 655, p. 408

- `as-printed`: J/(kg·K) times kg/h gives J/(h·K), which is not the W/K of Table 64. Not calculated here, because a formula with the wrong unit cannot be written in this format. The result would be 3600 times too high.
- `per-second` **(chosen)**: Divide by the 3600 seconds of an hour, as Eq. 654 does for extraction. The formula above is written like this.

In 2012: Eq. 786, p. 438, is the same.

Status: Shown from the units. No official correction known. We found no equation that uses the value.

### Is the efficiency divided by 100 before it is compared with 1?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `percent-in-the-test` · Eq. 1120, p. 716, with Table 123, pp. 712 and 713

- `percent` **(chosen)**: Yes. An efficiency of 111 % or more on PCI is refused for natural gas, and 109 % for LPG.
- `as-printed`: No. Every appliance is then refused.

In 2012: Eq. 1116, p. 682, prints the same quotient.

Status: No official answer known.

### Is the greatest power the number of kilowatts, taken as watts?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `kilowatts-as-watts` · Eq. 1139, p. 722, against Table 123, p. 711

- `kilowatts` **(chosen)**: No. Multiply by 1000.
- `as-printed`: Yes. A heater of 21 kW gives 21 Wh in an hour.

In 2012: Eq. 1152, p. 693, prints the same. Eq. 1150, p. 692, has the 1000 for boilers.

Status: No official answer known. The table and two equations agree.

### How much gas does the flame use for the heat that is given?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `percent-in-the-gas-used` · Eq. 1145, p. 722, against the sentence above it, Eq. 1136, p. 721, and Eq. 1144, p. 722

- `divided-by-the-efficiency` **(chosen)**: 100 times the heat, divided by the efficiency in percent. At 84 %, 1000 Wh takes 1190 Wh.
- `as-printed`: The heat divided by the percentage. 1000 Wh takes 12 Wh.
- `heat-and-losses`: The heat and the losses of Eq. 1144, as the sentence says. That is on the higher heating value, 1321 Wh for natural gas.
- `heat-and-losses-on-pci`: The same sum, divided by PCSI. The flame takes 1190 Wh, and the gas for the rest of the hour is divided by PCSI too.

In 2012: Eq. 1158, p. 693, is the heat and the losses, as in the sentence, which 2020 kept. The formula is new. Eq. 1157 also multiplied the losses of the flame by Rfonctecs.

Status: No official answer known.

### Is the efficiency divided by 100 before it is compared with 1?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `percent-in-the-test` · Eq. 1120, p. 716, with Table 123, pp. 712 and 713

- `percent` **(chosen)**: Yes. An efficiency of 111 % or more on PCI is refused for natural gas, and 109 % for LPG.
- `as-printed`: No. Every heater is then refused.

In 2012: Eq. 1116, p. 682, prints the same quotient.

Status: No official answer known.

### What is added to the demand of this hour, the whole demand of the hour before or only the part that was not met?

[What a heater is asked for in one hour](components/generation-control.yaml), `what-is-carried-over` · Eqs. 1014 and 1016, p. 673, against the sentence above them, Eq. 1028, p. 677, and Table 110, p. 657

- `unmet-part` **(chosen)**: Only the part that was not met, Q_rep(h−1).
- `whole-demand`: The whole demand of the hour before, as the equations print. Eqs. 1002 and 1004 (p. 669) give that name to the demand without what was left over.
- `whole-demand-with-the-rest`: The whole demand of the hour before, with what was left over then. Eqs. 1014 and 1016 print the name with gen alone above it, and it is defined only for a generation and a group.

In 2012: Eqs. 1061 to 1063, p. 652, print Q_rep(h−1), under the same sentence.

Status: No official answer known. The 2012 text agrees.

### What happens to the opening while the temperature falls?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `falling-temperature` · The last six lines of Eq. 104, p. 117, against Figure 17, p. 115

- `as-printed`: Half open from fer1 up, and unchanged below it. The third line, for the values between fer2 and fer1, can never apply.
- `half-open-after-an-absence` **(chosen)**: Unchanged from fer1 up, except half open if every group was empty in the previous hour. Between fer2 and fer1 the opening closes along the branch on the left of the figure.
- `half-open-if-a-group-was-empty`: As the option above, but one empty group is enough.
- `unchanged`: Unchanged from fer1 up, always, as the figure draws it. Below it as the options above.
- `always-half-open`: Half open from fer1 up, always. Below it as the options above.

In 2012: Eq. 143, p. 129, has the same gap for buffer spaces. Eq. 345, p. 244, prints the condition for windows opened by hand. Eq. 346, p. 245, for automatic windows, is the option unchanged.

Status: No official answer known for 2020. The previous official text prints the condition for windows.

### How long does the pump run?

[Electricity of the pump that lifts waste water to a heat exchanger](components/grey-water-lift-pump.yaml), `running-time` · Eq. 2221, p. 1267

- `as-printed`: The flow of the pump divided by the volume of water. Its unit is 1/h, so the formula above cannot hold it. It is not calculated here.
- `volume-by-flow` **(chosen)**: The volume divided by the flow, and 0 without water.

Status: Follows from the units on the page.

### Are the showers of identical units all counted in the total by which the water is shared?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `identical-units` · Eqs. 2159 and 2160, against Eq. 2157, p. 1248

- `as-printed`: No. Each kind of unit counts once in the sum, however many exchangers of that kind there are.
- `all-of-them` **(chosen)**: Yes. Each kind counts as often as it is there.

Status: Algebra, given Eq. 2157. No official answer known.

### Which temperature stands in the denominator of Eq. 2180?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `previous-temperature` · Eq. 2180, p. 1252, against Eq. 2179, p. 1251

- `as-printed`: The cold water of the previous hour less the cold water of this hour. That is 0 whenever the cold water keeps its temperature, so it has no value. It is not calculated here.
- `hot-water` **(chosen)**: The hot water of the previous hour less the cold water, as in Eq. 2179.

Status: Algebra, given Eq. 2179.

### What does the loop give if the tank is colder than the preheated water would be?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `very-cool-tank` · The formula for the flow in the loop, p. 1252

- `as-printed`: The loop starts above the temperature of the hot water, gets a flow below 0 and stays there. The cold water is then warmed by the full Δθ, with a flow below 0.
- `flow-above-0` **(chosen)**: The formula of end-of-the-loop still holds. It gives the only solution with a flow above 0.

Status: Algebra for the border. The choice is ours. No official answer known.

### Does Eq. 726 multiply the volume flow by 3600?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `seconds-or-hours` · Eq. 726, p. 437, against Table 69, p. 435, and Eq. 727

- `as-printed`: Yes. A flow in kg/s then becomes one in m³/h, Eq. 727 makes metres per hour of it, and Eq. 725 takes that number as the speed.
- `per-second` **(chosen)**: No. The flow stays in m³/s and the speed is in m/s.

In 2012: Eq. 840, p. 465, prints 3600 too. The table of p. 461 has m³/h for that flow, which fits, but m/s for the speed, which Eq. 841 then does not give. In 2020 the unit of the flow in the table has changed and the formula has not.

Status: No official answer known. The previous official text prints the same factor.

### Which temperature behind the duct does the control look at?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `outlet-that-steers-the-bypass` · Eqs. 729 and 730, pp. 438–439, against p. 432 and Eq. 731

- `as-if-not-bypassed` **(chosen)**: The one that the air would have if it passed the duct, θair-out-actif.
- `as-printed`: The result θair-out of Eq. 731. It depends on the answer that the control gives, so the equations go in a circle. With the bypass it equals the outdoor temperature, the test fails, and the bypass stays: that is always one solution. It cannot be calculated as it stands.
- `previous-hour`: The result θair-out of the hour before. No page says so. After an hour with the bypass it is the outdoor temperature of that hour. This component does not have it.

In 2012: The control of 2012 (pp. 470–471) does not look at this temperature.

Status: Settled by p. 432.

### How much sunlight reaches the light walls?

[Where the heat gains of a group go](components/group-gains.yaml), `sunlight-on-the-light-walls` · Eq. 351, p. 316, against Eqs. 347 and 348, p. 316

- `after-the-air-share` **(chosen)**: The share f_rld of what is left after the air has taken f_sa, as Eq. 348 does for the mass.
- `of-all-sunlight`: The share f_rld of the whole of F_s1. This makes heat, because the air has already taken a tenth of it.
- `as-printed`: Nothing. The text defines f_rld and never uses it, so this part of the sunlight disappears. To run the text exactly as printed, take this option for the other radiant heat too, and windows-only-net for the emitters.

In 2012: Eq. 486, p. 360, gives θs the heat f_rsd × (1 − f_sa) × F_s1. Eq. 490 defines f_rsd by the formula that Eq. 351 now prints for f_rld.

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### How much of the radiant heat from people, appliances, lighting and systems reaches the light walls?

[Where the heat gains of a group go](components/group-gains.yaml), `other-radiant-heat-on-the-light-walls` · Eqs. 347 to 350, p. 316

- `the-remainder` **(chosen)**: What reaches neither the windows nor the mass.
- `as-printed`: Nothing. The text gives the shares of the windows and of the mass only, and the rest of the heat disappears.

In 2012: Eqs. 486 and 488, p. 360, give θs all the radiant heat that does not reach the mass, less the loss H_ges / h_is through the windows. The light walls' share is included.

Status: No official answer known for 2020. The previous official text gives this heat to the surface point.

### Does the outdoor temperature seen by the windows drive the mass?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `glazing-term-in-the-mass-forcing` · Eq. 366, p. 319, against Eq. 367, p. 319

- `as-printed`: Eq. 366 has no H_ges × theta_es inside its brackets, although Eq. 367 has it.
- `include-it` **(chosen)**: Add H_ges × theta_es inside the brackets, as in Eq. 367.

In 2012: Eq. 506, p. 362, is this formula with the term H_ges × theta_es. It was lost in 2020.

Status: No official answer known for 2020. The previous official text prints the term.

### Does radiant heat that lands on light interior walls stay in the group?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `heat-on-the-light-walls` · Eq. 361, p. 318, and Eqs. 347 and 351, p. 316, against §5.21.1, p. 306

- `as-printed`: Eqs. 347 and 361 carry the windows' share only. The light walls' share of sunlight (Eq. 351) is defined and used nowhere. Their share of the other radiant gains is not even defined. Both heats disappear, whatever group-gains gives as phi_la. With the-loss-of-the-windows in group-gains phi_la is 0, and this option changes nothing.
- `give-it-to-the-surface-point` **(chosen)**: Add it to phi_s without any loss.

In 2012: Eqs. 486, 488 and 490, p. 360, give θs the light walls' share of sunlight and of the other radiant gains, without a loss. Only the windows' part is reduced, by the same amount as in Eq. 361.

Status: No official answer known for 2020. The previous official text gives this heat to the surface point.

### Which windows count in the light of types 1 and 2?

[Totals of the windows of a group](components/group-windows.yaml), `type-of-window` · Eqs. 263, 264, 266, 267, 269 and 270, pp. 277–278

- `as-printed`: All nine sums run over the windows of type 0. A window of type 0 has no light under index 1 or 2, so the six totals for those types are always 0, and the light of the other windows disappears. Eq. 267 moreover prints Flt2(1) twice, so Flt2(2) has no equation at all. The 0 that this option gives it is our completion.
- `the-type-of-the-total` **(chosen)**: The total of type n runs over the windows of type n. Eq. 267 gives Flt2(2).
- `number-in-brackets-ignored`: Keep the condition and ignore the number in brackets. The totals of types 1 and 2 then repeat that of type 0: its light counts three times, and that of the other windows is lost.
- `eq-267-gives-type-2-the-light-of-type-1`: Correct the conditions, but in Eq. 267 only the name of the result. Flt2(2) is then the light of the windows of type 1.

In 2012: Eqs. 431 to 433, pp. 323–324, sum over all windows of the group. The types are new in 2020, so it does not help.

Status: No official answer known.

### Which area does the share of a direction multiply?

[Totals of the windows of a group](components/group-windows.yaml), `area-by-direction` · Eqs. 272, 274, 276 and 278, pp. 278–279, against the headings above them

- `as-printed`: The area of all windows, roof windows included. They are then spread over the four directions.
- `vertical-windows` **(chosen)**: The area of the vertical windows, by which the share was divided. The result is the area that really faces that way.
- `share-of-all-windows`: Divide by the area of all windows in Eqs. 271, 273, 275 and 277 instead, as the words of Table 45 (p. 274) allow. The areas are those of vertical-windows, and the shares become smaller where there are roof windows.

In 2012: Eqs. 435, 437, 439 and 441, pp. 324–325, print the same product under the same headings. The formula is old, which speaks against this option.

Status: No official answer known for 2020. The previous official text prints the formula that we do not follow.

### Does the heat that a cascade gives to the rooms count as heating or as cooling?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `heat-under-the-name-of-cooling` · The updates after the call of the heater, p. 680, against p. 677

- `heating` **(chosen)**: As heating.
- `cooling-as-printed`: As cooling. Page 680 adds it to Qfou_fr, and Qfou_ch stays 0. This is not calculated here.

In 2012: Page 661 prints Qfou_ch.

Status: No official answer known. The 2012 text agrees.

### What is the unit of Pvent,gaine?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `unit-of-the-power` · Table 243, p. 915, against Eq. 1443, p. 926

- `watt` **(chosen)**: W, a power.
- `as-printed`: °C, as in the table. Not calculated here.

In 2012: Page 867 prints °C too, and Eq. 1289 (p. 878) is the same.

Status: Shown from the equation. No official correction known.

### How is the fan divided if one machine heated and another cooled in the hour before?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `heat-in-both-directions` · Eqs. 1403 and 1404, p. 919, with Eq. 1452, p. 928

- `as-printed`: By the heat with its sign. With −300 W and +200 W the shares are 3 and −2, so one machine uses negative electricity.
- `by-amount` **(chosen)**: By the amount of heat, without the sign. The shares are then 0.6 and 0.4.

In 2012: Eqs. 1249 and 1250 (p. 871) and 1298 (p. 880) are the same.

Status: Shown from the equations. No official correction known.

### Which interval does the loop choose for a temperature between two rows?

[What an electric heat pump gives and uses at full load in one hour](components/heat-pump-at-full-load.yaml), `loop-over-the-temperatures` · The loops in Eqs. 1283 and 1284, pp. 811 and 812

- `the-interval-around-it` **(chosen)**: The first one whose upper end is not below the temperature. The loop then stops.
- `the-interval-above`: The next one, because the test for the rows compares with the lower end of the interval, i1. The last interval but one then has no rule. This is not calculated here.
- `the-last-interval`: Always the last one, because the line that stops the loop stands outside the test and does not work. This is not calculated here.

In 2012: The test for the rows has the index of the loop (p. 727). The line that stops the loop stands in the same place (pp. 726 and 727).

Status: Shown from the words of p. 756. No official correction known.

### Does the ratio of the two flows multiply the whole difference of temperature?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `place-of-the-bracket` · Eq. 1422, p. 922

- `whole-difference` **(chosen)**: Yes. The exchange is ε times the smaller flow times the difference between the ground water and the water from the machine.
- `as-printed`: No. It multiplies the temperature of the water from the machine only.

In 2012: Eq. 1268 (p. 874) has the same misplaced bracket.

Status: Shown from the equation. No official correction known.

### Which density has the fluid of the second circuit if the pumps have a variable speed?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `density-at-variable-speed` · Eq. 1413, p. 921, second line, against Eqs. 1411 and 1412

- `of-its-own-fluid` **(chosen)**: Its own, ρinter, as for the other pumps.
- `as-printed`: That of water, ρeau.

In 2012: Eq. 1259 (p. 873) prints ρinter.

Status: No official correction known for 2020. The previous official text prints the density of the fluid.

### If hot water took a part of the hour, does the electricity for heating or cooling count only for the time that is left?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `electricity-in-the-time-left` · Eqs. 1293 and 1294, pp. 813 and 814, with Eqs. 1300 to 1310, pp. 816 and 817, against p. 1691

- `time-left` **(chosen)**: Yes. The power of the compressor is reduced in the same way as the heat.
- `whole-hour`: No. Only the heat is reduced.

In 2012: The pages that we read (pp. 786 to 790) have no such factor.

Status: Shown from the equations. No official correction known. No effect on a machine with one service.

### What if hot water takes more than three quarters of the hour before cooling?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `no-time-left-to-cool` · Eq. 1294, p. 814

- `nothing` **(chosen)**: The machine does not cool in this hour. All that is asked is still missing.
- `as-printed`: The part of the hour, and with it the power, is below 0. The machine then warms the rooms.

Status: Shown from the equation. No official correction known. No effect on a machine that makes no hot water.

### From which cell does the table of a machine from ground water to room air grow?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `pivot-of-ground-water-to-air` · The pivot (2,4), p. 774, and Eq. 1249, p. 775, against Figure 122 and the sentence below it, p. 774

- `at-8.5-and-20` **(chosen)**: From 8.5 °C upstream and 20 °C downstream, which is row 4 and column 2. The four other rows of column 2 are filled from it.
- `as-the-numbers-say`: From row 2 and column 4, which is 10 °C downstream and 18.5 °C upstream. Without measured cells Eq. 1250 then has nothing to start from in the rows at 15 and 20 °C. This gives no table.

In 2012: The same numbers, with the upstream temperature first (pp. 743 and 744). In that order they are right.

Status: Shown from the equations. No official correction known.

### If hot water takes only a part of the hour, does the machine use its full power for that part or for the whole hour?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `electricity-for-a-part-of-the-hour` · Eqs. 1321 and 1322, p. 818, against p. 817 and Figure 139, p. 818

- `part-of-the-hour` **(chosen)**: For that part. The full power counts for LR of the hour.
- `whole-hour`: For the whole hour, however little hot water is asked for.
- `whole-hour-unless-idle`: For the whole hour, as printed. But without hot water, because nothing is asked or the machine is past its limits, only the power at rest counts, as Section 8.23.3.7.6 has it.
- `all-for-a-part-of-the-hour`: The whole result of Eqs. 1321 and 1322 is a power while the machine runs, and Eq. 1327 lacks the part LR of the hour. Then nothing is used in an hour without hot water, and the COP of Eq. 1323 stays as printed.

Status: Shown from the equations. No official correction known.

### What does the second pump use if it has a variable speed?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `second-pump-at-variable-speed` · Eq. 1447, p. 927, last line

- `its-own-power` **(chosen)**: Its own power times the load, or times 0.3 if the load is smaller.
- `power-of-the-first-pump`: The same formula with the power of the first pump, which the page prints. The name before the equals sign is then a slip.
- `nothing-new`: Nothing. The line repeats the first pump, name and all, and the second one has no value. We then take 0.

In 2012: Eq. 1293 (p. 879) prints the second pump on both sides.

Status: No official correction known for 2020. The previous official text prints our option.

### How is the electricity divided if one machine heated and another cooled in the hour before?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `heat-in-both-directions` · Eqs. 1403 and 1404, p. 919, with Eq. 1452, p. 928

- `as-printed`: By the heat with its sign. With −300 W and +200 W the shares are 3 and −2, so one machine uses negative electricity.
- `by-amount` **(chosen)**: By the amount of heat, without the sign. The shares are then 0.6 and 0.4.

In 2012: Eq. 1298 (p. 880) is the same.

Status: Shown from the equations. No official correction known.

### What stands between the first temperature and the fraction for the air and the surface point?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `missing-plus-signs` · Eqs. 825 and 826, p. 528, first and second line

- `plus` **(chosen)**: A plus sign, as in the other lines.
- `nothing`: Nothing, so a multiplication. Kelvins would be multiplied by degrees, so this option is not calculated here.

In 2012: Eq. 888, p. 526, prints all plus signs for the end of the hour and Eq. 889 lacks the same two for the means. Both are printed to the end of the line.

Status: Shown from the equations.

### What does Eq. 1689 define for collective housing?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `adults-in-collective-housing` · Eq. 1689, p. 1056, against Eq. 1685 on the same page

- `number-of-units` **(chosen)**: The number of units Nu, equal to the number of adult equivalents, as Eq. 1685 does for houses.
- `as-printed`: Eq. 1689 begins with N_max where Eq. 1685 begins with Nu. N_max then equals a formula of itself, and nothing gives Nu, which Eq. 1691 needs. Solved as an equation in one unknown, it gives no usable number: any value up to 1.75 for one dwelling, 0 or 6.125 for two, and only 0 from four on. It is not calculated here.

In 2012: Eq. 1421, p. 947, begins with Nu.

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### What does the electric heater of a loop use if the loop takes in more heat than it loses?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `electricity-below-0` · Eq. 1746, p. 1080, and Eq. 1758, p. 1084

- `at-least-0` **(chosen)**: Nothing.
- `as-printed`: A negative amount.

In 2012: The same equations (Eqs. 1444 and 1456, pp. 962 and 965).

Status: No official answer known.

### How is the temperature of the water that leaves the exchanger found?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `printed-iteration` · Eqs. 2836 to 2840, p. 1533, against Eq. 2833 on the same page

- `as-printed`: By the printed loop: start with ΔTs = 50, and replace it again and again by ΔTe minus the printed fraction, until Idfin is 0.01 or less, 500 times at most. It cannot be written as a formula here, and it does not lead to the solution.
- `solve-the-equation` **(chosen)**: By solving Eq. 2833 for ΔTs, with any method.

Status: No official answer known.

### What is the first term of the heat that the modules need?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `temperature-added-to-energy` · Eq. 2868, p. 1536

- `as-printed`: A temperature, θprim_ECS. It cannot be added to energies, and the sheet does not define it. It is not calculated here.
- `heat-of-the-draws` **(chosen)**: The heat Qprim_ECS of Eq. 2845 (Q_puisage here), as the formula in is has it.

Status: No official answer known.

### Is the loss from which the recovered heat of one module is taken that of one module or of all?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `recovered-heat-of-one-module` · Eqs. 2873 and 2874, p. 1537, against Eq. 2860, p. 1536

- `as-printed`: Of all. Eq. 2860 multiplies by the number of modules, and Eq. 2873 does so once more.
- `of-one` **(chosen)**: Of one. The loss of all modules is divided by their number.

Status: No official answer known.

### Does the average temperature of the water that goes back take into account how long each flow lasts?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `average-return` · Eq. 2870, p. 1537, against Eq. 2869 on the same page

- `as-printed`: No. It weights with the flows alone, as if both ran all the time.
- `flow-and-time` **(chosen)**: Yes. Each flow counts with the part of the hour in which it runs, as in Eq. 2869.

Status: No official answer known. The chosen option departs from the print.

### Is 1.16 the heat that a cubic metre or a kilogram of water holds per kelvin?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `unit-of-the-specific-heat` · Table of constants, p. 1530, with Eqs. 2829, 2844 and 2845

- `per-kilogram` **(chosen)**: A kilogram.
- `as-printed`: A cubic metre, 1.16 Wh/(m³ K). Then the density in the equations is too much, and without it the power is a thousand times too small. It is not calculated here.

Status: Physics.

### Which weight does the motor lift while the lift speeds up?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `weight-at-the-start` · The first lines of Eq. 2299, p. 1306, and Eq. 2300, p. 1307

- `as-printed`: The cabin and the counterweight together, G + F(X). It costs energy on the way down and gives it back on the way up.
- `difference` **(chosen)**: The difference between them, G − F(X), as in the lines for steady speed.

Status: Mechanics, with the second lines of the same equations. No official answer known.

### Does a heavy cabin help or hinder while the lift brakes on its way up?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `weight-when-braking` · The last line of Eq. 2300, p. 1307

- `as-printed`: It helps: the term is + (G − F(X)), as on the way down.
- `hinders` **(chosen)**: It hinders: the term is − (G − F(X)), as at steady speed on the way up.

Status: Mechanics, with the line above. No official answer known.

### How long is the part of a trip at steady speed?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `distance-at-steady-speed` · The second lines of Eq. 2299, p. 1306, and Eq. 2300, p. 1307, against Eq. 2291, p. 1306

- `as-printed`: The trip less V²/2a.
- `less-both-ends` **(chosen)**: The trip less V²/a, which is V²/2a for speeding up and the same again for braking.

Status: Algebra, with Eq. 2291. No official answer known.

### How long does the lift keep the power dP1 before the first step of its standby?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `standby-without-a-time` · Four terms of Eq. 2303, p. 1307

- `as-printed`: A share of one second in the whole year: the share is not multiplied by a time.
- `share-of-the-standstill` **(chosen)**: The share times the standstill. By day that is T1 at every stop, but not more than the stop lasts. By night the same for one stop a night.

Status: Units and algebra. No official answer known.

### How long are the nights of a lift that serves several zones?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `mean-night` · Eq. 2296, p. 1306, and the sentence above it

- `as-printed`: The sum of the nights of its zones, each times the part of the trips of that zone that this lift makes.
- `weighted-mean` **(chosen)**: The mean of the nights of its zones, with these parts as weights.
- `weighted-by-load`: The mean with C(i,z) · Qz as weights, the shares of Eq. 2309.

Status: A year has 8,760 hours, and p. 1306 has the word for mean. The weights are our choice. No official answer known.

### In which unit is the energy of the year?

[Electricity for the light of halls and stairs in a block of flats](components/light-of-common-parts.yaml), `watt-hours-or-kilowatt-hours` · Eq. 794, p. 503, against its heading and Table 80, p. 502

- `as-printed`: As the equation stands, without a factor. The number is then in watt-hours.
- `kilowatt-hours` **(chosen)**: Divide by 1000.

Status: Shown from the units. No official answer known.

### How many hours does the year have?

[Electricity for the light of halls and stairs in a block of flats](components/light-of-common-parts.yaml), `first-hour-of-the-sum` · The sum from 0 to 8760 in Eq. 794, p. 503

- `as-printed`: The numbers 0 to 8760 are 8,761 hours. To calculate it, pass one hour more.
- `hours-of-the-year` **(chosen)**: 8,760 hours.

Status: Shown by counting. No official answer known.

### Which hours do the two means contain?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `hours-in-the-means` · Eq. 353, p. 317, and Eq. 357, p. 318

- `as-printed`: The sums run from h-1-24 to h-1 and from h-1-336 to h-1, both ends included. They add 25 and 337 temperatures and divide by 24 and 336. In hour 25 the sum needs the temperature before the first hour.
- `last-24-and-336` **(chosen)**: Add the 24 temperatures of the hours h-24 to h-1, and the 336 of the hours h-336 to h-1. The divisors stay.
- `divide-by-25-and-337`: Keep the printed bounds and divide by the number of terms.
- `skip-the-last-hour`: Add the 24 temperatures of the hours h-25 to h-2, and the 336 of the hours h-337 to h-2.

Status: No official answer known.

### What is the resistance between the daily mass and a slow mass, when the printed difference can be 0 or negative?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `slow-mass-with-more-exchange-area` · Eqs. 329 and 330, p. 314, against formulas 281 and 283 of the Th-Bat rules, p. 338, and their pp. 366 and 370

- `as-printed`: The difference R_mss - R_mqs, and R_mas - R_mqs. It is negative as soon as the slow mass has more exchange area than the daily one. Heat then flows from cold to warm.
- `no-exchange` **(chosen)**: The printed difference where it is positive. Otherwise no exchange, as the notes on p. 314 say for a difference of 0.
- `own-exchange-area`: Do not subtract R_mqs, in any group. The conductance of a slow mass is h_is × A_ms or h_is × A_ma.
- `refuse`: Refuse a group in which a slow mass has extra capacity and more exchange area than the daily mass.

In 2012: The summer correction (p. 1163) uses the two-week capacity with one plain resistance Rms, between the inner surfaces and the room (p. 354), and subtracts nothing. It is another calculation, so this is weak support for own-exchange-area.

Status: No official answer known. The FAQ RE2020 of the ministry says nothing about it (answers up to 24 September 2026).

### What if a slow mass is so heavy beside the daily one that the temperatures swing wider and wider?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `slow-mass-that-overshoots` · Eqs. 353 to 360, pp. 317–318, with Eq. 365, p. 319

- `calculate` **(chosen)**: Calculate every hour as the equations say. Whoever calculates the year watches the temperatures.
- `refuse-a-heavy-slow-mass`: Refuse a group in which a slow mass adds more than 4.5 times the daily capacity.

Status: No official answer known. The FAQ RE2020 of the ministry says nothing about it (answers up to 24 September 2026).

### Does a slow mass with a resistance of 0 exchange everything or nothing?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `equal-exchange-areas` · Notes under Eqs. 329 and 330, p. 314

- `as-printed` **(chosen)**: Nothing. The notes set the conductance to 0 when the resistance is 0.
- `follow-the-limit`: As the resistance goes to 0 the conductance grows without limit, and the average of the mass over the hour becomes the mean that drives it. The heat flow becomes 2 × rate_ms × (theta_ms_previous - drive_ms).

Status: The text gives the rule. Its physical fault has no official answer known. The FAQ RE2020 of the ministry says nothing about it (answers up to 24 September 2026).

### In which unit are the needs that are weighed?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `watt-hours-or-kilowatt-hours` · Eqs. 2379 to 2381, p. 1359, against Table 331, pp. 1356–1357

- `as-printed`: As the equations stand, without a factor. The numbers are then watt-hours.
- `kilowatt-hours` **(chosen)**: Divide by 1000.

In 2012: Eqs. 87 to 90, p. 108, also print no factor. Page 1146 explains it. The needs are in Wh/m² inside the calculation and are shown in kWh/m².

Status: Settled by Annexe II.

### Does a cooling need raise Bbio?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `sign-of-the-cooling-need` · Eqs. 2380 and 2385, p. 1359, against Eq. 810, p. 524

- `as-printed`: The need goes in as Eq. 810 gives it, zero or negative. Cooling then lowers Bbio. The next components refuse a negative need, so this option ends here.
- `size` **(chosen)**: The size of the need goes in.

In 2012: Eq. 874, p. 522, also gives a negative need, and Eqs. 87 to 94, pp. 108–109, print no change of sign.

Status: Shown from the equations. No official answer known.

### Up to which speed in the duct does the test of the cowl count?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `end-of-the-test` · Eq. 689, p. 421, against Eq. 688, p. 420

- `as-printed`: 8 m/s × 8 / wind. In a wind below 8 m/s that is beyond the end of the test. The loop of Eq. 694 can then run past the table. Here the last straight line is extended, which no page says.
- `in-proportion-to-the-wind` **(chosen)**: 8 m/s × wind / 8, the speed that Eq. 688 turns into the last one of the test.

In 2012: Eq. 803, p. 449, is the same, beside the same figure.

Status: Shown from the equations and the figure. No official correction known.

### Which way does the transmittance change between 120° and 150°?

[Opaque walls of a group](components/opaque-walls.yaml), `interpolation-of-overhanging-walls` · Eq. 294, second formula, p. 292

- `as-printed`: The formula gives the downward value at 120° and approaches the vertical value at 150°. The transmittance jumps at both ends. Exactly at 150° the text gives the downward value. Table 48 says "above" 150°, which would give the vertical one here.
- `from-vertical-to-downward` **(chosen)**: The vertical value holds at 120° and the downward value at 150°, with a straight line between them.

In 2012: Eq. 453, p. 337, prints the same formula under the same words. So 2020 did not lose anything in copying, and 2012 does not support the swap.

Status: No official answer known for 2020. The previous official text prints the same formula as 2020.

### How much heat do the pipes outside the heated volume lose?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `loss-outside-the-heated-volume` · Eq. 2886, p. 1541, under the last sentence of p. 1540, and Eq. 2891, p. 1541

- `as-printed`: The page announces the total loss outside the heated volume, and prints θpertes_vc_gaines_MTA = 0 in its place. Only the pipes to the modules (Eq. 2887) are left. The main pipes lose nothing there.
- `like-the-loss-inside` **(chosen)**: The main pipes and the pipes to the modules together, as Eq. 2883 has it inside.
- `nothing`: The printed line means that the loss outside is 0, whatever the pipes.
- `no-loss-of-the-short-pipes-inside`: The printed line means what it says. The pipes to the modules lose nothing inside the heated volume, against Eq. 2884, and the loss outside is that of like-the-loss-inside.

In 2012: Eqs. 982 and 983, p. 589, of the sheet on shared heating pipes give the temperature outside the heated volume and this loss, for the main pipes. They are Eqs. 924 and 925 of 2020.

Status: No official answer known.

### Over which equipment do the second sum of Eq. 2359 and the first sum of Eq. 2361 run?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `indexes-of-the-sums` · Eq. 2359, p. 1338, and Eq. 2361, p. 1339

- `as-the-terms` **(chosen)**: Over the decentralised water heaters, and over the shared hot water networks. These are the indexes of the terms.
- `as-under-the-sums`: Over the tanks, and over the shared heating networks, as printed under the sums. Pass 0 for a water heater without a tank and for the pump of a hot water network that has no heating network with its number.

In 2012: The same indexes (Eq. 1756, p. 1125, and Eq. 1758, p. 1126).

Status: No official answer known.

### Does heating or cooling start when it is already later than it should have started?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `late-restart` · Eq. 846, p. 560, and Eq. 847, p. 561, with Eq. 844, p. 560

- `as-printed` **(chosen)**: No. A restart begins only if the return is exactly as many hours away as the duration found in this hour. If that hour is missed, there is none.
- `at-once`: Yes. It begins as soon as the return is not further away than the duration.

In 2012: Eqs. 909 and 910, pp. 544 and 545, have the same conditions.

Status: No official answer known. Uncertain.

### When is the running mean set to 0?

[Running mean of the outdoor temperature](components/running-mean-outdoor-temperature.yaml), `first-hour-or-first-day` · Eq. 1 and the sentences above it, p. 32, against Eq. 57, p. 76

- `first-hour`: In the first hour of every day, as Eq. 1 prints. That is the one hour in which the mean is calculated for the whole day, so it would be 0 all year.
- `first-day` **(chosen)**: On the first day of the simulation, as Eq. 57 prints for the same quantity.
- `other-hours`: Set 0 in the first hour of every day and use the second formula in the 23 others. The text above Eq. 1 says that the value of the first hour holds all day, so this option contradicts it. It is not calculated here.

In 2012: Eq. 49, p. 75, prints j = 1. Sheet 5.1 on the weather has no running mean (pp. 41–42).

Status: Read in another sheet of the same text (4.5). No official answer known.

### Is the cooling need a positive number here?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `sign-of-the-cooling-need` · Eqs. 85, 86 and 90, pp. 92–93, against Eq. 810, p. 524

- `as-printed`: The need as Eq. 810 gives it, which is never above 0.
- `size` **(chosen)**: The size of the need, without its sign.

In 2012: Eqs. 73 to 76 and 80, pp. 90–91, print the same sums and the same test. Eq. 874, p. 522, also gives a negative need.

Status: Shown from the equations. No official answer known.

### On which days does the adaptive comfort period stop the heating and start the cooling in Th-D?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `test-of-the-comfort-period` · Eqs. 76, 77 and 80, pp. 88–89, and Eq. 88, p. 93, against Table 8, p. 81, and Eq. 90, p. 93

- `as-printed`: On all days. The equations test whether the indicator is ≥ 0, and it is 0 or 1.
- `in-the-period` **(chosen)**: On the days of the period, when the indicator is 1.

In 2012: The method has no such period.

Status: Shown from the equations. No official answer known.

### Which day leaves a full sum when a new one comes in?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `day-that-leaves` · Eqs. 70, 72, 75, 84 and 86, pp. 86, 87 and 92, against Eqs. 71 and 85

- `as-printed`: The day from 9 h of day j − 28 to 9 h of day j − 27.
- `the-oldest` **(chosen)**: The day before that one, from 9 h of day j − 29 to 9 h of day j − 28.

In 2012: Eqs. 61, 63, 65, 72, 74 and 76, pp. 84 to 90, take away day j − 28 where the sum of the day before starts with day j − 29. It is the same slip.

Status: Shown from the equations. No official answer known.

### How many days enter the first mean after a restart?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `first-week-after-a-restart` · Eq. 73, p. 87

- `as-printed`: One day, from 9 h of day j − 1, divided by the 168 hours of a week.
- `seven-days` **(chosen)**: Seven days, from 9 h of day j − 7, divided by 168.

In 2012: The method has no restart (Eq. 67, p. 86).

Status: Shown from the equations. No official answer known.

### Do the pipes warm the building in an hour in which the pump does not run?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `losses-while-the-pump-stands-still` · Eq. 1973, p. 1170, with the title of 9.15.3.1, p. 1167

- `as-printed`: Yes, in every hour. The temperature is the one the loop would have if the pump ran.
- `only-while-running` **(chosen)**: No. The loss is 0 while the pump stands still.

In 2012: Eq. 1509, p. 1002, has no condition either.

Status: No official answer known. The chosen option departs from the print. The energy balance is the reason, and not a sentence of the page.

### What is the sign of the second-order loss when the loop is colder than the outdoor air?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `second-order-loss-of-a-cold-loop` · Eqs. 1963, 1964, 1966 and 1967, p. 1168

- `as-printed` **(chosen)**: Always a loss, because the difference in temperature is squared.
- `with-its-sign`: A gain when the loop is the colder one, as for the first-order term.

In 2012: Eqs. 1500, 1501, 1503 and 1504, p. 1000, are the same.

Status: No official answer known.

### Does the −1 in Fopt belong to the denominator?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `reflection-at-the-glass` · The definition of Fopt(x), p. 1351

- `as-printed`: Yes. The fraction bar covers cos(…) − 1.
- `beside-the-fraction` **(chosen)**: No. Fopt is 1 − 0.05 × (1 / cos(…) − 1).

In 2012: Page 1137 prints 1/cos(…) on one line with the −1 after it, inside the outer bracket. That is the chosen formula.

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### Does the electricity of the fans and pumps of a machine that heats the rooms count under heating or under cooling?

[Load of a heat pump for both services, and where its fans and pumps count](components/source-electricity-by-use.yaml), `heating-booked-as-cooling` · Eq. 1055, p. 687

- `heating` **(chosen)**: Under heating.
- `cooling-as-printed`: Under cooling. The page prints the number 2 for the part that hot water leaves.

In 2012: Eq. 1097, p. 670, prints the number 1.

Status: No official answer known. The 2012 text agrees.

### What does the minimum in Eqs. 2544 and 2545 compare?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `garbled-minimum` · Eqs. 2544 and 2545, p. 1401, with the paragraph on the maximum above them and Table 339, p. 1398

- `setpoint-plus-two-and-the-limit` **(chosen)**: The setpoint plus Δθop_min_max, 2 °C, and the limit of category 1 from Eq. 2543.
- `no-maximum`: Nothing. The limit of category 1 holds as it is.
- `always-plus-two`: Nothing. What can still be read is the setpoint plus an allowance of category 1, 2 °C, whatever the weather.

In 2012: The method has Eq. 2543 with the setpoint of the hour (Eq. 50, p. 75) and no maximum.

Status: The words of the page, and the Guide RE2020 of the ministries and Cerema, version of September 2026, p. 73. No official correction known.

### Is the height of the sun in radians or in degrees in the formula for the direct illuminance?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `unit-of-the-sun-height-in-the-illuminance` · §3.1.3, p. 32, against Table 1, pp. 28–29

- `radians` **(chosen)**: Table 1 gives γ in radians, and the formula names no other unit. The factor then stays between 2.4 and 20.4 lm/W.
- `degrees`: The formula wants degrees. The factor then rises from 2.4 lm/W at the horizon to about 109 at 69°, and is 66 at 90°.

In 2012: The same formula, p. 42, and the same radians in Table 1, pp. 39–40. It does not help.

Status: No official answer known.

### Is the difference between the two azimuths brought back into −π to π?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `difference-of-two-azimuths` · Eqs. 3 and 4, pp. 39–40

- `as-printed`: Only the two azimuths are brought back. Their difference can reach 2π. With the sun at −120° (early on a summer day) and a wall that faces north (180°), it is −300°, and Eq. 4 treats the sun as behind the wall. For a wall that faces exactly north the text also leaves open whether its azimuth is −180° or 180°, and here the first would give 60°.
- `brought-back` **(chosen)**: Bring the difference back too. The same sun is then at 60° from the direction of the wall, and in front of it.

In 2012: Sheet 5.2 goes from the preliminaries straight to the direct irradiance (p. 47) and has no such angle there.

Status: Geometry. No official answer known.

### Which number selects the day programme?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `number-of-the-day-programme` · Eqs. 1811 and 1812, p. 1109, against Table 284, p. 1101

- `two` **(chosen)**: 2, as the table says.
- `one`: 1, as Eq. 1812 prints. It would then select the night programme as well.

In 2012: There is no day programme (pp. 978 and 983).

Status: The table settles it.

### Is the energy that is left over that of one tank or of all of them?

[What an electric hot water tank gave, used and lost](components/tank-totals.yaml), `several-tanks` · Eq. 1953 with Eqs. 1952 and 1954, p. 1159, against Eq. 2010, p. 1187

- `all-of-them` **(chosen)**: Of all. Multiply what one tank left by their number.
- `one`: Of one, as printed.

In 2012: Eq. 1514 (p. 1006) divides the demand in the same way.

Status: No official answer known.

### Does Eq. 1009 set the temperature for hot water or for heating?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `names-in-the-equation-for-hot-water` · Eq. 1009, p. 671, with the sentence above it

- `hot-water` **(chosen)**: For hot water. theta_aval_ecs is theta_wm_ecs.
- `as-printed`: It prints the names of heating on both sides. Hot water would then be made at the constant temperature of heating.

In 2012: Eq. 1056, p. 650, prints both names with ecs.

Status: No official answer known. The 2012 text agrees.

### Are the values of Table 6 in W/(m.K) or in W/(m²K)?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `unit-of-table-6` · Heading of Table 6, p. 26, against Formula 7, p. 21

- `per-area` **(chosen)**: W/(m²K).
- `as-printed`: W/(m.K). Then Formula 7 gives no loss in W/K. Not calculated here.

Status: No official correction known.

### How long does the hour last after the drying has stopped?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `one-or-3600` · Eq. 835, p. 549, against the same difference on p. 550

- `rest-of-the-hour` **(chosen)**: 3600 seconds less the time of the drying.
- `as-printed`: 1 less that time, with both in seconds.
- `one-hour-used-as-seconds`: 1 hour less that time in hours, and the result goes unconverted into Eq. 831, which takes it for seconds.

In 2012: Eq. 898, pp. 533 and 534, prints the same 1 and the same 3600.

Status: Settled by the units and by p. 550.

### With which flow does the time until the drying stops follow, the air that is cooled or all air of the fan?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `cooled-air-or-all-air` · Eq. 835, p. 549, the line with CalculTemps

- `cooled-air` **(chosen)**: The air that is cooled to the temperature of the coil, Qm_recirc_eff, as in every other line.
- `all-air`: All air that the fans move, Qm_recirc.

In 2012: Eq. 898, p. 533, prints the same.

Status: No official answer known. Our reading keeps the balance of water.

### Are heat and electricity still added after the first 24 hours of stage E?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `sums-after-24-hours` · The lines under “Sinon” before Eq. 2245, p. 1285

- `both-go-on` **(chosen)**: Yes, both, as in the first 24 hours.
- `only-the-hours`: No. Only the hours are counted, the one line that can be read.

Status: No official answer known.

### To which group does a window between south-east and south belong, from 315° to 360°?

[Outdoor air through open windows](components/window-airflow.yaml), `once-round-the-compass` · Eq. 253, p. 270, with Table 41, p. 257

- `as-printed`: To none in the first way of grouping, whose groups run from −45° to 315°. The same holds for negative angles below −45°, and for all of them in the second way.
- `by-direction` **(chosen)**: To the group of its real direction, so to the south in the first way. An angle and the same one plus 360° are equal.

In 2012: Eq. 421, p. 318, prints the same bounds.

Status: No official answer known. FAQ RE2020 086 of the ministry (last changed on 20 June 2024) is evidence for the choice, not an answer. Two editions agree on the bounds.

### Is the nominal power in the loss formula multiplied by 1000?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `kilowatts-in-the-loss` · Eq. 1228, p. 746, against Eqs. 1226 and 1227 on the same page, and Table 141, pp. 744–745

- `with-the-factor` **(chosen)**: Yes. A stove of 6 kW and 80 % loses 1500 Wh in an hour at nominal power.
- `as-printed`: No, as the equation stands. The same stove then loses 1.5 Wh, and almost all the energy of the wood becomes useful heat.

In 2012: Eq. 1201, p. 711, leaves it out too, and Eqs. 1199 and 1200 have it.

Status: No official answer known. The units of the table support the choice.

### Do the sums over the year have 8760 or 8761 hours?

[Final and primary energy of a boiler room by use and by kind of energy](components/yearly-energy-of-a-generation.yaml), `hours-from-zero` · Eqs. 1529 to 1534, 1541 to 1546, 1553 to 1558, 1565 and 1566, pp. 960 to 962, against Eqs. 1496, 1503 and 1510, pp. 951, 952 and 954

- `as-the-year-has` **(chosen)**: 8760. Give each hour once.
- `as-printed`: 8761, from h = 0 to 8760. Give also an hour before the first one.

In 2012: The same sums from 0 (Eqs. 1365 to 1370, p. 907) and from 1 (Eq. 1332, p. 897).

Status: Shown from the other equations of the sheet.

### Which density turns the volume that passes an opening into a mass?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `density-by-direction` · Eqs. 160 and 161, pp. 155–156

- `as-printed`: The page names two densities and prints the same words, ΔP = P_ext − P_int, as the condition of each. It cannot be calculated.
- `by-direction` **(chosen)**: That of the group when air leaves (ΔP ≤ 0). When air enters, rho_AN for an inlet and rho_ext for a leak.

In 2012: Eqs. 271 and 272, p. 191, print ΔP ≤ 0 and ΔP > 0 with these densities. The comparisons were lost in 2020.

Status: No official answer known for 2020. The previous official text prints it.

### Which flow belongs to which height?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `labels-high-and-low` · Tables 26 and 29, pp. 150 and 152

- `as-printed`: The row for the high openings holds the flows marked b, for low, and the other row those marked h. One cell of Table 29 repeats vb where sb belongs. All four places have the same share, so no result changes.
- `by-altitude` **(chosen)**: b is at z_b and h is at z_h.

In 2012: Tables 26 and 29, pp. 185 and 187, have the same flows in the same rows and also print z_b beside high and z_h beside low. 2020 corrected the altitudes and not the flows.

Status: No result depends on it.

### What is C_p in the formula of H_v_def?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `specific-heat-in-H_v_def` · The equation numbered (34), p. 156, against Table 21, p. 141

- `as-printed`: C_p, which Table 21 defines as the pressure coefficients of the wind. They have no unit, so the result would be in kg/s and is not calculated here.
- `specific-heat-of-air` **(chosen)**: C_pa, the specific heat of air, 1006 J/(kg·K).

In 2012: Eq. 273, p. 191, also prints C_p.

Status: Units. No official answer known. The previous official text prints the same.

### What is the mean height of the zone?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `mean-height` · The formula below Table 24, p. 145, with Table 21, p. 138

- `as-printed`: h_zone + 0.5 h_plafond. No page defines h_plafond. As the ceiling height of a storey it would add half a storey to the height of the zone, and the level of the floor would not count. Not calculated here.
- `middle-of-the-zone` **(chosen)**: h_plancher + 0.5 h_zone, the height of the floor plus half that of the zone.
- `zone-plus-half-the-floor`: h_zone + 0.5 h_plancher, with the least change to the printed letters.

In 2012: Page 180 prints the same formula. Table 22, p. 174, defines both heights.

Status: No official answer known for 2020. Read from the definitions of the previous official text.

## Contradictions

### Does a cool day in the middle of the season belong to the period?

[Adaptive comfort period](components/adaptive-comfort-period.yaml), `days-between` · The sentence above the algorithm, p. 32, against Eq. 2, p. 33, and §13.5.3.4, p. 1402

- `first-to-last` **(chosen)**: Yes. Every day from the first to the last counts.
- `each-day`: No. Only the days on which the running mean is high enough count.

In 2012: The method has no such period. Sheet 5.1 (pp. 41–42) ends with the illuminances.

Status: The equation. No official answer known.

### Is a day of exactly 16 °C warm enough?

[Adaptive comfort period](components/adaptive-comfort-period.yaml), `exactly-sixteen-degrees` · The algorithm, pp. 32–33, against the sentence above it, p. 32, and p. 1402

- `included` **(chosen)**: Yes, as both searches print.
- `excluded`: No. The two sentences say above 16 °C.

In 2012: The method has no such period.

Status: No official answer known.

### Does the period follow the 16 °C or the comfort limit that it is said to stand for?

[Adaptive comfort period](components/adaptive-comfort-period.yaml), `threshold-or-setpoint` · §3.1.3, p. 32, and §13.5.3.4, p. 1402, with Eq. 58, p. 76, and Table 7, p. 72

- `sixteen-degrees` **(chosen)**: The 16 °C, whatever the building.
- `comfort-limit`: The days on which the comfort limit is above the cooling setpoint. The setpoint is not an input here, so this option is not calculated.

In 2012: The method has the same comfort limits (Eq. 50, p. 75) and no such period.

Status: The text prints the number. No official answer known.

### Which temperature surrounds the tanks, the pipes and the backup heaters if several homes share solar collectors?

[Temperature of the air around the heaters and tanks](components/air-around-the-generation.yaml), `shared-solar-loop` · Eq. 1978, p. 1178 (sheet 9.16), against p. 670

- `as-printed-in-9-16`: Outside the heated volume, that of the outdoor air. Inside it, a mixture of the outdoor air and 20 °C, by b_therm.
- `constant-inside` **(chosen)**: Outside the heated volume, that of the outdoor air. Inside it, 20 °C all year.
- `formula-on-the-other-line`: The formula with b_therm belongs outside the heated volume. Inside it, 20 °C all year.
- `as-any-generation`: That of p. 670, as for any other generation.

In 2012: Eq. 1621, p. 1074, prints the outdoor temperature outside the heated volume and 20 °C inside it, under the same sentence. The formula with b_therm is new in 2020.

Status: No official answer known.

### Is the temperature of air from the hall or another group that of this hour or of the previous one?

[Air that enters a group](components/air-entering-a-group.yaml), `temperature-from-another-group` · Steps 1 to 3 on p. 134, against Table 21, p. 137, and Figure 18, p. 131

- `this-hour` **(chosen)**: That of this hour. The groups are calculated in the order of p. 134.
- `previous-hour`: That at the end of the previous hour. No formula changes. The caller then gives the old value, and the order of the groups no longer matters.

In 2012: Pages 147 and 148 have the same steps. Table 22, p. 173, and Figure 11, p. 144, give the same value at h − 1.

Status: No official answer known.

### At which temperature does air enter that comes through inlets behind a buffer space?

[Air that enters a group](components/air-entering-a-group.yaml), `air-from-a-buffer-space` · §5.6.3.8, p. 159, against Table 52, p. 307, and p. 142, with the remark on p. 315

- `outdoor-temperature`: At that of outdoors, like all air through the envelope.
- `buffer-temperature` **(chosen)**: At that of the buffer space, with the outdoor humidity. Inlets on the outdoors get the outdoor temperature as theta_o.

In 2012: Table 54, p. 352, the remark on p. 358 and the list on p. 194 have the same conflict.

Status: No official answer known. The previous official text has the same conflict.

### Does the air that a system blows into a real hall count?

[Air that enters a group](components/air-entering-a-group.yaml), `supplied-air-of-a-hall` · The line of Eq. 173 for the hall, p. 159, against the list above it and Eq. 174, p. 160

- `counted` **(chosen)**: Yes, like in any other group.
- `left-out`: No. Leave the entry out for a hall.

In 2012: Page 194 and Eqs. 285 and 286, p. 195, have the same difference.

Status: Settled by the rest of the page. No official correction known.

### Are the flows turned into dry air before they enter the balances?

[Air that enters a group](components/air-entering-a-group.yaml), `dry-or-moist-air` · §5.6.1, p. 136, against Eq. 173, p. 159, with the densities of p. 142

- `as-they-come` **(chosen)**: No. They are used as zone-air-balance and the ventilation give them.
- `divided`: Yes. Each is divided by 1 + omega, because those components multiply by the density of moist air. The flow through windows stays as it is, because the density of Eq. 255 (p. 271) has no water in it. This is not exact when fresh air by windows is the larger term of Eq. 256, because Eq. 162 takes that one with moist air.

In 2012: Page 172 calls the flows dry air, p. 178 has the same densities, and Eq. 285 on p. 195 no conversion.

Status: No official answer known. The previous official text prints the same.

### In which unit does the module enter, and in which does the flow come out?

[Air flow through one air inlet](components/air-inlets.yaml), `unit-of-the-module` · Above Eq. 141, p. 147, and Table 21, p. 137, against the remark on p. 136

- `cubic-metres-per-hour` **(chosen)**: In m³/h, the unit of Table 21. The factor 10⁻⁴ contains the conversion, and the flow comes out in m³/s.
- `converted-first`: In m³/s, because p. 136 says that the program converts the flows that a user enters.

In 2012: Eq. 250, p. 182, the m³/h of Table 22, p. 173, and the remark on p. 172 are the same.

Status: No official answer known for 2020. The previous official text prints the same.

### May the module and the two pressure thresholds be negative?

[Air flow through one air inlet](components/air-inlets.yaml), `negative-parameters` · Table 21, p. 137, against §5.6.3.2.1, pp. 147–148

- `as-printed`: Table 21 lets M, dP_1 and dP_2 go down to minus infinity.
- `refuse` **(chosen)**: Refuse a negative value.

In 2012: Table 22, p. 173, has the same bounds.

Status: No official answer known for 2020. The previous official text prints the same.

### Which curve gives C2 in a dwelling with a manual switch?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `curve-for-dwellings` · The points on p. 501 against Table 79, p. 496

- `points-of-the-dwelling-section` **(chosen)**: The points printed in §7.1.3.6.2, with G at 200 lux and 0.05.
- `table-79`: The points of Table 79 for a manual switch (Grad_ecl = 1), with G at 700 lux and 0.3. The heading above the points on p. 501 refers to that table.

In 2012: Page 501 prints the same points for dwellings, with a figure, and also refers to the general table.

Status: No official answer known for 2020. The previous official text prints the chosen points.

### Does I_ecl = 1 mean that lighting is allowed or that it is not?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `meaning-of-the-lighting-index` · Table 77, p. 475, against Table 31, p. 162

- `one-is-allowed` **(chosen)**: 1 is an hour in which the lamps may be on, as Table 77 says.
- `zero-is-allowed`: Table 31 describes 0 as unoccupied with lighting allowed, and 1 as occupied with lighting not allowed. The lamps are then on when nobody is there.

In 2012: Table 31, p. 197, has the same two lines, and p. 482 agrees with Table 77. Eq. 860, p. 491, multiplies the power by I_ecl, so 0 means no lighting.

Status: No official answer known for 2020. The previous official text has the chosen meaning in its equation.

### Which type number do the windows of a dwelling have?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `type-of-window` · Pages 475, 482 and 484 against p. 220 and Table 76, pp. 471–472

- `type-2` **(chosen)**: Type 2, the windows of rooms of ordinary volume. Their light is Flt1(2), Flt2(2) and Flt3(2), and Eq. 784 applies. Roof windows of a dwelling are among them (pp. 277 and 495), although p. 484 speaks of vertical ones.
- `type-1`: Pages 220 and 471 give type 1 to the windows of ordinary rooms. Read with the formulas of p. 483, their light would count as that of roof windows spread evenly over a large hall. The input names keep their 2 here.

In 2012: The light has no types there (Table 74, p. 482). It does not help.

Status: No official answer known.

### Which part of sheet 6.2 gives the flows of balanced ventilation in a home?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `section-for-homes` · The titles on pp. 331, 336, 338 and 341, against the section on homes, p. 332, and Eqs. 390, 420 and 443, pp. 360, 365 and 369

- `as-other-homes` **(chosen)**: The equations for homes, with a high and a normal flow and the hours of Table 57.
- `as-an-air-handling-unit`: The equations titled "Cas des CTA et des VMC double flux", with an active flow CH and a neutral flow ZN. Not calculated here, because a home has neither.

In 2012: The titles on pp. 373 and 374 exclude only units with a variable air flow, so balanced ventilation in a home fell under Eqs. 526 to 529, 543 and 544 (pp. 374 and 377), which are the equations used here.

Status: Read in both sheets and in the previous official text. Two independent readings of the pages made this choice. No official correction known.

### Which flow gives the default area of the ducts in collective housing?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `ducts-in-collective-housing` · Eqs. 424 to 427, p. 340

- `high-flow` **(chosen)**: The high flow, as in Eqs. 424 and 425.
- `weekly-mean`: The mean flow of Eq. 403, the only one that the calculation gives a home.
- `refuse`: There is no default. The project must give its own area. Not calculated here.

In 2012: Eqs. 560 and 561, p. 381, use the highest flow for every system but units with a variable air flow, which have Eqs. 566 and 567 (p. 382).

Status: Read in the sheet and in the previous official text. No official answer known for 2020.

### Does the exchanger stop when it could freeze and has no coil to prevent that?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `frost-without-a-coil` · The words before Eq. 509 against the title and the first paragraph of §6.3.3.4.6.4, all on p. 379

- `stops` **(chosen)**: Yes, in every season. In that hour nothing warms the fresh air before the supply fan.
- `never`: No. The section is only for units with a coil, as its title says.
- `only-in-the-heating-season`: Yes, but only in the heating season, the only time in which the section is called.

In 2012: Page 409 describes this kind of system without a coil against frost, and pp. 414 and 415 calculate it without a check for frost. For larger units p. 418 has no check either if the coil is absent. So the rule is new in 2020, and the 2012 text speaks for the second option.

Status: No official answer known.

### Which mass flows enter the air balance, those of sheet 6.3 or those of sheet 5.6?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `mass-flow-of-the-group` · Eqs. 429 and 451, pp. 367 and 371, against Eqs. 156 and 157, p. 155

- `sheet-5-6` **(chosen)**: Those of sheet 5.6. It multiplies the volume flows by the density of moist air, and uses the temperature of this hour for the air blown in. Sheet 6.3 keeps its own flows for the unit.
- `sheet-6-3`: Those of sheet 6.3, with dry air at 20 °C as reference, and the density of the previous hour for the air blown in.

Status: No official answer known.

### At which temperature does air weigh 1.2 kg/m³?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `reference-temperature` · Table 61, p. 352, against Table 21, p. 141

- `each-sheet-its-own` **(chosen)**: At 20 °C in the equations of sheet 6.3, and at 19 °C in those of sheet 5.6.
- `nineteen`: At 19 °C everywhere.

In 2012: Table 63, p. 408, has 20 °C in this sheet too.

Status: No official answer known.

### How is the power of the fans shared if one unit serves several zones of collective housing?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `unit-for-several-zones` · The first paragraph of chapter 6, p. 321, against Eq. 570, p. 386

- `by-floor-area` **(chosen)**: Over the zones by floor area, and then over the groups of each zone by the air blown in. Run the component once per zone, with its groups and its part of the four fan powers. No formula changes.
- `by-supplied-air`: Over all groups by the air blown in. Run it once for the unit, with the groups of all zones. No formula changes.

Status: No official answer known.

### Does the flow change between occupied and empty hours?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `constant-flow` · §6.1.3, p. 324, against pp. 334 to 336

- `flow-of-the-hour` **(chosen)**: It may. The caller gives the flow of this hour.
- `one-flow`: No. The same flow holds in every hour. Not calculated here, because the flows are inputs.

In 2012: Page 367 has the same sentence, and Eqs. 543 and 544, p. 377, the same weighted mean for homes.

Status: The words of sheet 6.2 for other uses. No effect on homes with the weekly mean.

### Which formulas give the flow of a home in the Bbio?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `formulas-for-homes` · §6.2.3.1.3, p. 335, against §6.2.3.2.1 on the same page

- `weekly-mean` **(chosen)**: Eq. 403, with the high and normal flows of Eqs. 387 to 390. The flow is the same in every hour.
- `as-other-uses`: Eqs. 400 to 402, the section that p. 335 names first. The high flow holds in occupied hours and the normal flow in empty ones.

In 2012: Page 375 sends homes to §8.2.3.1.1.2, the section with their highest and lowest flows, and p. 376 to the weekly mean of Eqs. 543 and 544.

Status: Answered by FAQ RE2020 006 of the ministry (last changed on 20 June 2024).

### Does the high flow of a home run in hours of its own, or is it spread over the week?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `weekly-mean-or-hour-by-hour` · Eq. 403, p. 336, against Eqs. 404 and 405, p. 337

- `spread` **(chosen)**: It is spread. Eq. 403 counts it for 14 of the 168 hours, and every hour has the same flow.
- `hour-by-hour`: An indicator of the hour, CTRL_vent,granddebit, chooses the high or the normal flow. Not calculated here, because the sheet does not define the indicator. The nearest thing is Table 67, p. 425, for hybrid ventilation, with 11 to 12 h and 18 to 19 h in houses, 11 to 13 h and 18 to 20 h in flats.

In 2012: Page 377 has the mean of Eqs. 543 and 544 with the same note, and no hourly formula. Table 68, p. 453, has the same hours for hybrid ventilation.

Status: Read in the sheet and in the previous official text. No answer names the two pairs of equations. FAQ RE2020 006 of the ministry (last changed on 20 June 2024) is evidence for the mean.

### Does the Bbio count 14 hours at the high flow in every home?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `hours-at-the-high-flow` · The second Table 57, p. 336, and notes 1 and 3, p. 337

- `always-14` **(chosen)**: Yes.
- `hours-added`: No. If one device sets all outlets to the high flow, each command adds its hours, so a kitchen and a bathroom make 28. Pass 14 times the number of commands that set the same outlets as Dugd_projet.
- `as-installed`: No. The table has 7 hours with a timer, and 28 in flats with natural or hybrid ventilation. Pass the line of the installed system as Dugd_projet.

In 2012: Page 377 has both notes, and its table has no line for the Bbio.

Status: Answered by FAQ RE2020 006 of the ministry (last changed on 20 June 2024).

### Does a home with humidity-controlled ventilation get other flows in the Bbio?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `humidity-controlled-ventilation` · The formula without a number on p. 332 and note 4, p. 337, against p. 331

- `same-as-any-home` **(chosen)**: No. It gets the flows that hygiene rules ask for.
- `from-the-assessment`: Yes. Its normal flow follows from the mean flow in the technical assessment of the product. Not calculated here. The caller can give that normal flow.

In 2012: Page 377 has a note like note 4, and p. 373 says that flows in the Bbio are hygiene flows.

Status: Answered by FAQ RE2020 006 of the ministry (last changed on 20 June 2024).

### Does the Bbio system use the formulas for ventilation with both a supply and an extract fan?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `formulas-for-two-fans` · §§6.2.3.1.3 and 6.2.3.2.1, pp. 333 and 335, against pp. 333, 337 and 338

- `formulas-for-other-systems` **(chosen)**: No. It uses the sections that p. 335 names, whose title is about systems other than these.
- `formulas-for-two-fans`: Yes, Eqs. 391 to 398 and 406 to 411. Not calculated here, because they need flows that the Bbio does not define. The excess would then follow §6.2.3.3.2, p. 338, which names no value for the Bbio.

In 2012: The best evidence. The title on p. 373 leaves out only air handling units with a variable flow, so a constant system with two fans belonged to that section, and the reference for the Bbio (pp. 375 and 376) fitted. The title has changed since, and the reference has stayed.

Status: The words of the page, and the previous official text.

### Do the flows of the Bbio depend on the ventilation that will be installed?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `system-of-the-building` · §6.1.3, p. 324, and §§6.2.3.1.3 and 6.2.3.2.1, p. 335, against pp. 332, 336, 337 and 338

- `conventional` **(chosen)**: No. Every building gets the flows and the system of the Bbio, also one with natural ventilation or with fresh air by opening windows.
- `installed`: Yes, for those two. Not calculated here. Natural ventilation then has no flows to give (note 2, p. 332), and airing by windows has an excess of its own (p. 338).

In 2012: Page 367 names the same single system.

Status: The words of p. 324. For homes, answered by FAQ RE2020 006 of the ministry (last changed on 20 June 2024).

### Does the flow in a building that is not a home change with occupancy?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `constant-or-by-occupancy` · §6.1.3, p. 324, against §6.2.3, p. 331, and Eqs. 399 to 408, p. 334

- `two-flows` **(chosen)**: Yes. One flow in occupied hours and another in empty ones.
- `one-flow`: No. The flow of occupied hours holds all the time.

In 2012: Page 367 has the word constant, and p. 373 the two flows.

Status: Settled by p. 334, which is the more specific.

### Which flow belongs to an hour whose indicator lies between 0 and 1?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `partly-occupied` · p. 331 and Table 56, p. 327, with the schedules of the uses

- `occupied-above-zero` **(chosen)**: The full flow of occupied hours.
- `only-one-is-occupied`: The flow of empty hours, unless the indicator is exactly 1.
- `weighted`: A mean of the two flows, weighted with the indicator.

In 2012: Page 373 also has only true and false.

Status: No official answer known.

### Does the default loss jump at 400 kW?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `loss-above-400-kW` · c5 and c6 in Table 118, p. 701, against c1 to c4

- `as-printed` **(chosen)**: Yes. It is 0.36 % of the power at 400 kW and 4 % just above, 1.5 kW and 16 kW.
- `value-at-400-kW`: No. Above 400 kW the percentage stays that of 400 kW, as the efficiencies do.
- `misplaced-point`: No. c5 should be 0.4 there. The loss is 1.6 kW just above 400 kW.

In 2012: Page 700 keeps the values of 400 kW for larger boilers. Eq. 1190, p. 702, limits only the power under the exponent.

Status: No official answer known.

### Is an entered efficiency of exactly 100 % refused?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `efficiency-of-exactly-100` · p. 700, the sentence against the message

- `refused` **(chosen)**: Yes, as the message says.
- `accepted`: No. Only more than 100 % is refused, as the sentence says. The domain excludes this.

In 2012: Eqs. 1115 and 1116, p. 682, refuse only above one. For boilers the first tests the efficiency at the lowest water temperature. See the reading efficiency-above-100 of combustion-boiler.

Status: No official answer known.

### Does the conductance of a window follow its shutters from hour to hour?

[What an unheated space sees of the heated rooms beside it](components/buffer-space-heated-side.yaml), `shutters-of-the-window` · Eq. 106 and the sentence under Eq. 107, p. 123, against Table 14, p. 104

- `once` **(chosen)**: No. It is calculated once, without closed shutters.
- `previous-hour`: Yes. The caller gives the value of the previous hour every hour.
- `this-hour`: Yes. The caller gives the value of this hour every hour.

In 2012: The same disagreement. Page 136 has the same sentence, Table 14 (p. 116) the previous hour, and Table 19 (p. 132) no hour.

Status: No official answer known.

### Is an hour of Table 321 named after its start or after its end?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `start-or-end-of-the-hour` · Table 321 and the text above it, p. 1324, with p. 1331

- `end` **(chosen)**: After its end. Column 9 is the hour from 8 to 9.
- `start`: After its start. Column 9 is the hour from 9 to 10, and column 24 the one from midnight to 1.

Status: No official answer known.

### Does IsParamVentilationDefaut = 1 mean that the defaults apply?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `default-flag` · Table 320, p. 1321, against §10.3.3.1, p. 1323

- `one-is-default` **(chosen)**: Yes, 1 is yes and 0 is no.
- `zero-is-default`: No, the defaults apply with 0.

Status: No official answer known.

### Do cars move in the hour that ends at 8?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `eighth-hour` · Table 321, p. 1324, against the line above it

- `table` **(chosen)**: Yes, in homes and shops, as the first column has it.
- `line`: No. From 0 to 8 h there are none, whatever the use.

Status: No official answer known.

### Do the fans of a car park for homes stop on closed days if they have no control?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `closed-days-in-homes` · Eq. 2345, p. 1326, against p. 1319

- `as-printed` **(chosen)**: No. They always run.
- `stop`: Yes, as those with a control.

Status: No official answer known. No effect with NbjO = 1.

### Do the fans run on days on which the sheet on light keeps the car park closed?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `days-without-light` · Table 321 and the text above it, p. 1324, against pp. 1319, 1331 and 1332

- `every-day` **(chosen)**: Yes. Cars move in the same way on every day of the week.
- `only-when-open`: No. Not at weekends for offices, nor on Sundays for shops. To calculate it, give NbjO = 0 on these days.

Status: No official answer known.

### By which area is the electricity shared over the zones?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `which-area` · §10.3.3.7 and §10.3.3.8, p. 1326, against pp. 1323, 1327 and 1333

- `SREF` **(chosen)**: The reference area of the 2020 method.
- `SRT`: S_RT, the area of the 2012 method. To calculate it, give that area.

Status: No official answer known.

### May a car park have less than one space?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `less-than-one-space` · Table 320, p. 1321, and Table 322, p. 1328, against pp. 1323 and 1330

- `refuse` **(chosen)**: No. Npl starts at 1.
- `take-one`: It counts as one space. To calculate it, give Npl = 1.

Status: No official answer known.

### Is the hour that is looked up in a range the start or the end of the time step?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `start-or-end-of-the-hour` · §10.4.3.4 and Eq. 2351, p. 1332, against pp. 1330 and 1331

- `start` **(chosen)**: The start. The hour from 9 to 10 is hour 9.
- `end`: The end. The hour from 9 to 10 is hour 10, and the one before midnight is hour 0 of the same day.

Status: No official answer known.

### Is the car park open in the hour that the second number of the range names?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `end-of-opening` · §10.4.3.4, p. 1332, against p. 1331

- `included` **(chosen)**: Yes. {9; 18} runs until 19 h.
- `excluded`: No, as the brackets in the algorithm have it. {9; 18} runs until 18 h.

Status: No official answer known.

### Does the light of an outdoor car park that is closed burn by day too?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `closed-in-daylight` · Eq. 2353, p. 1333

- `as-printed` **(chosen)**: Yes, at full power in every closed hour, if it does not go off.
- `only-when-dark`: No. The need for light counts then too.

Status: No official answer known. No effect with Ex = 0.

### Can the user give the days and the hours in which the car park is closed?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `days-that-are-closed` · Page 1331 against pp. 1327 and 1330

- `none` **(chosen)**: No. NbjO is 1 on every day, and the hours follow from the kind of use. Give 1. NbjO = 0 remains a valid input, for whoever follows the other option.
- `given`: Yes, whole weeks and opening hours. Give 0 on the closed days. The component has no input for the hours.

Status: No official answer known.

### At what time of the year may fans run in the summer comfort calculation?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `when-fans-may-run` · §8.32.3.1, p. 993, against §8.32.3.3.2, p. 999, and p. 989, with pp. 90 and 1399

- `by-calculation` **(chosen)**: In Th-D on the days of the adaptive comfort period, in Th-C in the cooling season of the group.
- `cooling-season-only`: In the cooling season of the group, in both calculations.
- `both-conditions`: In Th-D only when both hold, in Th-C in the cooling season.

Status: No official answer known.

### Do fans ever use electricity in the energy calculation (Th-C)?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `energy-use-without-a-cooling-season` · §8.32.3.1, p. 993, with p. 90 and §8.32.3.3.2, p. 999

- `as-printed` **(chosen)**: No. They need the cooling season of the group, and a group without cooling has none. The component takes Aut_fr_pro as season-of-the-day gives it.
- `season-as-if-cooled`: Yes, in the season that the group would have with cooling. It is a matter of which number is passed: run season-of-the-day with i_clim = 1 for this purpose.
- `comfort-period`: Yes, on the days of the adaptive comfort period, as in Th-D.

Status: No official answer known. Uncertain.

### Does the electricity count one fan of each type, or all of them?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `one-fan-or-all` · Eqs. 1663 to 1666, p. 1002, against Table 256, pp. 990 and 991

- `as-printed`: One. The power of one fan is taken as the use of the type.
- `all-of-them` **(chosen)**: All. The power is multiplied by the number of fans of the type.

Status: The definitions on pp. 990 and 991. No official answer known.

### May the fans serve all of the occupied area?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `fans-in-every-occupied-room` · The three tests on p. 997, against the sentence above them

- `strictly-less`: No. The sum must be below the occupied share, as the tests print. Where no fan has the use, there is nothing to test.
- `at-most` **(chosen)**: Yes. The sum may be equal to the occupied share.

Status: The sentence on p. 997. No official answer known.

### May a group have fans used by day and by night and also others?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `other-fans-in-a-studio` · The remark on p. 994 against Eq. 1660, p. 1001

- `refused` **(chosen)**: No. It is an error.
- `added`: Yes. Eq. 1660 adds the two effects, each over its own share.

Status: The remark on p. 994. No official answer known.

### Does this sheet give the change of the cooling setpoint that the sheet on emitters takes from it?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `change-of-the-setpoint` · The paragraph below Eq. 800, p. 521, against Table 256, p. 990

- `not-given` **(chosen)**: No. There is no such change, and nothing is passed on.
- `same-as-the-effect`: Yes. It is dtheta_op_BA under another name. No formula changes here: the other sheet would add it to its setpoint.

Status: No official answer known. heating-and-cooling-need has the same question for the Bbio.

### Do these two temperatures belong to this hour or to the previous one?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `this-hour-or-the-previous` · Table 256, p. 990, against Eq. 1659, p. 1001

- `previous` **(chosen)**: To the previous one, h−1, as the equation prints.
- `this-hour`: To this one, h, as the table lists them. To calculate it, pass the results of this hour, and run this step after the heat balance.

Status: The equation. No official answer known.

### Does the central tank also supply the losses of a loop if an electric heater in the loop makes up for them?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `loop-with-a-heater` · Eqs. 2076, p. 1205, and 2080, p. 1208, against Eqs. 1746, p. 1080, and 1752, pp. 1081–1082

- `heater-supplies-them` **(chosen)**: No. The losses of such a loop do not count here.
- `tank-supplies-them-too`: Yes, as printed.

In 2012: Eqs. 1674 and 1678 (pp. 1090 and 1092) print no condition either.

Status: No official answer known.

### Does the heat of one tank or of all tanks of a set leave the central tank?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `one-tank-or-all-of-them` · Eq. 2080, p. 1208, against the figure on p. 1209

- `all-tanks` **(chosen)**: That of all tanks, as Eq. 2080 prints.
- `one-tank-of-each-set`: That of one tank of each set, as the figure shows.

In 2012: Eq. 1678 (p. 1092) is the same. The figure on p. 1093 shows the heat of one tank too.

Status: The equation and the balance of heat settle it.

### Can there be more than one central tank?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `several-central-tanks` · Eq. 2065, p. 1202, against nb_sto^centr in Table 295, p. 1198

- `one` **(chosen)**: No.
- `several`: Yes. Count identical tanks as one, and pass the volume of one zone of all of them together. The losses of these tanks must then be added up too.

In 2012: Eq. 1662 (p. 1087) also fixes the number at 1. We did not look up the table.

Status: The equation settles it.

### Which temperature of the central tank does the solar loop see?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `temperature-for-the-solar-loop` · Step 11, p. 1208, against the figure on p. 1209

- `mean-at-the-exchanger` **(chosen)**: θb_moy_ech, the result of tank-temperature-at-the-exchanger: the mean of before and after the heat was taken out, over the zones that the exchanger covers. Pass it the temperatures after step 10 in the place of those after the last draw.
- `lowest-zone`: The temperature of zone 1 after step 10. Pass that value to solar-loop.

In 2012: The same words and figure (pp. 1092 and 1093).

Status: No official answer known.

### Which factor for Cep,nr does the energy from district networks get when a building takes both heat and cold?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `one-factor-for-heat-and-cold` · Eqs. 2478 and 2489, p. 1377, against Table 333, p. 1371. Eqs. 2446 and 2458 (pp. 1374 and 1375) are the same for a zone

- `by-use` **(chosen)**: Heat gets the factor of heat and cold that of cold. The energy from networks is kept apart by use until then.
- `one-factor`: All of it gets the factor of the heating network. Eq. 2478 has already added the uses, and Eq. 2489 has one factor for each kind of energy.

In 2012: Cep,nr does not exist.

Status: Follows from Table 333. No official answer known.

### Does coal count, and with which factor?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `coal` · The list of energies on p. 1366, against Table 333, p. 1371, and Table 338, p. 1389

- `as-fossil-energy` **(chosen)**: Yes, with the factor 1 of fossil energy in Cep and in Cep,nr.
- `not-in-the-list`: No. The list on p. 1366 has no coal, and Eq. 2478 then leaves it out of every total.

In 2012: Table 198, p. 895, gives coal the factor 1. Eqs. 123 (p. 114) and 129 (p. 115) have a yearly result for it.

Status: No official answer known for 2020. The previous official text prints the factor 1.

### Does the renewable share of a district cooling network lower Cep,nr?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `renewable-share-of-a-cooling-network` · Table 333, p. 1371, against the sentence below it and Table 332, p. 1367

- `as-printed` **(chosen)**: No. The factor of Table 333 is 1.
- `with-the-share`: Yes. The factor is 1 less that share, as for heat.

In 2012: Cep,nr does not exist. Eq. 1768, p. 1173, uses such a share for cooling networks in another indicator, the renewable part of the energy.

Status: Three tables agree, and the Guide RE2020 of the ministries and Cerema, version of September 2026, p. 56, says the same.

### Does wood count in Cep,nr?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `wood-in-the-other-table` · Table 333, p. 1371, against Table 251, p. 948

- `as-printed` **(chosen)**: No, its factor is 0.
- `as-table-251`: Yes, with 1.

In 2012: Cep,nr does not exist. Table 249, p. 1173, gives wood a renewable share of 1.

Status: Settled by Annexe II.

### Is the whole energy of the building divided by the number of people, or its energy per m²?

[Cep for each occupant](components/cep-per-occupant.yaml), `with-or-without-the-area` · Eq. 2553, p. 1406, against the text on p. 1405 and the unit in Table 332, p. 1367

- `whole-building` **(chosen)**: Cep times the reference area, divided by the number of people.
- `cep-itself`: Cep divided by the number of people, in kWh/m² for each of them.

Status: Settled by Annexe II. The reading cep-per-occupant of cep-of-a-building gives the same answer.

### Is the number of people in homes fixed by the rooms, or may the user enter another?

[Cep for each occupant](components/cep-per-occupant.yaml), `people-in-homes` · The text above and below Table 342, p. 1405

- `fixed-by-the-rooms` **(chosen)**: It is fixed, one for each main room.
- `free-entry`: The user enters it, and the table is only a help. To calculate it, give the people of the homes as a zone in N_occ_zn and leave the list of homes empty.

Status: Settled by Annexe II.

### How many people are in a zone that is neither homes nor a school?

[Cep for each occupant](components/cep-per-occupant.yaml), `people-in-other-buildings` · Page 1405, against Annexe II, §5.2.3 (page numbered 96)

- `from-the-programme` **(chosen)**: The number in the programme of the building. Pass it.
- `largest-of-the-timetable`: The most people that the conventional timetable has in any hour: N_occ of occupants-and-internal-gains, added over the groups, largest of the year. Pass that.
- `nominal`: The most that the rooms can hold in the timetables: area times N_occ_nom, added over the kinds of room, without the factors for the hour. Pass that.
- `mean-of-the-timetable`: The mean of the hourly number over the year, or over the hours with people. Pass that.

Status: Annexe II. No official answer known on which number of the timetable is meant.

### Does each service count its losses and electricity over the whole hour, also when the boiler serves both?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `rest-counted-twice` · Eqs. 1092 to 1097, pp. 705–706, and 1104 to 1109, p. 707, against Rfonctecs in Table 114, p. 698, and p. 667, Eq. 1104, and sheet 8.20, pp. 721–724

- `as-printed` **(chosen)**: Yes. Hot water counts the rest of its hour at standby, and heating does so again. The ranges of heating are also those of a whole hour, whatever the hot water has used.
- `hot-water-at-full-load`: No. Hot water runs at full load during its part of the hour, Rfonct,ecs, and heating has the rest. Outside the heating season the rest is standby.
- `heating-in-the-time-left`: Half. Hot water counts its whole hour as printed, and heating only the part of the hour that is left.

In 2012: Boilers make hot water at full load during Rfonctecs, and heating has the rest. See Eqs. 1129 and 1131 (p. 686), 1148 and 1149 (p. 692), 1157 (p. 693), 1159 (p. 694) and 1166 to 1169 (p. 695).

Status: No official answer known for 2020. The previous official text shares the hour.

### What does heating use in an hour that hot water takes completely?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `hour-taken-by-hot-water` · Eqs. 1102 and 1109, pp. 706–707, against pp. 677 and 686

- `nothing` **(chosen)**: Nothing. The boiler is not called for heating, so the load, the losses and the electricity of heating are 0.
- `standby`: The electricity of an hour at rest, as Eq. 1109 gives when the boiler sheet is read alone. The load is 0.
- `as-printed`: The load is zero divided by zero. There is no result.

In 2012: Page 657 has the same condition as p. 677, and Eq. 1169, p. 695, gives 0 too.

Status: No official answer known. Sheet 8.17 answers it.

### Are the losses at rest divided by PCSI to find the fuel?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `fuel-for-losses-at-rest` · Eqs. 1090 and 1108, pp. 705 and 707, against Eq. 1098, p. 706

- `not-divided` **(chosen)**: No, as printed.
- `divided`: Yes, as in an hour in which the boiler works.
- `by-the-efficiency`: By the efficiency at full load on the lower heating value, as sheet 8.20 does. A default gas boiler of 22 kW then uses 5 % more than printed.

In 2012: Eqs. 1164, 1167 and 1174, pp. 695–696, do not divide either. But there Eq. 1119, p. 683, divides the loss by the efficiency on PCI first.

Status: No official answer known.

### Can a boiler that does not condense work with water of 30 °C?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `lowest-temperature-of-a-classic-boiler` · §8.19.3.1.2, p. 699, against the default of θfonct_min in Table 114, p. 696

- `by-kind` **(chosen)**: No. Its water is at least at 40 °C.
- `thirty-for-all`: Yes, as the default in the table says.

In 2012: Page 682 has 30 °C for a condensing boiler, 40 °C for a low-temperature one and 50 °C for a standard one.

Status: The text itself settles it.

### Does warmer water make the boiler better or worse?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `figure-of-the-correction` · Figure 113 against Eqs. 1078 and 1079, p. 703

- `worse` **(chosen)**: Worse, as the equations say.
- `better`: Better, as the rising line of the figure shows. The sign of the correction changes.

In 2012: Eqs. 1122 and 1123, p. 685, have the same sign, without a figure.

Status: The text itself settles it.

### Is the load of heating multiplied by the part of the hour that is left once or twice?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `load-weighted-again` · Eq. 1114, p. 707, against the sums after each call on pp. 677 and 686

- `once` **(chosen)**: Once, in Eq. 1114. The result is the load of the whole hour.
- `again`: Twice. The sums multiply the result of Eq. 1114 by Rpui,dispo and add it to the load of hot water.

In 2012: Page 657 has the same sum, but there the boiler returned the load of one service (Eq. 1127, p. 686).

Status: No official answer known.

### Does all electricity of the boiler warm the house?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `electricity-in-the-heat` · Eq. 1118 against the sentences of §8.19.3.6, p. 708

- `all` **(chosen)**: Yes, as printed, at any load.
- `nothing`: No. Only the losses through the walls do.

In 2012: The same sentences and Eq. 1177, p. 697.

Status: No official answer known. The equation is clear.

### Which of the gaps is the cold one?

[How far a group is too cold or too warm in one hour](components/comfort-gaps.yaml), `descriptions-in-table-7` · Table 7, p. 73, against Eqs. 60 and 61, p. 77

- `equations` **(chosen)**: The one with ch, against the heating setpoint. Those with fr are warm.
- `table-7`: The table describes them the other way round: ch as the gap to the cooling setpoint when it is too warm, and fr as the gap to the heating setpoint when it is too cold.

In 2012: Page 72 has the same descriptions.

Status: Settled by the equations and Table 8.

### Do the limits of the categories follow the setpoint of this hour or that of normal occupation?

[How far a group is too cold or too warm in one hour](components/comfort-gaps.yaml), `setpoint-of-the-limits` · Eq. 58, p. 76, against Eq. 2543, p. 1401, and the note on p. 1400

- `of-this-hour` **(chosen)**: Of this hour, as Eq. 58 prints. A reduced setpoint then raises the limits.
- `of-normal-occupation`: Of normal occupation, as Eq. 2543 prints. To calculate it, run the component again with theta_iifr_plus of zone-schedules as theta_iifr, and take only the results of the three categories from that run.

In 2012: Eq. 50, p. 75, prints the setpoint of the hour. That edition has no other sheet with this limit.

Status: The equation of this sheet. No official answer known.

### Is 0.8 the part of the air that the coil cools, or the part that passes it by?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `what-the-factor-multiplies` · Eq. 819 against the text above it, p. 527, and Table 81, p. 508

- `part-that-is-cooled` **(chosen)**: The part that is cooled. The effective flow is 0.8 times the flow of the fan.
- `part-that-passes-by`: The part that passes by, as the name says. The effective flow is 0.2 times the flow of the fan.

In 2012: Eq. 882, p. 525, prints the same.

Status: No official answer known. The formula as printed, in both official texts.

### Which column of Table 336 holds at exactly 400 m and at exactly 800 m?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `exactly-400-or-800-metres` · Table 336, p. 1384, whose columns share both limits, and Table 334, p. 1381

- `lower-column` **(chosen)**: The lower one. 400 m belongs to the first column and 800 m to the second.
- `higher-column`: The higher one. 400 m belongs to the second column and 800 m to the third.
- `as-table-334`: 400 m belongs to the first column and 800 m to the third. Table 334 says 800 m and above for the third. It does not say where 400 m belongs.

In 2012: Nothing comparable was found.

Status: No official answer known.

### Does a group above the high threshold get the lump sum?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `above-the-high-threshold` · Eq. 2493 and the sentence above it, p. 1383, against p. 1379 and Figure 214, p. 1380

- `as-printed` **(chosen)**: Yes, the amount of the high threshold and no more.
- `none`: No. Page 1379 and the figure describe the lump sum only between the two thresholds. They do not say what holds at exactly a threshold. Here a group at the high one still gets it.

In 2012: Nothing comparable was found.

Status: The equation. No official answer known.

### Which table gives the energy per degree-hour?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `two-tables-of-coefficients` · The two tables on pp. 1383–1384

- `table-335` **(chosen)**: The second one, with 28 uses.
- `struck-out-table`: The first one, which is struck out. It has four uses, and gives secondary education the 0.016 of primary education. For the uses it leaves out, this option keeps Table 335.

In 2012: Nothing comparable was found.

Status: Settled by the edition.

### Does the table grow from the column or from the row of the pivot?

[Performance of an electric cooling machine at full load, for all pairs of temperatures](components/cooling-machine-performance-table.yaml), `order-of-filling` · The sentence above Eq. 1263 against that equation, p. 795, and the same on p. 797

- `column-first` **(chosen)**: First the column of the pivot, with the coefficients of the downstream temperatures. Then every row, starting from that column.
- `row-first`: First the row of the pivot, with the coefficients of the upstream temperatures. Then every column, starting from that row. It differs only if some cells beside the pivot are entered and others not. This is not calculated here.

In 2012: The same sentence without the brackets, and the same order in the equations (p. 766).

Status: The equations settle it. No official answer known.

### Can the pivot be a declared EER while other cells are certified or justified?

[Performance of an electric cooling machine at full load, for all pairs of temperatures](components/cooling-machine-performance-table.yaml), `declared-pivot-beside-measured-cells` · The last sentence on Statut_données_PC = 1, p. 757, against the figure on p. 758 and Eq. 1238, p. 763

- `not-possible` **(chosen)**: No. With measured values the pivot is one of them. A declared EER counts only if nothing was measured.
- `possible`: Yes. The declared pivot, reduced and capped, then stands beside the measured cells. This is not calculated here. A table without a measured pivot is refused.

In 2012: The equations for cooling use a declared pivot only where nothing was measured (p. 765).

Status: The equation settles it. No official answer known.

### Is the lowest design temperature the average of departure and return, the departure, or colder than both?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `sign-in-the-lowest-temperature` · Eq. 910 and the note under it, p. 600, against the words above it, with pp. 618, 664, 671 and 672

- `average` **(chosen)**: The average. Water that leaves at 7 °C and comes back at 12 °C gives 9.5 °C. The equation gives this if the difference in it is a size, without its sign.
- `as-printed`: Colder than both, 4.5 °C in the example. The equation gives this with the negative difference of the note.
- `departure`: The departure, 7 °C in the example.

In 2012: Eq. 970 (p. 582) prints the departure, and the return plus the whole difference, under the same words and the same note.

Status: No official answer known.

### Does the shared network leave at the lowest or at the highest temperature that the groups need?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `lowest-or-highest-departure` · Eq. 914, p. 600, and Eq. 916, p. 601, against §8.9.1, p. 588

- `lowest` **(chosen)**: At the lowest.
- `highest`: At the highest, as the introduction says.

In 2012: The same MIN (Eq. 974, p. 582) and the same introduction (p. 572).

Status: The text itself settles it.

### Does the air of a group count by its whole useful area, or by the part that these coolers cool?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `weights-of-the-air` · Eq. 898, p. 595, against the sentence above it, with Eqs. 890 and 892, p. 593

- `area-served` **(chosen)**: By the part, the useful area times the share of the cooling.
- `useful-area`: By the whole area. Then pass one network for each group, so that no group counts twice.

In 2012: The same equations (Eqs. 953 and 955, p. 577, and Eq. 961, p. 579), without the words on the useful areas.

Status: No official answer known.

### Do both design temperatures count, or only the one that the control of the network keeps to?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `design-temperature-that-is-not-kept` · Eq. 910, p. 600, against the words above it

- `both` **(chosen)**: Both, and the lower result counts.
- `the-one-that-is-kept`: Only one, the return with a constant return and otherwise the departure. For the other, pass the value that follows from it and the design difference.

In 2012: The same words and the same MIN of two (Eq. 970, p. 582).

Status: No official answer known.

### Which variation in space do the default convectors have, that of class C or the numbers that Table 265 prints?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `class-or-its-numbers` · Table 265, p. 1017, against Table 260, p. 1012

- `class-C` **(chosen)**: That of class C: 0.4, 1.2, 2.0 or 2.8 K, by the height of the ceiling.
- `numbers-of-table-265`: The printed numbers: 0, 0.6, 1.7 or 2.8 K. They are those of class B2 in Table 82 (p. 514).

Status: No official answer known. It matters in every home with ceilings up to 8 m. Below 4 m the setpoint is 0.4 K higher with class C.

### Can the default convectors stop the heat completely?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `complete-stop` · Table 265, p. 1017, against p. 1012

- `yes` **(chosen)**: Yes. The variation in time is 1.8 K.
- `no`: No, as Table 265 says in words. Table 87 (p. 518) then gives 2.0 K.

Status: No official answer known. Both places print 1.8 K.

### Is the variation in time a default value or a certified one?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `default-or-certified` · Table 265, p. 1017, against p. 1012

- `default-value` **(chosen)**: A default value, from Table 87.
- `certified-value`: A certified value of 1.8 K, as the row Statut_Variation_Temporelle_Chaud says.

Status: No effect. Both give 1.8 K. With the option no of complete-stop, only a certified value would keep it at 1.8 K.

### Does a group without heating get the default heating if another part of the building is delivered with heating?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `part-of-a-building` · The remark in bold on p. 1003, against article 45 of the arrêté du 4 août 2021

- `also-a-part` **(chosen)**: Yes. Each group without any heating gets it.
- `whole-building-only`: No. It is only for a building without any heater, as p. 1003 prints.

Status: Article 45 and the FAQ support the choice. The text of p. 1003 has not been changed. Article 45 was read in a copy of 2021.

### Does the default heating hold only for homes sold before completion, whose buyer installs the heating?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `works-of-the-buyer` · The first sentence of p. 1003, against article 45 of the arrêté du 4 août 2021

- `every-home` **(chosen)**: No. It holds for every home that is delivered without heating.
- `only-reserved-works`: Yes. Do not run it for others. The chapter then says nothing about a house that its owner finishes himself.

Status: Settled by FAQ RE2020 038 of the ministry (5 February 2026).

### Which variation in space holds under a ceiling of exactly 6 or 8 m?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `ceiling-on-a-limit` · Carac_Haut_Plafond in Table 265, p. 1017, against Table 82, p. 514, and Table 260, p. 1012

- `as-every-emitter` **(chosen)**: The one that equivalent-emitter-of-a-group finds for any emitter. Both heights then belong to the higher column.
- `eight-with-the-lower`: At 8 m that of the column from 6 to 8 m, as Table 265 groups the heights.
- `six-with-the-lower`: At 6 m that of the column from 4 to 6 m. Give a height just below 6 m.

Status: No official answer known. For 8 m the wording of Table 265 is against the choice. It matters at exactly these heights only.

### Is the power in kilowatts or in watts?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `power-in-kilowatts` · Tables 261 and 262, pp. 1014 and 1015, against the list of names, p. 1006

- `kilowatts` **(chosen)**: In kilowatts. It is converted here, because Eq. 1669 compares it with an energy in Wh.
- `watts`: In watts. Divide it by 1000 before passing it.

Status: The text itself settles it, if whoever enters the power knows its unit.

### Do all groups with the default heating share one heating season, or does each keep its own?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `way-of-connecting` · idraccord_gnr, Table 261, p. 1014, against Table 110, p. 658, with Table 90, p. 552

- `each-its-own` **(chosen)**: Each keeps its own. Every network can be shut off, as the words of Table 261 say.
- `shared`: They share one. The connection is permanent, which is what the number 0 means in Table 110.

Status: No official answer known. No effect with one group. With several, a shared season heats some groups on more days.

### Is a heater for the rooms calculated in an hour in which nothing is asked of it?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `heater-without-demand` · pp. 677 and 680, with p. 667

- `calculated` **(chosen)**: Yes, in every hour of the heating season in which it has time left. Its sheet says what it uses without load.
- `not-calculated`: No. It is only calculated if it is asked for heat.

In 2012: The same condition and the same words in brackets (p. 661). Without priority the brackets do not say it (pp. 656 and 657).

Status: No official answer known.

### In which months does a heater for hot water work that Table 110 calls all-year, winter or summer?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `numbers-of-the-seasons` · Table 110, p. 657, against the conditions on pp. 675 and 678

- `by-the-words` **(chosen)**: All year: every month. Winter: October to May. Summer: May to October.
- `by-the-numbers`: The number of the table goes into the condition. All-year is 1 and works from October to May, winter is 2 and works from May to October, and summer is 3 and never works.

In 2012: There is no such value (p. 635).

Status: No official answer known.

### Without priority, is hot water that was left over made in an hour without new demand?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `rest-without-new-demand` · p. 675 against p. 678, with Eq. 1004, p. 669

- `it-waits` **(chosen)**: Not by a heater for both services in the heating season. The condition tests Qreq_ecs, which Eq. 1004 defines without what was left over. The rest waits for the next demand.
- `it-is-made`: Yes. The demand with what was left over is tested, as in a cascade.

In 2012: Page 655 tests Qreq, with what was left over, as p. 659 does for a cascade.

Status: No official answer known. The 2012 text speaks for the other option.

### Without priority, is a heater asked for its part of the demand or of the total power?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `part-of-the-demand-or-of-the-power` · Eqs. 1020 and 1026, pp. 675 and 677, against Figure 107, p. 654

- `of-the-demand` **(chosen)**: Of the demand.
- `of-the-power`: Of the total nominal power, as Figure 107 prints. This is not calculated here.

In 2012: Eqs. 1068 and 1070 (pp. 655 and 656) divide the demand too.

Status: The text itself settles it.

### Can the heaters work in cascade for one service and without priority for the other?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `one-mode-for-all-services` · p. 673, against Table 110, p. 658

- `one-mode` **(chosen)**: No. The mode belongs to the generation. Pass the same one for both services.
- `one-for-each-service`: Yes. Page 673 lets the mode depend on idpriorite_ch and idpriorite_ecs, which exist for each service. Pass a mode for each.

Status: No official answer known.

### Is the power in Eq. 1473 in kilowatts, and then divided by 1000 all the same?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `power-in-the-exchange-coefficient` · Eq. 1473, p. 938, against P_Ess in Table 246, p. 936, and Eqs. 1468 and 1470, p. 937

- `as-printed` **(chosen)**: Yes. A substation of 10 kW has (10 / 1000) to the power 1/3, or 0.215, times Bss.
- `power-in-watts`: No. The division by 1000 is there to turn watts into kilowatts, so the number of kilowatts counts. For 10 kW it is 2.15 times Bss. All losses are ten times as large.

In 2012: Eq. 1310, p. 885, and Table 193, p. 883, are the same.

Status: No official answer known. The chosen option follows the print, and leaves the losses ten times smaller than the other. Judged by the physics alone, one of our readers found the larger ones more likely.

### Is P_Ess the power of one substation or of all together?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `power-of-one-or-of-all` · Table 246, p. 936, against p. 938

- `of-one` **(chosen)**: Of one. All together give R_dim times as much.
- `of-all`: Of all. Pass P_Ess / R_dim.

In 2012: Table 193, p. 883, and p. 885 are the same.

Status: The formulas settle it.

### Is R_dim a whole number of substations, or a ratio that can be 1.5?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `number-of-substations` · Table 246, p. 935, against the sentence above Eq. 1467, p. 937

- `whole-number` **(chosen)**: A whole number of equal substations.
- `ratio`: Any number of at least 1. The formulas would work, but the domain excludes this.

In 2012: Table 193, p. 882, and p. 884 are the same.

Status: The text itself settles it.

### Do the losses warm the rooms if the substation stands inside the heated volume?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `substation-in-the-heated-volume` · Eq. 1480 and the sentence above it, p. 939, against id_pos and phi_vc in Table 246, pp. 935–936

- `never` **(chosen)**: No. phi_vc is 0 wherever it stands, as printed.
- `if-inside`: Yes. Pass Q_ss on as phi_vc then. The sheet has no formula for it, so it is not calculated here.

In 2012: Eq. 1317, p. 886, and Table 193, pp. 882–883, are the same.

Status: No official answer known. The equation is clear.

### Does each terminal have a flow of its own?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `flow-of-the-system-or-of-the-terminal` · Eqs. 758 and 759, p. 465, against Table 75, p. 462, and the sentence above the equations

- `each-terminal` **(chosen)**: Yes. The project gives a flow for each terminal.
- `same-at-every-terminal`: No. The system has one value, and every terminal takes it. No formula changes. The caller then gives the same number for each terminal.
- `shared`: No. The value is that of the whole system, to be divided over the terminals. The sheet gives no rule for that, so it is not calculated here.

Status: Two other places on these pages support the choice. No official answer known.

### Which ordinary flow is compared with the extra flow in a flat with balanced ventilation?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `highest-ordinary-flow` · Eqs. 760 and 761, p. 465, against Eqs. 426 and 427, p. 340

- `high-flow` **(chosen)**: The high flow of the terminal, q_max of Eqs. 387 and 388.
- `active-flow`: The highest flow while heating or cooling air, qCH,max. A home has no such flow, so it is not calculated here.

Status: The equations of this sheet support the choice. No official answer known.

### Does the equipment of a trade, such as machines in a workshop, count too?

[Electricity of furniture and appliances](components/electricity-of-appliances.yaml), `process-equipment` · Eq. 93, p. 96, against Annexe II, §3.5 (page numbered 49)

- `all-of-the-heat` **(chosen)**: Yes, as far as the timetables count its heat: Q_max_proc enters whole.
- `without-process`: No. To calculate it, pass Q_max_proc without that part. The text does not say how large it is.

Status: The equation. No official answer known.

### Can the heat of the devices be negative, as for refrigerated cabinets that cool the shop?

[Electricity of furniture and appliances](components/electricity-of-appliances.yaml), `devices-that-take-heat` · Table 12, p. 95, against Table 3, p. 52

- `not-below-zero` **(chosen)**: No. This component refuses it.
- `counts-as-zero`: It counts as no electricity. To calculate it, pass 0.
- `as-the-heat`: Yes, and the electricity is then negative too. Not calculated here.

Status: Table 12. The official workbook was searched and has no negative value.

### Which table counts if the first system blows air and the second only helps in cold weather?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `air-as-the-first-system` · The convention on p. 537, against the first example on p. 538

- `convention-with-the-named-exception` **(chosen)**: That of base-and-backup, except for the fan coil with an electric coil, which the text itself names as an example of help in cold weather.
- `always-the-convention`: That of base-and-backup for every system that blows or stirs air.
- `as-it-works`: That of the way in which the systems really work.
- `alternating-too`: That of base-and-backup for every first system that blows or stirs air, also if the two alternate.

Status: No official answer known. Uncertain. At a ratio of 0.7 outside H3 the first system has 0.75 or 0.99.

### Do these shares hold for an air unit without ducts beside another heater in the same room?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `air-unit-without-ducts` · p. 536 and the table on p. 530, with §8.2.3, pp. 530 and 531

- `not-in-homes` **(chosen)**: Not in houses and flats. In other buildings yes, with systeme_1 warm-air if the unit is the first system.
- `only-not-in-houses`: Not in houses. In flats and other buildings yes.
- `never`: In no building.

Status: No official answer known.

### Is part B every other room, the night rooms, or only the rooms next to the stove?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `rooms-of-part-b` · pp. 533 and 534 (text and tables), against the limit on p. 532, and pp. 535 and 536 for gas

- `every-room-in-reach` **(chosen)**: Every other room that the heat can reach, up to 100 m² with part A, without bathrooms.
- `night-rooms`: Only the night rooms, as the head of a column on p. 533 says. A kitchen or office behind a door then has no part.
- `every-other-room`: All other rooms, however large the house. Above 100 m² with part A this is refused here.

Status: No official answer known.

### Which floor area is meant?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `kind-of-area` · pp. 533 and 534, against pp. 518 and 531, and p. 536

- `area-of-the-group`: The one with which the area of the group is measured elsewhere, for all parts.
- `living-area` **(chosen)**: The living area (surface habitable), as pp. 533 and 534 say for the group.
- `useful-area`: The useful area (surface utile), as pp. 518 and 531 say for the shares.

Status: No official answer known. The text on houses with a wood stove supports the choice.

### Do the shares of a gas stove hold in flats too?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `gas-stove-in-a-flat` · The heading and first sentence of §8.2.5, p. 535, against the list on the same page and the table on p. 530

- `houses-and-flats` **(chosen)**: Yes, in houses and flats.
- `houses-only`: In houses only.

Status: The text itself settles it.

### Is part B every other room, or only the rooms that the unit can help to heat?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `rooms-of-part-b` · p. 531, the text under method against the definition

- `rooms-in-reach` **(chosen)**: Only those within 100 m² with part A, and at most one storey above the unit. The others are S_hors.
- `every-other-room`: All other rooms except bathrooms, however large the home. Above 100 m² with part A this is refused here.

Status: No official answer known.

### Is the electricity of ceiling fans a part of the electricity for ventilation?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `ceiling-fans` · Eq. 2504 and the sentence above it, p. 1390, and Table 337, p. 1386

- `as-printed` **(chosen)**: Yes. The equation adds Wabs-GA, which the table describes as that of ceiling fans.
- `without`: No. The sentence names air handling units and local fans only.

In 2012: Eq. 311, p. 224, has the other two terms only, below the same sentence.

Status: No official answer known.

### Does the sum over the uses in Eqs. 2514 and 2518 contain the plug loads?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `plug-loads-among-the-uses` · Eqs. 2514 and 2518, pp. 1391 and 1392, against Table 337, p. 1387, and Table 332, p. 1366

- `without` **(chosen)**: No. It adds the seven other uses.
- `with`: Yes. The tables count the plug loads among the uses of the vector that is added.

In 2012: Nothing comparable was found. Eq. 133, p. 115, adds the uses without plug loads.

Status: Settled by Eqs. 2515 and 2519.

### Which numbers stand for the categories CE1 and CE2?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `numbers-of-the-categories` · Table 331, p. 1356, against Eq. 2387, p. 1360

- `one-and-two` **(chosen)**: 1 for CE1 and 2 for CE2.
- `zero-and-one`: 0 and 1, as the table lists. To calculate it, turn them into 1 and 2 first.

In 2012: Eqs. 173 and 174, p. 160, test for 1 and 2.

Status: Settled by p. 990.

### Is the area that an emitter cools divided by the whole floor area of the group, or by the part that is cooled?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `area-of-the-group` · Table 81, p. 509, against §8.1.3.1.8, p. 518

- `whole-group` **(chosen)**: The whole floor area, as p. 518 says.
- `cooled-part`: Only the part with cooling, as Table 81 can be read. To calculate it, pass Rat_s_fr with that area.

In 2012: Table 77, p. 507, and p. 516 have the same two wordings.

Status: Page 518 supports the choice. No effect on the other results.

### What is the lowest certified variation in time of an emitter that is not direct electric heating?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `limit-of-a-certified-value` · §8.1.3.1.6, p. 517, against Table 81, p. 508

- `by-kind-of-emitter` **(chosen)**: 0.4 K, and 0.2 K for direct electric heating.
- `one-limit`: 0.2 K for every emitter, as in Table 81.

In 2012: No such limit. Table 77, p. 507, starts at 0, and p. 515 names none.

Status: Settled by p. 517.

### Does the equivalent emitter have a back loss of its own?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `back-loss-of-the-equivalent` · §8.1.1, p. 504, against §8.1.3.1.8, p. 518

- `none` **(chosen)**: No. Each real emitter keeps its own.
- `one-for-the-group`: Yes, 1 − 1 / Σ (Rat_eff_ch / (1 − P_per)), which gives the same demand for the group as Eqs. 810 and 824. It is not the average of the losses. Not calculated here.

In 2012: Page 516 excepts the back losses too, and Eq. 863, p. 517, has none.

Status: Settled by p. 518 and Eqs. 798 and 810.

### Is the area that an emitter serves divided by the whole floor area of the group, or by the part that is heated?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `area-of-the-group` · Table 81, p. 508, against §8.1.3.1.8, p. 518

- `whole-group` **(chosen)**: The whole floor area, as p. 518 says.
- `heated-part`: Only the part with heating, as Table 81 can be read. To calculate it, pass Rat_s_ch with that area.

In 2012: Table 77, p. 507, and p. 516 have the same two wordings.

Status: Page 518 supports the choice. No effect on the other results.

### Does the efficiency count once or twice?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `efficiency-once-or-twice` · Eq. 2321, p. 1316, against Eqs. 2311 to 2314, p. 1314

- `once` **(chosen)**: Once, as it stands in the second argument of Eq. 2321.
- `twice`: Twice: in that argument, and again in the formulas of p. 1314.

Status: Physics. No official answer known.

### Which power is left in the closed hours?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `power-when-closed` · Eq. 2322, p. 1317, against step 2, pp. 1315 and 1316, and Table 318, p. 1311

- `Pstandby` **(chosen)**: Pstandby. Give the sum over all machines.
- `Poff`: Poff_m + Poff_d, which can be the power of standby, of waiting for people or of running empty. To calculate it, give this sum as Pstandby and ScVeille yes.

Status: No official answer known. Uncertain.

### Is the default of 88 W for one machine or for the building?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `default-standby` · Eq. 2323, p. 1317, against Table 318, p. 1310

- `building` **(chosen)**: For all escalators together.
- `machine`: For each machine. To calculate it, give 88 W times their number as Pstandby and ScVeille yes.

Status: No official answer known.

### Does a machine that can slow down take the low power also in hours in which people ride?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `slow-speed-with-people` · Eqs. 2312 and 2314, p. 1314, against Table 318, p. 1311

- `always` **(chosen)**: Yes, the low power and the load.
- `only-while-empty`: Only in the part of the hour in which nobody rides. The page does not give this part, so it cannot be calculated.

Status: No official answer known.

### Which of H_m and H_d is the height of the way up?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `heights-swapped` · Table 318, p. 1311, against p. 1316

- `m-is-up` **(chosen)**: H_m.
- `d-is-up`: H_d.

Status: Settled by p. 1316.

### When may a summer-only function run in a home without a cooling system?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `season-of-an-uncooled-group` · Eq. 762, p. 466, with p. 90, against p. 461 and Eq. 411, p. 363

- `never` **(chosen)**: Never. The component takes Aut_fr_pro as season-of-the-day gives it, and that is 0 all year without a cooling system. Codes 1 and 3 then do nothing, and codes 2 and 4 always use the settings with _mis.
- `season-as-if-cooled`: In the season that the group would have with cooling. No formula changes here: run season-of-the-day with i_clim = 1 for this purpose.
- `comfort-period`: On the days of the adaptive comfort period, for Th-D. No formula changes here. The caller then gives is_confort_adaptatif of adaptive-comfort-period for each group.

Status: No official answer known. Uncertain.

### Between the two temperatures, does the function go on if the rooms called for cooling in the previous hour, or only if it really ran?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `memory-of-the-thermostat` · Eq. 774, p. 468, against Table 75, p. 464

- `call-of-the-rooms` **(chosen)**: If the rooms called for cooling. The call is remembered also while the clock, the season or the outdoor air keep the function off.
- `really-ran`: Only if the function ran.

Status: The equation and the figure agree. No official answer known.

### Which temperature must be low enough, that of the outdoor air or that of the air behind a ground duct?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `fresh-air-or-outdoor-air` · Eq. 773, p. 468, against Figure 81, p. 467, and Table 75, p. 463

- `fresh-air` **(chosen)**: That of the fresh air as it reaches the system, θan.
- `outdoor-air`: That of the outdoor air. No formula changes. The caller then gives theta_ext in any case.

Status: The equation supports the choice. No official answer known.

### Does the air go past the exchanger if that has no bypass?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `exchanger-without-a-bypass` · Eq. 776 and the sentence above it, p. 469, against Eq. 492 and §6.3.3.4.6.2, p. 377

- `always-past-it` **(chosen)**: Yes, by convention. Every exchanger is out of use while the function runs.
- `only-with-a-bypass`: No. The exchanger then goes on exchanging heat, and warms the fresh air.

In 2012: Page 412 leaves out the rules for the bypass if there is none, and keeps the efficiency of the exchanger then. It has no such function to cool rooms.

Status: Page 469 as printed, with p. 356. No official answer known.

### Which power does the supply fan have?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `power-of-the-supply-fan` · Eq. 779, p. 469, against Eq. 457, p. 372

- `its-own` **(chosen)**: Its own, Pvent_rafnoc_souf.
- `that-of-the-extract-fan`: That of the extract fan, as Eq. 457 prints it.

Status: Three other places on these pages support the choice. No official answer known.

### Does Cvent_g include the fan of a ground duct?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `fan-of-a-ground-duct` · Table 64, pp. 401 and 404, against Eq. 646, p. 408

- `left-out` **(chosen)**: No, as Eq. 646 prints it. Count that fan with the system that blows the air of the ground duct in.
- `included`: Yes, as Table 64 says of Cvent_g. Not calculated here, because no equation uses Cvent_pc or divides it over the groups.

In 2012: Table 65, p. 434, says the same of Cvent_g, and Eq. 765, p. 436, leaves the fan out too.

Status: No official correction known. No effect on a home without a ground duct.

### Does Cvent_g include the fan of a ground duct?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `fan-of-a-ground-duct` · Table 64, pp. 401 and 404, against Eq. 646, p. 408

- `left-out` **(chosen)**: No, as Eq. 646 prints it.
- `included`: Yes, as Table 64 says of Cvent_g. Not calculated here, because no equation uses Cvent_pc or divides it over the groups.

In 2012: Table 65, p. 434, says the same of Cvent_g, and Eq. 765, p. 436, leaves the fan out too.

Status: No official answer known. No effect on a home without a ground duct.

### Does the density of the air blown in count its humidity?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `density-of-the-supplied-air` · Eq. 670, p. 410, against Eq. 133, p. 142, both for ρair_souffle

- `each-sheet-its-own` **(chosen)**: No inside sheet 6.5, for the fan, the ducts and the flow through them. Yes in sheet 5.6, for the mass that enters the group.
- `moist-everywhere`: Yes, in both sheets.
- `dry-everywhere`: No, in neither.

In 2012: Eq. 784, p. 437, is the same as Eq. 670.

Status: No official answer known.

### Is one system that serves several zones of collective housing calculated as a whole, or for each zone?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `system-for-several-zones` · The first paragraph of chapter 6, p. 321, with the word zone in Eq. 671, p. 410, against Eqs. 663 and 672, p. 410, whose sums have no such word

- `each-zone` **(chosen)**: For each zone, with its groups, its inlets and its part of the two powers of the fan, by floor area. No formula changes.
- `whole-system`: Once, with the groups of all zones and the whole power. No formula changes.

In 2012: The sums of Eq. 785, p. 438, have the word zone too.

Status: No official answer known.

### Is the humidity of the supplied air in g or in kg of water per kg of dry air?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `unit-of-the-humidity` · Table 64, p. 404, which has g/kgas, against p. 401, which has kg/kgas for the outdoor air, and Eq. 669, p. 410

- `kilograms` **(chosen)**: kg per kg, like the outdoor air to which Eq. 669 sets it equal.
- `grams`: g per kg. The same air with a number 1000 times as large, which the receiver has to turn back into kg. No formula changes.

In 2012: Table 65, pp. 432 and 434, has the same two units.

Status: Settled by the equations.

### Does the high flow of an installed system run in hours of its own, or is it spread over the week?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `weekly-mean-or-hour-by-hour` · Eq. 403, p. 336, against Eqs. 404 and 405, p. 337

- `spread` **(chosen)**: It is spread. Every hour has the weekly mean.
- `hour-by-hour`: An indicator of the hour, CTRLvent,granddebit, chooses the high or the normal flow. Not calculated here, because the sheet does not define the indicator.

In 2012: Page 377 has the mean of Eqs. 543 and 544, and no hourly formula.

Status: Read in the sheets and in the previous official text. No official answer known.

### How much duct does a house have by default, 0.05 or 0.1 m² per m² of living area?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `area-of-the-ducts` · Table 60, p. 340, against p. 1774

- `table-60` **(chosen)**: 0.05.
- `page-1774`: 0.1.

In 2012: Table 61, p. 381, has 0.1 for houses, and the same shares, pressures and Ratdebcond as used here. Table 59, p. 379, has a lower Cdep, 1.25 and 1.10.

Status: Read in the sheet and in the previous official text. No official answer known.

### What pressure do the ducts of a mechanical extract system at low pressure have?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `low-pressure-fan` · Sheet 6.4, p. 396, and Eq. 166, p. 156, which name "ventilation Mécanique Basse Pression", against Table 60 and the text below it, p. 340

- `as-high-pressure` **(chosen)**: 160 Pa in collective housing, and 80 Pa in a house, as for every mechanical extract system.
- `as-low-pressure`: 20 Pa. Not calculated here, because the inputs do not tell such a system apart.
- `medium-pressure`: 40 Pa, as in 2012. Not calculated here, for the same reason.

In 2012: Table 61, p. 381, has a third column, medium pressure, with 40 Pa, and names this system as the one that it is for. So 2012 speaks against the choice.

Status: No official answer known for 2020. The previous official text had a value of its own, which is gone.

### Which leak has a duct of class D?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `class-D` · Table 56, p. 328, which names the classes A, B, C and D, against Table 59, p. 339, which has no D

- `refuse` **(chosen)**: There is no value. The caller must choose another class.
- `as-default`: D stands for the default value DEF. No formula changes. The caller gives DEF.
- `as-C`: That of class C. No formula changes. The caller gives C.

In 2012: Pages 370 and 380 have the same four classes and the same table.

Status: No official answer known.

### At which speed does a manual fan run after a restart?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `manual-fan-after-a-restart` · Eq. 812, p. 525, against the text on pp. 524 and 525

- `as-printed` **(chosen)**: At high speed, as in the last hour of the restart, until people next arrive in an empty zone in an hour without a restart.
- `speed-before-the-restart`: At the speed that it had before the restart. Not calculated here.
- `chosen-on-arrival`: At the speed chosen from the need in the hour of arrival, also if the restart was then still running. Not calculated here.
- `by-the-need`: At low or middle speed, chosen from the need in the first hour after the restart. The option by-the-need of the next reading sets the same formula, and would replace this one. To follow both, choose from the need after high and also after stopped.

In 2012: Eq. 876, p. 523, and the text on p. 522 print the same.

Status: No official answer known. Uncertain. All options agree if people arrive in the first hour after the restart. In the weekly timetables of the workbook to which p. 1409 refers (dated 29 April 2026) that is so for homes, offices and schools. In shops, most restaurants, nurseries and airports heating is back to normal before people arrive, which is the first case. The other two do not occur in any of its 28 sheets, but can with other timetables.

### At which speed does a manual fan run when its season opens while people are already there?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `manual-fan-at-the-start-of-a-season` · Eq. 812, p. 525, against the text on the same page

- `as-printed` **(chosen)**: It stays off, as in the hour before, until people next arrive or a restart runs.
- `speed-of-the-last-season`: At the speed that it had when its season last closed. Not calculated here.
- `by-the-need`: At low or middle speed, chosen from the need in the first hour of the season. To combine it with by-the-need of the previous reading, see there.

In 2012: Eq. 876, p. 523, and the text on p. 522 print the same.

Status: No official answer known. Uncertain. In a zone that is empty for a part of every day it matters for less than a day.

### At which speed does a fan run if the need is exactly 20 Wh/m²?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `at-the-threshold` · Eq. 812, pp. 525 and 526, against Table 81, p. 507

- `low` **(chosen)**: Low. The middle speed needs more than the threshold.
- `middle`: Middle, from the threshold on.

In 2012: Eq. 876, pp. 523 and 524, and Table 77, p. 506, print the same.

Status: Follows the equation. It hardly ever matters.

### Do served groups in another building count in the floor area over which the heat is shared?

[Share of each group in the heat that a boiler room gives off to the building](components/floor-area-shares-of-a-generation.yaml), `groups-in-another-building` · Eq. 988, p. 666, against the description of the ratio in Table 110, p. 659

- `left-out` **(chosen)**: No. Only the groups in the building where the generation stands.
- `all-served`: Yes. Every group that the generation serves counts and gets its part, also in another building.

In 2012: The same equation and sentence (Eqs. 1040 and 1041, p. 645).

Status: The text itself settles it.

### Is an efficiency of exactly 100 % on the higher heating value refused?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `efficiency-of-exactly-100` · Eq. 1120 against the sentence above it, p. 716

- `refused` **(chosen)**: Yes, as the formula and the message say.
- `accepted`: No. Only more than 100 % is refused, as the sentence says. The domain excludes this.

In 2012: Eq. 1116, p. 682, has > and its message only names values above one.

Status: No official answer known.

### Does the electricity of a fan that gives the heat to the room count here?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `fan-in-the-room` · Table 128, p. 717, against §8.20.3.6.4, p. 721

- `yes-it-counts` **(chosen)**: Yes. A radiator has 40 W for each fan, on the side of the flame and on the side of the room.
- `only-the-flame`: No. Only what the making of the heat needs counts, so only the fan on the side of the flame.

In 2012: Table 124, p. 702, and the sentences on p. 692 are the same.

Status: No official answer known. The table is clear.

### Does all electricity of the appliance warm the rooms?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `electricity-in-the-heat` · Eq. 1164 against the sentences of §8.20.3.9, p. 725

- `all` **(chosen)**: Yes, as printed.
- `nothing`: No. Only the losses through the walls do.

In 2012: The same sentences and Eq. 1177, p. 697.

Status: No official answer known. The equation is clear.

### Is an efficiency of exactly 100 % on the higher heating value refused?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `efficiency-of-exactly-100` · Eq. 1120 against the sentence above it, p. 716

- `refused` **(chosen)**: Yes, as the formula and the message say.
- `accepted`: No. Only more than 100 % is refused, as the sentence says. The domain excludes this.

In 2012: Eq. 1116, p. 682, has > and its message only names values above one.

Status: No official answer known.

### Is the result of Eq. 1127 the heat that is lost at rest, or the gas that replaces it?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `loss-or-gas-at-rest` · Eq. 1127 and the sentence above it, p. 718, with Eqs. 1144, 1145 and 1158, pp. 722 and 724, and 1164, p. 725

- `both` **(chosen)**: Both, as printed. The measured loss is divided by the efficiency, and the result counts as gas and as heat lost.
- `heat`: The heat, for all uses. The measured loss is not divided by the efficiency. At 84 %, gas and losses at rest are then 16 % lower.
- `each-its-own`: The gas is divided by the efficiency, and the heat that reaches the rooms is not.

In 2012: Eq. 1119, p. 683, is the same and is used in the same way.

Status: No official answer known. The equations are clear.

### Does a heater that can be shut off lose less in the hour after a short run?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `rest-after-a-short-run` · Eq. 1160, p. 724, against the first paragraph of §8.20.3.8.1, p. 723

- `as-printed` **(chosen)**: Yes. The loss counts only for the part of the hour before in which it burned.
- `whole-hour`: No. It counts for the whole hour after any work, as the paragraph says for heating.

In 2012: Eqs. 1166 and 1173, pp. 695–696, and the paragraph are the same.

Status: No official answer known. The equation is clear.

### What is the lowest temperature of the water if it is not known, 20 or 30 °C?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `lowest-temperature` · §8.20.3.2.2, p. 716, against Table 123, p. 711

- `twenty` **(chosen)**: 20 °C.
- `thirty`: 30 °C.

In 2012: Page 682 has 20 °C for heaters that are not boilers, and 30 °C for a condensing boiler.

Status: The text itself settles it.

### Does all electricity of the heater warm the house?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `electricity-in-the-heat` · Eq. 1164 against the sentences of §8.20.3.9, p. 725

- `all` **(chosen)**: Yes, as printed, at any load. The part that stands for a pilot light too.
- `nothing`: No. Only the losses through the walls do.

In 2012: The same sentences and Eq. 1177, p. 697.

Status: No official answer known. The equation is clear.

### Does the only water heater of a house work in summer?

[What a heater is asked for in one hour](components/generation-control.yaml), `water-heater-of-the-whole-year` · Table 110, p. 657, against the conditions on p. 675

- `all-year` **(chosen)**: Yes, on every day on which water is heated.
- `eight-months`: Not from June to September. The table gives a water heater of the whole year the number 1, and p. 675 lets number 1 work from October to May. This is not calculated here.

In 2012: Neither the table (p. 635) nor the condition (p. 655) has months. A demand is enough.

Status: No official answer known.

### Is hot water that a tank could not give asked again in the next hour?

[What a heater is asked for in one hour](components/generation-control.yaml), `hot-water-that-a-tank-could-not-give` · Table 110, pp. 657 and 660, against p. 1106

- `asked-again` **(chosen)**: Yes. Pass for Q_fou_1 the heat that the tank gave.
- `dropped`: No. Pass Q_req_tot_ar_1 for Q_fou_1.

In 2012: The table of names has the same limit (p. 637).

Status: No official answer known.

### Does the warning come in the 6th hour in a row or in the 7th, and in the 72nd or the 73rd?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `from-or-after-the-limit` · Eqs. 1060 and 1061 against the sentences above them, p. 688

- `after` **(chosen)**: In the 7th and the 73rd, as the formulas print.
- `from`: In the 6th and the 72nd, as the sentences say.

In 2012: The same sentences and the same formulas (Eqs. 1102 and 1103, p. 671).

Status: No official answer known.

### Is there one count for the whole generation or one for each heater?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `one-count-or-one-per-heater` · Eq. 1059 against Eqs. 1060 and 1061, p. 688, with Table 110, p. 659

- `one-count` **(chosen)**: One. The warning is then for the whole generation. Hours of heating and of hot water that take turns add up.
- `per-heater`: One for each heater. Run the count for each, with only the heat that is missing for its service.

In 2012: Eqs. 1101 to 1103, p. 671, have no gnr. Table 106 calls it a warning of the heater, for heating and hot water (p. 637).

Status: No official answer known.

### Which factor do the windows of the house get while the walls of the space are open?

[Hourly heat balance of a veranda or other glazed space](components/glazed-buffer-space.yaml), `windows-while-the-space-is-open` · Eq. 126, p. 127, and p. 118, against p. 178

- `one` **(chosen)**: 1, as p. 178 says. The windows then lose heat as if they faced outdoors. Walls and bridges keep the factor of Eq. 126.
- `as-calculated`: That of Eq. 126, in every hour.

In 2012: Page 234 has the same sentence, and Eq. 165 (p. 140) no exception.

Status: No official answer known.

### Is the air that leaks in given as a flow or as a number of air changes?

[Hourly heat balance of a veranda or other glazed space](components/glazed-buffer-space.yaml), `base-flow` · Table 14, p. 105, against Table 19, p. 120, and p. 126

- `flow` **(chosen)**: As a flow in m³/h, by default 1 per m² of floor.
- `air-changes`: As air changes per hour. The caller multiplies them by the volume of the space.

In 2012: The same. Table 14 (p. 117) lists air changes, Table 19 (p. 133) and p. 139 a flow with the same default.

Status: No official answer known. No formula changes.

### Does the opening that people want go on changing while they sleep?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `while-people-sleep` · Eqs. 104 and 105, against §5.3.3.1.2, p. 112, and the text above Eq. 105, p. 117

- `stops` **(chosen)**: No. Rouv_et_req keeps its value of the evening until the morning.
- `goes-on`: Yes, by Eq. 104 in every hour. The real opening then follows one hour behind.

In 2012: The same equations and sentences, on pp. 124, 129 and 130.

Status: No official answer known.

### Do all open walls stay open at night, or only a share of them?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `share-open-at-night` · Eq. 105 against the sentence above it, p. 117, and Table 14, p. 106

- `all`: All of them, as the equation prints.
- `a-share` **(chosen)**: Only the share Part_ouv_et_inocc. The rest is shut.

In 2012: The same sentence and the same equation (144), on p. 130.

Status: No official answer known.

### From when to when do people sleep?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `start-or-end-of-the-hour` · Eq. 103 and the sentence above it, p. 115, with p. 31

- `end`: Eq. 103 looks at the end of the hour. People sleep from 22 to 6 h.
- `start`: It looks at the start. They sleep from 23 to 7 h.
- `whole-night` **(chosen)**: From 22 to 7 h, as the sentence says. The signs of Eq. 103 do not give that with either end of the hour.

In 2012: Eq. 142 and the sentence above it, p. 129, are the same.

Status: No official answer known.

### May the walls be open when it is warmer outdoors than inside?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `sign-of-the-difference` · Eq. 102 and Table 17, p. 114, against Table 15, p. 110

- `minus-6` **(chosen)**: Yes, up to 6 °C warmer. That is what the printed −6 gives.
- `plus-6`: No. It must be at least 6 °C cooler outdoors.

In 2012: Table 17 and Eq. 141, p. 127, print the same. For the windows of the house Table 36 (p. 241) has −6 when people open them and Table 37 (p. 242) +2 for automatic ones, so the sign looks deliberate.

Status: No official answer known.

### Do people open the walls by the temperature of the space alone, or by that of the rooms too?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `which-temperature` · Figure 17, p. 115, against Eq. 104, p. 117, and §5.3.3.2, p. 112

- `theta_et_regul` **(chosen)**: By the higher of the two, as Eq. 104 prints.
- `theta_et`: By that of the space, as the axis of the figure says. It would also need the temperature of the space two hours ago, which no table lists. Not calculated here.

In 2012: The same figure and equation, on pp. 128 and 129.

Status: No official answer known.

### Do people react to the operative temperature of the rooms or to that of the air?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `temperature-of-the-rooms` · Eq. 98, p. 112, against Table 14, p. 104, and Figure 15, p. 107

- `operative` **(chosen)**: To the operative temperature, theta_op_1.
- `air`: To the air temperature at the end of the previous hour. The caller gives that instead.

In 2012: The same. Table 14 (p. 116) lists the air temperature, Table 15 (p. 121) the operative one.

Status: No official answer known.

### Is the energy that enters the equations that of the whole building or that of one square metre?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `energy-per-square-metre` · Eqs. 72, 74 and 75, pages numbered 71 and 72, against Eqs. 128 and 130, pages numbered 94 and 95, and Table 332 of Annexe III, p. 1368 there

- `whole-building` **(chosen)**: That of the whole building. The division by the area in the equations then gives a result per m².
- `as-delivered`: The number that Annexe III delivers, which is already per m². It is then divided by the area twice.

Status: Shown from the units. No official answer known.

### Does energy that the building exports change this result?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `export-of-energy` · Section 4.3, page numbered 71, against Table 1, page numbered 8

- `not-counted` **(chosen)**: No. Section 4.3 gives this contribution an impact in the operation phase only, and has no term for export.
- `counted`: Yes. Table 1 ticks the benefits and burdens of export for the contribution of energy. Not calculated here.

Status: Settled by the pages numbered 51 and 96.

### From how many showers on is the pump sized for only a part of them?

[Electricity of the pump that lifts waste water to a heat exchanger](components/grey-water-lift-pump.yaml), `limit-of-five-showers` · Eq. 2223, p. 1268, against Eqs. 2172 and 2174, pp. 1250–1251

- `as-printed` **(chosen)**: From five on.
- `from-two`: From two on, as in Eq. 2174.

Status: No official answer known.

### Is the result electricity or primary energy?

[Electricity of the pump that lifts waste water to a heat exchanger](components/grey-water-lift-pump.yaml), `primary-energy` · The sentences above Eqs. 2220 and 2224 and Table 299, p. 1245, against Eq. 2220, p. 1267

- `electricity` **(chosen)**: It is the electricity that the pumps take.
- `primary-energy`: It is primary energy, as the text calls it. The number is the same, but it must not be multiplied by a primary energy factor again.

Status: No official answer known.

### Is Rat the share of the showers and baths, or of all the rest?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `share-of-the-showers` · Eq. 2161, p. 1249, against the sentences around it, and Table 274, p. 1047

- `as-printed`: Rat is 100 less the percentage for showers and baths. In homes that is 0.2.
- `the-share-itself` **(chosen)**: Rat is the percentage for showers and baths, divided by 100. In homes that is 0.8.

In 2012: Page 939 has no recovery, but defines Ratdouches-bains in the same way: the percentage of the weekly needs for showers and baths. Table 207 gives 80 % for homes.

Status: No official answer known for 2020. The previous official text prints only the definition of the percentage.

### Do the units share the water of their own emitter, or that of the whole group?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `water-of-the-group` · Eqs. 2159 and 2160, p. 1248, against Eq. 2157, p. 1248, and Eqs. 2182 and 2185, p. 1253

- `as-printed`: The water of the group is shared among all the showers and baths of the group.
- `of-the-emitter` **(chosen)**: The water of the emitter is shared among its own showers and baths.

Status: No official answer known. Open for a group with several hot water systems.

### What happens to the hot water that is used neither for a shower nor for a bath?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `water-of-the-other-taps` · Eqs. 2182, 2184 and 2185, p. 1253, and Eqs. 2187 and 2188, p. 1254, against Eqs. 2157 to 2160, p. 1248

- `as-printed`: With the positions heater and taps-and-heater it is included, because the last part of Eqs. 2182 and 2185 starts from all the water of the emitter. The other taps then get the preheated water too. With the position taps it is missing, because Eq. 2188 adds up only showers and baths.
- `count-it-everywhere` **(chosen)**: As printed, and with the position taps the other taps mix their water with cold water. The formula adds the units and the other taps. With one kind of unit it gives what the last parts of Eqs. 2182 and 2185 give.
- `preheated-showers-only`: The other taps mix their water with cold water in every position. Only showers and baths get the preheated water.
- `showers-only`: The needs are those of the showers and baths in every position, as the middle part of Eqs. 2182 and 2185 gives them. The other water disappears.

Status: No official answer known. The choice for the position taps-and-heater is the least certain.

### Which temperature has the hot water?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `temperature-of-the-hot-water` · Table 299, p. 1244, against Eq. 1679, p. 1048

- `tank-for-the-flow-and-taps-for-the-need` **(chosen)**: The flow of the cold water takes the tank in the previous hour. The needs take the temperature at the taps, which is that of the pipes.
- `tank-everywhere`: Both take the tank in the previous hour.
- `always-55-in-the-flow`: The flow takes 55 °C in every hour. To calculate it, pass 55 as theta_ec_previous.

Status: No official answer known.

### When does the loop for the position taps end?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `end-of-the-loop` · p. 1252

- `where-it-comes-to-rest` **(chosen)**: The result is the flow and the temperature that no longer change.
- `within-5-percent`: It ends as soon as two flows in a row differ by no more than 5 %. It is not calculated here.

Status: No official answer known. It has no effect while the hot water is at 40 °C or more.

### Which water flows through the exchanger with the position taps, the cold water that the taps mix in or the hot water?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `cold-water-at-the-taps` · The formula for the flow in the loop, against the first sentence for that position, p. 1252

- `as-printed` **(chosen)**: The formula gives the share of the hot water in the mixture.
- `cold-share`: The other share, which is the cold water. At 40 °C or below no cold water can be mixed in, and nothing flows.

Status: No official answer known. The mistake follows from the algebra.

### Is the need counted from the cold water or from the preheated water, if the water for the heater is preheated?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `need-from-the-cold-water` · Eqs. 2183 and 2186, p. 1253, with Eqs. 1774, p. 1094, and 1791 and 1794, p. 1105

- `from-the-cold-water` **(chosen)**: From the cold water. The tank then gives the saving, because its volume follows from the cold water and it is refilled with preheated water.
- `from-the-preheated-water`: From the preheated water with the positions taps-and-heater and heater. Only then would tank-draw have to take the preheated temperature too.

Status: No official answer known. It decides whether the position heater saves anything.

### Is all the water that enters the tank as warm as the water behind the exchanger?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `water-for-the-tank` · Eq. 2191, p. 1257, against Eqs. 2178, p. 1251, and 2180, p. 1252

- `as-printed` **(chosen)**: Yes, also the water that replaces what the washbasins and the kitchen take.
- `showers-only`: No. Only the share for showers and baths is preheated. It mixes with cold water for the rest. For the taps themselves see water-of-the-other-taps.

Status: No official answer known. As printed, the saving is on the high side.

### Is the number of showers and baths without exchanger given for each exchanger, or for the whole emitter?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `showers-without-exchanger` · Nb_non-relies, p. 1243, and Eq. 2157, p. 1248

- `for-each-exchanger` **(chosen)**: For each one. Two exchangers with one shower each and Nb_non_relies = 1 make four showers.
- `for-the-emitter`: For the emitter. The same numbers make three showers. To calculate it with one kind of unit, pass the number divided by Nb_echangeurs.

Status: Algebra, given Eq. 2157. No official answer known.

### Does a shower last 5 minutes or 0.083 h?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `length-of-a-shower` · Table 299, p. 1247

- `hours-0-083` **(chosen)**: 0.083 h, the value in the last column. One shower then takes 39.84 litres.
- `five-minutes`: 5 minutes, which is 1/12 h and gives 40 litres.

Status: No official answer known.

### Is h_i heat per m² of the inner face, or per metre of pipe?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `unit-of-h_i` · Table 69, p. 435, against Eq. 724, p. 437

- `per-square-metre` **(chosen)**: Per m², as Eq. 724 uses it, which multiplies it by the circumference π × d_i.
- `per-metre`: Per metre of pipe, as the table has it. Equation 724 would then have 1 / h_i without the circumference.

In 2012: Eq. 838, p. 465, has 1 / h_i without the circumference, and the table of p. 461 has W/(m·K). The formula was changed in 2020 and the table was not.

Status: Settled by Eq. 724.

### Which density and specific heat does the air of the duct have?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `air-of-this-sheet` · Table 69, p. 436, against Table 61, p. 352

- `of-sheet-6-8` **(chosen)**: 1.22 kg/m³ and 1008 J/(kg·K), as the sheet on the duct prints.
- `of-sheet-6-3`: 1.2 kg/m³ at 20 °C and 1006 J/(kg·K), as the sheet of the unit has them. To calculate it, change the two constants.

In 2012: Page 462 has 1.22 and 1006 for the duct.

Status: Settled by Table 69.

### Which limit applies outside the heating season?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `limit-outside-the-heating-season` · Eq. 730, p. 439, against the sentence above it and p. 438

- `as-printed`: That of winter, as Eq. 730 prints it.
- `summer` **(chosen)**: That of summer.

In 2012: Eq. 846, p. 471, the control that this one replaces, takes the limits of summer there.

Status: No official correction known. The text of p. 439 is clear.

### Outside the heating season, does the air pass the duct above the limit or below it?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `side-of-the-summer-limit` · Table 69, p. 435, against Eq. 730 and the text of p. 439

- `above` **(chosen)**: Above it. In cooler weather the building gets the outdoor air as it is.
- `below`: Below it. The table calls it the temperature above which the duct may be out of use.

In 2012: The table of p. 468 has the same words for a bypass that opens above its limit, where they are right for both.

Status: Settled by p. 439.

### Does the second kind of control compare the outdoor air with the air behind the duct, or with the air in the rooms?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `second-temperature-of-the-control` · Table 69, p. 434, against p. 438 and Eqs. 729 and 730

- `behind-the-duct` **(chosen)**: With the air behind the duct.
- `in-the-rooms`: With the air in the rooms, as the table says. The sheet has no formula for it. Sheet 6.10 has one. See the reading which-control.

In 2012: The table of p. 468 has the rooms, for a control that does use them (Eqs. 845 and 846).

Status: No official correction known. The text of p. 438 is clear.

### Two sheets control the bypass in different ways. Which one counts?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `which-control` · §6.8.3.3, pp. 438–439, against §6.10, pp. 449–453, and §6.11, pp. 454–459

- `sheet-6-8` **(chosen)**: That of sheet 6.8. The outdoor temperature and the air behind the duct decide.
- `sheet-6-10`: That of sheet 6.10. The outdoor temperature and the air in the rooms decide. ground-duct-bypass-by-indoor-air calculates it.
- `both`: Both. The air passes the duct only if neither sheet asks for the bypass.

In 2012: Eq. 836, p. 465, takes the result of sheet 8.10, which is sheet 6.10 of 2020. In 2012 the sheet on the duct had no control of its own.

Status: No official answer known.

### Is the air flow in the duct that of this hour or that of the hour before?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `flow-of-which-hour` · Eq. 722, p. 437, which prints h, against pp. 364 and 409, and against p. 376

- `as-the-unit-asks` **(chosen)**: Both, in the order of the sheet of the unit. For a balanced unit first the flow of the hour before (Eq. 414) and then that of this hour (Eq. 488). For a unit that only blows air in, the flow of the hour before (Eq. 658). The two runs do this.
- `this-hour`: That of this hour, always. Use only the run flow-of-this-hour.

Status: Settled by pp. 364, 376 and 409 for one unit, except for the first hour.

### Does the duct use electricity of its own?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `fan-of-the-duct` · Table 64, p. 401, and p. 1390, against sheets 6.8 and 6.11

- `none` **(chosen)**: No. The fans of the unit move the air through the duct, and their power has to include its resistance.
- `own-fan`: Yes, a fan of its own, Cvent_pc in watts, which Table 64 lists. No page seen gives a formula or asks the project for it. This component does not have it.

Status: No official answer known.

### What is the unit of VS?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `unit-of-the-delay` · Table 69, p. 435, against Eqs. 720 and 721, pp. 436–437

- `hours` **(chosen)**: Hours. The factor 24 turns the polynomial, in days, into hours.
- `none`: None, as the table has it. The number stays the same.

In 2012: The table of p. 461 has h for it.

Status: Settled by Eq. 721. No result depends on it.

### On which day is the ground coldest?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `phase-of-the-year` · Eq. 721, p. 437, against the assumptions on p. 433

- `as-printed` **(chosen)**: On 8 March at the surface, where JH is 1594, and later further down. Near 2 m it is in the last week of March.
- `as-the-outdoor-air`: At the surface in the coldest weather, some hours later. Page 433 says that the surface follows the outdoor air with a delay in hours. No page gives a formula for it, so it cannot be calculated here.

In 2012: Eq. 835, p. 464, is the same formula.

Status: No official answer known. The previous official text prints the same phase.

### Is the capacity of Table 53 per m² or times m²?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `unit-of-the-heat-capacity` · Head of Table 53, p. 313, against Table 52, p. 308

- `per-square-metre` **(chosen)**: kJ/(m²·K), as Table 52 gives. The head of Table 53 prints kJ.K⁻¹.m².

In 2012: Table 54, p. 353, gives this capacity in kJ/(K·m²).

Status: Units. No official answer known for 2020. The previous official text prints this one.

### Is the heat due to the cold sky negative, or a positive loss?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `sign-of-the-cold-sky` · Eqs. 343 and 345, p. 316, against Eq. 17, p. 41

- `signed` **(chosen)**: Negative when it cools the group. The printed plus signs then hold.
- `positive-loss`: Table 52 names cold radiation, which could be a positive loss. The plus signs before it would have to be minus signs.

In 2012: Eqs. 479 and 481, p. 359, add the same terms, and Eq. 11, p. 49, gives the exchange with the sky the same sign as Eq. 17.

Status: No official answer known for 2020. The previous official text prints the same formulas.

### Which flows of air does the sum over j take?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `which-flows` · Eqs. 334 to 336, p. 315, and Table 52, pp. 307 and 310, against §5.6.3.8 and Eqs. 173 and 174, pp. 159–160

- `every-entering-flow` **(chosen)**: All air that enters, also what a ventilation system blows in. No air that leaves.

In 2012: Table 54, pp. 352 and 354, has the same two descriptions, and p. 194 lists the same entering flows as p. 159 here. Eq. 285, p. 195, leaves out the same flows for the hall.

Status: Read in another sheet of the same text (5.6). No official answer known for 2020. The previous official text prints the same.

### At which temperature does air enter that has first passed through a buffer space?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `air-from-a-buffer-space` · Table 52, p. 307, and the remark on p. 315, against §5.6.3.8, p. 159

- `buffer-temperature` **(chosen)**: At that of the buffer space. Give this air as a flow of its own, with the outdoor humidity.
- `outdoor-temperature`: At that of outdoors, like all air through the envelope. The caller then gives theta_e for this flow. No formula changes.

In 2012: Table 54, p. 352, the remark on p. 358 and the list on p. 194 print the same, with the same conflict.

Status: No official answer known for 2020. The previous official text has the same conflict.

### Can A_mq_surf be 0, as the lower bound in Table 52 allows?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `no-heavy-surface` · Table 52, p. 308, against Eqs. 326 and 339, pp. 314–315

- `refuse` **(chosen)**: No. H_gmqs would be 0, and Eqs. 326 (its second line) and 339 divide by it.

In 2012: Against us, Table 54, p. 353, also allows 0. Eqs. 475 and 477, pp. 358–359, then divide by zero as here.

Status: No official answer known for 2020. The previous official text has the same contradiction.

### Does heat on the light walls lose a part through the windows, as heat on the windows does?

[Where the heat gains of a group go](components/group-gains.yaml), `window-loss-of-the-light-walls` · Eq. 361, p. 318, with Table 52, p. 310

- `no-loss` **(chosen)**: Keep it apart from phi_l. Only the heat on the windows is reduced by Eq. 361.
- `the-loss-of-the-windows`: Add it to phi_l, as Table 52 describes φl. Eq. 361 then reduces all of it by the factor printed for the windows. To treat the emitters alike, take the option the-loss-of-the-windows for them too. In a group without windows it has no value if any heat reaches the light walls. It leaves nothing for heat-on-the-light-walls in group-heat-balance to decide.
- `a-loss-spread-over-both`: Treat windows and light walls as one surface of area A_tparois − A_mq, and divide by that area in Eq. 361. For all radiant heat but sunlight the result is that of no-loss, provided that the light walls receive the-remainder. Sunlight on the light walls then loses a part, taken off here. It has no value if A_mq = A_tparois.

In 2012: Eqs. 486, 488 and 490, p. 360, take a loss H_ges / h_is off the other radiant heat only. Its size does not grow with the light walls. Sunlight loses nothing.

Status: No official answer known for 2020. The previous official text gives the results of the chosen option.

### Is the heat from the lighting a power or an energy?

[Where the heat gains of a group go](components/group-gains.yaml), `unit-of-the-lighting-heat` · Table 52, p. 307, against Eqs. 346 to 348, p. 316

- `average-power` **(chosen)**: A power in W, the average over the time step.
- `energy-of-the-step`: An energy in Wh, as Table 52 prints. Divide it by the length of the step before passing it here. The time step of this method is always one hour, so the number and all results stay the same.

In 2012: The same print. Wh in the table of names (p. 353), added to powers in Eqs. 485 to 487 (p. 360).

Status: Units. It changes no result with a time step of one hour.

### Which temperature does p_top weight?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `operative-temperature-weight` · Table 52, p. 309, against Eq. 371, p. 319

- `radiant-temperature` **(chosen)**: The radiant temperature, as Eq. 371 prints.
- `surface-temperature`: The surface temperature, as the table describes p_top.

In 2012: Eqs. 496 and 497, p. 361, apply a weight p_top to θs, with p_top = 0.5 × (1 + h_ci/h_rs). That gives the same temperature as Eq. 371 with 0.5. The table kept the old description.

Status: No official answer known.

### Which number belongs to which kind of window?

[Totals of the windows of a group](components/group-windows.yaml), `numbers-of-the-types` · Table 35, p. 225, and p. 230, against p. 220 and Table 76, pp. 471–472

- `as-table-35` **(chosen)**: 0 for a large volume without even lighting from the roof, 1 for the roof windows that light one evenly, 2 for any other room.
- `as-page-220`: Types 1 and 2 are swapped. The formulas here stay the same, but the caller numbers the windows differently.
- `as-table-76`: 1 for ordinary rooms, 0 for roof windows that light a large volume evenly, 2 for the other windows of a large volume. Here too only the numbers that the caller gives change.

In 2012: The sheet has no types of window (pp. 321–324). It does not help.

Status: No official answer known.

### Does a window that faces between 315° and 360° face south?

[Totals of the windows of a group](components/group-windows.yaml), `directions-between-315-and-360` · Eq. 271, p. 278, against Table 45, p. 273, and p. 225

- `as-printed`: South is from −45° to 45°. A direction given from 0° to 360° never falls between −45° and 0°, so a window at 330° faces no direction at all.
- `full-circle` **(chosen)**: Angles that differ by 360° are the same direction. South is up to 45° and from 315°.

In 2012: The same ranges in Eqs. 434 to 440, pp. 324–325, and the same 0° to 360° on p. 293. It does not help.

Status: No official answer known. FAQ RE2020 086 of the ministry (last changed on 20 June 2024) is evidence for the choice, not an answer. Geometry supports the chosen option.

### Below which slope does a window count as horizontal in the horizontal share?

[Totals of the windows of a group](components/group-windows.yaml), `what-is-horizontal` · Eq. 280, p. 280, and the sentence above it, p. 279, against Eq. 281, p. 280, and p. 233

- `flat-only` **(chosen)**: Only at 0°, as Eq. 280 and Table 45 (p. 274) print. A window at 45° then counts in A_baies_h and not in the horizontal share. Neither does one at 0.5°.
- `below-60-degrees`: Below 60°, as in Eq. 281. The share is then A_baies_h / A_baies.
- `flat-everywhere`: Only at 0° in Eq. 281 too. A window between 0° and 60° is then in no area, and A_baies is not the total that its heading announces.

In 2012: Eqs. 443 and 444, p. 325, print the same two limits, and p. 299 the same convention. It does not help.

Status: No official answer known. Taking below-60-degrees changes part_baies_horiz only.

### Which heater does not count during a restart, the last one or the first?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `highest-number-or-highest-priority` · §8.17.3.5.6, p. 670

- `the-last` **(chosen)**: The one with the highest number, which works last.
- `the-first`: The one with the highest priority, which has the lowest number and works first.

In 2012: The rule is not there (p. 649).

Status: No official answer known.

### If the ventilation also blows air in through a heat exchanger, does the heat pump get the stale air before or behind that exchanger?

[Temperature of the air that a heat pump draws on](components/heat-pump-air-source.yaml), `air-of-a-balanced-system` · T_air_extrait in Table 243, p. 914, against Table 61, p. 348, and Eq. 513, p. 380

- `behind-the-exchanger` **(chosen)**: Behind it, as thrown out by the unit. It is colder in winter. Pass T_air_extrait of balanced-ventilation-of-a-dwelling.
- `before-the-exchanger`: Before it, just behind the extract fan. Pass that temperature, theta_extr2 in balanced-ventilation-of-a-dwelling.

In 2012: Table 65 (p. 434) describes T_air_extrait as the temperature used for the machines too. Equation 1253 (p. 871) is the same as Eq. 1407.

Status: No official answer known. It does not matter for extraction alone.

### How do several machines on air share the electricity of the fan?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `how-machines-share-the-fan` · Eq. 1452, p. 928, against φrejet in Table 243, pp. 914 and 917

- `heat-of-the-hour-before` **(chosen)**: By that heat, and by nominal power only if no machine exchanged any.
- `nominal-power`: Always by nominal power, because the heat of the hour before exists only for sources of water.
- `load-of-this-hour`: By what each gives in this hour, its nominal power times its load.

In 2012: Eq. 1298 (p. 880) is the same.

Status: No official answer known. No effect with one machine.

### Do the fans of a gas heat pump without ducts count here?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `gas-machines` · Eq. 1442, p. 926, against p. 912

- `nothing-here` **(chosen)**: No. The equation gives 0 for every machine without ducts.
- `count-them`: Yes. Pass their power as P_vent_gaine and take ducted as yes.

Status: No official answer known. No effect on an electric machine.

### Does every machine on extract air have this limit, or only the kinds that the text names?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `kinds-of-machine` · The conditions on p. 929 and the heading on p. 813, against p. 1708

- `every-machine-on-extract-air` **(chosen)**: Every one. What counts is that its source is extract air.
- `named-kinds-only`: Only extract air to fresh air (Sys_Thermo_Ch or Fr = 3) and extract air to hot water (Sys_Thermo_ECS = 2). Do not run this component for another kind.

In 2012: Page 880 has the same heading and the same conditions.

Status: No official answer known. It matters only for ventilation units with a built-in heat pump whose maker gives a limit. For the water heater of a home the options are equal.

### Is Pfou,pc,brut the power before or after the limit of the air?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `which-full-load-power` · Eq. 1455, p. 929, with Eqs. 1289 and 1291, p. 813, Table 243, p. 914, and p. 754

- `before-the-limit` **(chosen)**: Before it, the product of Pabs,pc and COPpc of Eq. 1289.
- `after-the-limit`: After it. Pass the result of Eq. 1291 from a first round, and calculate again.

In 2012: Page 736 has two names. Pfou_pc_brut is the product, and Pfou_pc the minimum. Eq. 1301 (p. 880) uses the first.

Status: The order of the calculation settles it.

### Does the electricity in Eq. 1455 include the standby power of the machine?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `standby-power` · Eq. 1455, p. 929, against Eqs. 1300, p. 816, and 1332 and 1333, p. 820

- `included` **(chosen)**: Yes. Pass Pabs,pc as it is.
- `left-out`: No. Pass the power of the compressor, Pabs,pc minus Waux,0 of Eq. 1300.

Status: The symbol settles it. No official correction known.

### Which heat changes the temperature for the next hour?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `heat-of-which-hour` · Eq. 1424, p. 922, and the sentence above it

- `hour-before` **(chosen)**: That of the hour before, φrejet(h−1), as printed.
- `this-hour`: That of this hour. Run the last equation again after the machines, with that heat.

In 2012: Eq. 1270 (p. 874) is the same.

Status: No official answer known.

### If extracted air holds enough heat for only a part of the full power, does the electricity fall too?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `electricity-when-the-air-is-the-limit` · Eqs. 1291 and 1292, p. 813, and 1296 to 1306, pp. 814 to 816, against Eqs. 1455 and 1457, p. 929

- `stays-at-full-load` **(chosen)**: No. The limited heat counts as full load, with all the electricity of full load. The COP then falls.
- `falls-with-the-heat`: Yes. The machine works as at the same heat with enough air. The electricity is counted against the full power without the limit of the air.
- `as-a-smaller-machine`: Yes. The limited heat counts as full load, with the electricity that the COP of full load gives for it.

In 2012: Page 736 keeps Pfou_pc_brut for the product and calls the limited heat Pfou_pc. The load for the electricity is measured against the first (p. 786), and the load that is handed on against the second (Eq. 1223, p. 790). That is the option falls-with-the-heat.

Status: No official answer known for 2020. The previous official text let the electricity fall. No effect with any other source.

### Does a machine that is not called in this hour, as a machine that only heats in summer, use its power at rest?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `electricity-out-of-season` · Eqs. 1324 and 1337, pp. 818 and 820, against pp. 677 and 819

- `nothing` **(chosen)**: No. It uses nothing, and both results are 0.
- `only-in-the-second-result`: The electricity Q_cons is 0, but W_aux_pro still holds the power at rest, because Eq. 1337 has no condition.
- `power-at-rest-all-year`: Yes, as Eqs. 1324 and 1337 are printed, in every hour of the year.

In 2012: Page 789 says it outright. Outside its season the machine is switched off and absorbs 0, and in its season it is always on.

Status: No official answer known for 2020. The previous official text gives 0.

### If hot water took a part of the hour, for how long does the power at rest count in the run for heating or cooling?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `power-at-rest-beside-hot-water` · Eqs. 1303, 1310 and 1317, pp. 816 and 817, and Eq. 1324, p. 818, against Eqs. 1325 and 1326 and the words above them, p. 819

- `time-left` **(chosen)**: For the time that is left, in every regime. The formula therefore has no test of the regime.
- `whole-hour`: For the whole hour if there is any heating. For the time that is left if there is none, whether nothing is asked or the machine is past its limits.
- `whole-hour-past-the-limits-too`: For the time that is left only if nothing is asked, the one case that Eq. 1325 names. Past the limits of use Eq. 1324 holds, with the whole hour.

In 2012: The pages that we read (pp. 786 to 790) treat one service.

Status: No official answer known. No effect on a machine with one service.

### With which temperatures are the limits compared, those of the words or those of the equation?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `temperature-that-is-tested` · The words on p. 814 against Eq. 1296, p. 814, and those on p. 815 against Eq. 1297

- `mean` **(chosen)**: Those of the equation, θaval(h), for water the mean of flow and return, and θamont(h), that of the source. They are the same temperatures as in the table of performances.
- `flow`: Those of the words, the water that leaves the machine and the outside air. Pass these as theta_aval and theta_amont here, and the others to heat-pump-at-full-load.

In 2012: The same words and the same equation (p. 729).

Status: No official answer known.

### Can a machine make hot water and cool in the same hour?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `hot-water-and-cooling-in-one-hour` · Pages 811 to 814 and 676, against Eq. 1020, p. 675, and pp. 667, 668 and 821

- `hot-water-first` **(chosen)**: Yes. It makes hot water first and cools in the time that is left. Pass that time as R_puis_dispo.
- `cooling-alone`: No. In an hour with a demand for cooling it makes no hot water. Pass 1 for R_puis_dispo.

Status: No official answer known. No effect on a machine that makes no hot water.

### What does the run for heating of a reversible machine give in an hour in which cooling is asked?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `machine-that-cools-in-this-hour` · Page 813 against pp. 677 and 680

- `not-called` **(chosen)**: Nothing at all. The machine is not called for heating. Pass 0 for en_service and for Q_req.
- `called-without-power`: It is called and can give nothing. Its power at rest then counts for heating too, and the heat that was asked is still missing. This is not calculated here.

Status: Page 819 settles it. No official answer known.

### Does a machine that heats a tank use its power at rest in every hour, or only in hours in which it is called?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `rest-hours-of-a-tank` · Eq. 1324, p. 818, and p. 675, against step 3 on p. 1160

- `every-hour` **(chosen)**: In every hour in which its hot water service is switched on. Pass 1 for en_service in all hours, also in summer. On days without hot water that holds too, with the chosen option of days-without-hot-water in tank-thermostat.
- `only-when-allowed`: Only in hours in which the control of the tank lets it work. Pass i_active_base of tank-thermostat for en_service.

In 2012: Page 789 says that a machine is switched on during its season and off outside it.

Status: No official answer known.

### Is W_aux_pro added to the electricity of the machine?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `power-at-rest-in-two-results` · Eqs. 1336 and 1337, p. 820, with Eq. 1960, p. 1163

- `inside` **(chosen)**: No. Q_cons contains it. Take Q_cons alone, or pass 0 for W_aux_pro in Eq. 1960.
- `added`: Yes, as Eq. 1960 adds the two for every kind of heater.

In 2012: The sheet of the machine gives the same two results (Eqs. 1222 and 1224, p. 790).

Status: No official answer known.

### If hot water took a part of the hour, does W_aux_pro of the heating hold the power at rest of the whole hour?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `second-result-beside-hot-water` · Eq. 1337, p. 820, with pp. 675 and 677, against p. 819

- `whole-hour` **(chosen)**: Yes, as printed. W_aux_pro is then more than the power at rest in Q_cons.
- `time-left`: No. Only for the time that is left, as in Q_cons.

In 2012: The pages that we read (pp. 786 to 790) treat one service.

Status: No official answer known. No effect on a machine with one service.

### Which number of Statut_taux stands for a certified value?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `numbers-of-the-status` · Page 808 against Figure 225, p. 1690, and Table 143, p. 752

- `as-page-808` **(chosen)**: 0 is certified, 1 justified and 2 default.
- `as-figure-225`: 0 is default, 1 justified and 2 certified.
- `as-table-143`: 0 is default and 1 declared. No other number exists, and no page says how a declared value is corrected.

In 2012: The share has no status (p. 715), and the power at rest is the share times the power at the pivot (p. 788).

Status: No official answer known.

### Does a machine that heats and cools have one pair LRcontmin and Ccp, or one for each use?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `values-for-each-use` · Section 8.23.3.6.3, p. 809, against the list of inputs, p. 751

- `one-for-each-use` **(chosen)**: One pair for each use. Each run gets its own.
- `one-for-all`: One pair for the machine. Enter the same values in every run. No formula changes.

In 2012: The list also has them once, without a mode (p. 715).

Status: No official answer known.

### Is the lost time of a start always 0.5 minutes, or can another value be entered?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `lost-time-of-a-start` · Section 8.23.3.6.2, p. 808, against the list of inputs, p. 752

- `fixed` **(chosen)**: Always 0.5 minutes.
- `entered`: A value from 0 to 60 minutes, with 0.5 as the usual one. It would be one more input. This is not calculated here.

In 2012: It is a property of the machine that can be fitted to tests, with 0.5 as the default (p. 788).

Status: No official answer known.

### Is the pivot of a water heater on ambient air at 15 or at 20 °C?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `pivot-of-ambient-air` · The sentence below Figure 128 against the figure, Table 183 and the pivot (5,3), p. 786

- `at-15` **(chosen)**: At 15 °C, the third column.
- `at-20`: At 20 °C. The printed coefficients then have no base, because all of them compare with 15 °C. This cannot be calculated here.

In 2012: The sentence says 15 °C, and the figure has the words for ambient air (p. 757). The rest of the section starts from 15 °C too (pp. 757 to 759).

Status: No official answer known.

### Which coefficient gives the COP on ambient air at 30 °C?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `coefficient-at-30-degrees` · The last line of Eq. 1259 against Tables 184 and 185, p. 787

- `of-20-degrees`: The one of 20 °C, as the last line of the equation prints. It is 1.1 for the COP. The powers follow the same procedure, which gives 1.05.
- `of-30-degrees` **(chosen)**: The one of 30 °C, from the tables. It is 1.3 for the COP and 1.15 for the power.

In 2012: The same line for the COP (p. 758). The powers had an equation of their own, and its last line takes the coefficient of 30 °C (p. 759).

Status: No official answer known.

### Does the table grow from the column or from the row of the pivot?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `order-of-filling` · The sentence above Eq. 1239 against that equation, p. 763, and the same on pp. 767, 771, 773, 775, 777, 779, 783, 785, 787, 789, 791 and 793

- `column-first` **(chosen)**: First the column of the pivot, with the coefficients of the downstream temperatures. Then every row, starting from that column.
- `row-first`: First the row of the pivot, with the coefficients of the upstream temperatures. Then every column, starting from that row. It differs only if some cells beside the pivot are entered and others not. This is not calculated here, because every column would need its own start for the rows at 51 and 60 °C. That takes some thirty formulas that the chosen option does not use.

In 2012: The same sentence without the brackets (p. 724), and the same order in the equations (pp. 725, 731, 750 and 751).

Status: The equations settle it. No official answer known.

### Is the pivot of a machine from soil to water at 32.5 or at 20 °C downstream?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `pivot-of-soil-to-water` · The sentence below Figure 124 against the figure, Table 171 and the pivot (2,3), p. 778

- `at-32.5` **(chosen)**: At 32.5 °C, the second row.
- `at-20`: At 20 °C. The table has no such row, so this cannot be calculated.

Status: No official answer known.

### Is the pivot of a water heater on soil at 4 or at 1.5 °C upstream?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `pivot-of-hot-water-from-soil` · The pivot (5,2) against Figure 130, the sentence below it and Table 189, p. 790

- `at-4` **(chosen)**: At 4 °C, the third column.
- `at-1.5`: At 1.5 °C, the second column. Eq. 1261 then starts every row from a third column that is empty. This gives no table.

Status: No official answer known.

### At which upstream temperature is the second column of a machine on soil?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `second-column-of-soil` · Figures 124, 125 and 130, pp. 778, 780 and 790, against Tables 172, 173, 175, 176, 190 and 191 and Eqs. 1254, 1255 and 1261, pp. 779 to 781 and 791

- `at-1.5` **(chosen)**: At 1.5 °C, as in the figures.
- `at-minus-1.5`: At −1.5 °C, as in the names of the coefficients, which print “-1;5”. Give −1.5 to heat-pump-at-full-load for this column.

Status: No official answer known. Table 245 agrees with the choice.

### Which row comes third if a maker enters three rows for a machine from soil to water?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `third-row-of-soil-to-water` · Figure 124 against Table 171, p. 778

- `water-at-51` **(chosen)**: That of 51 °C, and 23.5 °C comes fourth, as in the table.
- `water-at-23.5`: That of 23.5 °C, and 51 °C comes fourth, as in the figure.

Status: No official answer known.

### Does the power absorbed follow the coefficients of the tables where these differ from the rule of 1 % for each degree?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `power-with-a-warmer-source` · Tables 173, 176, 188 and 191, pp. 779, 781, 789 and 791, against p. 758

- `as-in-the-tables` **(chosen)**: Yes. On soil the power does not depend on the source. For hot water from ground water it is 0.90 times that of the pivot at 18.5 °C, although it is 1.05 times at 13.5 °C.
- `rule-for-ground-water`: The rule replaces the 0.90 by 1.10. On soil the tables hold.
- `rule-everywhere`: The rule also holds on soil. The coefficients there are 0.92 at −4 °C, 0.975 at 1.5 °C and 1.025 at 6.5 °C.

In 2012: The table for hot water from ground water prints 0.90 too (p. 763).

Status: No official answer known.

### Can the pivot be a declared COP while other cells are certified or justified?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `declared-pivot-beside-measured-cells` · The last sentence on Statut_données_PC = 1, p. 757, against the figure on p. 758 and Eq. 1238, p. 763

- `not-possible` **(chosen)**: No. With measured values the pivot is one of them. A declared COP counts only if nothing was measured.
- `possible`: Yes. The declared pivot, reduced and capped, then stands beside the measured cells. This is not calculated here. A table without a measured pivot is refused.

In 2012: The general text lists declared as one of the origins of the pivot, without a condition (p. 719). The equations use it only where nothing was measured (p. 724).

Status: The equation settles it. No official answer known.

### Does W_aux_pro hold the power at rest of the whole hour, and is it added to the electricity?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `second-result` · Eq. 1337, p. 820, with Eq. 1960, p. 1163, against p. 819

- `whole-hour-and-not-added` **(chosen)**: It holds the whole hour, as printed. Do not add it to Q_cons, which contains what belongs to the hot water.
- `only-what-is-in-the-electricity`: It holds only the power at rest that Q_cons contains.
- `added`: It holds the whole hour, and Eq. 1960 adds it to the electricity of a tank heater.

Status: No official answer known. No effect as long as W_aux_pro is not added.

### With which temperatures are the limits compared, those of the words or those of the equation?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `temperature-that-is-tested` · The words on p. 814 against Eq. 1296, p. 814

- `mean` **(chosen)**: Those of the equation, θaval(h) and θamont(h). They are the same temperatures as in the table of performances.
- `flow`: Those of the words, the water that leaves the machine and the outside air. Pass these as theta_aval and theta_amont here, and the others to heat-pump-at-full-load.

Status: No official answer known.

### Between which two places does R_b lie?

[Temperature of the soil that a heat pump draws on through its own refrigerant pipes](components/heat-pump-soil-source.yaml), `what-the-resistance-covers` · Table 244, p. 931, against Eq. 1463, p. 934, and Table 243, p. 916

- `soil-around-the-pipes` **(chosen)**: Between the undisturbed soil and the soil next to the pipes.
- `fluid-to-evaporator`: Between the upstream fluid and the evaporator or condenser, as in Table 244.

Status: No official answer known.

### May the machine also cool rooms and give their heat to the soil?

[Temperature of the soil that a heat pump draws on through its own refrigerant pipes](components/heat-pump-soil-source.yaml), `machine-that-cools` · p. 930, against Table 244, p. 931

- `heating-only` **(chosen)**: No. A machine that gave heat to the soil is refused.
- `cooling-too`: Yes, with the same formulas. Not calculated here.

Status: The introduction on p. 930 settles it.

### Does a pump count if a machine on soil has one outside its casing?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `pump-of-a-machine-on-soil` · Eq. 1465, p. 934, and p. 930, against pp. 912 and 913

- `never` **(chosen)**: No. The electricity is 0 for every machine on soil.
- `if-not-built-in`: Yes. Page 913 asks to count it. Add its electricity outside this component, because no equation gives it.

In 2012: Page 865 has the same sentence. We found no sheet for soil in that edition.

Status: The equation settles it for refrigerant pipes. A machine with water in its pipes belongs to the source probes, where the pump counts.

### Does the pivot of a machine on indoor air stand at 15 or at 20 °C?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `pivot-of-indoor-air` · Eq. 2226, p. 1275, and p. 1281, against the sentence below Figure 128, p. 786

- `at-15` **(chosen)**: At 15 °C, in column 3.
- `at-20`: At 20 °C, in column 4. heat-pump-performance-table then refuses the table.

Status: No official answer known.

### In the test the tank is held at the measured temperature of the hot water. Does that also hold in the year?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `setpoint-of-the-test` · Eq. 2233, p. 1279, against Eq. 1948, p. 1156

- `fixed-in-the-year` **(chosen)**: No. In the year the setpoint is 55 °C, as in tank-thermostat.
- `as-tested`: Yes, the setpoint is that of the test. Not calculated here, because tank-thermostat has no such input.

Status: The text itself settles it.

### Does a building without a cooling system have a cooling need in Bbio?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `homes-without-cooling` · Eq. 807, p. 523, §8.1.3.1.1, p. 513, and Eqs. 797 and 810, pp. 520 and 524, against Annexe II, §5.2.1, page numbered 93

- `as-printed`: No. The caller passes the real i_clim, and with 0 the power is never below 0.
- `always` **(chosen)**: Yes. In Th-B the caller passes i_clim = 1 for every group.

In 2012: Eq. 871, p. 520, prints the same condition, and Eq. 874, p. 522, the same Rat_eff.

Status: Settled by Annexe II for the need. How the sheets of Annexe III get there is ours.

### Is the 10 of the equations a power in W, or in W per square metre?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `trial-power` · Eqs. 373, 806, 825 and 826, pp. 320, 522 and 528, against pp. 319, 505 and 522

- `ten-watts`: 10 W for the whole group, as p. 320 writes above the columns of the results of the runs. The caller must then use 10 W in the trial runs of group-heat-balance too.
- `per-square-metre` **(chosen)**: 10 W/m², so 10 × A_gr for the group. The power that comes out is then in W.

In 2012: Page 519 has the same contradiction. Just above Eq. 868 it prints 10 × Agr for the runs, and Eq. 870 prints 10. Table 77, p. 511, also has 10 kW.

Status: Shown from the equations.

### Which need carries the name Qsys, the one before or the one after the season is applied?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `need-before-or-after-the-season` · Table 8, p. 81, against Eqs. 809, 810 and 824, pp. 524 and 528

- `two-needs` **(chosen)**: There are two. The seasons are found from the need before, and Bbio from the need after.
- `one-need`: The need after the season serves for both.

In 2012: Table 8, p. 80, also leaves the seasons out of account. Eq. 874, p. 522, has the same Qsys as Eq. 810.

Status: Settled by Table 8.

### Does the thermostat see the mean of the hour, its start or its end?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `moment-that-the-thermostat-sees` · Table 81, pp. 511–512, against Eqs. 801 and 804, pp. 521–522

- `mean` **(chosen)**: The mean of the hour, also to decide whether there is a need at all.
- `end`: The end of the hour. To calculate it, pass the temperatures at the end of each run in the place of the means.
- `start`: The start, to decide whether there is a need. No equation gives that temperature. We take the air and the mean radiant temperature at the end of the previous hour. The power still brings the mean of the hour to the setpoint, by Eqs. 804 to 807. If that mean passes the setpoint without power, none is given. That is ours too: Eq. 807 would then cool a group that calls for heat.

In 2012: Eq. 865, p. 518, prints the means, and Table 77, pp. 510–511, has the same words start and end.

Status: Settled by the equations and p. 522.

### Can the variation in time be 0 in Th-B?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `variations-of-zero` · Table 81, p. 508, which allows no less than 0.2 for heating and no more than −0.4 for cooling, against p. 513

- `zero` **(chosen)**: Yes.
- `limits-of-the-table`: No. The heating setpoint would rise by 0.2 K and the cooling setpoint fall by 0.4 K. To calculate it, pass these as delta_vt_eq_ch and delta_vt_eq_fr.

In 2012: The limits of Table 77, p. 507, are 0 for both.

Status: Settled by p. 513 and by Annexe II.

### Do ceiling fans change the cooling setpoint?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `ceiling-fans` · Below Eq. 800, p. 521, which introduces δθconsfr, against the equation, which does not contain it

- `never` **(chosen)**: No.
- `as-the-text-suggests`: Yes. The text does not say how. To calculate it, add the change to theta_iifr.

In 2012: Eq. 864, p. 518, and the text below it do not mention fans.

Status: Follows the equation. By p. 993 it has no effect in any calculation.

### What happens if the group is too cold for heating and too warm for cooling in the same hour, and only cooling is allowed?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `too-cold-and-too-warm` · Eq. 809, p. 524, against pp. 521 and 523

- `nothing` **(chosen)**: Nothing. Heating is called for, and it is not allowed.
- `as-printed`: The group is heated, because the permission to cool satisfies Eq. 809.
- `cool`: The group is cooled, because heating is not allowed. Not calculated here.

In 2012: Eq. 873, p. 521, and the sentences above it print the same.

Status: Settled by p. 523 against as-printed. No effect in Th-B, where the setpoints cannot cross.

### Is the limit 392 or 500 litres per adult equivalent and per week?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `weekly-limit-per-adult` · Eqs. 1686 and 1690, p. 1056, against Eq. 2989, p. 1611, for collective housing

- `litres-392` **(chosen)**: 392 litres, as this sheet prints.
- `litres-500`: 500 litres in collective housing, as part 16 prints for heat pumps on waste water. Almost every dwelling there then needs 28 % more hot water. Houses keep 392, because section 16.13 excludes them (p. 1606).

In 2012: Eqs. 1418 and 1422, p. 947, print 500 for both uses.

Status: No official answer known.

### Do halls and stairs count in the area from which the adults in collective housing are calculated?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `area-of-collective-housing` · Eqs. 1682 and 1687, pp. 1055–1056, against Eqs. 33 and 34, p. 60

- `whole-group` **(chosen)**: Yes. The area is the useful area of the group, as Table 276 and Eq. 1682 print.
- `dwellings-only`: No. Only the area of the dwellings counts, as in the scenarios, where Eq. 33 multiplies by the share of the dwelling room. To calculate it, pass the area of the dwellings as A_gr. A_gr_em is then smaller too, and sheet 9.7 may need the whole area.

In 2012: The same two calculations: Eqs. 1414 and 1419, pp. 946–947, with the useful area, Eqs. 25 and 26, p. 66, with the habitable area, and Figure 137, p. 913, with the same unused input. It does not settle the question.

Status: No official answer known. Open for collective housing whose group contains circulation areas.

### Are the two factors of the timetable numbers between 0 and 1 or beyond, or indicators that are 0 or 1?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `factors-or-indicators` · The table of names of the scenarios, p. 53, and Table 6, p. 58, against Eq. 46, p. 62, and the workbook

- `real-factors` **(chosen)**: Real numbers. The hourly one is a small share, and the seasonal one can be above 1.
- `indicators`: 0 or 1, as p. 53 prints for both, and × is the logical AND of Table 6. The whole weekly volume would then be drawn in every hour in which hot water is used. Only the inputs change, not the formula.

In 2012: The printed scenarios (p. 1176, houses) have the same kinds of values. Eq. 38, p. 68, is the same formula.

Status: The official workbook settles it.

### Must the hourly shares of a week be scaled so that they add up to 1?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `weekly-total-of-the-key` · Eq. 46, p. 62, and §9.6.3.4, p. 1057, against the workbook of 29 April 2026, sheets MI and LC, rows 124 to 130

- `as-given` **(chosen)**: Use the values of the workbook as they are.
- `scaled`: Divide each value by the total of its week before passing it as p_s_ECS.

In 2012: The printed values for houses (p. 1176) add up to 1.001, and no correction is asked for either. A second note on p. 948, which 2020 left out, explains that the seasonal factors average 1 over the year without holidays.

Status: No official answer known.

### Which share of the demand has a group that asks for no hot water in an hour in which others do?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `group-that-asks-for-nothing` · The note under Eq. 1739, p. 1079, against the sentence above the equation

- `none` **(chosen)**: None. The shares by area apply only if no group on the network asks for anything.
- `its-share-of-the-area`: Its share of the area, as the note says of the networks of “the group”. If a group has several networks here, this formula fits only when all of them ask for nothing or none does.

In 2012: The same equation without the note (Eq. 1437, p. 961). An hour without any demand was not covered.

Status: No official answer known.

### Do the pipes lose heat on days without hot water if the pump or the wire keeps working?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `holidays-with-a-running-pump` · Eqs. 1744, p. 1080, and 1756, p. 1084, against Eq. 1748, p. 1081, and the first paragraph of p. 1083

- `as-printed` **(chosen)**: No. On such days nothing is lost, whatever the pump does, and a wire uses nothing.
- `warm-while-it-runs`: Yes. Only a loop whose pump stops in the holidays loses nothing then.

In 2012: The same equations and sentences (Eqs. 1442, 1446 and 1454, pp. 962 to 965).

Status: No official answer known.

### Can the pipes take heat from a space that is warmer than their water?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `loop-colder-than-the-rooms` · Eqs. 1744, p. 1080, and 1756, p. 1084, against Eqs. 923 and 925, p. 608, and Eqs. 1732 and 1733, p. 1073

- `as-printed` **(chosen)**: Yes. The loss is then negative.
- `not-below-0`: No. Each loss is at least 0, as the sheet on shared heating pipes prints it.
- `not-below-0-outside`: Only inside the heated volume. Outside it the loss is at least 0, as the sheet on the hot water pipes of a group prints it.

In 2012: The same equations (Eqs. 1442 and 1454, pp. 962 and 965), and the same limit only outside for the pipes of a group (Eqs. 1430 and 1431, p. 955).

Status: No official answer known.

### Is the temperature of the water in the pipes fixed, or does the user enter it?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `temperature-of-the-pipes` · Table 278, p. 1069, against §9.7.3.1.2, p. 1070, Table 271, p. 1044, and pp. 1035 and 1036

- `fixed` **(chosen)**: It is always 53 °C. The component does not fill it in. The caller passes 53 for theta_2nd_e.
- `forty-eight`: It is always 48 °C, the value of Table 271 in the sheet on the emission of hot water. Pass 48.
- `entered`: The user enters it. Pass that value.

In 2012: The table of names lists it among the parameters, without a conventional value (p. 950), and not among the constants (p. 951). The sheet on emission gives no value either (p. 934). The sentence on p. 952 is the same.

Status: No official answer known.

### If a group has several identical networks, is the default length that of each one or of all together?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `default-length-of-several-networks` · §9.7.3.1.3, p. 1071, and Table 278, p. 1068, against Eqs. 1729 and 1732

- `all-together` **(chosen)**: Of all together. Divide it by the number of networks, because Eq. 1732 multiplies by that number.
- `each-one`: As the equations print. Every network has the full default length, and the losses grow with the number of networks.

In 2012: The same sentence and the same equations (Eq. 1427, p. 953, and Eq. 1430, p. 955).

Status: No official answer known.

### Which uses take the default length of homes, 6 m per 80 m²?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `uses-that-are-homes` · Eq. 1729, p. 1071, with pp. 473 and 1401 against pp. 65, 335 and 360

- `three-uses` **(chosen)**: Houses (1), collective housing (2) and health establishments with beds (19).
- `dwellings-only`: Houses and collective housing. An average of 80 m² is the size of a dwelling.

In 2012: The table of plugs calls five uses homes (pp. 954–955), health establishments with beds among them. The equation has the same two cases (Eq. 1427, p. 953).

Status: No official answer known on this equation. FAQ RE2020 008 of the ministry (on a page last changed on 20 October 2026) is evidence against the choice for use 19.

### Is the number of cold plugs fixed by the use, or does the user enter it?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `number-of-plugs` · Table 279, p. 1072, against Table 278, p. 1068, and the figure on p. 1035

- `from-the-table` **(chosen)**: Fixed by the use, with the values of Table 279.
- `entered`: The user enters it. This component has no input for it, so T279 would have to be replaced.

In 2012: The same words and a table of the same kind (pp. 954–955).

Status: No official answer known.

### Do the pipes lose heat in an hour without a draw that follows an hour with one?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `hour-after-a-draw` · The list on pp. 1071–1072 against Eq. 1731, p. 1073

- `no-loss` **(chosen)**: No, as Eq. 1731 prints. There is a loss only in hours with a draw.
- `one-plug-fewer`: Yes, with one plug fewer. The second item of the list speaks of every hour that follows a draw.

In 2012: The same list and the same equation (pp. 954–955).

Status: No official answer known.

### Can the pipes inside the heated volume take heat from a room that is warmer than their water?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `room-warmer-than-the-water` · Eq. 1732 against Eq. 1733, p. 1073

- `as-printed` **(chosen)**: Yes. The loss is then negative.
- `not-below-0`: No. The loss is at least 0, as Eq. 1733 has it for the pipes outside.

In 2012: The same difference between Eqs. 1430 and 1431 (p. 955).

Status: No official answer known.

### Does the flow that keeps the exchangers warm bring more heat than the modules lose?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `heat-of-the-keep-warm-flow` · Eq. 2850, p. 1534, against Eqs. 2847, 2848 and 2869, pp. 1534 and 1537

- `as-printed` **(chosen)**: No. Its heat is 0, because the loss phi_module_statique already stands for it.
- `heat-of-the-flow`: Yes. The flow gives what it loses between theta_in_prim and theta_out_prim_maintien, and the losses are added as well, as in the sheet on the other modules.

Status: Eq. 2850 settles it for this sheet. No official answer known on why the two sheets differ.

### Does half of the electricity of the modules warm the rooms too?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `electronics-that-warm-the-rooms` · Eq. 2874, p. 1537, against the sentence above Eq. 2873 and p. 1334

- `as-printed` **(chosen)**: Yes, like the losses.
- `losses-only`: No. Only the heat that the modules lose counts.

Status: No official answer known.

### At which temperature does the water leave for the modules?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `departure-temperature` · Page 1530, against the note on p. 1533 and Eqs. 2843 and 2849, p. 1534

- `design-value` **(chosen)**: At the entered temperature theta_in_prim_nom, in every hour.
- `highest-that-is-asked`: At the highest temperature that the groups need, or at the lowest setpoint of the generation. The page does not say which of the two, and gives no equation. It is not calculated here.

Status: The equations settle it for the exchanger. No official answer known.

### Do flats that each have their own water heater, all of the same type, share one emitter?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `what-one-emitter-is` · §9.5.3.1 and Figure 182, p. 1045, against p. 1023

- `one-per-hot-water-system` **(chosen)**: No. Each heater with the taps it supplies is an emitter.
- `one-per-type-of-heater`: Yes. All taps of the group on heaters of one type are one emitter.

In 2012: Pages 914 and 936 differ in the same way. The caption of the figure on p. 936 has the numbers in the right order.

Status: No official answer known.

### Is there a value of its own for a small bath?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `small-baths` · Table 271, p. 1044, against Table 275, p. 1047

- `four-kinds` **(chosen)**: Yes. Table 275 has four rows.
- `three-kinds`: No. App_ecs has three values, for showers, a standard bath and a large bath. A small bath then has to pass as one of them, most likely as a standard bath.
- `row-numbers`: The three values are the numbers of the rows, so 2 is a small bath and 3 a standard one. A large bath then has no code. Only the word passed for App_ecs differs.

In 2012: The same two tables: Table 204, p. 934, with three codes, and Table 208, p. 940, with four rows.

Status: No official answer known.

### Which part of the hot water is used for showers and baths in hotels, lodgings, sports buildings and nurseries?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `other-buildings` · Table 274, p. 1047, against Table 271, p. 1043, and p. 1610

- `none` **(chosen)**: None. They fall under other uses, so the kind of shower or bath has no effect there.
- `as-in-part-16`: 90 % in the night part of hotels, in lodgings and in sports buildings, and 50 % in nurseries.
- `entered`: The user enters the part, up to 0.9, in any building. This component has no input for it.

In 2012: Table 207, p. 939, has the rows of the second option.

Status: No official answer known. It has no effect in homes.

### May the user enter the factor instead of calculating it?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `value-entered-directly` · Figure 179, p. 1022, and p. 1279, against Table 271, pp. 1043–1044, and Eq. 1678, p. 1048. Also p. 1609 and Eqs. 2983 and 2984, p. 1611

- `always-calculated` **(chosen)**: No.
- `may-be-entered`: Yes, if Idcorr is 1. Then pass the value entered, Corr_util, as corr_e of hot-water-needs, without this component.

In 2012: Eq. 1410, p. 940, has both cases, and Table 204, p. 934, lists Idcorr and Corr_util, with a value between 0 and 1.

Status: No official answer known. Our confidence is moderate.

### Which temperature of a group does its air bring to the hall?

[Air of the imaginary hall between the groups of a zone](components/imaginary-hall.yaml), `temperature-of-the-giving-group` · Steps 1 to 3 on p. 134, against Table 21, p. 137, and Figure 18, p. 131, with Eq. (1), p. 158, and p. 133

- `end-of-this-hour` **(chosen)**: That at the end of this hour.
- `mean-of-this-hour`: The mean over this hour. No formula changes. The caller then gives theta_i_mean of group-heat-balance.
- `end-of-the-previous-hour`: That at the end of the previous hour. No formula changes. The caller then gives theta_i_fin of zone-air-balance.

In 2012: Page 147 has the same steps, and p. 146 the same sentence and equation. Table 22, p. 173, and Figure 11, p. 144, give the same value at h − 1.

Status: No official answer known.

### Do the groups that take air get the mixture of this hour or that of the previous one?

[Air of the imaginary hall between the groups of a zone](components/imaginary-hall.yaml), `mixed-now-or-an-hour-before` · Eq. (1), p. 158, and steps 1 to 3 on p. 134, against Eq. 174, p. 159

- `this-hour` **(chosen)**: That of this hour, made of the flows of this hour.
- `previous-hour`: That of the previous hour. No formula changes. The caller keeps the two results for one hour before using them.

In 2012: The steps are on pp. 147–148, Eq. 169 is on p. 146 and Eq. 286 with the mark prev on p. 195.

Status: Read in another sheet of the same text (5.5). No official answer known.

### Is the nominal power in watts or in kilowatts?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `power-in-kilowatts` · Table 112, p. 690, and p. 657, against Tables 261 and 262, pp. 1014–1015, and the boiler sheet, p. 695

- `watts` **(chosen)**: In watts.
- `kilowatts`: In kilowatts. Multiply by 1000 before passing it.

In 2012: Table 108, p. 672, says W.

Status: The text itself settles it for the formulas. Whoever reads the power from a file must check its unit there.

### May an electric heater of this sheet cool, or serve both rooms and hot water?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `functions-of-the-table` · Table 112, p. 690, against §8.18.3.1, p. 692

- `one-of-two` **(chosen)**: No. It serves rooms or hot water. An installation with both has two heaters.
- `all-five`: Yes, as the values 1 to 5 of the table allow. The text has no formulas for it.

In 2012: The same table, p. 672, and the same sentence, p. 674.

Status: The text itself settles it.

### Do these formulas also hold for types 501 and 502, the direct electric generator for hot water and the electric tank?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `type-for-hot-water` · Table 111, p. 666, against §8.18.3.1, p. 692, with p. 1155

- `same-formulas` **(chosen)**: Yes, for type 501 and for the element in the tank of type 502. The sheets on tanks add the tank and its losses.
- `not-for-tanks`: For type 501 only. The text then does not say how the element of an electric tank is calculated.
- `type-500-only`: No. This sheet is for type 500, and the text does not say how the other two are calculated.

In 2012: Table 107, p. 644, and p. 674 print the same types.

Status: No official answer known.

### What is the legal time when the sum passes 24?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `below-24-hours` · The formula on p. 31 and the sentences above it, against pp. 174, 180 and 1330

- `reduced` **(chosen)**: Subtract 24. Midnight is 0.
- `as-printed`: Leave 24, 25 and 26, as the formula gives them.
- `one-to-twenty-four`: Subtract 24 only above 24. Midnight is 24.

In 2012: Page 41 prints the same formula and the same "strictement".

Status: The sentence beside the formula. No official answer known for the sheets that count to 24.

### Is hleg the legal time at the start or at the end of the hour?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `start-or-end-of-the-hour` · p. 31 with Table 1, p. 28, and the table of p. 56, against pp. 462 and 1112

- `end` **(chosen)**: At the end. The hour from 0 to 1 in the morning has hleg 1.
- `start`: At the start. The same hour has hleg 0.

In 2012: Page 41 has the same formula and p. 62 the same table.

Status: No official answer known.

### Is the last hour of the year in hour 1 or hour 2 of the scenarios?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `last-hour-of-the-year` · Table of p. 56, row 8759, against row 1895 and p. 31

- `winter-time` **(chosen)**: In hour 1, from 0 to 1 h legal time, as every other hour that starts at 23 h UTC in winter.
- `as-printed`: In hour 2, from 1 to 2 h, as the row prints. The offset is then 2 hours in this one hour.

In 2012: Page 62 prints the same row, and row 1895 as well. Its line under the table differs and does not match the table either.

Status: No official answer known. Two editions have the same row.

### Is the mean load of a trip 0.2 or 0.4 of the full load?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `mean-load` · Eqs. 2283 and 2284, p. 1305, against Table 317, pp. 1303 and 1304

- `one-direction` **(chosen)**: 0.2, the printed number. Table 317 gives it for each direction.
- `both-directions`: 0.4, which is the printed sum over the loads and both directions.

Status: Settled by Table 317 and Eq. 2283.

### Which of the numbers 13, 75 and 120 belongs to the person, the door drive and the light?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `three-constants` · The list on p. 1300, against Table 309, pp. 1298 and 1299

- `list` **(chosen)**: A person weighs 75 kg, a waiting door drive takes 13 W, and the light stays on for 120 s.
- `table`: A person weighs 120 kg, the door drive takes 75 W, and the light stays on for 13 s.

Status: No official answer known.

### May the kind of lift be left unknown?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `default-of-the-kind` · Page 1295 against p. 1304

- `other` **(chosen)**: Yes. Then it is other.
- `must-be-given`: No. Refuse a lift of unknown kind.

Status: No official answer known.

### May Cp be left unknown?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `default-of-the-balance` · §10.1.3.3, p. 1304, against pp. 1295 and 1302

- `table` **(chosen)**: Yes. Then it is that of Table 314.
- `must-be-given`: No. Refuse a lift without it, unless it is hydraulic.

Status: No official answer known.

### Is X only 0 or 1, or has it five values?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `load-in-steps` · The line below Eq. 2298, p. 1306, against Table 317, pp. 1303 and 1304, and Eq. 2301, p. 1307

- `five` **(chosen)**: Five: 0, 0.25, 0.5, 0.75 and 1.
- `two`: Two, the empty and the full cabin.

Status: Settled by Eq. 2301.

### Is Emoy the energy of a year in Wh, or that of one trip up and down in J?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `unit-of-the-motor-energy` · Table 309, p. 1298, against Eqs. 2301 and 2302, p. 1307

- `one-round-trip` **(chosen)**: One trip up and one down, in J.
- `year`: The whole year, in Wh, as the table has it.

Status: Settled by Eq. 2302.

### Do the correction factors t_occ reduce the light?

[Electricity for the light of halls and stairs in a block of flats](components/light-of-common-parts.yaml), `factors-without-an-equation` · Table 80, p. 502, against Eq. 792, p. 503

- `not-used` **(chosen)**: No. The equation has only the two values for mobility.
- `as-further-factors`: Yes, both multiply the energy of the hour.

Status: The equation, supported by Annexe II. No official answer known.

### Is the energy of the year divided by the area of the building or by that of the zone?

[Electricity for the light of halls and stairs in a block of flats](components/light-of-common-parts.yaml), `area-of-the-year` · Eq. 794, p. 503, against Table 80, p. 502

- `building` **(chosen)**: That of the building. The values of all zones then add up to that of the building.
- `zone`: That of the zone. The value is then the same for all blocks of flats with the same timetable.

Status: The equation. No official answer known. It changes only this result, not the balance of the building.

### Which mean drives the two-week mass, and which the yearly mass?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `which-mean-drives-which-mass` · Eqs. 354, 355, 358 and 359, p. 318, against Figure 66, p. 317

- `equations` **(chosen)**: The mean of 24 hours drives the two-week mass and the mean of 14 days the yearly mass.
- `figure`: The figure draws the 14-day mean beside the two-week mass and the 24-hour mean beside the yearly mass.

Status: No official answer known.

### Do the slow masses advance every hour, or once per day and once per 14 days?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `step-of-the-slow-masses` · Eqs. 354 and 358, p. 318, against the sentences above them, pp. 317–318

- `every-hour` **(chosen)**: Eqs. 354 and 358 go from hour h-1 to hour h, and 3.6 converts a step of one hour.
- `once-per-period`: The text speaks of a time step of one day (p. 317) and of solving on average over 24 hours and over 14 days. Then one step lasts 24 or 336 hours, and the previous temperatures are 24 and 336 hours old. This component would then run once per period, and its heat flows would hold for the whole period.

Status: No official answer known.

### Is a positive phi_mq_seq or phi_mq_ann heat given to the daily mass or taken from it?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `direction-of-the-heat` · Eqs. 355 and 359, p. 318, against Table 52, pp. 310–311

- `given-to-the-daily-mass` **(chosen)**: As the equations print it. It is positive when the slow mass is the warmer one.
- `taken-by-the-slow-mass`: Table 52 calls both flows heat absorbed by the capacities C_ms and C_ma, which has the opposite sign. So does the sentence above Eq. 359.

Status: No official answer known.

### Is the extra capacity of the yearly mass counted from the two-week or from the daily capacity?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `capacity-of-the-yearly-mass` · Eqs. 332 and 358, pp. 314 and 318, and Figure 66, p. 317, against Table 52, p. 310

- `from-the-two-week-capacity` **(chosen)**: C_ma - C_ms, as the equations and the figure print it.
- `from-the-daily-capacity`: Table 52 lists the difference between the yearly and the daily capacity.

Status: No official answer known.

### What if the two-week capacity is below the daily one, or the yearly below the two-week one?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `capacity-that-decreases` · Eqs. 331 and 332, p. 314, against Tables 53 and 54, p. 313

- `refuse` **(chosen)**: The text says that both differences are zero or positive by definition. The tables do not ensure it: a daily class very heavy (370) with a two-week class light (250) gives -120 kJ/(K·m²), and heavy (260) with light gives -10. Such a group is outside the domain.
- `no-extra-capacity`: Replace a negative difference by 0.
- `raise-the-capacity`: Raise C_ms to C_mq, and C_ma to C_ms. The yearly difference is then smaller too.

Status: No official answer known. Regular classes of the official rules are refused here until there is one. The FAQ RE2020 of the ministry says nothing about it (answers up to 24 September 2026).

### Is the two-week capacity of the class light 250 or 260 kJ/(K·m²)?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `capacity-of-the-class-light` · Table 54, p. 313, against Tables 89 and 110 of the Th-Bat rules, pp. 318 and 367

- `annexe-iii` **(chosen)**: 250, as Table 54 prints it.
- `th-bat-rules`: 260, as both tables of the rules for the inputs print it. The other classes are the same in both texts.

Status: No official answer known. The FAQ RE2020 of the ministry says nothing about it (answers up to 24 September 2026).

### Does the daily mass follow the whole temperature, or only its difference from the slow one?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `daily-effects-as-differences` · The two dashes above Figure 66, p. 317, against Eq. 365, p. 319

- `as-the-equations` **(chosen)**: The whole temperature. The heat of the slow masses is added to its balance.
- `as-differences`: The slow masses follow a balance of their own over a day, and the daily one the differences from it.

Status: No official answer known.

### Can A_ms_surf or A_ma_surf be 0, as the lower bound in Table 52 allows?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `no-exchange-area` · Table 52, p. 308, against Eqs. 327 and 328, p. 314

- `refuse` **(chosen)**: No. Both equations divide by a conductance that would be 0.

Status: No official answer known.

### Is the capacity of Table 54 per m² or multiplied by m²?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `area-in-Table-54` · Table 54, p. 313, against Table 52, p. 308

- `as-printed`: Tables 53 and 54 head this column with kJ.K-1.m², a product. Eq. 321 would not give kJ/K, so this is not calculated here.
- `per-square-metre` **(chosen)**: Table 52 gives kJ per m² and per K.

In 2012: Table 54, p. 353, gives the daily capacity in kJ/(K.m²).

Status: Confirmed by the ministry's Th-Bat rules of 29 April 2026, pp. 309 and 367.

### Which air temperature is θi in the temperature around the pipes outside, the average of the hour or another one?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `temperature-of-the-room` · Eq. 883 against Eq. 882, p. 587, with Table 97, p. 582

- `average` **(chosen)**: The average of the hour, θi,moy, as in the equation above it.
- `end-of-the-hour`: The temperature at the end of the hour, theta_i_end of group-heat-balance. Use it for theta_i.
- `seen-by-the-space`: The indoor temperature that the space sees, theta_i_eq of buffer-space-heated-side. Use it for theta_i. The surroundings of the pipes are then exactly as warm as theta_et of unglazed-buffer-space.

In 2012: The same two symbols (Eqs. 945 and 946, p. 571) and the same single entry in the table (p. 566).

Status: No official answer known.

### Is the part of the pump's electricity that warms the rooms fixed, or does the user enter it?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `share-of-the-pump` · Table 97, p. 583, against the sentence above Eq. 886, p. 587

- `fixed` **(chosen)**: It is always one half.
- `entered`: The user can enter it. This component has no input for it, so P_circ_vc would have to be replaced.

In 2012: The same table (p. 567) and the same sentence (p. 571).

Status: No official answer known.

### Which air temperature is θi in the temperature around the pipes outside, the average of the hour or another one?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `temperature-of-the-room` · Eq. 876 against Eq. 875, p. 586, with Table 97, p. 582

- `average` **(chosen)**: The average of the hour, θi,moy, as in the equation above it.
- `end-of-the-hour`: The temperature at the end of the hour, theta_i_end of group-heat-balance. Use it for theta_i.
- `seen-by-the-space`: The indoor temperature that the space sees, theta_i_eq of buffer-space-heated-side. Use it for theta_i. The pipes are then exactly as cold as theta_et of unglazed-buffer-space.

In 2012: The same two symbols (Eqs. 938 and 939, p. 570) and the same single entry in the table (p. 566).

Status: No official answer known.

### Is the part of the pump's electricity that warms the rooms fixed, or does the user enter it?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `share-of-the-pump` · Table 97, p. 583, against the sentence above Eq. 879, p. 586

- `fixed` **(chosen)**: It is always one half.
- `entered`: The user can enter it. This component has no input for it, so P_circ_vc would have to be replaced.

In 2012: The same table (p. 567) and the same sentence (p. 570).

Status: No official answer known.

### If the networks of the groups run for only a part of the hour, do the shared pipes stay cold for the whole hour?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `part-of-the-hour` · Eq. 914, p. 600, against Eq. 916, p. 601, with §8.9.1, p. 588, and Table 99, p. 590

- `longest-running-group` **(chosen)**: No. They are cold as long as the network that runs longest.
- `whole-hour`: Yes. In an hour in which water flows anywhere, the shared pipes take up heat and their pump runs all the time.

In 2012: Only the version with the highest value (Eq. 974, p. 582), with the same introduction (p. 572). So Eq. 914 is new in 2020, which speaks for it.

Status: No official answer known.

### Is the part of the pump's electricity that warms the rooms fixed, or does the user enter it?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `share-of-the-pump` · Table 101, p. 605, against the sentence above Eq. 935, p. 609

- `fixed` **(chosen)**: It is always 0.
- `entered`: The user can enter it. This component has no input for it, so P_circ_vc would have to be replaced.

In 2012: The same sentence (p. 590).

Status: No official answer known.

### If the networks of the groups run for only a part of the hour, do the shared pipes stay warm for the whole hour?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `part-of-the-hour` · Eq. 905, p. 597, against Eq. 907, p. 598, with §8.9.1, p. 588, and Table 99, p. 590

- `longest-running-group` **(chosen)**: No. They are warm as long as the network that runs longest.
- `whole-hour`: Yes. In an hour in which water flows anywhere, the shared pipes lose heat and their pump runs all the time.

In 2012: Only the version with the highest value (Eq. 967, p. 580), with the same introduction (p. 572). So Eq. 905 is new in 2020, which speaks for it.

Status: No official answer known.

### Is the part of the pump's electricity that warms the rooms fixed, or does the user enter it?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `share-of-the-pump` · Table 101, p. 605, against the sentence above Eq. 927, p. 608

- `fixed` **(chosen)**: It is always 0.
- `entered`: The user can enter it. This component has no input for it, so P_circ_vc would have to be replaced.

In 2012: The same table (p. 586) and the same sentence (p. 589).

Status: No official answer known.

### Is pel the share of the electricity that becomes heat in the air, or the efficiency of the fan?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `heat-or-efficiency` · Table 63, p. 397, which calls it an efficiency, against Eq. 627, p. 399

- `heat` **(chosen)**: The share that warms the air. The other 20 % does not reach it.
- `efficiency`: The efficiency of the fan. The printed equation still multiplies by it, so no formula changes.

In 2012: Eq. 754, p. 430, is the same.

Status: Settled by the equation. No effect on the results.

### Does a period from 11 h to 12 h hold one hour or two?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `hours-of-the-high-flow` · Table 67, p. 425, and the closed intervals in Eqs. 706 and 708, pp. 426 and 427, against the second Table 57, p. 336

- `as-printed`: Two in a house and three in collective housing, because both ends count. The legal time is that at the end of the hour.
- `hours-between-the-ends` **(chosen)**: One in a house and two in collective housing. An hour counts if it lies between the two times.
- `hours-by-their-start`: One in a house and two in collective housing, with the legal time at the start of each hour. The end does not count.

In 2012: Eqs. 820 and 822 and Table 68, pp. 453 to 455, are the same. Page 453 also allowed other durations from a technical assessment. The 2020 text dropped that.

Status: Shown from the two tables. No official answer known.

### Does the fan also run at the hours of Table 67 in a home without a high flow?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `no-high-flow` · The first line of Table 67, p. 425, against Eqs. 706 and 708, pp. 426 and 427

- `no-hours` **(chosen)**: No. With Dugd = 0 the hours do not apply.
- `as-in-the-equations`: Yes. The equations look at the hour only.

In 2012: Table 68 and Eqs. 820 and 822, pp. 453 to 455, are the same.

Status: Read in the table.

### Which flow does the fan give, the weekly mean in every hour, or the high and the normal flow in turn?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `flow-of-the-fan` · Eq. 706, p. 426, against p. 425

- `weekly-mean` **(chosen)**: The weekly mean in every hour in which it runs.
- `in-turn`: The high flow in the hours of Table 67, the normal flow in the others.

In 2012: Eq. 820, p. 454, and the words on p. 453 are the same.

Status: No official answer known.

### Where does the air that comes down the ducts enter the balance of the group?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `air-that-comes-down` · The note below Eq. 707, p. 426, against Eqs. 704 and 705, p. 424, and Table 65, p. 416

- `as-supplied-air` **(chosen)**: As air blown in, with the temperature and the humidity outdoors.
- `as-extraction-above-0`: As a flow drawn out that is positive, as the note says. Eq. 165 then gives it the density of the group, and it does not count as supplied air.
- `not-at-all`: Nowhere. Eq. 707 is then 0 and no other equation has the air.

In 2012: Eqs. 818, 819 and 821, pp. 452 and 454, the note, and Eqs. 827 and 828, p. 456, are the same.

Status: No official answer known.

### Between which thresholds does each power of the fan count?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `steps-of-the-fan` · The loops of Eq. 708, p. 427, against Figure 78 on the same page and Table 65, p. 414

- `as-printed` **(chosen)**: Power k from threshold k + 1 up to threshold k. Power 1 counts from threshold 2 up to the limit of the fan. Threshold 1 then has no effect.
- `between-the-rows`: Power k from threshold k up to threshold k - 1, as the figure draws it. Power 1 counts from threshold 1 up to the limit of the fan. There is one power more than thresholds.
- `as-in-2012`: The same, but the last row is that of the number of thresholds, so that the last threshold has no effect.

In 2012: Eq. 822, p. 455, compares with threshold k and not k + 1, beside the same figure. So the 2020 text changed the loops.

Status: No official answer known.

### Do the surroundings of the duct follow the room at the end of this hour or of the previous one?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `hour-of-the-room-temperature` · Eq. 710, p. 428, which prints θi,g,fin(h), against Eq. 709, which prints h-1

- `previous-hour` **(chosen)**: The previous one.
- `this-hour`: This one, as printed. Not calculated here, because the temperature of this hour depends on the ventilation.

In 2012: Eqs. 823 and 824, p. 456, are the same.

Status: Read in the table of inputs. No official correction known.

### Which calculations use this sheet?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `calculations-that-use-it` · §6.6.2, p. 412, which says that its table serves the calculation of the Bbio, against sheet 6.1, p. 321

- `consumption-and-summer` **(chosen)**: Consumption (Th-C) and the summer indicator Th-D, with the installed system. Not the Bbio.
- `bbio-too`: The Bbio as well. No formula changes.

Status: No official answer known.

### At which height is the pressure P_ib that Eq. 698 adds?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `origin-of-the-pressure` · Eq. 698, p. 423, with pp. 412 and 417, against §§5.6.3.2.2 and 5.6.3.3.1, pp. 149 and 152

- `as-printed`: At the floor of the zone. Eq. 698 takes it unchanged.
- `brought-to-the-floor` **(chosen)**: At altitude 0, as sheet 5.6 calculates it. It is first brought to the floor, with the densities with which it was found.
- `height-from-altitude-0`: At altitude 0. The height h_mot then also starts there.

In 2012: Eq. 812, p. 451, is the same as Eq. 698. Pages 184 and 188 have altitudes above sea level too.

Status: Shown from the equations of both sheets. No official answer known.

### Does the coefficient Cdep also raise a natural flow?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `excess-on-a-natural-flow` · Eqs. 702 and 704, p. 424, against the first paragraph of §6.6.3.2.1 on the same page

- `as-printed` **(chosen)**: Yes. The vents pass Cdep times what the balance gives them.
- `not-applied`: No. Vents and leaks together pass what goes up the duct.

In 2012: Eqs. 816 and 818, p. 452, and the paragraph above them are the same.

Status: No official answer known.

### Is the indoor density that at the end of this hour or of the previous one?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `hour-of-the-indoor-density` · Table 65, p. 412, whose name has h-1 and whose description has h, and Eqs. 692, 697 and 698

- `previous-hour` **(chosen)**: The previous one, from the temperature and the humidity at its end (Eq. 132). The ρint without an hour in Eqs. 686 and 687 is the same.
- `this-hour`: This one. Not calculated here, because the temperature of this hour depends on the ventilation.

In 2012: Eqs. 806, 811 and 812, pp. 449 to 451, print h-1 too.

Status: Settled by the equations.

### Does the density of the indoor air count its humidity?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `humidity-in-the-indoor-density` · ρi,fin(h-1) in Table 65, p. 412, with Eq. 132, p. 142, and Eq. 656, p. 408

- `moist` **(chosen)**: Yes, by Eq. 132.
- `dry`: No, by Eq. 656 of sheet 6.5, which prints the same symbol as Table 65.

Status: No official answer known.

### Is the section of a duct calculated from its perimeter, or the real one?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `section-of-the-duct` · Eq. 683, p. 420, against p. 419, which keeps the real perimeter and section of a shared duct

- `from-the-perimeter` **(chosen)**: Calculated, as if every duct were round.
- `real`: The real one. Not calculated here, because Table 65 has no input for it.

In 2012: Page 447 has the same sentence and Eq. 797 is the same.

Status: No official answer known.

### Does the height of a shared duct include that of the vent above the floor?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `height-of-a-shared-duct` · §6.6.3, p. 417, against §6.6.3.1.3, p. 419

- `without` **(chosen)**: No. It is the height of the outlet above the mean height of the vents. No formula changes.
- `with`: Yes, the height of a vent above the floor is added. No formula changes. The caller gives a larger h_cond.

In 2012: Page 447 has the same sentence as p. 419.

Status: No official answer known.

### Is h_zone in Eq. 700 the height of the zone, or that of its floor above the ground?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `height-of-the-zone` · Table 65, p. 412, against the sentence below Eq. 700, p. 423, and Table 21, p. 138. No effect in homes, where Eq. 138 (p. 146) never leads to Eq. 700

- `height-of-the-zone` **(chosen)**: The height between the lowest and the highest point of the zone. No formula changes.
- `height-of-the-floor`: The height of the floor of the zone above the ground. No formula changes. The caller gives that height.
- `height-of-the-ceiling`: The height of the ceiling of the zone above the ground. No formula changes. The caller gives that height.

In 2012: Eq. 814 and the sentence below it, p. 451, are the same.

Status: Shown from the sentence below the equation. No official correction known.

### Are the speeds in the test of the cowl fixed, or do they come with the product?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `speeds-of-the-test` · The table on p. 420, against Table 65, p. 414, and the legend of Figure 77, p. 421

- `fixed` **(chosen)**: Fixed: a wind of 8 m/s, and 0, 0.5, 1, 1.5, 2, 3, 4 and 8 m/s in the duct.
- `of-the-product`: Those of the test report. Not calculated here, because the speeds are constants.

In 2012: Page 448 has the same table and p. 449 the same legend.

Status: Read in the sheet. No official answer known.

### Is the wind at the cowl that of the weather file, or that corrected for the surroundings?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `which-wind` · Table 65, p. 412, whose description names the weather files, with the symbol vvent,c, against §3.2.3.8, p. 41

- `corrected` **(chosen)**: The corrected wind, 0.9 times that of the file.
- `of-the-file`: That of the file. No formula changes. The caller gives the uncorrected speed.

In 2012: Page 450 has the same symbol.

Status: No official answer known.

### Does the angle leave out what lies behind slightly protective obstacles?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `obstacles-to-deduct` · The first paragraph of §5.11.6 against its definitions, p. 247, and the figure on p. 248

- `very-protective-only` **(chosen)**: No. Only very protective obstacles are left out.
- `both-kinds`: Yes. Both kinds are left out. Then alpha is another angle. The caller measures it so.

Status: No official answer known. The definitions and the figure agree.

### What is the view if slightly protective obstacles hide all of a road that fills more than 90°?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `hidden-over-a-wide-angle` · The definitions of vue directe and vue masquée, p. 247

- `hidden` **(chosen)**: Hidden. The angle counts only if some part of the road is in sight.
- `by-the-angle`: Direct, because the angle leaves out very protective obstacles only.

Status: Settled by the column of the tables.

### Does the angle span all of the road, or only the part within the greatest distance of its category?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `which-part-of-the-road` · The two figures on p. 246 and §5.11.5, p. 247, against the definitions on p. 247 and the figure on p. 248

- `within-the-greatest-distance` **(chosen)**: Only the part within that distance.
- `all-of-it`: All of it, as far as it runs. alpha is then a larger angle.

Status: No official answer known.

### From where is the greatest distance measured that cuts the road?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `centre-of-the-circle` · The figures on p. 246 against the last rows of the tables, pp. 249 and 250

- `window` **(chosen)**: From the window, like d.
- `building`: From the middle of the building.

Status: No official answer known.

### For which rooms does an obstacle at more than 250 m need 10 m more height?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `obstacle-beyond-250-m` · §5.11.5.1 against the figure above it, p. 247

- `homes-only` **(chosen)**: For rooms used as dwellings. Elsewhere its real height counts, also in hotels and hostels.
- `all-rooms`: For all rooms, as the figure draws it.

Status: No official answer known on the figure. FAQ RE2020 008 of the ministry (on a page last changed on 20 October 2026) is evidence that hotels are left out.

### Are distance and view those of the façade or of each window?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `facade-or-window` · §5.11.1, p. 245, and §5.11.4, p. 246

- `window` **(chosen)**: Those of each window. Where all windows of a façade are in the same conditions, one stands for all.
- `facade`: Those of the façade, with its shortest distance, for all its vertical windows.

Status: Answered by FAQ RE2020 014 of the ministry (last changed on 20 June 2024).

### Do zones A, B and C of an airport count?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `airport-zones` · The table of §5.11.3 against that of §5.11.3.1, p. 246

- `all-zones` **(chosen)**: Yes. They give BR3, and zone D gives BR2.
- `zone-D-only`: No. Only a building in zone D is concerned.

Status: Settled by the second table.

### Which zone counts if the building is near two airports?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `several-airports` · §5.11.1, p. 245, against §5.11.6.1, p. 248

- `the-noisiest-zone` **(chosen)**: The noisiest of all their plans.
- `the-nearest-airport`: That of the nearest airport.

Status: No official answer known.

### Do bedrooms in class BR2 get any air through the windows at night?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `night-air-in-BR2` · §5.11.2.1, p. 245, against Table 42, p. 261

- `table-42` **(chosen)**: Yes, some. Outside the heating season the table lets people open to 0.3 at night, in BR2 as in BR3.
- `none`: No, as p. 245 describes BR2. The class stays the same, but window-opening would need another value.

In 2012: Table 38, p. 246, has the same factor 0.3 at night for BR2 and BR3, times the share of occupied rooms.

Status: No official answer known.

### Which empty hours count as an absence by day?

[Whether an empty zone counts as empty by day or by night](components/occupancy-for-shutters.yaml), `words-or-loops` · Table 3, p. 54, against Eq. 52, p. 62, with pp. 191 and 192

- `loops` **(chosen)**: Those of an absence that starts in hour 7 or later and ends in hour 22 or earlier, as the program finds them. All other empty hours are −1.
- `words`: All empty hours of the day, as Table 3 describes them. No page says when the day starts and ends, so this option takes the hours 7 to 22 of Eq. 52.

In 2012: Table 3 (p. 61), the loops of Eq. 44 (p. 68) and the sentence on weekends (p. 262) are the same.

Status: The program, supported by the sheet that uses it. No official answer known.

### Do halls and stairs count in the area from which the adults in collective housing are calculated?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `circulation-in-collective-housing` · Eqs. 33 and 34, p. 60, against Eqs. 1682 and 1687, pp. 1055–1056

- `dwelling-rooms` **(chosen)**: No. Only the area of the dwelling rooms counts.
- `whole-zone`: Yes. The whole useful area counts, as in the sheet on hot water.

In 2012: Eqs. 25 and 26, p. 66, are the same.

Status: The equations of this sheet. No official answer known on why the two differ.

### Which of the two formulas is for houses and which for collective housing?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `formula-of-houses-and-of-flats` · Eqs. 32 and 35, p. 60, against the legend of Figure 3, p. 19

- `as-in-the-equations` **(chosen)**: Eq. 32, with 30 and 70 m², is for houses and Eq. 35, with 10 and 50 m², for collective housing.
- `as-in-the-figure`: The other way round.

In 2012: Eqs. 24 and 27, p. 66, are divided in the same way, and there the figure agrees with them: on p. 24 collective housing has the higher points.

Status: The equations, supported by Figure 5 and by the figure of 2012. No official answer known.

### Is the share of a kind of room taken of the zone or of the group?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `share-of-the-zone-or-of-the-group` · Table 3, p. 52, and Eqs. 29 and 42, pp. 58 and 61, against p. 69 and the workbook to which p. 1409 refers

- `zone` **(chosen)**: Of the zone. All its groups then have the same mix of rooms.
- `group`: Of the group, which can have its own mix. To calculate it, pass the shares of the group: in uses other than homes the zone's area cancels out, and the result is right for that group. In collective housing the number of adults would still need the share in the zone.

In 2012: Eqs. 20 to 22, p. 64, and Eq. 34, p. 67, are the same.

Status: The equations. No official answer known.

### Do people count in a kind of room that has a rate above 0 while the zone is empty?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `rate-while-the-zone-is-empty` · Eqs. 37 and 38, pp. 60–61, against the workbook to which p. 1409 refers

- `both-factors` **(chosen)**: No. The occupancy of the zone multiplies the rate, so an empty zone has nobody.
- `rate-alone`: Yes. The rate of the kind of room says it all.

In 2012: Eqs. 29 and 30, pp. 66 and 67, print both factors, and the figure on p. 25 shows 0 W too.

Status: The equations. No official answer known on the purpose of those rates.

### Can the factors of the week for people, heat and moisture lie between 0 and 1?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `weekly-factor-of-a-room` · Section 4.1.3.5, p. 59, against Table 3, p. 53, and the workbook

- `any-value` **(chosen)**: Yes, any value from 0 to 1.
- `zero-or-one`: No, only 0 or 1, as p. 59 says. A half would have to become one of them, and nothing says which. To calculate it, pass 0 or 1.

In 2012: Page 65 has the same words.

Status: The official workbook settles it.

### Do the appliances in homes give heat in the week of holidays?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `appliances-in-holidays` · Pages 21 and 22, against the workbook, sheets of houses and of collective housing, last week of December

- `none` **(chosen)**: No. The factor of the week is 0, as in the workbook.
- `as-when-people-are-out`: Yes, 1.1 W/m² instead of 5.7, as when people are out. To calculate it, pass 1 for t_a_ch and 0.2 for t_s_ch.

In 2012: Page 25 has the same 5.7 and 1.1 W/m². Its timetables were not looked at.

Status: The official workbook. No official answer known on why it differs from the text.

### Does f_ce = 1 mean conditions c or conditions e?

[Opaque walls of a group](components/opaque-walls.yaml), `direction-of-the-interpolation` · Eqs. 292 and 293, p. 291, against Table 48, p. 290

- `as-the-equations` **(chosen)**: The equations multiply the factor of conditions c by f_ce, so 1 means conditions c.
- `as-the-table`: Table 48 describes 0 as conditions c and 1 as conditions e.

In 2012: Page 336 has no f_ce. It gives the factor of conditions c to Cep, as the equations of 2020 do in Th-C.

Status: No official answer known for 2020. The previous official text agrees with the chosen option for Cep.

### In Th-D, does the factor of conditions e apply all the time or only in the adaptive comfort period?

[Opaque walls of a group](components/opaque-walls.yaml), `what-selects-the-solar-factor` · Eq. 291, p. 291, against Table 48, p. 289

- `adaptive-period` **(chosen)**: Only on days in the adaptive comfort period, as Eq. 291 prints.
- `kind-of-calculation`: Table 48 has a parameter Type_calcul (0 for Cep, 1 for Tic) and calls the two factors those for Cep and for DH. Taking Tic for the summer comfort calculation, conditions e would hold throughout Th-D.

In 2012: Page 336 selects the factor by Type_calcul: c for Cep, e for Tic. That is the other option. The 2020 text replaced these formulas by Eqs. 290 to 293 and kept the parameter in its table.

Status: No official answer known for 2020. The previous official text prints the other option, in formulas that 2020 replaced.

### Does the growing season include its first hour, 2161?

[Opaque walls of a group](components/opaque-walls.yaml), `ends-of-the-growing-season` · §5.17.3.3, p. 291, against Table 48, p. 289

- `as-the-text` **(chosen)**: No. The condition above Eq. 293 is strict at both ends, so the season runs from 2162 to 6552.
- `as-the-table`: Yes. Table 48 calls 2161 the hour from which the roof counts as covered, and 6553 the hour from which it no longer does. With hours counted from 1, this is every hour from 1 April to 30 September, which also fits the words of p. 291 on the day j.

In 2012: Page 336 prints the strict condition twice, and Table 50, p. 334, the same words as Table 48.

Status: No official answer known for 2020. The previous official text has the same contradiction. The choice changes one hour in the year.

### Do the factors for plants apply to every planted wall or to roofs only?

[Opaque walls of a group](components/opaque-walls.yaml), `planted-walls-or-roofs` · §5.17.3.3, p. 291, against Table 48, p. 289

- `every-wall` **(chosen)**: The sentence above Eq. 293 speaks of any planted wall.
- `roofs-only`: Table 48 describes both factors, and both ends of the season, for planted roofs. A wall counts as a roof here if its slope is below 60°, as in Eq. 287.

In 2012: Page 336 speaks of planted walls, and Table 50, p. 334, of planted roofs, as in 2020.

Status: No official answer known for 2020. The previous official text has the same contradiction.

### Is Q_er positive when the wall loses heat to the sky?

[Opaque walls of a group](components/opaque-walls.yaml), `sign-of-the-sky-exchange` · Table 48, p. 289, against Eq. 17, p. 41

- `as-eq-17` **(chosen)**: Eq. 17 multiplies by the sky temperature minus the outdoor temperature. A colder sky gives a negative value, and Eq. 297 a negative heat.
- `as-the-table`: Table 48 describes a flux from the outdoor environment towards the sky. That would be positive under a cold sky, and Eq. 297 would need a minus sign.

In 2012: Eq. 11, p. 49, and Eq. 456, p. 338, print the same formulas, and Table 50, p. 334, the same description.

Status: No official answer known for 2020. The previous official text prints the same formulas and the same description.

### Do the areas cover every opaque wall of the group or only those that lose heat?

[Opaque walls of a group](components/opaque-walls.yaml), `walls-that-count-in-the-areas` · Eqs. 286 and 287, pp. 286–287, against Table 47, p. 285

- `every-wall-given` **(chosen)**: Every wall given for the group, as the equations print.
- `only-those-that-lose-heat`: Table 47 describes the areas as those of walls that lose heat. The sheets do not define the term, so this option cannot be calculated here.

In 2012: Eqs. 449 and 450, pp. 331–332, and Table 49, p. 330, print the same.

Status: No official answer known. The choice does not change any heat flow or conductance.

### Does the production of the panels on the building include those on the plot?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `panels-on-the-plot-twice` · The sentence above Eq. 2524, p. 1392, against Eq. 2524, p. 1393

- `as-printed` **(chosen)**: No. The equation adds the panels that belong to the building.
- `with-the-plot`: Yes. The sentence speaks of the panels of the project and of the building.

In 2012: Eq. 116, p. 113, adds the panels of the building for each hour, and the sentence above it speaks of the building only. No panels on a plot were found.

Status: Settled by Eqs. 2523 and 2525.

### Does the electricity imported for all uses contain that for plug loads?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `plug-loads-in-the-import` · Eqs. 2537 and 2538, pp. 1394 and 1395, which add the same uses as Eqs. 2514 and 2518, pp. 1391 and 1392

- `with` **(chosen)**: Yes. Plug loads are one of the uses here.
- `without`: No. Take the W_elec_IMP of the plug loads off the result.

In 2012: Nothing comparable was found.

Status: No official answer known.

### Does the shared network leave at the highest or at the lowest temperature that the groups need?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `highest-or-lowest-departure` · Eq. 905, p. 597, against Eq. 907, p. 598, both for heating, with §8.9.1, p. 588

- `highest` **(chosen)**: At the highest.
- `lowest`: At the lowest, by Eq. 905.

In 2012: Only the version with MAX (Eq. 967, p. 580), and the same introduction (p. 572).

Status: The text itself settles it.

### Does the air of a group count by its whole useful area, or by the part that these heaters heat?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `weights-of-the-air` · Eq. 898, p. 595, against the sentence above it, with Eqs. 890 and 891, p. 593

- `area-served` **(chosen)**: By the part, the useful area times the share of the heating.
- `useful-area`: By the whole area. Then pass one network for each group, so that no group counts twice.

In 2012: The same equations (Eqs. 953 and 954, p. 577, and Eq. 961, p. 579), without the words on the useful areas.

Status: No official answer known.

### Is the highest temperature of the network that of the departure, or the average of departure and return?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `mean-or-departure` · Eq. 900, p. 597, against the words above it

- `mean` **(chosen)**: The average, the design departure less half the drop.
- `departure`: The design departure.

In 2012: Eq. 962 (p. 580) prints the departure, under the same words.

Status: No official answer known.

### Do both design temperatures count, or only the one that the control of the network keeps to?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `design-temperature-that-is-not-kept` · Eq. 900, p. 597, against the words above it

- `both` **(chosen)**: Both, and the higher result counts.
- `the-one-that-is-kept`: Only one, the return with a constant return and otherwise the departure. For the other, pass the value that follows from it and the design drop.

In 2012: The same words and the same MAX of two (Eq. 962, p. 580). For air handling units Eq. 1010 (p. 599) takes only one, by the control.

Status: No official answer known.

### At which temperature does the generation work for these pipes?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `temperature-of-the-generation` · Table of results, p. 1539, against Eq. 1009, p. 671

- `average-of-the-pipes` **(chosen)**: At theta_moy, the average of departure and return, in each hour.
- `entered-value`: At the constant value for hot water that the user enters for the generation, as Eq. 1009 has it.

Status: No official answer known.

### Do the pipes to the modules lose heat in an hour in which water flows only through the valve at the top of the riser?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `short-pipes-without-a-flow` · Eqs. 2884, 2885, 2887 and 2888, pp. 1540 and 1541, against p. 1526

- `as-printed` **(chosen)**: Yes. The average flow is above 0, and the equations ask nothing else.
- `False`: No. They lose heat only if water flows to the modules. This component does not get that flow, so it cannot calculate it. Pass 0 for q_moyen in such an hour, and Mod_circ as it was.

Status: No official answer known.

### Do all bridges count, or only vertical ones?

[Heat lost through the thermal bridges per square metre of floor](components/ratio-psi.yaml), `vertical-bridges-only` · Table 331, p. 1356, which calls ψl that of the vertical bridge l, against §13.1.3.6, p. 1362

- `all` **(chosen)**: All.
- `vertical`: Only vertical ones. To calculate it, leave out the others.

In 2012: Page 108 also says all.

Status: Settled by p. 1362. FAQ RE2020 017 of the ministry (last changed on 19 June 2024) confirms it.

### Does the electricity used by a boiler or another heater itself, for its fan or controls, count as heat for the group?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `auxiliaries-of-the-heaters` · The last sentence of §11.1.1, p. 1334, against Table 324, p. 1335

- `included` **(chosen)**: Yes, as far as the sheet of the heater includes it. Pass phi_vc_tot and phi_dec_vc_gnr as they come from there.
- `left-out`: No. Take it off phi_vc_tot and phi_dec_vc_gnr before passing them.

In 2012: The same sentence (p. 1121), the same descriptions (p. 1122) and the same unused quantity (p. 1124).

Status: No official answer known.

### Is the heat recovered an energy or a power?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `energy-or-power` · Table 324, p. 1336, against Table 52, p. 308

- `energy-of-the-hour` **(chosen)**: An energy in Wh, as Table 324 prints. Divide it by the length of the hour to get the power that group-gains takes.
- `average-power`: A power in W, as Table 52 prints. The numbers are the same. The time step is one hour, so an energy in Wh and an average power in W are the same number.

In 2012: The same print, Wh in the table of names (p. 1123).

Status: Units. It changes no result with a time step of one hour.

### Which areas give the share of a group in a shared hot water network?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `area-share-of-hot-water-networks` · Pages 1033, 1039 and 1076 against pp. 1335 and 1338

- `served-by-hot-water` **(chosen)**: The areas that the hot water emitters on that network serve, in this group and in all groups.
- `whole-groups`: The whole floor areas of the groups.

Status: No official answer known.

### Does the heat lost by the central tank of a CESCAI, a solar installation with a central tank and heaters per dwelling, warm the groups?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `central-tank-of-a-cescai` · The words on p. 1213 against Eqs. 2112 and 2113, p. 1213

- `with-the-generation` **(chosen)**: Yes. Add the heat of Eq. 2113 to phi_vc_tot.
- `left-out`: No. Pass only the heat of the solar pipes, as Eq. 2112 prints.

In 2012: The same words and equations (Eqs. 1710 and 1711, p. 1097).

Status: No official answer known.

### Which areas give the share of a group in a shared heating or cooling network?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `area-share-of-heating-networks` · Table 324, p. 1335, and pp. 592 and 1338 against pp. 591 and 1039

- `whole-groups` **(chosen)**: The floor area of the group, over that of all groups on the network.
- `served-area`: The area that the network serves in the group, over all that it serves, apart for heating and for cooling.

In 2012: Both kinds of ratio, with the same words (pp. 574 and 575), and the group in the table of this sheet (p. 1122).

Status: No official answer known.

### Does the heat that direct geocooling exchanges with the rooms enter here, and is a share of it taken?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `direct-geocooling` · The words on p. 986 against Eqs. 2355 to 2363, pp. 1338–1339

- `in-full` **(chosen)**: Yes, in full, as a term of its own.
- `left-out`: No, as the equations of this sheet print.

Status: The words of p. 986. This sheet does not repeat them.

### Do the values that announce the return know about holidays?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `which-indicator` · Table 91, p. 557, and the last item of p. 556, against Eq. 55, p. 63, and Table 3, p. 54

- `with-the-year` **(chosen)**: Yes. They are pch and pfr of Eq. 30 (p. 59), which also choose the setpoint of the hour.
- `week-only`: No. They are pch_s and Pfr_s of Eq. 55, which follow the table of the week alone. To calculate it, pass p_ch_s and p_fr_s of zone-schedules as p_ch and p_fr.

In 2012: Table 87, p. 541, prints the same symbols without the s.

Status: No official answer known.

### From which outdoor temperature does an optimiser need no time after a long absence?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `nil-from-15-degrees` · Table 91, p. 557, against Eq. 844, p. 560

- `after-rounding` **(chosen)**: From the temperature at which less than half an hour is left. With a base temperature of −9 °C it is every temperature above 11 °C.
- `from-15`: Only from 15 °C, so between 11 and 15 °C there would still be some time. Not calculated here. It would be less than half an hour, and the hourly formulas have no use for that.

In 2012: Table 87, p. 541, and Eq. 907, p. 544, print the same.

Status: The equation. No official answer known.

### Is there a restart above 15 °C outdoors when Table 92 gives a fixed number of hours?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `limit-for-the-fixed-hours` · Table 91, p. 557, against Table 92, p. 559, and Eq. 844, p. 560

- `only-in-the-formula` **(chosen)**: Yes. The clocks, and an optimiser after a short absence, take their fixed hours in any weather. The limit of 15 °C belongs to Eq. 844.
- `for-every-restart`: No. Above 15 °C no heating restart begins.

In 2012: Table 87, p. 541, and Table 88, p. 543, print the same.

Status: No official answer known.

### Without a clock for cooling, what is theta_iifr_relance while people are there?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `permanent-cooling` · The sentence below Eq. 847, p. 561, against the last line of Eq. 847

- `as-in-the-equation` **(chosen)**: 100 °C, as with a clock.
- `all-season`: The normal setpoint, in every hour of the season.

In 2012: Page 545 has the same sentence and the same equation (910).

Status: No official answer known. The cooling setpoint does not depend on it.

### Is there a restart for the local fans when cooling has no clock?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `fans-without-a-clock` · Eq. 848, p. 561, with Eq. 812, p. 525, against Table 93, p. 559

- `as-printed` **(chosen)**: Yes, in every hour of the cooling season in which nobody is there.
- `only-with-a-clock`: No. Without a clock only heating can give i_relance = 1.

In 2012: Eq. 911, p. 545, and Table 89, p. 543, are the same.

Status: No official answer known. Uncertain. It has no effect without local fans or an air handling unit.

### Does a permanent connection for one service decide about the other service too?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `one-test-for-two-services` · The condition above Eq. 840, p. 554, against p. 551

- `one-test`: Yes, as printed. If any generation of the group is permanently connected, only such generations count, for heating and for cooling. A group with a permanently connected boiler and a separate cooler that can be shut off is then never cooled.
- `each-service` **(chosen)**: No. For heating only a permanent connection to a generation that heats the group counts, and for cooling only one that cools it. Otherwise the group keeps its own season for that service. It comes to the same as the larger of Eq. 840 and the own season.
- `without-hot-water`: Partly. The test leaves out a generation that only heats water for the group. One that heats still decides about the cooling, and the other way round.

In 2012: The same condition and formulas (Eq. 903, p. 538), and the same introduction (p. 535).

Status: No official answer known.

### Can a group without a cooling system get a cooling season from its generation?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `uncooled-group-beside-a-cooled-one` · Eq. 840, p. 554, against p. 363. Also p. 90 against Eq. 411, p. 363

- `never` **(chosen)**: No. Its Aut_fr_eff is always 0.
- `from-the-generation`: Yes, as printed, if id_desservi_fr is 1 for it, the connection is permanent and another group is in its cooling season.

In 2012: Eqs. 902 and 903, p. 538, have the same difference. The sheet on ventilation was not looked up there.

Status: No official answer known. It follows from p. 363.

### Which date counts when heating stops or starts twice?

[Start and end of the seasons](components/season-dates.yaml), `more-than-one-start` · Eq. 92 and the sentence above it, p. 94, against Eqs. 67 and 78, pp. 85 and 88

- `the-last` **(chosen)**: The last one. Each change replaces the date before.
- `the-first`: The first one.

In 2012: Eq. 84, p. 93, is the same, and there heating could not come back in spring.

Status: The equations, followed as printed.

### Are these the dates of a group or of a building?

[Start and end of the seasons](components/season-dates.yaml), `group-or-building` · The line above Eq. 92, p. 94, and Table 8, p. 82, against Eq. 92

- `group` **(chosen)**: Of a group. Run it for each.
- `building`: Of a building. The text gives no rule that would make one date of those of several groups.

In 2012: Table 8, p. 81, and p. 93 have the same words.

Status: The equations.

### Above which temperature does an hour count as too warm for the start of cooling?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `limit-of-the-hot-gap` · Eqs. 82 to 84, pp. 91–92, against §4.6.3.2.1 with Tables 9 and 10, p. 91

- `setpoint`: Above the cooling setpoint, as Eqs. 82 to 84 print it.
- `category-1` **(chosen)**: Above the comfort limit of category 1. Table 9 gives that gap for Cat_amb = 1, and Table 10 gives Cat_amb = 1 for every use.

In 2012: Eqs. 70 to 72, p. 89, print Δθop_inc,fr, without "cons". Table 10, p. 89, has category 3 for homes and 1 for other uses.

Status: No official answer known. The previous official text supports the choice.

### Are the needs those before or after the season has switched the equipment off?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `needs-before-or-after-the-season` · Table 8, p. 81, against Eqs. 809 and 810, p. 524, and p. 80

- `before` **(chosen)**: Before, as Table 8 says of the needs at the emitters. For those at the generators Table 8 does not say it. Take them as the generators see them, so after the season, which means 0 while the heating is off.
- `after`: After. The need is then 0 on a day without the season. To calculate it, pass Q_sys_ch and Q_sys_fr of heating-and-cooling-need.

In 2012: Table 8, p. 80, has the same words.

Status: The text of Table 8 for the emitters. Nothing is said for the generators.

### Are the needs of the emitters in Wh or kWh?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `unit-of-the-needs` · Table 8, p. 81, against p. 510, Eq. 810, p. 524, and the threshold in Table 8, p. 82

- `watt-hours` **(chosen)**: In Wh, as p. 510 lists them and as the threshold of 2 Wh/m² needs them.
- `kilowatt-hours`: In kWh. Multiply by 1000 before passing them here. Compared with 2 Wh/m² without that, they would be a thousand times too small.

In 2012: Table 8, p. 80, has the same two units.

Status: The sheet that produces the number.

### Is the need at the generators that of the group or that of the whole project?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `whose-generators` · Table 8, p. 81, against §4.6.3.1.3, p. 87

- `of-the-group` **(chosen)**: The part that belongs to the group.
- `of-the-project`: The sum over all generators of the project. To calculate it, pass that sum. Divided by the floor of one group it is too large as soon as there are several.

In 2012: Table 8, p. 80, has the same words.

Status: The text on pp. 87 and 1389.

### Does a day run from nine to nine or from midnight to midnight?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `calendar-days` · Table 8, p. 81, and the introduction, p. 80, against Eqs. 68 to 86 and pp. 86, 88, 91 and 92

- `from-nine` **(chosen)**: From nine to nine, legal time. The test for day j is made at 9 h of that day.
- `from-midnight`: From midnight to midnight, days j − 28 to j − 1, with the test at the start of day j. To calculate it, pass those hours.

In 2012: Pages 79, 80 and 84 to 91 use whole days and a test at the first step of the day.

Status: The equations.

### A group decides on its season at 9 h legal time. When does the equipment follow?

[Days on which the heaters or coolers may run](components/season-of-a-generation.yaml), `hour-of-the-change` · §8.4.3, p. 554, and Eq. 839, against pp. 86 and 88

- `first-hour-of-the-day` **(chosen)**: At the first hour of the next day, as p. 554 says. Take the decision that holds then. The equipment starts and stops 16 hours after the clock shows 9 in winter time, and 17 in summer time.
- `with-the-decision`: At once. Run this right after season-of-the-day, at 9 h, with the decision of day j. The result holds until 9 h the next day.
- `from-midnight-with-the-decision-of-the-day`: At the first hour of day j, with the decision of day j, as the index of Eq. 839 reads. That decision needs the hours up to 9 h, so it is not known yet and this cannot be calculated, except on days with a fixed season such as the first eight weeks.

In 2012: The same sentence and formula (p. 538). The sums behind the season of a group were made at the first hour of the day too (p. 84), so the question did not arise.

Status: No official answer known. Uncertain.

### Must a generation run for a group that only another generation keeps in season?

[Days on which the heaters or coolers may run](components/season-of-a-generation.yaml), `chain-of-generations` · Eq. 839, p. 554, with two sentences of p. 551

- `own-seasons-only` **(chosen)**: No. Only the own seasons of its groups count, as printed. Equations 839 to 841 are calculated once.
- `repeated`: Yes. Calculate again with Aut_ch_eff and Aut_fr_eff of the groups in the place of Aut_ch_pro and Aut_fr_pro, until nothing changes.

In 2012: The same sentences (p. 535) and formulas (p. 538).

Status: No official answer known.

### Which seasons of the groups count, their own or those in which they are really heated and cooled?

[Days on which a network of pipes or an air handling unit runs](components/season-of-a-network.yaml), `own-or-running-seasons` · Eqs. 842 and 843, p. 555, against p. 551

- `running` **(chosen)**: Those in which they are really heated and cooled, Aut_ch_eff and Aut_fr_eff, as printed.
- `own`: Their own. Pass Aut_ch_pro and Aut_fr_pro instead.

In 2012: The same formulas (Eqs. 905 and 906, p. 539) and the same words (p. 535).

Status: The equations.

### Does an air handling unit have a cooling season if none of its groups has a cooling system?

[Days on which a network of pipes or an air handling unit runs](components/season-of-a-network.yaml), `unit-without-a-cooled-group` · Eq. 411, p. 363, against p. 90

- `never` **(chosen)**: No. Both Eq. 843 and Eq. 411 give 0 all year.
- `equivalent-season`: Yes, for passive cooling only. Run season-of-the-day once more for its groups with i_clim = 1, and give the largest Aut_fr_pro of these runs to the ventilation in the place of Aut_fr.

In 2012: Page 88 makes the same exception for a group without cooling. The sheet on ventilation was not looked up.

Status: No official answer known. Uncertain.

### Does a group with cooling have a cooling season in Th-D?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `cooling-season-in-summer-comfort` · §13.5.3.1, p. 1399, with p. 90, against Eqs. 88 and 90, p. 93, and p. 90

- `never` **(chosen)**: No. In Th-D every group counts as one without cooling, and such a group has no cooling season. The conditions for Th-D in Eqs. 88 and 90 then have no effect.
- `as-in-the-project`: Yes. The season of the group follows Eqs. 87 to 90, with the conditions for Th-D. Only the equipment stays off.
- `every-group`: Yes, every group, also one without cooling. The season follows Eqs. 87 to 90 for all, so that two groups which differ only in their equipment are treated alike.

In 2012: Its comfort calculation, Th-E, sets the cooling season of every group, cooled or not, to 1 all year and the permissions of the equipment to 0, to simulate summer conditions (Eqs. 82 and 83, p. 92). That speaks against the choice, and most for every-group.

Status: No official answer known. Uncertain.

### From which hour does a decision hold, and what does that mean for the first day of the adaptive comfort period?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `when-the-decision-holds` · The introduction, p. 80, and p. 85, against pp. 86, 88, 91 and 92

- `from-nine` **(chosen)**: From 9 h legal time until 9 h the next day. In Th-D heating can still run in the hours before 9 h on the first day of the period.
- `from-midnight`: For all hours of day j, as the introduction and the index j suggest. The sums of day j end at 9 h, so the first nine hours would need them before they are known.
- `never-in-the-period`: From 9 h, but in Th-D heating also stops with the first hour of the period. The caller has to do that for these hours.

In 2012: Page 79 has the same introduction, and there the sums are made at the first step of the day (pp. 84 to 90).

Status: No official answer known.

### If the adaptive comfort period interrupts the heating in Th-D, does heating come back as after any other stop?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `stop-by-the-comfort-period` · Eqs. 77, 78, 80 and 81, pp. 88–89, against p. 85

- `counted` **(chosen)**: Yes. It needs a cold sum at the threshold. In spring Eq. 78 counts every return and does not ask why the heating had stopped, so a later stop is final. The same holds if the last day of the first eight weeks lies in the period.
- `only-after-a-stop-by-need`: No. Only a return after a stop for lack of need counts. That takes a memory of why the heating stopped, for which the text has no variable, so it is not calculated here.
- `suspended`: No. The season goes on under the period, and heating is back on the first day after it, as in the first eight weeks. This needs the same memory and is not calculated here.

In 2012: The method has neither the period nor a restart.

Status: The equations, followed as printed. No official answer known.

### Does a group without a cooling system have a cooling season in Th-B?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `cooling-in-bbio` · Annexe III, p. 90, against Annexe II of the same arrêté, §5.2.1, page numbered 93

- `every-group` **(chosen)**: Yes. The caller passes i_clim = 1 in Th-B, whatever the project has.
- `only-with-a-system`: No. The caller passes 0 for a group without one, as in Th-C, and its permission is 0 all year.

In 2012: Page 88 has the same sentence as p. 90. The other texts of that edition were not looked at.

Status: Annexe II, for the needs. That it also settles i_clim here is our conclusion. No official answer known.

### Is the threshold for a start always 40 °C.h?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `forty-or-less` · The introduction, p. 80, and Table 8, pp. 82–83, against Eqs. 78, 81 and 88, pp. 88, 89 and 93

- `by-occupied-hours` **(chosen)**: No. It is 40 °C.h times the share of the occupied hours of four ordinary weeks, and at least 20.
- `always-forty`: Yes, as the introduction reads.

In 2012: Eqs. 69 and 78, pp. 87 and 91, print the same factor.

Status: The equations.

### What if heating comes back in spring less than a week before day 183?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `first-week-and-day-183` · Eq. 79, p. 88, against p. 85

- `the-ban-wins` **(chosen)**: It stops on day 183.
- `the-week-first`: It runs for a week, as p. 85 says for the second stop. This option is not calculated.

In 2012: The method has no restart.

Status: The equations.

### In Th-D, does the comfort period start the cooling season in the first week of the year, or again after it has ended?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `comfort-period-outside-the-starting-time` · Page 90 against Eqs. 87 and 90, pp. 92–93

- `days-8-to-182-only` **(chosen)**: No. Only Eq. 88 has that condition. In the first week cooling is off, and from day 246 on it does not start again.
- `whenever`: Yes. Page 90 names the first day of the period without a limit. This option is not calculated.

In 2012: The method has no such period.

Status: The equations.

### Does the sum of degree-hours too warm start with one day or with a week?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `start-of-the-warm-sum` · Eq. 82, p. 91, against the sentence above Eq. 83, p. 91, and p. 90

- `one-day-and-three-weeks`: One day on day 8, as Eq. 82 prints, and one more on each of the next 21 days. That makes 22 days, not four weeks. From day 30 on Eq. 84 takes away days that were never added.
- `one-week` **(chosen)**: The seven days since 9 h on day 1. Three more weeks make 28 days on day 29.
- `one-day-until-four-weeks`: One day on day 8, and one more each day until there are 28, on day 35.

In 2012: Eq. 70, p. 89, starts with the week before day 8 and the occupied hours of an ordinary week.

Status: No official answer known. The previous official text supports the choice.

### After heating stops in spring, from which day are the degree-hours too cold added up?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `start-of-the-restart-sum` · §4.6.3.1.1, p. 86, against Eq. 78, p. 88

- `two-days-after` **(chosen)**: From day s + 2, if s is the first day without heating. The first sum covers the day from 9 h of s + 1.
- `one-day-after`: From day s + 1, when Eq. 78 makes its first test. The first sum covers the day from 9 h of s, the first without heating.

In 2012: The method has no restart.

Status: No official answer known.

### Are MG_dh_ch and MG_dh_fr sums or means?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `sum-or-mean` · Table 8, p. 83, against Eqs. 68 to 70 and 82 to 84, and pp. 85 and 90

- `sums` **(chosen)**: Sums, as the equations print. The threshold of 40 °C.h is one for a sum.
- `means`: Means, as the table and the letters MG say. No equation divides, so this option is not calculated.

In 2012: The same table (p. 82) and the same sums (pp. 84 and 89).

Status: The equations.

### Do the trees have leaves in the first hour of the season, 2161?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `ends-of-the-leafy-season` · §3.2.3.15.1, p. 50, against Table 2, p. 36

- `as-the-text` **(chosen)**: No. The condition is strict at both ends, so the season runs from 2162 to 6552.
- `as-the-table`: Yes. Table 2 calls 2161 the hour from which the trees have leaves, and 6553 the hour from which they have none.

In 2012: Pages 55 and 56 print the strict condition, and Table 2, p. 45, the same words.

Status: No official answer known for 2020. The previous official text has the same contradiction.

### Which azimuths does the calculation accept?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `range-of-the-azimuths` · Table 2, p. 35, against §3.2.3, p. 39, and §5.14.3.4.1, p. 278

- `any-way-of-counting` **(chosen)**: Accept −180 to 360 degrees for the surface and any azimuth for the sun, and bring their difference back into one turn.
- `table-only`: Refuse a surface azimuth outside 0 to 360 degrees, as Table 2 gives it, and a sun azimuth outside −π to π.

In 2012: Table 1, p. 39, prints −π and +π as the limits for the sun, and Table 2, p. 44, 0 to 360 degrees for the surface.

Status: No official answer known. The choice changes no result that both options give.

### Do fins and overhangs apply to every outer wall of a buffer space, or only to its glazing?

[Shading of a surface by masks](components/shading-by-masks.yaml), `buffer-space-walls` · §3.2.1, p. 34, against §3.2.3.11, p. 42, and §3.2.3.12, p. 44

- `every-wall` **(chosen)**: Pages 42 and 44 name the walls of a buffer space without more.
- `glazing-only`: Page 34 names only the glazed ones. Give depths of 0 for the opaque ones. The formulas are the same.

In 2012: The same difference, p. 43 against pp. 50 and 52.

Status: No official answer known.

### Do the near masks shade the whole surface, or only the part that has a blind?

[Shading of a surface by masks](components/shading-by-masks.yaml), `whole-surface-or-part` · Figures 7 and 8, pp. 42 and 44, and §3.2.3.16, pp. 50–51, against Eqs. 19 to 21 and Table 2, p. 35

- `whole-surface` **(chosen)**: One factor for the whole surface, from its full width l_p and height h_p.
- `two-parts`: One factor for the part with a blind (hp1 in Figure 8) and one for the rest (hp2). The figures draw the two parts, and p. 50 speaks of the protected part. No equation or list of inputs has hp1 or hp2, so this option cannot be calculated here.

In 2012: The same figures, pp. 50 and 52, the same words, p. 56, and the same formulas.

Status: No official answer known.

### How much diffuse light does an overhang leave?

[Shading of a surface by masks](components/shading-by-masks.yaml), `share-of-the-sky-under-an-overhang` · Eq. 21, p. 46, against Eq. 9, p. 40

- `share-of-the-angle` **(chosen)**: As printed, the share is the angle θg divided by 90°.
- `share-of-the-view`: The share of the light of an even sky that reaches the centre of the surface under an endless overhang is the sine of that angle. It is larger. At 45° it is 0.71 and not 0.50.

In 2012: Eq. 15, p. 53, is the same.

Status: No official answer known. Two editions print it.

### Can a surface have several masks of one kind?

[Shading of a surface by masks](components/shading-by-masks.yaml), `seven-masks` · Table 2, p. 36, against pp. 34, 39 and 50

- `any-list` **(chosen)**: The list of masks can name a kind more than once, and the factors of all of them multiply. This component takes one of each kind. Run it again on its own results for the others.
- `one-of-each`: Pages 34 and 39 count six types and page 50 names six. Refuse a second mask of the same kind. The formulas are the same.

In 2012: The same maximum of seven, p. 45, and the same six names, p. 56.

Status: No official answer known.

### Which azimuths does the calculation accept?

[Shading of a surface by masks](components/shading-by-masks.yaml), `range-of-the-azimuths` · Table 2, p. 35, against §3.2.3, p. 39, and §5.14.3.4.1, p. 278

- `any-way-of-counting` **(chosen)**: Accept −180 to 360 degrees for the surface and any azimuth for the sun.
- `table-only`: Refuse a surface azimuth outside 0 to 360 degrees, as Table 2 gives it, and a sun azimuth outside −π to π.

In 2012: Table 1, p. 39, prints −π and +π as the limits for the sun, and Table 2, p. 44, 0 to 360 degrees for the surface.

Status: No official answer known. The choice changes no result that both options give.

### Is the hour that ends at midnight hour 24 or hour 0?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `midnight` · Table 33, pp. 180 and 182, against p. 31

- `twenty-four` **(chosen)**: Hour 24, as this sheet counts. With an end at 24 the day lasts until midnight.
- `zero`: Hour 0, as p. 31 counts. The last hour before midnight can then never belong to the day, because no day starts before 1.

In 2012: Table 39, p. 250, also counts the hour from 1 to 24, and p. 41 has the same sentence as p. 31.

Status: No official answer known. No effect unless the day ends at 24.

### Is the table of the automatic control conventional, or does the project give it?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `own-table` · p. 185, p. 194 and the empty Figures 48 and 51, pp. 206 and 209, against §5.9.3.3.2, p. 205

- `conventional` **(chosen)**: Conventional. Figures 44 and 45 print it.
- `own`: The project gives it. The caller then replaces the values of M_Rprot1_auto. The formulas stay the same.

In 2012: Pages 265 and 276 leave the table to the user, and no conventional one follows the manual ones (pp. 267 to 274). Figures 44 and 45 are new in 2020.

Status: No official answer known.

### Is the light compared with Eclim_auto taken before or after the buffer space?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `which-light` · Figures 32, 48 and 51, pp. 194, 206 and 209, against Figures 44 and 45, p. 205, and Eqs. 186 to 191

- `after` **(chosen)**: After it, Etp**, as Figures 44 and 45 and the equations print.
- `before`: Before it, Etp*, as the three empty figures print.

In 2012: The empty figures print Etp* (pp. 265, 276 and 279), Eqs. 364 and 365 (p. 276) Etp**.

Status: No official answer known. No effect without a buffer space.

### Which operative temperature decides?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `which-temperature` · §5.9.3.2.8, p. 193, and Figures 44 and 45, p. 205, against p. 206 and Table 33, p. 181

- `end-of-the-previous-hour` **(chosen)**: The one at the end of the previous hour.
- `mean-of-the-previous-hour`: Its mean over the previous hour, as Table 33 describes the two limits. The caller gives it as theta_op_1. The formulas stay the same.
- `mean-of-this-hour`: Its mean over the present hour, as p. 206 says. It depends on how far the shutter is closed, so the two would have to be solved together. Not calculated here.

In 2012: Page 264 says the same as p. 193, and p. 275 the same as p. 206.

Status: No official answer known.

### Is a manual roller blind on the outside raised in strong wind when the zone is empty?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `wind-in-an-empty-zone` · Eq. 193, p. 212, against the sentences on pp. 209 and 211

- `as-the-equation` **(chosen)**: No. Eq. 193 has no condition on the wind. In an occupied zone Eq. 192 raises both shares.
- `always`: Yes. Both sentences say that the blinds are raised above the limit, without an exception.

In 2012: Page 282 prints Eqs. 370 and 371 with the same difference, and pp. 279 and 281 the same sentences.

Status: No official answer known. The previous official text has the same contradiction.

### With automatic control, does one wind limit raise all blinds?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `one-wind-limit-or-two` · The paragraph below Figure 51, p. 209, against Eqs. 190 and 191, and Table 33, p. 181

- `two` **(chosen)**: No. People raise theirs from Vventlim_manu_se and the control raises the others from Vventlim_auto.
- `one`: Yes. The paragraph has one conventional limit and sets both ratios to 0. The caller then gives 10 m/s as Vventlim_auto. The formulas stay the same.

In 2012: Page 279 has the same paragraph, and Table 39, p. 251, the same two limits.

Status: No official answer known.

### Does strong wind also open shutters?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `shutters-in-the-wind` · The paragraph below Figure 51, p. 209, and Table 33, p. 181, against Eqs. 186 to 189, pp. 206 to 208

- `never` **(chosen)**: No. The equations for shutters have no condition on the wind.
- `like-blinds`: Yes. The paragraph says movable protections, and Table 33 lists Vventlim_auto for shutters and blinds together.

In 2012: The paragraph on p. 279 and Table 39, p. 251, are the same, and Eqs. 364 and 365 (p. 276) have no wind either.

Status: No official answer known.

### Is the limit compared with the corrected wind speed?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `which-wind-speed` · The paragraph below Figure 51, p. 209, against Eqs. 190 to 192, Table 33, p. 180, and p. 206

- `corrected` **(chosen)**: Yes, V_ventc.
- `not-corrected`: No, with the real speed. The caller then gives the speed before the correction. The formulas stay the same.

In 2012: Page 279 has the same word, and Table 39, p. 250, and p. 275 the corrected speed.

Status: No official answer known.

### Is the blind raised when the wind is exactly at the limit?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `exactly-at-the-wind-limit` · Eqs. 190 to 192, pp. 209 and 211, against the sentences on the same pages

- `raised` **(chosen)**: Yes. The equations print ≥.
- `not-raised`: No. The sentences say above the limit.

In 2012: Pages 279 to 282 have the same sentences and the same sign.

Status: No official answer known.

### Was a day hot if its highest temperature was exactly 26.5 °C?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `exactly-at-the-temperature-limit` · Figure 32, p. 194, and the first paragraph of p. 216, against Figures 35 to 40-3, pp. 197 to 202, and Eqs. 201, 203 and 204

- `hot` **(chosen)**: Yes. The tables with the values print <= and the equations ≥.
- `not-hot`: No. The text on p. 216 says above the limit.

In 2012: Figure 27, p. 265, is the same general view, and Figures 30 to 41 include the limit. The paragraph on summer comfort is new.

Status: No official answer known.

### Is 26.5 °C compared with the highest or with the mean temperature of the day before?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `highest-or-mean` · Table 33, p. 181, against §5.9.3.2.1 and Eq. 175, p. 187, and Table 33, p. 183

- `highest` **(chosen)**: The highest.
- `mean`: The mean, as the table describes the limit. The caller then gives the mean as Topj_1_max. The formulas stay the same.

In 2012: Table 39, p. 251, describes the limit with the same words, and Eq. 353, p. 257, calculates the maximum.

Status: No official answer known.

### Without automatic control, do the protections of the empty rooms go to their night position when it gets dark while the zone is occupied?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `empty-rooms-of-an-occupied-zone` · Eq. 183, p. 192, and Eqs. 188 and 192, pp. 208, 211 and 212, against the text on p. 191

- `with-the-light` **(chosen)**: Yes, as the equations print. One value of Jour holds for both shares of the window.
- `day-position`: No. They keep their day position in every occupied hour.

In 2012: Page 262 has the same text and the same equation, and Eqs. 366 (p. 278) and 370 (p. 282) use one Jour as well.

Status: No official answer known. In a dark occupied hour, the shutters of the empty rooms of a house, moved by hand, go from 20 or 40 % to 70 %.

### Does a presence detector still matter after a hot day in the summer comfort calculation?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `detector-after-a-hot-day` · The last aim listed on p. 216, against Table 34, p. 218, and the first paragraph of p. 216

- `through-the-ordinary-values` **(chosen)**: Yes, where an ordinary value is still used: in the light limits, and at night where that value lies below the maximum. For the blinds of a restaurant on a summer night that is 20 % without a detector and 15 % with it.
- `not-at-all`: No, as the list says. Both cases would then need one row, and no page says which. Not calculated here.

In 2012: The method has no such table.

Status: No official answer known.

### After a hot day in the summer comfort calculation, do the ratios at night and in empty rooms change too?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `only-the-ratio-in-the-dark` · The first paragraph of p. 216, against Table 34, p. 218

- `all-of-the-table` **(chosen)**: Yes. Table 34 prints values for empty rooms and for the night.
- `occupied-by-day-only`: No. The paragraph says that only the values Rprot0 change.

In 2012: The method has no such table.

Status: No official answer known.

### Which temperature does the first kind of control look at?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `which-temperature` · Type_regul_BS in Table 292, p. 1165, against 9.15.3.2.1, p. 1169

- `difference-in-the-loop` **(chosen)**: The difference between the liquid that leaves the collectors and the liquid that leaves the exchanger.
- `outdoor-temperature`: The outdoor temperature. The sheet has no formula for it.

In 2012: Table 221, p. 997, and p. 1001 differ in the same way.

Status: The text itself settles it.

### Which control value does a solar water heater have that was tested as a whole?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `control-value-of-a-kit` · Eq. 1968, p. 1169, against Eq. 2273, p. 1293

- `two` **(chosen)**: 2 K, for a kit whose values come from the test of the whole.
- `one`: 1 K, as every loop that serves only homes. Pass homes.

In 2012: Table 221, p. 997, has 3 K for every loop. We have not looked for a rule for kits there.

Status: No official answer known.

### Does the pump of a kit in a home run from 2 K on, or from 1 K?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `control-value-of-a-kit` · Eq. 2273, p. 1293, against Eq. 1968, p. 1169

- `two` **(chosen)**: 2 K, the value for every kit.
- `one`: 1 K, the value of the loop for homes. Pass homes as installation to solar-loop.

Status: No official answer known.

### Is the heat capacity of the kit, CS, an input?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `storage-capacity` · Table 308, p. 1291, against the list on p. 1292 and Eq. 2264

- `not-used` **(chosen)**: No. The volume entered is that of the tank.
- `gives-the-volume`: Yes. The volume would be the capacity divided by that of a litre of water. No equation says so, and it is not calculated here.

Status: The text itself settles it.

### Is the electricity divided by the load of each service or by the time that hot water takes?

[Load of a heat pump for both services, and where its fans and pumps count](components/source-electricity-by-use.yaml), `time-or-load` · Eq. 1055 against the sentence above Eq. 1054, p. 687

- `time` **(chosen)**: By the time that hot water would take at full power, as the equation prints.
- `load`: By the loads, as the sentence says.

In 2012: The same sentence and the same formula (Eq. 1097, p. 670).

Status: No official answer known.

### Is the limit that of sheet 4.5?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `same-as-the-comfort-indicators` · The note on p. 1400, against §13.5.3.3, p. 1401, and Eq. 58, p. 76

- `this-sheet` **(chosen)**: No. This sheet adds a maximum and a night to it.
- `sheet-4-5`: Yes, strictly, as the note says: the limit of Eq. 58, without maximum or night. That equation also takes the setpoint of the hour, θiifr(h), which is not an input here. In hours with the normal setpoint it is the same number. To calculate it, take theta_op_inc_max_C1 of comfort-gaps.

In 2012: Only the sheet on the comfort indicators has a limit (Eq. 50, p. 75).

Status: The more specific text. No official answer known.

### Is the gap 0 outside the adaptive comfort period?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `outside-the-period` · Eq. 2546 against the words beside it, p. 1402

- `as-calculated` **(chosen)**: Not always. The formula is used as it is on every day.
- `forced-to-zero`: Yes, as the page says. It is set to 0 there.

In 2012: The method has neither the gap nor the period.

Status: The equation. No official answer known.

### Is the temperature that of the end of the hour or its mean over the hour?

[Degree-hours of summer discomfort](components/summer-degree-hours.yaml), `end-or-mean` · Table 339, p. 1397, against the note on p. 1400 with Table 7, p. 72

- `end` **(chosen)**: The end of the hour, as Table 339 says.
- `mean`: The mean, as in sheet 4.5, to which the note calls these calculations strictly identical.

In 2012: Table 7 (p. 71) has the same mean at zero power for the comfort indicators.

Status: The table of this sheet. No official answer known.

### Does an hour exactly at the limit count as too warm?

[Degree-hours of summer discomfort](components/summer-degree-hours.yaml), `at-the-limit` · Eqs. 2548 to 2550, p. 1403, against the descriptions in Table 339, p. 1397, and Eq. 59, p. 77

- `counts` **(chosen)**: Yes. The three equations print ≥.
- `does-not-count`: No. The table says above the limit.

In 2012: Eq. 51 (p. 76) has the strict sign. The three counts of this sheet do not exist.

Status: The equations. No official answer known.

### What is the corrected height of the sun when it is behind a window?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `sun-behind-a-window` · Eq. 6, p. 40, against Eq. 4, p. 40

- `as-printed`: Eq. 6 has no condition. The cosine is negative, so the result lies between −90 and 0 degrees. With the sun exactly in the plane of the window, the equation divides by zero.
- `as-eq-4` **(chosen)**: Use 90 degrees, as Eq. 4 does for any part of the envelope.

In 2012: Sheet 5.2 goes from the preliminaries straight to the direct irradiance (p. 47) and has no such angle there.

Status: No official answer known.

### Is ψ the azimuth of the sun or its hour angle?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `azimuth-or-hour-angle` · Table 1, p. 29, against Table 1, p. 28, Table 2, p. 35, and §3.2.3.1, p. 40

- `azimuth` **(chosen)**: ψ is the direction of the sun measured from the south, as pages 28, 35 and 40 say.
- `hour-angle`: The list of outputs of Table 1 calls ψ the hour angle, counted from noon. The azimuth would then follow from the hour angle, the latitude and the date. The text prints no formula for that, so this option cannot be calculated here.

In 2012: The same two descriptions, pp. 39 and 40, and the azimuth in Table 2, p. 44. It does not help.

Status: No official answer known.

### Which azimuths does the calculation accept?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `range-of-the-azimuths` · Table 2, p. 35, against §3.2.3, p. 39, and §5.14.3.4.1, p. 278

- `any-way-of-counting` **(chosen)**: Accept −180 to 360 degrees for the surface and any azimuth for the sun, and bring both back into −π to π.
- `table-only`: Refuse a surface azimuth outside 0 to 360 degrees, as Table 2 gives it, and a sun azimuth outside −π to π.

In 2012: Table 1, p. 39, prints −π and +π as the limits for the sun, and Table 2, p. 44, 0 to 360 degrees for the surface.

Status: No official answer known. The choice changes no result that both options give.

### How much of the ground does a surface see that faces downwards?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `ground-seen-from-below` · Eq. 10, p. 40, and Eq. 15, p. 41

- `as-printed` **(chosen)**: The absolute value of cos β makes the share the same for a slope β and for 180° − β. A surface that faces straight down receives nothing from the ground.
- `share-of-the-view`: Without the absolute value, the share is what a slope sees of a flat ground without end. It is 1 for a surface that faces straight down.

In 2012: Eqs. 4 and 9, p. 49, print the same absolute values.

Status: No official answer known. Two editions print it.

### Does a vertical surface exchange heat with the sky?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `vertical-surfaces-and-the-sky` · Eq. 17, p. 41, against Eq. 9, p. 40

- `as-printed` **(chosen)**: The factor is cos β and never below 0. A vertical surface exchanges nothing with the sky.
- `share-of-the-view`: Use the share of the sky that the slope sees, as Eq. 9 does for diffuse sunlight. A vertical surface then has half the exchange of a flat roof.

In 2012: Eq. 11, p. 49, is the same.

Status: No official answer known. Two editions print it.

### Is Q_er positive when the surface loses heat to the sky?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `sign-of-the-sky-exchange` · Table 2, p. 36, against Eq. 17, p. 41

- `as-eq-17` **(chosen)**: The sky temperature minus the air temperature. A colder sky gives a negative value.
- `as-the-table`: Table 2 describes a flux from outdoors towards the sky. That would be positive under a cold sky.

In 2012: The same description, p. 45, and the same equation (Eq. 11, p. 49).

Status: No official answer known.

### Is the sky temperature in kelvins or in degrees Celsius?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `unit-of-the-sky-temperature` · Table 1, p. 29, against Table 1, p. 28, and Table 2, pp. 35–36

- `celsius` **(chosen)**: Degrees Celsius, as pages 28, 35 and 36 say.
- `kelvin`: The list of outputs of Table 1 gives K. Subtracting an air temperature in degrees Celsius from it would then be wrong by 273.15. A caller with a sky temperature in kelvins must convert it first.

In 2012: K on p. 40, and degrees Celsius on pp. 39, 44 and 45, as in 2020.

Status: No official answer known. The equation leaves no other choice.

### Who adds the energy that the tank could not give in the previous hour, the generation or the tank?

[Hot water drawn from an electric tank](components/tank-draw.yaml), `energy-left-over` · Table 284, p. 1101, and p. 1106, against Eqs. 1793, p. 1105, and 1952, p. 1159

- `the-generation` **(chosen)**: The generation. It is in Q_req_ECS already.
- `the-tank`: The tank adds it in its first pass. Q_req_ECS must then be the demand of this hour alone, Q_req_tot_sr of generation-control. The rest can then exceed that demand, which tank-totals refuses.
- `nobody`: It is lost, if the equations are taken literally and the generation does not add it. Pass Q_req_tot_sr as Q_req_ECS.

In 2012: The tank adds it. Eq. 1480 (p. 981) prints the sum, and p. 1009 says for this same tank that the rest is handled in the draw and not by the heaters, whose rest is 0 (Eq. 1517). The 2020 text changed both: Eq. 1793 has no sum, and Eq. 1953 returns the rest.

Status: No official answer known for 2020. The previous official text gives it to the tank. The energy is the same.

### Which temperature must the water of the tank have, 53 or 48 °C?

[Hot water drawn from an electric tank](components/tank-draw.yaml), `temperature-to-deliver` · Eq. 1762, p. 1085, with Table 278, p. 1069, against Table 271, p. 1044

- `fifty-three` **(chosen)**: 53 °C, the value of the sheet on the pipes.
- `forty-eight`: 48 °C, the value of the sheet on the taps. Pass 48.

In 2012: Neither table gives a value (pp. 934 and 950).

Status: No official answer known.

### Does the draw go on after a pass with lukewarm water?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `leaving-the-loop` · The words under Eqs. 2001 and 2005, p. 1185, against pp. 1184 and 1185

- `stops` **(chosen)**: No. The heater supplies all that is still missing, also if the pass took only one zone of a larger draw.
- `goes-on`: Yes, until nothing is missing or four passes are done.
- `until-the-water-has-passed`: It goes on only if the zone was too small, and then only for the rest of the water. Not calculated here. It would need the water that still has to pass as one more result, and the text counts only the energy that is left.

In 2012: Eqs. 1598 and 1602 (pp. 1062 and 1063) are the same, but the words are missing. There the loop went on. The 2020 text added them.

Status: No official answer known. Two sheets print the words.

### What happens if the top zone is exactly as warm as the water to deliver, or as the cold water?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `exactly-at-a-limit` · Eqs. 2000 to 2006, pp. 1184–1185, against Eqs. 1801 to 1807, pp. 1106–1107

- `each-sheet` **(chosen)**: With sheet 9.10, water at the temperature to deliver is warm and the loop goes on, and water as cold as the mains is not drawn. With sheet 9.16, both count as lukewarm.
- `sheet-9-10-for-both`: As sheet 9.10, also for shared collectors.

In 2012: Eqs. 1597 to 1603, pp. 1062–1063, have the signs of sheet 9.16.

Status: No official answer known.

### If the heater behind the tank could not supply everything in the hour before, does the tank have to supply it now?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `rest-of-the-heater` · Eq. 1952, p. 1159, and p. 1106, with p. 1162. Eq. 1985, p. 1180, Eq. 2011, p. 1187, and p. 1196, against p. 1195

- `heater-only`: No. Q_req_ECS is the demand of this hour alone. The caller adds what the heater left over to what the tank leaves it now.
- `tank-first`: Yes. Q_req_ECS is the demand with what was left over, as Q_req of generation-control gives it.
- `by-installation` **(chosen)**: The first for shared-loop, the second for one-tank.

In 2012: The sheet for one tank with a separate heater says that carrying the energy over into the tank makes no sense, and sets what the tank leaves to 0 (Eq. 1607, p. 1065). It then gives the heater the rest, on the principles of the control of the generation. So it excludes carrying over what the tank leaves. It has no formula for what the heater still lacks, and does not decide between the options. The 2020 sheet for one tank does not repeat Eq. 1607.

Status: No official answer known.

### Which temperature must the water have, 53 or 48 °C?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `temperature-to-deliver` · Eqs. 1762, p. 1085, and 1976, p. 1178, with Table 278, p. 1069, against Table 271, p. 1044

- `fifty-three` **(chosen)**: 53 °C, the value of the sheet on the pipes.
- `forty-eight`: 48 °C, the value of the sheet on the taps. Pass 48.

Status: No official answer known.

### Do the losses of an hour follow the temperatures at its start or at its end?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `temperature-of-the-losses` · Table 281, p. 1089, against Eq. 1770 and §9.9.3.2, p. 1092

- `start-of-the-hour` **(chosen)**: At its start, that is at the end of the previous hour, as Eq. 1770 prints.
- `end-of-the-hour`: At its end, as Table 281 describes the output. To get that value for the room, run this component again after the run heating of tank-zones, and pass its results as the four temperatures. The losses that cool the tank stay as they are, because the new temperatures depend on them.

In 2012: The same description (p. 969), the same list and the same equation (Eq. 1465, p. 971).

Status: No official answer known.

### Are the volumes of the tank and of its smallest zone in cubic metres or in litres?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `unit-of-the-smallest-zone` · Table 281, p. 1089, and Table 290, p. 1153, against Table 281, p. 1087

- `litres` **(chosen)**: In litres, all of them.
- `cubic-metres`: In m³, as p. 1089 prints for the smallest zone and p. 1153 for it and for the whole tank. They must then be converted first, with the same result.

In 2012: The table of the tank gives litres for the tank and its zones, and does not list the smallest zone (pp. 968 and 969).

Status: Units. No official answer known.

### Which temperature counts for an exchanger that is not as high as the zone in which it stands?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `exchanger-lower-than-one-zone` · The condition of Eq. 1781, p. 1096, against the words in brackets beside it

- `one-zone` **(chosen)**: That of its zone. The words in brackets give the condition, hrel_ech ≤ hrel(z_ech).
- `as-printed`: The formula prints hrel_ech = 0. Any other exchanger goes to Eq. 1782, whose loop starts at the second zone. hrel_rest is then negative for a low exchanger. If the exchanger starts in zone 4, the page gives no value, and the result here is that of zone 4.

In 2012: The same formulas and the same words in brackets (Eqs. 1470 to 1473, pp. 974–975). So 2012 does not decide it.

Status: No official answer known. The chosen option departs from the printed condition.

### In a tank with two heaters, does the exchanger of the backup meet the water before or after the base has warmed it?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `backup-before-or-after-the-base` · The sentence above Eq. 1785, p. 1097, with the order of steps 3 and 4, pp. 1160–1161

- `after-the-draws` **(chosen)**: Before. The second temperature in the mean is the one after the draws, for both exchangers.
- `after-the-base`: After. The second temperature is the latest one, after the heat of the base and the losses. In the run backup, pass the results of the run base of tank-zones as theta_b1_drawn to theta_b4_drawn.

In 2012: The same sentence and formula (Eq. 1474, p. 975).

Status: No official answer known.

### Does the main heater meet the temperature of one zone, or the mean along its exchanger?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `zone-or-mean-for-the-base` · Step 3, p. 1161, against pp. 1095–1096 and p. 1149

- `mean` **(chosen)**: The mean along the exchanger, as calculated here.
- `one-zone`: The temperature of zone z_base. Pass 0 as hrel_ech.

Status: No official answer known.

### Does the thermostat look at the water before or after the draws of the hour?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `before-or-after-the-draw` · The introduction of §9.10.3.2, p. 1109, against §9.10.3.2.2, p. 1109, and Eqs. 1813 and 1814, p. 1110

- `before` **(chosen)**: Before, at the start of the hour.
- `after`: After the last draw. The temperature one hour earlier, in the third condition, stays the same.

In 2012: Page 983 says “at the start of the time step” too, and Eqs. 1489 and 1490 print h−1.

Status: No official answer known.

### Is hleg here the legal time at the start or at the end of the hour?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `start-or-end-of-the-hour` · Eqs. 1811 and 1812, p. 1109, with pp. 1111 and 1112, against the calendar, p. 31

- `start` **(chosen)**: At the start. The night programme works from 0 to 5 h and the day programme from 11 to 17 h.
- `end`: At the end. Pass Hleg of legal-time, or 24 for the hour that ends at midnight, with the same result. The night programme then works from 23 to 4 h, and the day programme from 10 to 16 h.

In 2012: The night is written as 23 h < hleg < 5 h (Eq. 1488, p. 983). There is no day programme.

Status: No official answer known.

### How can Eqs. 1814 and 1815 use a loss in W as an energy?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `losses-in-watts` · Eqs. 1814 and 1815, p. 1110, with Table 284, p. 1101

- `over-one-hour` **(chosen)**: The loss lasts for the whole hour.
- `as-printed`: Use the number as it is. The result is the same, but the units do not agree, so this is not calculated here. A time step lasts one hour, so a loss in W and its heat in Wh have the same number.

Status: Units. It changes no result with a time step of one hour.

### Does the backup have to make up for the losses of the hour, which the tank has already lost?

[Thermostat of a backup heater inside a hot water tank](components/tank-thermostat-of-a-backup.yaml), `losses-already-taken` · Eq. 1815, p. 1110, and p. 1109, against the note on p. 1097 and p. 1188

- `left-out` **(chosen)**: No. The heat brings the water exactly to 55 °C.
- `as-printed`: Yes, as Eq. 1815 prints for the base. The water then ends a little above 55 °C.

In 2012: The backup had a sheet of its own. Eq. 1494 (p. 987) is the same formula without the losses, and the sentence under it says that they are left out so that they do not count twice. The 2020 text describes base and backup together, and that sentence is gone.

Status: No official answer known for 2020. The previous official text prints the formula without the losses.

### Does the thermostat of the backup look at the water before or after the base has warmed it?

[Thermostat of a backup heater inside a hot water tank](components/tank-thermostat-of-a-backup.yaml), `sensor-before-or-after-the-base` · §9.10.3.2.2, p. 1109, and Eq. 1813, p. 1110, against the introduction of §9.10.3.2, p. 1109, and step 4, p. 1161

- `start-of-the-hour` **(chosen)**: Before, at the start of the hour, and compares with one hour earlier.
- `after-the-base`: After the draws, the heat of the base and the losses, and compares with the start of the hour.
- `too-cool-after-the-base`: The limit below which the water is too cool applies to the temperature after the base. The rest of the condition looks at the start of the hour.
- `only-if-still-cool`: At the start of the hour, and the water at the sensor must also be below 55 °C after the base.

In 2012: Eq. 1493 (p. 987) prints i − 1 in the second condition and h − 1 and h − 2 in the third, after the same words “at the start of the time step”. The third option follows that print.

Status: No official answer known.

### Is the power at rest of a heat pump added to its electricity?

[What an electric hot water tank gave, used and lost](components/tank-totals.yaml), `power-at-rest-of-a-heat-pump` · Eq. 1960, p. 1163, with Eqs. 1336 and 1337, p. 820, and Table 110, p. 661

- `not-added` **(chosen)**: No. Q_cons contains it.
- `added`: Yes, as printed for every kind of heater.

In 2012: Eq. 1516, p. 1008, adds the two in the same way.

Status: No official answer known.

### Does the message come after 168 hours or after 169?

[What an electric hot water tank gave, used and lost](components/tank-totals.yaml), `from-or-after-a-week` · The words of §9.14.3.2.4 against the last line of p. 1162

- `after` **(chosen)**: In the 169th hour, as the condition prints.
- `from`: In the 168th, as the message itself and the sentence above it say.

Status: No official answer known.

### How can Eq. 1786 subtract a loss in W from a heat in Wh?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `losses-in-watts` · Eq. 1786, p. 1097, with Table 281, pp. 1087 and 1089

- `over-one-hour` **(chosen)**: The loss lasts for the whole hour. Multiply it by the length of the time step.
- `as-printed`: Subtract the two numbers as they are. The result is the same. A time step lasts one hour, so a loss in W and its heat in Wh have the same number.

In 2012: The same equation (Eq. 1475, p. 976). There the table gave both in W (pp. 968 and 969), so the hour was missing in both.

Status: Units. It changes no result with a time step of one hour.

### Is the volume drawn in litres or in cubic metres?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `unit-of-the-volume-drawn` · Table 281, p. 1087, against the same table, p. 1090

- `litres` **(chosen)**: In litres, as p. 1087 says.
- `cubic-metres`: In m³, as p. 1090 says for a draw. It must then be converted before Eqs. 1773 and 1776, with the same result.

In 2012: The table gave only m³ for the volume drawn, and litres for the zones (p. 968).

Status: Units. No official answer known.

### If waste water warms the cold water before it enters the tank, which sheet uses the warmer temperature?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `preheated-water` · Eq. 1774, p. 1094, against Eq. 1791, p. 1105

- `each-as-printed` **(chosen)**: This component takes the preheated temperature (Eq. 1774). The volume drawn still follows from the cold water (Eq. 1791), so pass that to tank-draw.
- `preheated-in-both`: Both take the preheated temperature. The volume drawn is then larger.

In 2012: The sheet of the tank has no preheating, only one temperature of the water that enters (p. 972).

Status: No official answer known.

### Can the heaters work at a lower temperature during a restart than the pipes ask for?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `restart-colder-than-the-pipes` · Eq. 1010, p. 672, with §8.17.3.5.10.1, p. 671, and Eq. 900, p. 597

- `as-printed` **(chosen)**: Yes. During a restart the temperature is always that of the design.
- `not-below-the-pipes`: No. The higher of the two counts.

In 2012: It could not happen with a constant departure. The highest temperature was the design departure (Eq. 962, p. 580), and Eq. 1057 (p. 651) is the same.

Status: No official answer known.

### With air, does each network count by its demand, or do all groups count, whatever they ask for?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `demand-or-average-of-the-groups` · Eq. 1012, p. 672, against §8.17.3.5.10, p. 671

- `by-demand` **(chosen)**: By demand. Without any demand, by floor area.
- `by-area`: Always by floor area.

In 2012: The same words (p. 650) and the same equation (Eq. 1059, p. 651).

Status: No official answer known.

### Can the departure temperature of cold water follow the outdoor temperature, as it can for heating?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `third-control` · Table 95, p. 571, against §8.7.1, p. 569, and §§8.7.3.3.3.5 and 8.7.3.3.3.6, p. 579

- `heating-only` **(chosen)**: No. The value 3 does not exist for cooling.
- `as-constant-departure`: The value 3 is allowed and works as a constant departure. To calculate it, pass constant-departure.

In 2012: The same introduction (p. 553), table (p. 555) and two cases (p. 563).

Status: The text settles it on p. 569.

### May cooling pipes with water be connected to a shared network of type 2, which stands for individual networks only?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `type-of-the-shared-network` · Eq. 851 with the sentence above it, p. 573, against Tables 99 and 100, pp. 590 and 595

- `water-with-water` **(chosen)**: Yes. Every shared network with water is accepted, type 1 or 2. Only a fictitious one is refused.
- `same-number`: No. The numbers must be equal, so only type 1 is accepted.

In 2012: The same condition (Eq. 914, p. 557). The shared network then had only the types 0 and 1 (p. 574), so the condition worked. The type 2 came later.

Status: No official answer known for 2020.

### May heating pipes with water be connected to a shared network of type 2, which stands for individual networks only?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `type-of-the-shared-network` · Eq. 851 with the sentence above it, p. 573, against Tables 99 and 100, pp. 590 and 595

- `water-with-water` **(chosen)**: Yes. Every shared network with water is accepted, type 1 or 2. Only a fictitious one is refused.
- `same-number`: No. The numbers must be equal, so only type 1 is accepted.

In 2012: The same condition (Eq. 914, p. 557). The shared network then had only the types 0 and 1 (p. 574), so the condition worked. The type 2 came later.

Status: No official answer known for 2020.

### Which air temperature is θi in the case of mild weather, the average of the hour or another one?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `temperature-of-the-room` · Eq. 861, p. 577, first case against third case, with Table 95, p. 570

- `average` **(chosen)**: The average of the hour, θi,moy, as in the rest of the equation.
- `end-of-the-hour`: The temperature at the end of the hour, theta_i_end of group-heat-balance. Use it for theta_i.

In 2012: The same two symbols (Eq. 924, p. 561) and the same single entry in the table (p. 554).

Status: No official answer known.

### Does the limit "not colder than the room plus the drop" also hold below the design temperature of the site?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `coldest-hours` · Eq. 861, p. 577, second case against the first and third, with Figure 97, p. 576

- `as-printed` **(chosen)**: No. The departure temperature is then the design one, whatever the room and the drop.
- `limit-everywhere`: Yes, as in the other two cases.

In 2012: The same three cases (Eq. 924, p. 561) and the same figure (p. 560).

Status: No official answer known.

### Does the control by the weather keep the departure at least as warm as the room plus the drop?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `room-and-drop` · Eq. 861, p. 577, against Figure 97, p. 576

- `as-the-equation` **(chosen)**: Yes, in mild weather and on the line. The water then never comes back colder than the room.
- `as-the-figure`: No. The departure temperature follows the outdoor temperature only.

In 2012: The same figure (p. 560) and the same equation (Eq. 924, p. 561).

Status: No official answer known.

### Are the lowest departure temperature and the outdoor limit fixed, or does the user enter them?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `conventional-values` · Table 95, p. 571, against §8.7.3.3.2.1, p. 574

- `fixed` **(chosen)**: They are always 20 °C and 15 °C. The component does not fill them in. The caller passes these values.
- `entered`: The user can enter them. Pass those values, or 20 and 15 if nothing is known.

In 2012: The same table (p. 555).

Status: No official answer known.

### Is the solar factor of a bridge in metres or per metre?

[Thermal bridges of a group](components/thermal-bridges.yaml), `unit-of-the-solar-factor` · Table 50, pp. 299–300, against Eq. 300, p. 301

- `per-metre`: Table 50 gives m⁻¹ for the three solar factors. Eq. 300 would then give W/m² and not W, so this option cannot be calculated here.
- `metre` **(chosen)**: The factor is in metres, a width that receives the sun. The number is used as it is.

In 2012: Table 52, pp. 344–345, prints the same m⁻¹, and Eq. 459, p. 346, the same product. It does not help.

Status: Confirmed by the ministry's Th-Bat rules of 29 April 2026, p. 286 (SHA-256 d026d48c8579f2c6dd278255c5a01939ef9239984e6f85ee3ce52ef7a71af915).

### Does f_ce = 1 mean conditions c or conditions e?

[Thermal bridges of a group](components/thermal-bridges.yaml), `direction-of-the-interpolation` · Eq. 303, p. 301, against Table 50, p. 300

- `as-the-equation` **(chosen)**: Eq. 303 multiplies the factor of conditions c by f_ce, so 1 means conditions c.
- `as-the-table`: Table 50 describes 0 as conditions c and 1 as conditions e.

In 2012: Eq. 460, p. 346, has no f_ce. It gives the factor of conditions c to Cep, as Eq. 303 does in Th-C.

Status: No official answer known for 2020. The previous official text agrees with the chosen option for Cep.

### In Th-D, does the factor of conditions e apply all the time or only in the adaptive comfort period?

[Thermal bridges of a group](components/thermal-bridges.yaml), `what-selects-the-solar-factor` · Eq. 302, p. 301, against Table 50, p. 299

- `adaptive-period` **(chosen)**: Only on days in the adaptive comfort period, as Eq. 302 prints.
- `kind-of-calculation`: Table 50 has a parameter Type_calcul (0 for Cep, 1 for Tic) and calls the two factors those for Cep and for Tic. Taking Tic for the summer comfort calculation, conditions e would hold throughout Th-D.

In 2012: Eq. 460, p. 346, selects the factor by Type_calcul: c for Cep, e for Tic. That is the other option. The 2020 text replaced this equation by Eqs. 301 to 303 and kept the parameter in its table.

Status: No official answer known for 2020. The previous official text prints the other option, in an equation that 2020 replaced.

### What does Eq. 305 define?

[Thermal bridges of a group](components/thermal-bridges.yaml), `name-of-the-second-conductance` · Eqs. 304 and 305, p. 301, against Table 50, p. 299

- `as-printed`: Both equations define HTh,l, and Eq. 305 is the value to use when there is no buffer space. HTh_set,l has no formula then, and HTh,l keeps its value because b_therm is 1.
- `replaces-eq-304`: Taken one after the other, Eq. 305 replaces Eq. 304 for every bridge. b_therm then has no effect.
- `another-quantity` **(chosen)**: Eq. 305 defines HTh_set,l, the conductance the bridge would have without a buffer space. Eq. 304 always gives HTh,l.

In 2012: Eq. 462, p. 346, prints the same HTh,l under the same sentence. The sheet on walls prints HTH_set,k there (Eq. 455, p. 338).

Status: No official answer known. Only replaces-eq-304 changes HTh,l and its total, for a bridge behind a buffer space.

### Is Q_er positive when the bridge loses heat to the sky?

[Thermal bridges of a group](components/thermal-bridges.yaml), `sign-of-the-sky-exchange` · Table 50, p. 299, against Eq. 17, p. 41

- `as-eq-17` **(chosen)**: Eq. 17 multiplies by the sky temperature minus the outdoor temperature. A colder sky gives a negative value, and Eq. 306 a negative heat.
- `as-the-table`: Table 50 describes a flux from the outdoor environment towards the sky. That would be positive under a cold sky, and Eq. 306 would need a minus sign.

In 2012: The same prints: the description in Table 52, p. 344, the difference of temperatures in Eq. 11, p. 49, and the sum with plus signs in Eq. 481, p. 359.

Status: No official answer known.

### Does the total length cover every bridge or only the vertical ones?

[Thermal bridges of a group](components/thermal-bridges.yaml), `which-bridges-count-in-the-length` · Eq. 310, p. 305, and Table 51, p. 304, against Table 49, p. 295, and Table 50, p. 299

- `all` **(chosen)**: Every bridge given for the group, as Eq. 310 prints.
- `vertical-only`: Table 49 describes the length of the vertical bridges that lose heat, and gives it in m². Table 50 calls Psi_l that of a vertical bridge. The sheets give no test for "vertical", so this option cannot be calculated here.
- `heat-losing-only`: Tables 49 and 51 both speak of bridges that lose heat. The sheets do not define them, nor say whether a bridge behind a buffer space is one, so this option cannot be calculated here.

In 2012: The same prints: a sum without a condition on p. 350, "vertical" and m² in Table 51, p. 340, and neither in Table 53, p. 349.

Status: No official answer known. The choice changes L_gr_pt only.

### Can the factor worked out beforehand be negative?

[Unheated space without glass](components/unglazed-buffer-space.yaml), `range-of-the-factor` · Table 14, p. 105, against Table 19, p. 120

- `from-minus-5` **(chosen)**: Yes, down to −5.
- `from-0`: No, it lies between 0 and 1.

In 2012: The same two ranges, in Table 14 (p. 117) and Table 19 (p. 133).

Status: No official answer known. The choice decides which inputs are refused and changes no formula.

### Is the heat capacity of air 0.33 or 0.34 Wh/(m³K)?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `heat-capacity-of-air` · Formula 6 against the line below Formula 7, p. 21

- `as-printed` **(chosen)**: 0.33 for a flow in Formula 6, and 0.34 for the flow per m² that gives UV,ue.
- `always-0.34`: 0.34 in both places.
- `always-0.33`: 0.33 in both places. Here this is the same as the first option. unheated-space-factor-default would change.

Status: No official answer known.

### Is a space heated to exactly 12 °C an unheated space?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `exactly-12-degrees` · Definition of "espace chauffé", p. 7, against Annexe III, p. 118

- `unheated` **(chosen)**: Yes. A heated space is heated to more than 12 °C.
- `heated`: No. An unheated space is heated to less than 12 °C, or not at all.

Status: Answered by FAQ RE2020 004 of the ministry (last changed on 8 October 2026). It differs from Annexe III, p. 118, and does not replace it. Both stand.

### Does a veranda have a fixed factor or one for each hour?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `veranda` · Tables 2 to 6, pp. 22 to 26, against Annexe III, p. 118

- `each-hour` **(chosen)**: In the hourly calculation glazed-buffer-space gives its factors, if its outer surface is mostly glass. The default serves only where the rules ask for a fixed factor, as in Formulas 1 to 3.
- `fixed`: It has the factor of the tables all year, as an input of unglazed-buffer-space.

Status: No official answer known.

### In the summer comfort calculation, does Table 34 hold on every day of the adaptive comfort period, or only after a hot day?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `every-day-or-hot-days` · Eq. 205, p. 217, against the text on p. 216

- `every-day` **(chosen)**: On every day of the period. Eq. 205 prints no condition on the temperature.
- `after-a-hot-day`: Only if the day before reached 26.5 °C, as for shutters and roller blinds.

In 2012: Page 287 has another rule for summer comfort. It closes the first protection for 90 or 100 % and looks at no temperature.

Status: No official answer known.

### Without automatic control, do the blinds of the empty rooms go to their night position when it gets dark while the zone is occupied?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `empty-rooms-of-an-occupied-zone` · Eq. 185, p. 193, and Eq. 196, pp. 213 and 214, against the text on p. 192

- `with-the-light` **(chosen)**: Yes, as the equations print. One value of Jour holds for both shares of the window.
- `day-position`: No. They keep their day position in every occupied hour.

In 2012: Page 263 has the same text and the same equation, and Eq. 374, p. 284, uses one Jour as well.

Status: No official answer known. In a dark occupied hour, the blinds of an empty classroom go from 40 % (20 % between seasons) to 90 %, and those of homes and hospitals to 70 %. No effect in the other uses, where the two values are the same.

### Does the automatic control look at the light when the zone is empty?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `light-in-an-empty-zone` · Figures 46 and 47, pp. 205 and 206, against Eq. 195, p. 213, and Figures 33 and 54, pp. 194 and 212

- `with-the-light` **(chosen)**: Yes. Figures 46 and 47 print two values for the day in an empty zone, with the limit above them.
- `always-little-light`: No, as Eq. 195 prints. The value for little light holds all day.
- `always-bright`: No, as Eq. 195 prints. The value for bright light holds all day.

In 2012: Figures 28 and 54 (pp. 265 and 283) and Eq. 373 are like Figures 33 and 54 and Eq. 195. The method prints no values, so it has no contradiction.

Status: No official answer known. An effect between seasons only, where the two values are 0 and 50 %.

### Is the table of the automatic control conventional, or does the project give it?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `own-table` · p. 185, p. 194 and the empty Figure 54, p. 212, against §5.9.3.3.2, p. 205

- `conventional` **(chosen)**: Conventional. Figures 46 and 47 print it.
- `own`: The project gives it. The caller then replaces the values of M_Rprot1_auto_sv. The formulas stay the same.

In 2012: Page 265 leaves the table to the user, and Figure 54 (p. 283) is empty.

Status: No official answer known.

### Which calculations use this sheet?

[Air of a group that is ventilated by opening its windows](components/ventilation-by-opening-windows.yaml), `calculations-that-use-it` · §6.7.2, p. 430, which names the Cep only

- `consumption-and-summer` **(chosen)**: Consumption (Th-C) and the summer indicator Th-D, with the installed system. Not the Bbio.
- `consumption-only`: Consumption only. The caller then needs another flow for Th-D.

Status: No official answer known.

### In which unit do the scenarios give the moisture?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `moisture-per-hour-or-per-second` · Table 89, p. 544, against p. 21 and Eqs. 40 and 44, p. 61

- `kg-per-hour` **(chosen)**: In kg/h. Eq. 830 needs kg/s, so divide by 3600.
- `kg-per-second`: In kg/s, as Table 89 says of the same values.

In 2012: Table 85, p. 528, and Eq. 893, p. 530, are the same.

Status: Settled by the size of the numbers.

### Is the mass of air in the group that of dry air or of moist air?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `dry-or-moist-air` · Eqs. 829 and 831, pp. 546–547, and Table 89, p. 544, with Eq. 132, p. 142

- `density-as-printed` **(chosen)**: Multiply the volume by the printed density, which includes the water vapour.
- `dry-air`: Divide that density by 1 + omega_i_fin. The flows must then be given in dry air too.

In 2012: Page 528, Eqs. 892 and 894, pp. 530–531, and Eq. 241, p. 178, are the same.

Status: No official answer known. The previous official text prints the same.

### Do several emitters dry the same air, or does each have its own rooms?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `one-air-or-rooms-apart` · Eq. 829, p. 546, against p. 549

- `rooms-apart` **(chosen)**: Each has its own rooms during the hour. All rooms start the next hour with the mean of the group.
- `one-air`: All dry the one air of the group, as the sum in Eq. 829 says. Not calculated here.
- `rooms-apart-all-year`: Each has its own rooms, which also start with their own humidity of the previous hour. Not calculated here.

In 2012: Page 533 says the same.

Status: Settled by p. 549.

### In which unit do the scenarios give the moisture?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `moisture-per-hour-or-per-second` · Table 89, p. 544, against p. 21 and Eqs. 40 and 44, p. 61

- `kg-per-hour` **(chosen)**: In kg/h. Eq. 830 needs kg/s, so divide by 3600.
- `kg-per-second`: In kg/s, as Table 89 says of the same values.

Status: Settled by the size of the numbers.

### Is the mass of air in the group that of dry air or of moist air?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `dry-or-moist-air` · Eq. 831, p. 547, and Table 89, p. 544, with Eq. 132, p. 142

- `density-as-printed` **(chosen)**: Multiply the volume by the printed density, which includes the water vapour.
- `dry-air`: Take the mass of the dry air alone. Not calculated here, because the entering air and the air over the coil would have to be given in dry air too.

In 2012: Eq. 894, p. 531, is the same.

Status: No official answer known. The formula as printed.

### The sheet also speaks of cycles A and B and says that the draws belong to stage C. Which stage is which?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `names-of-the-stages` · Eqs. 2228 and 2229, p. 1276, the line above Table 307, p. 1277, §9.22.3.3.1, p. 1282, Eq. 2240, p. 1283, and the first paragraph of §9.22.3.3.4, p. 1284, against Table 304, p. 1272

- `heating-standing-drawing` **(chosen)**: C heats the tank, D keeps it warm and E draws water. A means C and B means D. Where the text says that stage C starts with the first draw, it means E.
- `as-the-words-stand`: Water is drawn in the stage called C, while the tank is still cold.

Status: The text itself settles it.

### Which five programmes of draws can be chosen, S to XXL or XS to XL?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `names-of-the-programmes` · Table 304, p. 1270, and Tables 305 to 307, pp. 1276 and 1277, against p. 1284

- `S-to-XXL` **(chosen)**: S, M, L, XL and XXL.
- `XS-to-XL`: XS, S, M, L and XL. No table gives the draws of XS.

Status: The text itself settles it.

### Is the share of an hour the exact ratio of Eq. 2230 or the rounded number of Table 307?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `rounded-key` · Eq. 2230 and Table 307, p. 1277

- `ratio` **(chosen)**: The ratio of the energies of Tables 305 and 306.
- `printed-key`: The number of Table 307, with three decimals.

Status: No official answer known.

### The printed volume of a day does not give the printed energy of a day. Which one counts?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `volume-of-the-day` · Table 306, p. 1277, with cw in Table 304, p. 1273

- `printed-volume` **(chosen)**: The volume. The heat of a day is then 0.2 to 0.3 % below the energy of the programme.
- `printed-energy`: The energy. The volume follows from it, from 40 °C and from the cold water.

Status: No official answer known.

### From which cycle of the compressor does the power of stage D follow?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `cycle-that-counts` · Eqs. 2241 and 2242, pp. 1283 and 1284, against Table 304, p. 1272

- `last-complete-cycle` **(chosen)**: From the last one that is complete, whatever ends the stage.
- `running-cycle`: From the sums at the end of the hour before, as printed.
- `last-of-six-or-running`: After the sixth stop from the cycle that it completes, and after 48 hours from the sums so far.

Status: No official answer known.

### Does the hour in which the compressor is found to stand still count in the length of a cycle?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `hour-of-the-stop` · Eq. 2241, pp. 1283 and 1284, against tes in Table 304, p. 1272

- `counts` **(chosen)**: Yes. It is the first hour of the next cycle.
- `does-not-count`: No, as printed. A cycle of 11 hours counts as 10.
- `counts-for-the-48-hours-too`: Yes, both in the cycle and in the length of stage D.

Status: No official answer known.

### What if the heat pump works for a part of the hour in more than one hour of the first heating?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `several-partial-hours` · Eq. 2239 against the second paragraph, p. 1283

- `add-each-part` **(chosen)**: Each part counts as it is, as the equation prints.
- `only-the-last-part`: All hours but the last count as whole hours. That is the number of hours less the time without heating in the last one.

Status: No official answer known.

### The compressor works in hour 24 of stage E and stands still in hour 25. Is the test over?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `stop-just-after-24-hours` · The two cases on p. 1284, against the lines before and after Eq. 2245, pp. 1284 and 1285

- `test-is-over` **(chosen)**: Yes, after 24 hours.
- `one-more-cycle`: No. After 24 hours the compressor stands still, so the test waits until it has worked and stopped once more.
- `tested-in-hour-24-too`: The test is over after hour 23 if the compressor stops in hour 24, because the two conditions follow each other without “otherwise”.

Status: No official answer known.

### May the first heating last exactly 48 hours?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `exactly-48-hours` · p. 1286 against pp. 1270 and 1282

- `allowed` **(chosen)**: Yes.
- `too-long`: No, it must take less.

Status: No official answer known.

### Which numbers are the result of the search, and what if no numbers reach the printed limit?

[Does the simulated test of a water heater agree with the laboratory test?](components/water-heater-test-match.yaml), `what-counts-as-a-solution` · Eqs. 2247 to 2249, pp. 1285 and 1286

- `below-the-limit` **(chosen)**: Those where the search has come to rest with an error below 0.0001. If there are none, the search has no result.
- `smallest-error`: Those with the smallest error that is found, also if it is above 0.0001.
- `error-of-zero`: Only those with an error of exactly 0.

Status: No official answer known.

### The page sets the factor of the taps to 0. Does that mean that no water is drawn?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `factor-of-zero` · Table on p. 1279 with the paragraph above it, and Eq. 2984, p. 1611

- `no-correction` **(chosen)**: No. The taps change nothing, so the factor is 1.
- `as-printed`: Yes, the need is multiplied by 0.

Status: The text on p. 1279 settles it.

### Is water number 1 or number 2 in Id_fluide_amont?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `number-of-the-fluid` · Eq. 2259, p. 1288, and Table 304, p. 1272, against p. 788

- `one` **(chosen)**: 1 for water, as this sheet prints twice, and 2 for air.
- `two`: 2 for water, as the page on machines on ground water prints.

Status: No official answer known. No effect.

### Do the windows in façades enter the groups of directions, or those in roofs?

[Outdoor air through open windows](components/window-airflow.yaml), `roof-or-facade` · Eq. 253, p. 270, against Eq. 252 and the text above it, p. 269

- `as-eq-253`: Those with a slope below 60°, in roofs.
- `facades` **(chosen)**: Those with a slope of 60° or more, in façades.

In 2012: Eq. 421, p. 318, has no condition on the slope.

Status: No official answer known.

### Does Sors follow from Eqs. 252 and 253, or from its description in Table 41?

[Outdoor air through open windows](components/window-airflow.yaml), `sors-in-table-41` · Table 41, p. 258, against Eqs. 252 and 253, pp. 269 and 270

- `equations` **(chosen)**: From the equations.
- `table-41`: From the table. It is the square root of the sum of the products of the open areas of the four groups, two by two.

In 2012: Eqs. 420 and 421, pp. 317–318, print the formula that the table describes.

Status: No official answer known.

### Must all rooms of a group be tall for the second exception, or most of them?

[Outdoor air through open windows](components/window-airflow.yaml), `mostly-tall-rooms` · The second exception for Httf, p. 266, against Is_grandvolume in Table 41, p. 257

- `mostly` **(chosen)**: Most of them.
- `all`: All of them.

In 2012: Page 315 has no condition on the rooms. The difference in height of the group decides.

Status: No official answer known.

### Does Eq. 248 take the opening of this hour or of the previous one?

[Outdoor air through open windows](components/window-airflow.yaml), `opening-of-which-hour` · Table 41, p. 258, against Eq. 248, p. 267, and p. 265

- `this-hour` **(chosen)**: Of this hour, as window-opening has just calculated it.
- `previous-hour`: Of the previous hour. The caller then gives that value as Rouv_b.

In 2012: Table 44, p. 312, describes it as the opening at hour h.

Status: No official answer known.

### When an automatic control lets the slats follow the sun, how do they stand where someone has overruled it?

[Solar and light factors of one window](components/window-factors.yaml), `slats-of-an-overruled-window` · Figure 25, p. 179 (sheet 5.9), against p. 234 and Eqs. 219 to 221, p. 240

- `follow-the-sun-too` **(chosen)**: They follow the sun. The whole window has one set of factors.
- `fixed-at-45`: They stand at 45° in the share partGPM, and follow the sun in the rest. The window then has two sets of factors in Th-B and Th-C. The equations have room for one, so this option is not calculated here.

In 2012: The pages have the same difference (Figure 20, p. 248, and p. 301).

Status: No official answer known. No effect in Th-D, nor for fixed slats.

### Do the slats stand at 90° in the whole summer comfort calculation, or in the adaptive comfort period only?

[Solar and light factors of one window](components/window-factors.yaml), `slats-in-th-d` · pp. 234 and 237, against the reminder on p. 217 (sheet 5.9)

- `always` **(chosen)**: In every hour of Th-D.
- `adaptive-period-only`: Only in the adaptive comfort period. In the other hours the slats would stand as in Th-B and Th-C. The tables for Th-D have a place for the factors of vertical slats only, so this option is not calculated here.

In 2012: Page 301 says the same as p. 234, and the reminder on p. 287 has no condition.

Status: No official answer known.

### What is the default solar factor of glazing that lets in less than 0.1?

[Solar and light factors of one window](components/window-factors.yaml), `dark-glazing` · Eq. 215, p. 238, against Table 35, p. 225

- `as-printed`: Eq. 215 subtracts 0.1, whatever is left. The factor is then below 0, and window-heat-and-light refuses it.
- `not-below-zero` **(chosen)**: The factor is never below 0.

In 2012: Eq. 392, p. 305, is the same. Table 40 (p. 293) prints no minimum for this factor.

Status: No official answer known.

### Does a shutter or a roller blind have solar factors of its own in Th-B and Th-C?

[Solar and light factors of one window](components/window-factors.yaml), `protected-window-in-th-bc` · Eq. 216, p. 238, against Table 35, p. 222, and Eq. 214, p. 238

- `own-values` **(chosen)**: The values under conditions c count. Eq. 216 only supplies them when they are not known.
- `always-those-of-th-d`: The factor is the same in every calculation, by convention, even where the product has another value. Eq. 216 says it of the sum. This option takes it for each part.

In 2012: Page 305, Eq. 393, has the same words, and Eq. 391, p. 304, the same two sets.

Status: No official answer known.

### Does an automatic protection that is partly closed insulate the window?

[Heat and light through one window](components/window-heat-and-light.yaml), `half-closed-automatic-protection` · Eq. 211, p. 232, and Note 3, p. 233, against Eq. 222, p. 240

- `as-printed` **(chosen)**: In the share 1 − partGPM it counts for the conductance only when it is fully closed. The sky exchange (Eq. 222), the sunlight and the light do take the part that is covered.
- `never-until-closed`: The sky exchange uses the same transmittance as the conductance. A partly closed automatic protection then counts for neither.
- `in-proportion`: The conductance follows the covered part too, as Eq. 210 does for manual management.

In 2012: Eqs. 387, 388 and 399, pp. 299 and 306, and Note 3, p. 300, are the same.

Status: No official answer known. Two editions print it.

### Is 0.1 the light transmission of the second protection alone, or of the window together with it?

[Heat and light through one window](components/window-heat-and-light.yaml), `glare-protection-with-or-without-the-glass` · Table 35, p. 225, against §5.10.3.8.2, pp. 243–244

- `with-the-window` **(chosen)**: The value covers both, so the glass is not counted again. Eqs. 235 to 237 use it in this way.
- `the-protection-alone`: The light passes the glass as well, so the two transmissions are multiplied.

In 2012: Table 40, p. 293, the text of pp. 309 and 310 and Eqs. 411 to 414, p. 310, say the same as 2020.

Status: No official answer known.

### Is Q_er positive when the window loses heat to the sky?

[Heat and light through one window](components/window-heat-and-light.yaml), `sign-of-the-sky-exchange` · Table 35, p. 221, against Eq. 17, p. 41

- `as-eq-17` **(chosen)**: Eq. 17 multiplies by the sky temperature minus the outdoor temperature. A colder sky gives a negative value, and Eq. 222 a negative heat.
- `as-the-table`: Table 35 describes a flux from the outdoor environment towards the sky. That would be positive under a cold sky, and Eq. 222 would need a minus sign.

In 2012: Eq. 11, p. 49, and Eq. 399, p. 306, print the same formulas, and Table 40, p. 289, the same description.

Status: No official answer known for 2020. The same reading is made in the components opaque-walls and sun-and-sky-on-a-surface.

### Does a window start to open 2 °C below the temperature of full opening, where it also starts to close?

[How far a window is opened against the heat](components/window-opening.yaml), `start-of-opening` · Eqs. 242 and 243, against Figure 62, p. 262

- `two-degrees` **(chosen)**: Yes, as the equations print it. It opens over 2 °C and closes over 1 °C, and the two branches start at the same temperature.
- `one-degree`: No, 1 °C below it. It then opens over 1 °C and closes over 1 °C, with 1 °C between the two branches, as in the figure.

In 2012: Table 36 (p. 241) with Eqs. 341 and 342 (p. 243) opens over 1 °C and starts to close 2 °C below the start of opening, or less with a low setpoint.

Status: No official answer known for 2020. The previous official text agrees with the figure.

### Which share of an automatic window do people operate if they cannot overrule the control?

[How far a window is opened against the heat](components/window-opening.yaml), `automatic-without-override` · Table 41, p. 257, against Eq. 247, p. 264

- `as-eq-247`: The same share as elsewhere. Eq. 247 makes no difference.
- `none` **(chosen)**: None. The control operates the whole window.

In 2012: Page 241 has one kind of automatic control only.

Status: No official answer known.

### Does the share of windows within reach count twice in an automatic window that people overrule?

[How far a window is opened against the heat](components/window-opening.yaml), `share-counted-twice` · Eq. 246 against Eq. 247 and the words between them, p. 264

- `as-printed` **(chosen)**: Yes. Eq. 247 makes the overruled share Pocc × 0.5, and Eq. 246 multiplies it by Pocc again.
- `once`: No. The overruled share consists of windows within reach already.

In 2012: Eqs. 348 and 352 with Table 38, pp. 246–247, count it twice too.

Status: No official answer known. Two editions agree.

### Are January and February those of the calendar or those of the scenarios?

[Losses of a group in winter and its air flows in use](components/winter-and-occupation-means.yaml), `months-of-the-calendar` · Eq. 2404, p. 1362, which prints m = 1 and 2, against Eqs. 2407 and 2408, which print IMOIS ≤ 2

- `calendar` **(chosen)**: Those of the calendar, which IMOIS counts.
- `scenarios`: For Eq. 2404 those of the scenarios, which have 4 or 5 whole weeks. To calculate it, run the component a second time with the m of legal-time in the place of IMOIS, and take H_ges_hiver_gr from that run.

In 2012: Eq. 198, p. 163, prints IMOIS ≤ 2 for the windows too.

Status: No official answer known for 2020. The previous official text prints IMOIS.

### Whose occupation selects the hours of the mean flows?

[Losses of a group in winter and its air flows in use](components/winter-and-occupation-means.yaml), `occupied-zone-or-group` · Table 331, p. 1356, which lists the occupation of the group, against p. 1364

- `zone` **(chosen)**: That of the zone.
- `group`: That of the group. To calculate it, pass it as i_occ_zone.

In 2012: Page 222 names iocczone too.

Status: Settled by p. 1364.

### Does the electricity of the fan, or a part of the losses, warm the room?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `heat-of-the-fan` · Eq. 1235 and the sentence above it, p. 747, against the description of phi_vc in Table 141, p. 745

- `nothing` **(chosen)**: No. phi_vc is 0, as printed.
- `fan-only`: The electricity does. A fan in the room turns it into heat there.
- `losses-and-fan`: Both do, as the description in the table can be read.

In 2012: Eq. 1208, p. 712, and Table 127, p. 710, are the same.

Status: No official answer known. The equation is clear.

### Which types of generator does this sheet calculate?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `type-of-the-generator` · §8.22.3.1, p. 746, against Table 111, p. 666

- `stoves-and-inserts` **(chosen)**: Types 403 and 404 of Table 111, wood stove and wood insert. The 401 of p. 746 is a number that the table does not have.
- `type-401-only`: Type 401. The text then gives no calculation for 403 and 404.

In 2012: Table 107, p. 644, and p. 711 differ in the same way.

Status: The text itself settles it, except for the number.

### May a stove of this sheet also make hot water?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `other-uses` · id_fonction in Table 141, p. 744, against §8.22.3.1, p. 746

- `heating-only` **(chosen)**: No. There is no input for the use.
- `three-uses`: Yes, as the values 1 to 3 of the table allow. The sheet has no formulas for it.

In 2012: Table 127, p. 709, and p. 711 are the same.

Status: The text itself settles it.

### Which of the two columns of Table 251 holds?

[Final and primary energy of a boiler room by use and by kind of energy](components/yearly-energy-of-a-generation.yaml), `which-column` · Table 251, p. 948, whose columns have the same heading, with Eqs. 1494 to 1514 and 1535 to 1568

- `first` **(chosen)**: The first. Energy from a district heating network counts for 1.
- `second`: The second. Its renewable part does not count.
- `second-for-the-uses`: The second in the equations by use, which print no index for the column, and the first in the equations by kind of energy. The two totals then differ.

In 2012: The table has one column, with 1 for networks (Table 198, p. 895).

Status: No official answer known. These results do not enter Cep.

### From where are the altitudes in Eqs. 136 and 137 measured?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `origin-of-the-altitudes` · §§5.6.3.2.2 and 5.6.3.3.1, pp. 149 and 152, against §5.6.1, p. 136, and Table 21, p. 138

- `as-printed` **(chosen)**: From sea level. Each altitude includes that of the site and the height of the floor.
- `from-the-floor`: From the lowest point of the zone, where P_ib is said to be.
- `from-the-ground`: From the ground outside, without the altitude of the site.

In 2012: Pages 184 and 188 print the same altitudes, and p. 172 the same definition of P_ib. This is weak evidence: Table 22, p. 174, defines h_zone as the height of the floor above the ground and has no h_plancher, so formulas and table did not match there.

Status: No official answer known. The previous official text prints the same.

### Without vertical air transfer, are the leaks and the inlets at the same heights?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `heights-of-leaks-and-inlets` · Pages 149 and 152, and Eq. 167, p. 157

- `each-its-own` **(chosen)**: No. The inlets are at 0.92 of the storey, and the leaks at 0.25 and 0.75 of it.
- `heights-of-the-leaks`: Yes, both at the heights of the leaks.
- `height-of-the-inlets`: Yes, both at the single height of the inlets. The roof leak stays at the top.

In 2012: Pages 184 and 188 print the same formulas, and Eq. 279, p. 192, the same symbols.

Status: No official answer known. The previous official text prints the same.

### At which altitude is the leak of the roof?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `altitude-of-the-roof-leak` · Tables 28 and 29, against the list below them, p. 152

- `list` **(chosen)**: At z_t, which counts at most 15 m or 3 m of the zone.
- `tables`: At h_zone, as the tables print, without the altitude of the site or a limit.

In 2012: Tables 28 and 29, p. 187, and the list on p. 188 contradict each other in the same way.

Status: No official answer known. The previous official text prints the same.

### Does a positive q_m_hall go from the hall to the group?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `direction-of-the-hall-flow` · Eqs. 168 and 170 and the sentence below them, pp. 157–158, against §5.6.3.8 and Eq. 173, p. 159

- `into-the-group` **(chosen)**: Yes. It completes the balance of the group, and what enters is positive.
- `into-the-hall`: No. A positive value goes from the group to the hall, as the bold sentence on p. 158 says. Eq. 168 then needs the opposite sign.

In 2012: Page 193 prints the same equations and the same sentences, and p. 194 the same use.

Status: No official answer known. The previous official text prints the same.

### Are the mass flows those of dry air or of moist air?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `dry-or-moist-air` · §5.6.1, p. 136, against Eqs. 131 to 134, p. 142, and 160 and 161, pp. 155–156

- `densities-as-printed` **(chosen)**: Multiply by the printed densities. They include the water vapour, so the result is the mass of moist air.
- `dry-air`: Divide each density by 1 + omega where it makes a mass flow, and not in Eqs. 136 and 137. The flows of the ventilation systems must then be given in dry air too.

In 2012: Page 172 has the same convention and Eqs. 240 to 243, p. 178, the same densities.

Status: No official answer known. The previous official text prints the same.

### Are the factors for lifts, ventilation and lighting 0 or 1, or can they lie between?

[What a zone does in one hour](components/zone-schedules.yaml), `indicators-or-shares` · Table 3, pp. 52–53, and Table 6, p. 58, with Eqs. 31, 45 and 54, against the workbook to which p. 1409 refers

- `shares` **(chosen)**: They can lie between. × is the ordinary product, which is also that of Table 6 for 0 and 1.
- `logical-and`: They are 0 or 1, as Table 3 prints. A program that stores them so makes 1 of every value above 0.

In 2012: Tables 5 and 6 and the products for ventilation and lighting are the same (Eqs. 37 and 46, pp. 67 and 69). There is no mobility.

Status: The official workbook settles that there are fractions, not what they do in the other sheets.

### What holds in a week whose factor for occupation, heating or cooling is one half?

[What a zone does in one hour](components/zone-schedules.yaml), `half-a-week` · Tables 5 and 6, p. 58, and Eqs. 30, 49 and 50, pp. 59 and 62, against the workbook, sheets of the two industrial uses (23 and 24)

- `undefined` **(chosen)**: Nothing that the text defines. The component refuses it.
- `whole-week`: The week counts as an ordinary one. To calculate it, pass 1.
- `holidays`: The week counts as one of holidays. To calculate it, pass 0 for the occupation and −1 for heating and cooling.

In 2012: The tables are the same (p. 64). Its scenarios for industry were not looked at.

Status: No official answer known. Open for industrial buildings.

### Which value of the yearly factor for heating and cooling stands for holidays?

[What a zone does in one hour](components/zone-schedules.yaml), `holidays-in-the-setpoints` · Table 3, p. 53, against Table 5, p. 58

- `minus-one` **(chosen)**: −1, a row of Table 5. A 0 is then a week reduced for less than 48 hours, as the table gives it.
- `zero-as-short`: 0, from Table 3, put through Table 5 as it is printed. The setpoint in holidays is then that of less than 48 hours. To calculate it, pass 0.
- `zero`: 0, because Table 3 lets the factor run from 0 to 1 and calls it holidays or not. The setpoint is then that of more than 48 hours too.

In 2012: The same table of truth (Table 5, p. 64).

Status: The official workbook settles it.

### Does a school draw hot water in a week in which its hot water circuit stops?

[What a zone does in one hour](components/zone-schedules.yaml), `hot-water-while-the-circuit-stops` · Eqs. 46 and 47, p. 62, with the workbook, sheet of primary schools (use 4), third week of December

- `as-given` **(chosen)**: Both results stand as the equations give them. The sheets that use them decide.
- `none`: No. Without the circuit no water is drawn.

In 2012: Eqs. 38 and 39, p. 68, are the same.

Status: The equations. No official answer known.

### Which coefficients hold above 50 m?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `above-fifty-metres` · Table 23 and the sentence above it, p. 145

- `as-printed`: Those for normal shelter, which is always assumed. The table has no such row above 50 m, so they cannot be read.
- `open-row` **(chosen)**: Those of the only row for that height, which is for an open site.
- `row-below`: Those for normal shelter between 15 and 50 m.

In 2012: Table 23, p. 179, has the same rows, and the text on pp. 179–180 prints no convention for the shelter.

Status: No official answer known.

### Does the lowest floor count as a roof?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `floors-above-open-air` · The definitions on p. 146, against Table 31, p. 164, and Figures 18 and 19, pp. 131–132

- `as-defined`: Yes, if it is above open air. A "toit" is any opaque wall more than 30° from the vertical. Not calculated here, because the lowest floors are not among the inputs.
- `without-the-lowest-floor` **(chosen)**: No. Only what faces up counts.

In 2012: Eqs. 291 and 292, p. 219, calculate the two areas as here, from walls and windows without the lowest floors.

Status: Read in Table 31. FAQ RE2020 153, of 27 June 2024, says that the calculation uses Q4Pa_surf times the area without the lowest floors. FAQ RE2020 141 of the ministry (27 June 2024) leaves them out of that area too.

### Do walls to an unheated room count?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `walls-beside-unheated-rooms` · §5.6.3.1.5, p. 146, against Table 21, p. 138, and Table 31, p. 164

- `all-that-lose-heat` **(chosen)**: Yes. Every wall of the envelope that loses heat counts.
- `outdoors-only`: No. Page 146 speaks of opaque walls that face outdoors. Not calculated here. Give smaller areas to follow it.

In 2012: Table 22, p. 174, and pp. 181 and 219 say the same.

Status: Answered by FAQ RE2020 141 of the ministry (27 June 2024).

### What if the groups of a zone have different permeabilities?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `groups-with-different-permeability` · Eq. 150 and Table 29, pp. 151–152, against Table 21, p. 138

- `shared-by-area` **(chosen)**: Add up the leaks of the zone and share them out by area, as printed. Every group then gets the same leakage per m².
- `own-value`: Each group keeps its own.

In 2012: Eq. 260, p. 186, and Table 29, p. 187, are the same, and so is the remark in Table 22, p. 174.

Status: No official answer known. No effect if all groups have one value, as Table 21 wants.

## Gaps

### What are the two days when no day reaches 16 °C?

[Adaptive comfort period](components/adaptive-comfort-period.yaml), `no-warm-day` · The algorithm, pp. 32–33

- `no-period` **(chosen)**: The first day is set to 0 like the last. No day of the year lies between them, so the period is empty.
- `whole-year`: They keep the days on which the searches start, 0 and 365. The whole year is then in the period.
- `refuse`: The two variables never receive a value, so there is no result. This option is not calculated here.

In 2012: The method has no such period.

Status: A convention for the two numbers. No official answer known.

### Which season counts for a tank whose generation heats no rooms?

[Temperature of the air around the heaters and tanks](components/air-around-the-generation.yaml), `generation-for-hot-water-only` · p. 670, with Eq. 839, p. 554, and p. 653

- `season-of-the-generation` **(chosen)**: That of its own generation, which never heats or cools rooms. Pass 0 and 0. The air is then at 23 °C all year.
- `season-of-the-house`: That of the house. Pass its seasons. The air is then at 20 °C in winter.

In 2012: The same cases with the same indicators (Eq. 1054, p. 649).

Status: No official answer known.

### What is b_therm if the generation stands outside the heated volume but in no unheated space, for example outdoors?

[Temperature of the air around the heaters and tanks](components/air-around-the-generation.yaml), `outside-without-a-buffer-space` · p. 670, with b_therm in Table 110, p. 656

- `one` **(chosen)**: 1. The air around it is the outdoor air.
- `not-covered`: The text has no value, so such a generation is not calculated.

In 2012: The same description (p. 633), and b_therm is used in the same way (p. 649).

Status: No official answer known.

### Does the air through open windows belong in the list?

[Air that enters a group](components/air-entering-a-group.yaml), `air-through-open-windows` · §5.6.3.8 and Eq. 173, p. 159, with pp. 255 and 271

- `a-flow-of-its-own` **(chosen)**: Yes, as outdoor air. See also the reading airing-by-windows.
- `not-counted`: No. Only the flows of Eq. 173 count. Leave the entry out.
- `heat-only`: Only in the balance of heat, not in that of water. Not calculated here, because both balances take the same list.

In 2012: Page 194 names the same three sources.

Status: Read in another sheet of the same text (5.13).

### What if no air at all enters the group in an hour?

[Air that enters a group](components/air-entering-a-group.yaml), `no-air-enters` · Eq. 173, p. 159, with Eqs. 335 and 336, p. 315, and Eq. 831, p. 547

- `sums-of-zero` **(chosen)**: Both sums are 0. The next components decide what that means.
- `refuse`: Refuse the hour. Not calculated here, because a group without air is possible.

In 2012: Eq. 285, p. 195, is the same.

Status: Algebra.

### How is a fixed inlet described?

[Air flow through one air inlet](components/air-inlets.yaml), `fixed-inlet` · Under Eq. 141, p. 147, and Eq. 144, p. 148

- `as-printed`: Give dP_1 an infinite value. Eq. 144 then has no value, and infinity is not a number a caller can pass here.
- `named-kind` **(chosen)**: The caller names the kind. A fixed inlet follows the main piece at every positive pressure difference, and has no straight piece.

In 2012: Page 182 prints the same infinite dP_1, and Eq. 253, p. 183, the same formulas.

Status: Algebra. No interpretation needed.

### What is the unit of C and C_prime?

[Air flow through one air inlet](components/air-inlets.yaml), `unit-of-the-coefficients` · Table 21, p. 139

- `as-printed`: The table prints a dash, as for a number without a unit. The number is the same with or without the unit, so no result changes.
- `from-the-formula` **(chosen)**: m³/s per square root of a pascal.

In 2012: Table 22, p. 175, prints the same dash.

Status: Dimensional analysis. No interpretation needed.

### What if regulation does not end at a higher pressure difference than it starts?

[Air flow through one air inlet](components/air-inlets.yaml), `order-of-the-thresholds` · §5.6.3.2.1, p. 148, and Table 21, p. 137, which sets no order

- `as-printed`: The upper piece stands under the heading dP_1 < dP, so it starts at dP_1. No pressure difference lies on the straight piece, and Eq. 144 is not needed. The flow jumps at dP_1 wherever C and C_prime differ. This option cannot be calculated here.
- `refuse` **(chosen)**: Refuse it. dP_1 must be below dP_2.

In 2012: Page 183 prints the same intervals and conditions, and Table 22, p. 173, sets no order.

Status: No official answer known for 2020. The previous official text prints the same.

### What if the flow falls between the thresholds (a < 0)?

[Air flow through one air inlet](components/air-inlets.yaml), `falling-flow` · Under Eq. 145, p. 148

- `evaluate-anyway`: The formulas still give a value. This option cannot be calculated here.
- `refuse` **(chosen)**: Refuse the inlet.

In 2012: Page 183 prints the same condition, also without a consequence.

Status: No official answer known for 2020. The previous official text prints the same.

### Does the power of 1 W/m² also hold in Th-C and Th-D?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `power-outside-Th-B` · §7.1.3.1, p. 481, against §7.1.3.2, pp. 481–482

- `in-every-calculation` **(chosen)**: 1 W/m² in Th-B, Th-C and Th-D.
- `declared-power`: Eq. 781 stands under the heading for Th-B. Under the heading for Th-C, rooms that are not shops or offices have their lighting as input data. The lamps of a dwelling would then be declared. Pass that power in Th-C and Th-D, and 1 in Th-B. The page does not say whether it is the installed power: p. 500 counts a tenth of that as in use at once.

In 2012: Eq. 852, p. 486, for Th-B and p. 501 without a restriction print one value, which was 1.4 W/m². The structure is the same.

Status: No official answer known.

### Do C1 = 0.9 and full access to daylight (Ratio_ecl_nat = 1) also hold in Th-B?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `values-missing-from-Th-B` · §7.1.3.1, p. 481, against §7.1.3.6.2, p. 500

- `the-values-of-page-500` **(chosen)**: Yes. Page 500 completes the list for Th-B, and the two lists serve every calculation.
- `declared-share-divided`: The share of each room that daylight reaches is declared. Page 495 knows one kind of undivided control, Fr_Grad_ecl = 1, and treats every other value as divided, so the 0 that p. 481 gives to dwellings too. The two parts of a room then have their own C2. The group is one room here, so this takes one share for all of it. Pass 1 in Th-C and Th-D, where p. 500 holds.
- `declared-share-undivided`: The share is declared, and 0 means undivided, as Table 77 (p. 476) says. The darker part then sets C2 for the whole room (p. 495, Fr_Grad_ecl = 1). The same input, in the same way.

In 2012: Page 486 gives the power for Th-B and no other value for dwellings, and p. 501 gives C1 = 0.9 and the share 1. The gap is the same.

Status: No official answer known.

### Are the lamps of 7.1 counted over the whole group, circulation areas included?

[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml), `rooms-of-a-dwelling` · §7.1.3.6.2, p. 500, against p. 60 and sheet 7.2, p. 502

- `the-whole-group` **(chosen)**: The group counts as one room with the area A_gr. Several rooms with these values give the same results if their shares add up to 1, which the text does not state.
- `without-the-circulation`: Page 60 divides collective housing into a dwelling room and a circulation room, and sheet 7.2 calculates the lighting of halls and stairs apart. If a group contains such areas, leave them out here. Their share is not an input, so the option cannot be calculated here.

In 2012: Page 501 gives one set of values in the same way, for use with the sum over rooms of Eq. 859, p. 491. It does not settle the question.

Status: No official answer known. Open for collective housing whose group contains circulation areas.

### Must a home get as much air as is drawn out of it?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `flow-of-the-inlets` · Eqs. 387 to 390, p. 332, and Table 56, pp. 327 and 328, against Eqs. 394, 395 and 398, p. 333

- `supplied-by-the-caller` **(chosen)**: Not by rule. The caller gives the flow of each inlet.
- `equal`: Yes, the inlets of the dwelling together have the flow of its outlets. No formula changes. The caller then gives such values.

In 2012: The same on p. 374. Eqs. 526 to 529 have no link between the sides of a home. Eqs. 532 and 533 have it, but only for units with a variable air flow (CTA-DAV).

Status: No official answer known.

### How many hours a week does an inlet have the high flow?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `hours-of-the-inlets` · The second Table 57, p. 336, and note 3, p. 337

- `all-devices-that-switch-it` **(chosen)**: The hours of all devices that raise its flow, added up as in note 3. No formula changes. The caller counts the devices.
- `one-device`: 14 hours, the default for one manual device, whatever the outlets do. No formula changes.
- `none`: 0 hours. An inlet without a switch always has the normal flow. No formula changes.

In 2012: Page 377 has the same table and the same note.

Status: No official answer known.

### Which Cdep has the air blown in if only the outlets are certified?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `excess-of-the-inlets` · Table 58 and Eqs. 412 and 413, p. 338

- `each-terminal-its-own` **(chosen)**: The inlets have the default, 1.3, and the outlets their 1.15.
- `one-for-the-unit`: One value for both sides, the default unless all terminals are certified. No formula changes. The caller then gives default for the outlets too.

Status: No official answer known.

### Which indoor temperature opens the bypass of a unit that serves several groups?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `temperature-for-the-bypass` · §6.3.3.4.6.2, p. 377, "température intérieure moyenne", with the symbol θi,fin of a group in Eq. 494, p. 378

- `mean-by-flow` **(chosen)**: The mean of the groups, weighted by the mass that each sends to the extract fan.
- `coolest-group`: The bypass opens only if every group meets the conditions.
- `plain-mean`: The mean of the groups, each counted once.

In 2012: Eq. 659, p. 413, gives this mean for the same rule.

Status: Read in the sheet and in the previous official text. No official answer known for 2020.

### How much of the ducts, and of their leaks, is outside the heated volume?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `ducts-outside` · Acond,rep,ext and Acond,souf,ext, Table 61, p. 348, and Eq. 395, p. 360. The leaks qfuites,hvc, Table 61, p. 344, and Eqs. 429 and 451, pp. 367 and 371

- `the-rest` **(chosen)**: The share that is not in the heated volume, 1 − Ratfuitevc.
- `all`: All ducts, if nothing else is known. This is only about their area. The leaks stay as q_cond and q_spec give them.

In 2012: Eqs. 652 and 672, pp. 411 and 415, have this formula in the same sheet.

Status: Read in sheet 6.5 and in the previous official text.

### What do the equations give for a group that the unit only supplies, or only extracts from?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `group-without-air` · Eqs. 469 and 470, p. 374, and Eq. 562, p. 385

- `as-printed`: They divide by the flow and have no value.
- `does-not-count` **(chosen)**: Without extraction the group adds nothing to the stale air. Without supply its supplied air has the temperature behind the fan, and there is none of it.
- `as-around-the-ducts`: The same, but without supply the supplied air has the temperature around the ducts.

In 2012: Eqs. 648, 649 and 670, pp. 411 and 415, divide by the flow too.

Status: Algebra.

### Does a rotary exchanger use electricity in an hour in which it stops because of frost?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `power-of-an-exchanger-in-frost` · Eq. 509, p. 379, against Eqs. 496 and 497, p. 378

- `as-printed` **(chosen)**: Yes. Only the open bypass of Eq. 494 sets its electricity to 0.
- `nothing`: No. It stands still, as with an open bypass.

Status: No official answer known.

### What density does the supplied air have before the first hour?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `first-hour` · ρair_souffle(h−1) in Eq. 420, p. 365

- `supplied-by-the-caller` **(chosen)**: The component asks for it.
- `reference`: That of air at 20 °C, 1.2 kg/m³. No formula changes.

Status: No official answer known.

### At which flow are the powers of the fans entered, that of the outlets and inlets or that of the fan with excess and leaks?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `flow-of-the-fan-power` · The four powers in Table 61, p. 344, with the words above Eq. 430, p. 341

- `through-the-fan` **(chosen)**: The flow that passes each fan, with the excess Cdep and all leaks of its ducts. No formula changes. The caller takes the power of the fan at that flow, once with the normal and once with the high flow.
- `asked-of-the-terminals`: The flow asked of the outlets or inlets, without excess and leaks. No formula changes. The caller takes the power at that flow, which is lower.

In 2012: Page 382 has the same words on the flow of the fan.

Status: No official answer known.

### At which flow is the efficiency of the exchanger of a home entered?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `flow-of-the-efficiency` · The sentence on the efficiency of the exchanger, p. 360, with εsaisi in Table 61, p. 346

- `normal-flow` **(chosen)**: At the normal flow. No formula changes. The caller takes the efficiency at the normal flow that passes the unit.
- `weekly-mean`: At the mean flow of Eq. 403, which the calculation has in every hour. No formula changes. The caller takes the efficiency at that flow.
- `high-flow`: At the high flow. No formula changes. The caller takes the efficiency at that flow, where it is normally lowest.

In 2012: We found no such sentence.

Status: No official answer known. Uncertain.

### When one system serves several groups, which extracted air warms the supplied air of a group?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `whose-extracted-air` · Eqs. 377 and 378, pp. 324–325

- `own-group` **(chosen)**: The air of that group. In effect every group has its own exchanger.
- `mixed`: The air of all groups, mixed in proportion to their flows. All groups then get the same supplied air. Not calculated here, because it needs the other groups.

In 2012: Eqs. 516 and 517, pp. 367–368, have the same indexes.

Status: No official answer known.

### What does the fan do to the temperature when no air passes?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `no-air` · Eqs. 377 and 379, pp. 324–325

- `as-printed`: 0/0, which has no value.
- `nothing` **(chosen)**: Nothing.

In 2012: Eqs. 516 and 518, pp. 367–368, are the same.

Status: Algebra.

### Does the exchanger warm the supplied air when less air is drawn out of the group than is blown in?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `exchanger-without-extracted-air` · Eq. 378, p. 325

- `always-half` **(chosen)**: Yes. The efficiency stays 0.5, and the exchanger works with the air of the group itself.
- `only-with-extracted-air`: Without extracted air it does nothing.

In 2012: Eq. 517, p. 368, is the same.

Status: The formula as printed. No official answer known.

### Does the exchanger also work when recovery warms a house that is already too warm?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `recovery-all-year` · §6.1.3, pp. 324–325, with Table 55, p. 322

- `all-year` **(chosen)**: Yes, in every hour.
- `bypass`: No. Air passes by it when that cools the group better.

In 2012: The sheet on pp. 365–368 has none either.

Status: Inferred. No official answer known.

### Do the air inlets of the project let air in during the calculation of the Bbio?

[Ventilation of one group in the Bbio calculation](components/bbio-ventilation.yaml), `inlets-of-the-project` · §6.1.3, p. 324, with Table 21, p. 137, and Annexe II, §§2.3.10 and 5.2.1, pp. 36, 93 and 94

- `none` **(chosen)**: No. Give zone-air-balance a module M of 0 for every group in Th-B. Leaks still count.
- `as-designed`: Yes, with the modules of the project. Air then enters through them besides the air that the fans move.

Status: Read in the two Annexes together. No sentence says it outright, and no official answer is known.

### What are the normal and the high flow of a home?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `flows-of-a-home` · §6.2.3, p. 331, and Table 56, pp. 327–328, with Annexe II, §5.2.1, p. 94

- `supplied-by-the-caller` **(chosen)**: The component asks for four values, for air drawn out and air blown in.
- `supply-equals-extraction`: The component asks for the same four values, but blows in as much as it draws out.

In 2012: Page 373 says that all uses get their hygiene flow, likewise without a value.

Status: Settled in part by FAQ RE2020 006 (28 December 2021, updated 20 June 2024). The flow of a home in the Bbio is the hygiene flow of the rules on ventilation, which set minimum flows of extracted air: the order of 24 March 1982, amended on 28 October 1983, and for hostels that of 26 July 1982. It counts the high flow for 14 hours a week, and is not lowered for the system that will be installed. The answer names no article, gives no amount and does not mention the air blown in. So the normal flow and the supply stay open.

### How is the flow of a home shared between its groups, or that of a system between several homes?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `part-of-each-group` · The first paragraph of chapter 6, p. 321, with §6.2.3, pp. 331–332

- `by-rooms` **(chosen)**: Each group gets the flows of its own rooms.
- `by-area`: Each group gets a part by its floor area. No formula changes. The caller then gives that part.

In 2012: Page 373 also defines the flows for the group, and adds them up in the same way.

Status: No official answer known.

### Does a group that is not a home get the full flow both blown in and drawn out?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `both-directions` · Eqs. 399 to 408, p. 334, with sheet 6.1, p. 324

- `both` **(chosen)**: Yes. As much air is blown in as is drawn out, in every group.
- `every-mouth`: Yes, and every mouth gets it. A group with two extraction mouths then loses twice as much air. Not calculated here, because the mouths are not an input.
- `one-of-the-two`: No. Isouf makes a group one with extraction or one with supply. Not calculated here, because nothing says which groups get which.

In 2012: Pages 373 and 375 leave both flows to the user.

Status: No official answer known.

### To what does the lowest flow of 60 m³/h belong?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `floor-of-60` · Eqs. 405 and 408, p. 334

- `group` **(chosen)**: To each group. A zone of three groups then moves at least 180 m³/h in empty hours.
- `zone`: To the zone or the system, shared among its groups. Not calculated here, because it needs the other groups.

In 2012: The sheet has no such floor on pp. 373 to 378.

Status: The formula as printed. No official answer known.

### Can a group get more air when it is empty than when it is occupied?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `more-air-without-people` · Eqs. 399 to 408 and Table 56-1, pp. 334–335

- `as-printed` **(chosen)**: Yes. This happens in a small group, for offices below 15 m², and in every group of the night part of hotels with 3 to 5 stars.
- `never-more`: No. The flow of occupied hours is the limit.

In 2012: The sheet has no such table on pp. 373 to 378.

Status: The formula as printed. No official answer known.

### What if the power at part load is not known?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `unknown-intermediate-power` · Pint in Table 114, p. 696, with pp. 700–701

- `must-be-given` **(chosen)**: There is no result.
- `thirty-percent`: Pass 0.3 × P_ngen.

In 2012: Table 110, p. 678, has a dash too and does not say 30 %. Page 685 says that the partial load is generally 30 %.

Status: No official answer known.

### May the default be used when a declared value, lowered by 20 %, is worse?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `default-better-than-declared` · The four statuses, p. 700

- `as-the-status-says` **(chosen)**: No. The status follows from what is known. A declared 88 % becomes 70.4 %, below the default of 85.9 % for a gas boiler of 22 kW.
- `best-of-both`: Yes. Pass the status default then.

In 2012: Page 684 lowers a declared value too, and never leaves more than 90 % and 93 % (on PCI). It has the declared values only for boilers above 400 kW. For smaller ones a value without a certificate is replaced by the default.

Status: No official answer known.

### If a boiler is sold with its hot water tank, where does the loss of the tank count?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `tank-sold-with-the-boiler` · Q_po_30, pp. 696, 700 and 701, and UA_S, p. 1091

- `in-the-tank` **(chosen)**: In UA_S of the tank only. No formula changes. The caller gives Q_po_30 without the tank.
- `in-the-boiler`: In Q_po_30 only. No formula changes. The caller gives the loss of the whole appliance here, and a UA_S of 0 in tank-losses.
- `in-both`: In both, if Q_po_30 was measured with the tank. No formula changes. The caller gives both values as they were measured.

Status: No official answer known. A boiler without a tank, or with a tank of its own beside it, does not meet the question.

### What does the electric power without load contain?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `content-of-the-power-at-rest` · Wveille in Table 114, p. 696, and p. 701

- `whole-appliance` **(chosen)**: All that the appliance itself takes while it gives no heat, such as its control and any part that always runs. No formula changes. The caller gives that power.
- `electronics-only`: Only its control and display. No formula changes. The caller leaves out other parts that run while the boiler rests.

In 2012: Page 678 calls it consumption without load, and says no more.

Status: No official answer known.

### What is rounded up when there are spaces for motorcycles?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `rounding-up` · Page 1323

- `motorcycles` **(chosen)**: Only the number that the motorcycles give. Then add the spaces for cars.
- `total`: The sum of all spaces.

Status: No official answer known.

### What if the car park needs more air than the fans give at their second speed?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `more-air-than-the-fans-give` · Eq. 2342, p. 1325

- `as-printed` **(chosen)**: The power goes on rising with the air, above that of the second speed.
- `full-speed`: The fans run at their second speed all hour, and no more.

Status: No official answer known.

### Which zones pay for the car park?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `which-zones` · §10.3.3.8, p. 1326, with pp. 1323 and 1327

- `all-zones` **(chosen)**: All zones of the buildings that share it.
- `zones-of-its-use`: Only those of the use that the car park serves. To calculate it, give only these.

Status: No official answer known.

### Can {0; 0} be a range of one hour?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `first-hour-of-the-day` · Page 1331, which has {0; 0} for no detection

- `like-any-range` **(chosen)**: It follows the rule of every range. It has no hour, because the second number does not count. The hour from midnight to 1 is {0; 1}. With the option included of end-of-detection, {0; 0} with yes is that hour.
- `never-a-range`: {0; 0} is never a range. This makes a difference only with the option included of end-of-detection.

Status: The equation settles it. It makes no difference with the chosen readings.

### Which zones pay for the car park?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `which-zones` · §10.4.3.9, p. 1333, with pp. 1323, 1326 and 1327

- `all-zones` **(chosen)**: All zones of the buildings that share it.
- `zones-of-its-use`: Only those of the use that the car park serves. To calculate it, give only these.

Status: No official answer known.

### Is hlég in this sheet the legal time at the start or at the end of the hour?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `start-or-end-of-the-hour` · Table 256, p. 990, Eqs. 1652, 1653 and 1661, pp. 999 and 1001, and p. 1000, with pp. 31, 56, 462 and 1112

- `end` **(chosen)**: At the end. The night runs from 22 to 6 h.
- `start`: At the start. The night runs from 23 to 7 h.

Status: No official answer known.

### What is a fraction of Eq. 1660 if the group has no fan of that use?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `no-fans-of-a-use` · Eq. 1660, p. 1001

- `as-printed`: The minimum is taken over no fans and has no value. With the share of Table 257 in its place it is 0 divided by 0 in the uses without a night.
- `zero` **(chosen)**: 0. Fans that are not there have no effect.

Status: Algebra.

### Which volume of the group counts?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `which-volume` · Table 256, p. 990, and Eq. 1657, p. 1000

- `air-inside` **(chosen)**: That of the air inside the group, measured between the inner faces of its walls, floor and ceiling.
- `another-volume`: Another one, such as the volume by outer dimensions. No formula changes. The caller then gives that value.

Status: No official answer known.

### Are the air and radiant temperatures of Eq. 1659 those at the end of the previous hour, or its means?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `end-or-mean` · Eq. 1659, p. 1001, and Table 256, p. 990, with Table 52, p. 311

- `end` **(chosen)**: Those at the end.
- `mean`: Its means. To calculate it, pass theta_i_mean and theta_rm_mean of group-heat-balance as theta_i_1 and theta_rm_1.

Status: No official answer known.

### Do homes count as lodging in the rules for the night?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `homes-as-lodging` · The condition with ihergement, p. 1000, with Table 4, p. 57, and Table 75, p. 462

- `homes-too` **(chosen)**: Yes. The indicator is ihebergement of Table 4, which is 1 for houses and flats too.
- `lodging-proper`: No. Only hotels and establishments with beds. No formula changes: pass i_hebergement = 0 for a home.

Status: Pages 57, 462 and 1000 agree.

### What if the loop loses more heat than the central tank holds?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `losses-of-an-empty-tank` · Eq. 2080, p. 1208, against Eq. 2076, p. 1205

- `tank-cools-further` **(chosen)**: The tank gives all of it, and becomes colder than the cold water on average.
- `at-most-what-it-holds`: The tank gives no more than it holds above the cold water. Nothing supplies the rest.

In 2012: The same equations (Eqs. 1674 and 1678, pp. 1090 and 1092).

Status: No official answer known.

### Do the zones of the central tank mix after its heat is taken from zone 4, before the sun warms it?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `mixing-after-step-10` · Step 10, pp. 1207 and 1208, against step 12, p. 1208

- `mixed-in-both-steps` **(chosen)**: Yes. Run tank-zones for step 10 and again for step 12.
- `only-after-the-sun`: No. Zone 4 stays colder than the zones below it until step 12. The solar loop then sees a warmer zone 1.

In 2012: The same steps (p. 1092).

Status: No official answer known.

### If one set of tanks takes less than its share, do the others get the rest?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `share-that-a-set-does-not-need` · Eqs. 2077, p. 1205, and 2078, p. 1206

- `stays-in-the-central-tank` **(chosen)**: No. It stays in the central tank until the next hour.
- `the-others-take-it`: Yes. Not calculated here, because the page has no formula for it.

In 2012: The same equations (Eqs. 1675, 1676 and 1678, pp. 1090 to 1092).

Status: No official answer known.

### How is Cep per occupant calculated?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `cep-per-occupant` · O_Cep_annuel_occ in Table 332, p. 1367, for which the sheet has no equation

- `whole-building` **(chosen)**: Cep times the reference area, divided by the number of occupants. Not calculated here, but in the component cep-per-occupant.
- `as-the-unit`: Cep divided by the number of occupants, as the unit kWh per m² and per occupant suggests. Not calculated here.

Status: Settled by Annexe II.

### How many people count in a home with more than seven main rooms?

[Cep for each occupant](components/cep-per-occupant.yaml), `more-than-seven-rooms` · Table 342, p. 1405, which ends at 7

- `as-many-as-rooms` **(chosen)**: One for each main room, without a limit.
- `seven-at-most`: Seven.

Status: The sentence and Annexe II. No official answer known.

### What if the number of people is known for some zones only?

[Cep for each occupant](components/cep-per-occupant.yaml), `zone-without-a-number` · Eqs. 2552 and 2553, pp. 1405 and 1406

- `ask-for-it` **(chosen)**: There is no result until every zone has a number. A 0 says that the zone really has nobody.
- `count-as-zero`: The zone counts as empty. To calculate it, pass 0. Its energy is then shared among the people of the other zones.

Status: No official answer known.

### What is Waux_min?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `undefined-electric-power` · Eqs. 1093 and 1096, pp. 705–706, against Table 114, p. 696

- `at-part-load` **(chosen)**: Waux_int, the electric power at the power P_int.
- `at-full-load`: Waux_nom.

In 2012: Eq. 1148, p. 692, has one straight line from Wveille to Waux,nom, and no value at part load.

Status: No official answer known.

### What does a boiler use for a service that it is not called for?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `hour-without-a-call` · p. 705, where a boiler without a hot water demand is described only for iECS_seule = 1, with pp. 667, 668, 674, 675 and 677

- `nothing` **(chosen)**: Nothing. In the heating season an hour without hot water demand counts under heating alone. Outside the season heating counts nothing, and on a day without hot water neither does hot water.
- `always-standby`: The losses and electricity at rest. The boiler then counts them twice in each hour of the season without hot water.

In 2012: Page 696 says that the losses of a combined boiler count under heating in the season, and under hot water outside it.

Status: The text itself settles it.

### What if the correction for cool water brings an efficiency above 100 % of the higher heating value?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `efficiency-above-100` · Eqs. 1078, 1079, 1087 and 1088, pp. 703 and 705, with the test on p. 700

- `as-printed` **(chosen)**: Nothing happens. The losses are then negative.
- `at-most-100`: The corrected efficiency is at most 100 %, for the losses and for the power.
- `refused`: Such a boiler is refused before the calculation.

In 2012: Eq. 1115, p. 682, refuses a boiler that would exceed 100 % at its lowest temperature.

Status: No official answer known.

### What does the boiler do if the water should be hotter than 100 °C?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `water-above-the-highest-temperature` · §8.19.3.1.2, p. 699, with Eq. 1083, p. 704

- `refused` **(chosen)**: Such an installation is refused.
- `limited`: The boiler works at 100 °C. The domain excludes this.

In 2012: Eq. 1114, p. 682, has a lower limit only too. The default for the highest temperature was 70 °C.

Status: The text itself settles it.

### Does a boiler that is always connected to the pipes lose heat in every hour of rest?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `boiler-that-stays-connected` · idraccord_gnr in Table 114, p. 695, with §8.19.3.4.3, p. 707, and sheet 8.20, pp. 723–724

- `no-effect` **(chosen)**: The input has no effect. A boiler loses heat only in the first hour without work.
- `always-losses`: Yes. In the later hours of rest it loses the heat of a boiler at the temperature of the water of that hour, as Eq. 1150 of sheet 8.20 gives. This option covers the heating season only.

In 2012: Eqs. 1163 to 1175, pp. 695–696, have both cases for boilers too.

Status: No official answer known.

### What does the boiler lose in the first hour after the season if it heated the rooms just before?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `first-hour-after-the-heating-season` · Eq. 1089 and the sentence above it, p. 705

- `as-printed` **(chosen)**: Only the part that belongs to hot water. Without hot water in the hour before, nothing.
- `warm-from-heating`: The loss of a boiler that is still warm from heating, as Eq. 1105 gives in the season. Not calculated here.

In 2012: Eq. 1173, p. 696, multiplies by the same part and so gives the same.

Status: No official answer known.

### Is a low-temperature boiler a classic one?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `low-temperature-boiler` · Table 115, p. 699, and Table 120, p. 703, against type 101 in Table 111, p. 666

- `classic` **(chosen)**: Yes.
- `refused`: No. The sheet has no values for it.

In 2012: The low-temperature boiler has exactly the values of the classic one of 2020, 40 °C as the lowest temperature (p. 682) and the slopes and temperatures of Tables 113 and 114 (p. 685).

Status: No official answer known for 2020. The previous official text agrees.

### What if the correction for the temperature makes the power at part load larger than that at full load?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `part-load-power-above-full-power` · Eqs. 1082, 1086 and 1100, pp. 704–706

- `as-printed` **(chosen)**: Nothing special. The boiler cycles at every load, and never reaches the losses or the electricity of full load.
- `refused`: Such a boiler is refused.

In 2012: Page 686 has no test either. It compares the load with P_int itself.

Status: No official answer known.

### What did the boiler do before the first hour of the calculation?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `first-hour` · Eqs. 1089 and 1104 to 1107, pp. 705 and 707

- `nothing` **(chosen)**: Nothing. It is cold and loses nothing. Pass 0 for the heat and the part of the hour.
- `warm-up`: What a calculation of the hours before gives. Pass those values.

In 2012: Table 110, pp. 677–680, has no first values either.

Status: No official answer known.

### Which part of the losses goes through the walls if the boiler has both a fan and a damper in the flue?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `fan-and-damper` · Table 121, p. 708

- `damper` **(chosen)**: 1, that of the damper.
- `fan`: 0.75, that of the fan.

In 2012: Table 117, p. 697, is the same.

Status: No official answer known.

### Which cooling setpoint does a group without a cooling system have?

[How far a group is too cold or too warm in one hour](components/comfort-gaps.yaml), `setpoint-without-cooling` · Table 7, p. 72, and Eqs. 58, 59 and 61, pp. 76 and 77, with Eq. 30, p. 59, and pp. 978, 1399 and 1402

- `as-in-the-scenario` **(chosen)**: That of the scenario of its zone, as if it were cooled. zone-schedules gives it.
- `twenty-eight-in-homes`: 28 °C in homes and 26 °C elsewhere while the zone is occupied, as p. 978 recalls for cooling from the ground, in groups without a cooling system (p. 971). To calculate it, pass 28 in homes.
- `none`: None, so it is never too warm. To calculate it, use 0 for the four warm gaps.

In 2012: Table 7, p. 71, says as little. Figure 6, p. 75, draws the limits for a setpoint of 28 °C, where Figure 13, p. 76, now has 26 °C.

Status: Read from Eq. 30 and p. 1402. No official answer known.

### Which emitters can dry the air?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `emitters-that-dry-the-air` · pp. 527 and 546, with Table 81, p. 507

- `every-coil-in-room-air`: Every emitter that blows air of the room over a cold coil, also if its fans are counted elsewhere, for example in the power of an air conditioner. No formula changes. The caller gives such an emitter its coil too, with a Q_m_recirc of 0.
- `only-with-declared-fans` **(chosen)**: Only an emitter with local fans, whose Gest_VCV is not none in fans-of-the-emitters. No formula changes. The caller gives all others batterie none.

In 2012: Page 525 has the same words.

Status: No official answer known. Uncertain.

### How much air does a coil of constant temperature cool if the room is not warmer than the coil?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `coil-that-is-not-colder-than-the-room` · Eq. 822, p. 527

- `no-air` **(chosen)**: None.
- `as-printed`: The equation divides by zero if both are equal, and gives a negative flow if the room is colder.

In 2012: Eq. 885, p. 525, is the same.

Status: No official answer known. It hardly matters, because a design temperature is normally far below that of the room.

### Which temperature does a modulated coil have if no air passes?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `coil-without-air` · Eq. 820, p. 527

- `design-temperature` **(chosen)**: Its design temperature.
- `as-printed`: The equation divides by zero, so none.

In 2012: Eq. 883, p. 525, is the same.

Status: Ours. It does not change how much the air is dried.

### Can a coil of constant temperature cool more air than the fan moves?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `more-air-than-the-fan-moves` · Eq. 822, p. 527, with Eq. 814, p. 526

- `no-limit` **(chosen)**: Yes. The equation has no limit.
- `limit-of-the-fan`: No. The effective flow is at most that of the fan. An emitter without declared fans then cools no air.

In 2012: Eq. 885, p. 525, has no limit either.

Status: The formula as printed. No official answer known.

### Can an air conditioner use its own evaporator temperature instead of 9 °C?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `known-evaporator-temperature` · Eq. 817 and the text above it, p. 527, with Table 81, p. 508

- `always-9` **(chosen)**: No. 9 °C holds for every one.
- `own-value`: Yes, if it is known. To calculate it, pass a hydraulic network with constant-departure, that temperature and a difference of 0.

In 2012: Eq. 880, p. 524, and Table 77, p. 506, print the same.

Status: No official answer known.

### Which design temperature has the coil if idgest_fr is 3?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `third-control` · Table 81, p. 509, which allows 1 to 3, against Eq. 818, p. 527

- `not-covered` **(chosen)**: None. The value does not occur when a network cools.
- `as-constant-departure`: The same as with a constant departure. To calculate it, pass constant-departure.

In 2012: Table 77, p. 508, and Eq. 881, p. 524, are the same.

Status: No official answer known.

### How many degree-hours are the high threshold?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `value-of-the-high-threshold` · Table 334, p. 1382, which gives 0 to infinity, and p. 1379

- `supplied-by-the-caller` **(chosen)**: The component asks for it, for each group.
- `no-limit`: There is none, and the lump sum keeps growing.

In 2012: Nothing comparable was found.

Status: The Guide RE2020 of the ministries and Cerema, version of September 2026, p. 88, says that it is the maximum of the regulation. The sheet itself gives no number.

### Does the sum replace the need everywhere?

[The need for cold of a group, with the drying of the air](components/cooling-need-with-drying.yaml), `who-uses-the-sum` · Eq. 828, p. 529, which keeps the name Qsys_fr

- `after-the-emitters` **(chosen)**: Only in what is calculated after it for the same hour.
- `in-the-fans-too`: Also where the sheet uses the name before, in Eqs. 812, 820 and 822. Not calculated here, because the drying follows from those equations.

Status: Settled by the order of the sheet.

### Do networks at rest count in the lowest departure temperature?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `networks-at-rest` · Eq. 916, p. 601, with Eqs. 868 and 869, p. 579

- `all-networks` **(chosen)**: Yes, with the temperature of their room.
- `only-those-that-run`: No.

In 2012: The same equation (Eq. 974, p. 582) and introduction (p. 572).

Status: No official answer known.

### Does the lowest flow of a network also count while that network is at rest?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `lowest-flow-of-the-others` · Eqs. 912 and 916, pp. 600 and 601, with Eq. 918, p. 602

- `all-networks` **(chosen)**: Yes. While one network runs, the lowest flows of all count.
- `only-those-that-run`: No. Then nothing passes by the emitters as long as each network keeps to its own lowest flow.

In 2012: The same equations (Eqs. 972 and 974, p. 582, and Eq. 976, p. 583).

Status: No official answer known.

### Does a restart of heating count as a restart for a cooling network?

[What the cooling networks of the groups pass on to the generation](components/cooling-pipes-between-groups.yaml), `restart-of-heating-too` · Eq. 888, p. 593, with Eq. 1006, p. 670

- `any-restart` **(chosen)**: Yes. A group has one mark for both.
- `cooling-only`: No. Pass 1 only if the restart in the group is one of cooling.

Status: No official answer known.

### What if a group is delivered with a little heating, such as one towel heater?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `group-with-some-heating` · The remark in bold on p. 1003, with article 45 of the arrêté du 4 août 2021

- `its-own-heating` **(chosen)**: It has heating, so it does not get the default. Its emitters then provide the whole heating of the group. See the reading rooms-without-heating of equivalent-emitter-of-a-group.
- `default-in-the-other-rooms`: The rooms without heating get the default convectors, beside the heating that is there. Table 265 would then not hold, because its convectors heat the whole group.

Status: No official answer known. Uncertain for a home where only the bathroom is heated.

### For which uses does the chapter hold?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `which-uses` · The word « résidentiel », p. 1003, with Table 4, p. 57

- `homes` **(chosen)**: Houses and collective housing, uses 1 and 2.
- `all-that-lodge`: Every use with the indicator of lodging in Table 4, so also hotels by night and care homes (uses 8, 9, 19 and 20).

Status: No official answer known on hotels and care homes. FAQ RE2020 038 only separates residential from other use.

### What if the ceilings of a group have different heights?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `rooms-of-different-heights` · Rat_s_ch and Carac_Haut_Plafond in Table 265, pp. 1017 and 1018, with p. 1012

- `one-emitter-per-height` **(chosen)**: The convectors under ceilings of one height count as one emitter, with their part of the floor area.
- `one-emitter-per-group`: There is one emitter with one height, as Table 265 describes. Give one element with the whole floor area, and decide which height holds, for example the mean or the greatest.

Status: No official answer known. No effect if all ceilings are below 4 m.

### Is there one default heater for the whole building, or one for each home?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `one-heater-or-several` · §8.33.4.4.3, p. 1013, and Tables 262, 264 and 266, pp. 1015 to 1018

- `one-for-all` **(chosen)**: One generation for all groups that need it, with the power of all convectors together.
- `one-per-home`: One for each home, with the power of that home. Calculate a generation for each.

Status: No official answer known. The electricity is the same as long as the power is enough in every hour and each group keeps its own season, see the reading way-of-connecting. If the power is not enough, one shared heater lets one home use the power that another leaves.

### What if the power that was entered is too low?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `enough-power` · The remark in bold on p. 1003, with Eqs. 1669 and 1670, p. 1015

- `calculate-with-it` **(chosen)**: Calculate with it. Heat that is missing is asked again in the next hour, and generation-totals counts those hours.
- `refuse-it`: Refuse a power that does not meet article R. 171-11 of the code de la construction et de l'habitation. That needs a calculation of the heat losses, which neither the chapter nor this specification has.

Status: No official answer known. Whoever enters the power answers for it.

### Which programmer has the default heating?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `which-programmer` · The chapter as a whole, with §8.5.3.1, p. 559

- `fixed-clock` **(chosen)**: Type 1, a clock with fixed times. The heating starts 2 hours before the end of a short absence, and 6 hours before that of a long one.
- `clock-with-room-control`: Type 2. It starts 4 hours before the end of a long absence, and 2 hours before that of a short one.
- `optimiser`: Type 3. It starts 1 hour before the end of a short absence, and up to 3 hours before that of a long one, by the weather.

Status: No official answer known. Uncertain. Types 1 and 2 differ only after an absence of more than 48 hours.

### What if a home without heating is delivered with cooling?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `cooling-in-the-same-home` · Is_emetteur_froid, Table 265, p. 1017, and iclim, p. 1008

- `keep-the-cooling` **(chosen)**: Describe the cooling as in any other home, with emitters of its own. The default convectors only heat.
- `no-cooling`: Leave it out. Page 1008 gives 0 for iclim, so the group is not cooled.

Status: No official answer known.

### Does the heat for the coils of an air handling unit count in the demand of a group?

[Heat and cold that one group asks of all its generators](components/demand-of-a-group-on-the-generators.yaml), `networks-of-air-handling-units` · Eqs. 999 and 2499, pp. 669 and 1389, with p. 656

- `counted` **(chosen)**: Yes. Their shared networks stand in the list like the others.
- `left-out`: No. Leave these networks out of the list.

Status: No official answer known. No effect on a house without such a unit.

### Do a heat pump and its backup heater work one after the other, or do they share the demand?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `heat-pump-and-backup` · p. 654, with Table 110, p. 658, §8.17.3.6, p. 673, and p. 537

- `one-after-the-other` **(chosen)**: One after the other, in cascade. The heat pump has number 1.
- `by-their-power`: They share every demand by their power, without priority.

In 2012: The same modes (p. 635) and the same rule for tanks (p. 652).

Status: No official answer known on how they share the demand. That the backup counts is answered by FAQ RE2020 230 of the ministry (20 October 2026).

### Does a heater for hot water work outside its months if there is demand?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `demand-outside-the-months` · The condition with “ou” and “et”, pp. 675 and 678

- `only-in-its-months` **(chosen)**: No. The months hold for every call. The demand passes to the next heater of a cascade.
- `demand-is-enough`: Yes, if “et” binds closer than “ou”, as is usual. The months then only decide whether it is calculated without demand.

In 2012: Neither the table (p. 635) nor the condition (pp. 655 and 659) has months. A demand is enough.

Status: No official answer known.

### In which months can a heater for rooms and hot water make hot water?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `months-of-a-heater-for-both` · Table 110, p. 657, with pp. 675 and 678

- `all-year` **(chosen)**: In all months. The value is only for a heater for hot water alone.
- `as-entered`: In the months that are entered, as for a heater for hot water alone.
- `in-no-month`: In none. The value does not exist for such a heater, so the 0 with which the page starts remains.

In 2012: There is no such value (p. 635).

Status: No official answer known.

### Which power of a heat pump counts for its part of a shared demand?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `power-of-a-heat-pump` · Table 110, p. 657, with Eqs. 1017 and 1018, p. 674

- `one-nominal-power` **(chosen)**: The one nominal power that is entered for the heater, the same in every hour and for both services.
- `power-of-the-hour`: The heat that it can give at the temperatures of the hour. This is not calculated here.

In 2012: The same one value (p. 635).

Status: No official answer known.

### Without priority, who gives the part of a heater that cannot work in this hour, or that is too weak for it?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `part-of-a-heater-that-is-off` · Eqs. 1018, 1020 and 1026, pp. 674, 675 and 677, with Eq. 1028, p. 677

- `nobody` **(chosen)**: Nobody in this hour. The part of each heater depends only on the nominal powers, and what is missing is asked again in the next hour.
- `the-others`: The other heaters, by their power. This is not calculated here.

In 2012: The same equations (Eqs. 1068, 1070 and 1071, pp. 655 to 657).

Status: No official answer known.

### What is the order if no heater has number 1?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `order-that-does-not-begin-with-1` · The first line of each loop, pp. 678 and 680

- `lowest-first` **(chosen)**: The heater with the lowest number comes first.
- `nobody-works`: The loop begins with number 1, so without it no heater is called. This is not calculated here.

In 2012: The loop for hot water names number 1 (p. 659), the one for heating does not (p. 660).

Status: No official answer known.

### What happens in a cascade if two different heaters have the same number?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `two-heaters-with-the-same-number` · The last line of each loop, pp. 679 and 681

- `refused` **(chosen)**: It is refused. Give them different numbers.
- `one-is-passed-over`: The loop goes on with the next higher number, so one of the two never works. This is not calculated here.

In 2012: The same words (pp. 660 and 661).

Status: No official answer known.

### Do the networks of air handling units take part?

[Share of one group in what a boiler room is asked for](components/demand-shares-of-a-generation.yaml), `networks-of-air-handling-units` · Eqs. 990 to 1001, pp. 666 to 669, with p. 656

- `counted` **(chosen)**: Yes. They stand in the list like the others.
- `left-out`: No. Leave them out of the list. The other networks then get all the energy.

Status: No official answer known. No effect without such a unit.

### What is the efficiency when no energy is taken from the network?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `efficiency-without-demand` · Eq. 1477, p. 939

- `as-printed`: Zero divided by zero. There is no result.
- `zero` **(chosen)**: 0.
- `one`: 1, because nothing is lost.

In 2012: Eq. 1314, p. 886, is the same.

Status: No official answer known.

### May a network have its own temperature and coefficients, for example water at 70 °C?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `other-networks` · Table 246, pp. 935–936, against Tables 247 and 248, pp. 938–939

- `tables-only` **(chosen)**: No. The kind of network and the class of insulation decide the three values.
- `own-values`: Yes. Table 246 lists the three as parameters with limits of 0 and infinity. This component has no input for them.

In 2012: Tables 193 to 195, pp. 882–886, are the same.

Status: No official answer known.

### What is the load for heating if hot water took the whole hour?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `no-time-left` · Eq. 1470, p. 937, with p. 677

- `refused` **(chosen)**: There is no run. The formula divides by 0.
- `load-of-zero`: The load and all energies are 0, and the whole demand is left over. This is not calculated here.

In 2012: Eq. 1307, p. 884, divides by it too.

Status: Page 677 settles it.

### Do the default ducts of a house grow with the extra flow?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `ducts-of-a-house` · Eqs. 760 and 761, p. 465, against Eq. 421, p. 339, and Table 60, p. 340

- `as-printed`: Yes. Equations 760 and 761 replace the area by living area, with the 0.05 m² per m³/h of other buildings.
- `by-living-area` **(chosen)**: No. The area stays 0.05 m² per m² of living area, or what the project gives.
- `in-proportion`: Yes. The area by living area grows as that of Eqs. 760 and 761 does compared with that of Eqs. 424 and 425. An area given by the project stays.

Status: No official answer known.

### Do Eqs. 760 and 761 also replace an area that the project gives?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `ducts-given-by-the-project` · p. 465, against p. 339

- `always`: Yes, also where the extra flow is not above the high flow.
- `where-the-extra-flow-is-larger` **(chosen)**: For the terminals whose extra flow is above their high flow. The others keep the area that the project gives.
- `keep-the-area`: No. An area given by the project stays.

Status: The sentence on p. 465. No official answer known.

### At which outdoor temperature does the power of the first system count?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `power-at-which-temperature` · Tables and notes on pp. 540 and 541

- `at-the-design-temperature` **(chosen)**: At the design temperature, like the power needed.
- `nominal`: The nominal power. To calculate it, pass that. For a heat pump it is higher, and can lead to another column.

Status: No official answer known. The figures support the choice.

### Which column counts if the ratio is exactly halfway, at 0.4, 0.6 or 0.8?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `halfway-between-two-columns` · p. 541, which asks for the nearest column, without interpolation

- `lower-ratio` **(chosen)**: That of the lower ratio.
- `higher-ratio`: That of the higher ratio.

Status: Ours. No official answer known.

### Which shares hold if the first system has more than 0.9 of the power needed, or even more than all of it?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `more-power-than-the-table` · Tables on pp. 540 and 541, with the definition on p. 536

- `highest-column` **(chosen)**: Those of the column for 0.9, however large the ratio.
- `no-shares-from-1`: The same up to 1. From 1 on the first system can do without the second, and the text gives no shares. To follow it, do not run the component for such rooms.

Status: No official answer known.

### Which shares hold if the first system has less than 0.3 of the power needed, or less than 0.5 for backup-for-cold-weather?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `too-little-power` · p. 541, twice

- `none` **(chosen)**: The text gives none, so the component refuses.
- `swap-the-two`: The other system is then the base. To calculate it, exchange the two.
- `base-and-backup-below-half`: From 0.3 to 0.5 a system with help in cold weather gets the shares of base-and-backup. To calculate it, pass that way of working.

Status: No official answer known.

### Do the shares for help in cold weather also hold if both systems get their heat from the same generation?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `one-heat-source` · p. 537, §8.2.6.1.2

- `not-then` **(chosen)**: No. The order of the generators inside the generation already decides which of them provides the heat. Describe the emitters without shares for this, and do not run the component.
- `always`: Yes, in every case.

Status: The text supports the choice.

### Do the shares also hold for cooling?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `shares-for-cooling` · The heading of §8.2.6, p. 536, and §8.2.1, p. 530

- `heating-only` **(chosen)**: No. The text gives none for cooling.
- `cooling-too`: Yes, with the same numbers. To calculate it, pass the results as Rat_t_fr.

Status: No official answer known.

### How do the rooms that the stove does not serve enter the shares?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `rooms-out-of-reach` · The tables on pp. 533, 534 and 536, against the rule on rooms above 100 m², pp. 532 and 536

- `as-a-fourth-part` **(chosen)**: As a part of their own, with an emitter that heats them alone. The areas are divided by the whole group.
- `as-printed`: They are left out of the sum below the line. In a house with such rooms the shares then add up to more than 1.

Status: No official answer known. Pages 518 and 1424 support the choice.

### If more than 100 m² are in reach, which rooms does the stove serve?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `more-than-100-m2-in-reach` · p. 532, with pp. 533, 534 and 536

- `whole-rooms` **(chosen)**: Whole rooms, up to 100 m² together with part A. Whoever describes the house chooses them, and passes the others as S_hors.
- `by-area`: Exactly 100 m². To calculate it, pass 100 m² less S_A as S_B, and the rest as S_hors.

Status: No official answer known.

### What is the share of a wood stove with a thermostat in rooms that have no other heater?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `part-b-without-another-heater` · §8.2.4.1, p. 533, with p. 532

- `all-of-it` **(chosen)**: All of the heat of those rooms. Pass their area as part of S_A.
- `not-covered`: The text gives no shares for such a house.
- `half-all-the-same`: Half, as the table has for part B. The other half is then provided by nobody. To calculate it, leave that emitter out of equivalent-emitter-of-a-group.

Status: No official answer known.

### What if there is another heater, or a connection for one, in the room of a wood stove with a thermostat?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `heater-in-the-day-room` · Part A on p. 533

- `not-covered` **(chosen)**: The room is then not part A, and the text gives no shares.
- `shares-by-hand`: Take the shares of a wood stove without a thermostat, for which p. 534 has another heater in part A. To calculate it, pass wood-by-hand.
- `ignored`: Take the shares of p. 533 all the same.

Status: No official answer known.

### What if a wood stove with a thermostat provides no more than the other emitters together?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `wood-that-is-not-the-main-heating` · The condition on p. 533

- `same-shares` **(chosen)**: The shares stay the same, and wood is not the main energy.
- `not-allowed`: The table does not apply. The text gives no other one.
- `shares-by-hand`: Take the shares of p. 534, where the stove is only a help. To calculate it, pass wood-by-hand.

Status: No official answer known.

### What are the shares in a house with two stoves?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `second-stove` · pp. 532 and 536, which allow another stove above 100 m²

- `one-run-for-each` **(chosen)**: Run the component for each stove, with the rooms of the other in S_hors. Use the shares of parts A and B of both runs, and count the bathrooms once.
- `not-covered`: The text gives no shares.

Status: No official answer known.

### Is a stove with automatic control, as sheet 8.2 describes it, the same as a stove with a room thermostat in sheet 8.1?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `two-names-for-the-control` · p. 532 against Table 88, p. 518

- `same` **(chosen)**: Yes. The kind of stove gives both the shares here and the variation in time there.
- `asked-apart`: No. Page 532 also asks that the stove can be stopped by hand. A stove with a thermostat and without such a stop then has the shares of wood-by-hand, and still 2 K in Table 88. To calculate it, choose stove_control apart from poele.

Status: No official answer known.

### Do the limits for warm air units without ducts also hold for a stove?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `limits-of-an-air-unit` · §8.2.3.1, p. 531, against §8.2.4 and §8.2.5, pp. 532–536

- `not-for-stoves` **(chosen)**: No. Only the limit of 100 m² holds, which the sections on stoves repeat.
- `for-stoves-too`: Yes. A stove then helps to heat at most one storey above its own, and must be able to give 1.3 times the need of part A at the design temperature, or it serves only its own room. To calculate it, move the other rooms to S_hors.

Status: No official answer known.

### Which shares does a wood stove have in a flat?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `wood-stove-in-a-flat` · The table on p. 530 and the heading of §8.2.4, p. 532

- `not-covered` **(chosen)**: The text gives none.
- `shares-of-a-house`: The same as in a house. To calculate it, run the component for the flat.

Status: No official answer known.

### How do the rooms that the unit does not heat enter the shares?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `rooms-out-of-reach` · The table on p. 532, against the limit of 100 m² on p. 531

- `as-a-fourth-part` **(chosen)**: As a part of their own, with an emitter that heats them alone. The areas are divided by the whole group.
- `as-printed`: They are left out of the sum below the line. In a home with such rooms the shares then add up to more than 1.

Status: No official answer known. Page 531 supports the choice.

### Do the bathrooms count in the 100 m² that a unit can heat?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `bathrooms-in-the-limit` · p. 531

- `not-counted` **(chosen)**: No. Only parts A and B together are limited to 100 m².
- `counted`: Yes. To calculate it, move rooms from S_B to S_hors until S_A, S_B and S_SDB together are at most 100 m².

Status: No official answer known.

### What are the shares if one group holds several flats, each with a unit?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `several-homes-in-one-group` · p. 531, which divides by the area of the group, with the table on p. 530, which allows flats

- `scaled-to-the-group` **(chosen)**: Run the component for each flat, and multiply its results Rat_s, Rat_ch_air and Rat_ch_autres by the area of the flat divided by that of the group. The shares of all flats then add up to 1.
- `one-run-for-all`: Run it once with the areas and powers of all flats added up. This works only up to 100 m² in total.

Status: No official answer known. The definition on p. 531 supports the choice.

### What is the share of the unit in a room that has no other heater and no connection for one?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `part-b-without-another-heater` · §8.2.3, pp. 531 and 532

- `not-covered` **(chosen)**: The text gives none.
- `all-of-it`: All of the heat. To calculate it, add its area to S_A.

Status: No official answer known.

### How do several units in one home count, each in its own room?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `several-units` · §8.2.3, pp. 531 and 532, which speak of one unit

- `one-part-a`: Together. Part A is all rooms with a unit, and 100 m² is the limit for each unit. Up to 100 m² in total this component can calculate it.
- `one-run-for-each` **(chosen)**: Apart. Run the component for each unit, with the rooms of the others in S_hors. Use the shares of parts A and B of every run, and count the bathrooms once. Rat_ch_autres of such a run also counts the other units.

Status: No official answer known.

### If the unit stands twice in the list of emitters, how much power and air do its fans have there?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `unit-in-two-lines` · The table on p. 532, which has two columns for one unit, with Eqs. 812 and 815, pp. 525 and 526

- `divided`: Divide the electric powers and the air flows of its fans between the two lines, in proportion to Rat_s times Rat_t.
- `one-line` **(chosen)**: Give the unit one line, with a Rat_s_ch of Rat_s_A + Rat_s_B and a Rat_t_ch of Rat_ch_air divided by that sum. Its fans then count once.
- `twice`: Give both lines the whole values. The fans then count twice.

Status: Settled by p. 532. The formula for one line is algebra.

### Do the shares also hold when the unit cools?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `shares-for-cooling` · §8.2.1, p. 530, against Table 81, p. 509, which has Ratt for cooling

- `heating-only` **(chosen)**: No. For cooling the unit counts in the rooms where nothing else cools, with a share of 1, and the text does not say how far it reaches.
- `cooling-too`: Yes, with the same numbers. To calculate it, pass the results as Rat_s_fr and Rat_t_fr. A part of the cold of part B then has no emitter.

Status: No official answer known.

### A shared hot water loop can have an electric heater of its own. Who bears its electricity if the generation has several loops?

[Energy of a boiler room, shared among the groups that it serves](components/energy-of-a-generation-by-group.yaml), `heater-in-a-shared-loop` · Eq. 1057, p. 688, with the sentence on p. 687, and Eq. 1486, p. 949

- `all-groups` **(chosen)**: All groups that get hot water from the generation, by their demand.
- `groups-on-that-loop`: Only the groups on that loop. The text does not say in which proportion.

Status: Follows from the two equations. No official answer known.

### Who bears the energy that a heat pump on a water loop uses for hot water?

[Energy of a boiler room, shared among the groups that it serves](components/energy-of-a-generation-by-group.yaml), `hot-water-from-a-water-loop` · Eq. 1486, p. 949, beside Eqs. 1484 and 1485, and Eqs. 1489 to 1491, p. 950

- `shared` **(chosen)**: All groups, by their demand for hot water, as Eq. 1486 has it for all hot water.
- `its-own-group`: The group to which the machine belongs, as for heating and cooling.

In 2012: The same three equations (Eqs. 1321 to 1323, p. 895).

Status: No official answer known. No effect if these machines make no hot water.

### What is the electricity for light of a group?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `light-of-a-group` · Eq. 2510, p. 1391, which adds a value of each group that no equation gives

- `input-of-the-sheet` **(chosen)**: Wecl, which Table 337 lists as the use of light of the group.
- `nothing`: It is not defined. Count only the light of car parks and of halls and stairs.

In 2012: Eq. 319, p. 226, adds the light of the group straight from the hourly value.

Status: Settled by Table 337.

### Which use gets the electricity that a boiler takes for its own fan and controls?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `own-electricity-of-a-generator` · Sheet 13.4, which does not name it. Table 338, p. 1389, and Eq. 2505, p. 1390

- `use-that-it-serves` **(chosen)**: To heating, cooling or hot water. Give it as electricity with that poste.
- `pumps`: To the pumps. Give it with the networks of pipes.

In 2012: Eq. 312, p. 224, has networks of pipes only too.

Status: Settled by Annexe II.

### What is the share of the horizontal windows?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `share-in-the-roof` · The sentence above Eq. 2395, p. 1361, which has no equation for it, and Eqs. 272 to 281, pp. 278–280

- `all-roof-windows` **(chosen)**: That of all windows below 60°, which Eq. 281 calls horizontal.
- `flat-only`: That of the windows at 0°, as Eq. 280 has it for a group. Not calculated here, because group-windows does not give their area.
- `none`: There is none. The text defines four shares. Ignore Part_baies_horiz_zn then.

In 2012: Page 161 has four shares and no horizontal one.

Status: No official answer known.

### Is the leak in Eq. 2400 the value that was entered, or the one after the corrections for sampling and remaining work?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `which-permeability` · Eq. 2400, p. 1361, against p. 153, which uses the same symbol for the value entered

- `after-the-corrections` **(chosen)**: The one with which the calculation goes on, after the factor 1.2 and the addition of 0.3. It is the output of zone-wind-leaks.
- `as-entered`: The measured value. To calculate it, pass Q_4Pa_mesure.

In 2012: Eq. 194, p. 163, has the same symbol and another formula: the inverse of a sum of inverses. For two equal groups that leak 0.6 it gives 0.15. Eq. 2400 is a mean weighted by area and gives 0.6.

Status: No official answer known.

### What are the areas of the categories in a zone that is not a home?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `categories-outside-homes` · Eq. 2387, p. 1360, which starts with the condition that the use is 1 or 2 and has no other branch

- `as-printed`: The text gives none. This component returns 0 then.
- `every-use` **(chosen)**: The same sums.

In 2012: Eqs. 173 and 174, p. 160, have both branches, each with the area that belongs to the use.

Status: No official answer known for 2020. The previous official text prints the sums for every use.

### What are the shares of a zone without windows, and the air tightness of one without walls, roof and windows?

[Areas, windows and air tightness of a zone](components/envelope-of-a-zone.yaml), `nothing-to-divide-by` · Eqs. 2395 to 2398 and 2400, p. 1361

- `undefined`: They have no value, because the equations divide by 0. Such a zone is then refused.
- `zero` **(chosen)**: They are 0.

In 2012: Eqs. 180 to 183, p. 161, divide by the same area and do not help.

Status: No official answer known.

### Which column of Table 84 holds for a ceiling of exactly 8 m?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `ceiling-of-eight-metres` · Table 84, p. 515

- `last-column`: The last, with the higher ceilings.
- `third-column` **(chosen)**: The third, with those from 6 m.

In 2012: Table 80, p. 514, has the same headings and values.

Status: No official answer known. Table 265 is about heating only, so for cooling the choice rests on likeness.

### Which height counts if an emitter cools rooms with different ceilings?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `rooms-of-different-heights` · §8.1.3.1.3, p. 515, which speaks of the height of the room served

- `room-by-room` **(chosen)**: Each its own. Give the emitter once for every height, with the floor area of those rooms in Rat_s_fr.
- `one-height`: One height for the emitter, for example the average weighted by floor area. The caller works it out.

In 2012: The same sentence, p. 514.

Status: No official answer known. No effect if all ceilings are below 4 m, or with a justified value.

### Which share of convection has an emitter that Table 86 does not name, such as a radiator with cold water or a beam that also blows in fresh air?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `emitter-in-no-row` · Table 86, p. 517, against the classes on p. 515

- `nearest-row` **(chosen)**: The row of the emitters that cool in the same way. For every beam that is cold-beam, 0.80.
- `beam-that-blows-is-blown-air`: The same, but 0.95 for a beam that blows in air.

In 2012: Table 82, p. 515, has the same rows.

Status: No official answer known.

### What happens to a certified value between −0.4 K and 0?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `certified-value-above-the-limit` · §8.1.3.1.6, p. 517

- `refuse` **(chosen)**: It cannot be entered. The component refuses it.
- `lower-to-the-limit`: The limit is used instead. To calculate it, pass −0.4 K as delta_vt_own.

In 2012: Page 515 has no limit. Table 77, p. 507, allows up to 0.

Status: No official answer known.

### Does the limit of −0.4 K also hold for a tested value, before −0.5 K is added?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `limit-of-a-tested-value` · §8.1.3.1.6, p. 517

- `no-limit` **(chosen)**: No. The result is at most −0.5 K, which is beyond the limit.
- `before-the-addition`: Yes. The result is then at most −0.9 K. To calculate it, pass at most −0.4 K as delta_vt_own.

In 2012: Page 515 adds the same −0.5 K and has no limit.

Status: No official answer known.

### Does an emitter that heats and cools lose the same share behind it in both uses?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `one-back-loss-for-both` · Eq. 795, p. 517, with Eq. 810, p. 524

- `one-value` **(chosen)**: Yes. P_per is the value that equivalent-emitter-of-a-group calculates, also for an emitter that only cools.
- `each-its-own`: No. The surface resistance R_si inside R_i differs between a warm and a cold floor. Not calculated here.

In 2012: Page 515 also has one Pper for heat and cold, and Eq. 874, p. 522, uses it for both. It prints no formula for the loss.

Status: Settled by Eq. 810 for the one value. No official answer known on R_si.

### Is the 0.5 of the thermostat fixed, or a default that a project may replace?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `conventional-thermostat` · Table 81, p. 508, which gives limits and a conventional value, and §8.1.3.1.7, p. 518

- `fixed` **(chosen)**: Fixed, for every emitter.
- `default`: A default. An emitter could have its own value, from 0 to 1. Not calculated here.

In 2012: Page 516 has the same sentence, and Table 77, p. 507, the same limits.

Status: Settled by p. 518.

### What happens if the shares add up to more than 1?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `shares-above-one` · The sentence above Eq. 797, p. 520

- `refuse` **(chosen)**: The input is wrong, and is refused.
- `normalise`: Calculate Eq. 797 all the same. To do so, first divide each Rat_t_fr by the sum of the shares. Rat_em_eq_fr is then 1.

In 2012: Page 517 has the same sentence.

Status: No official answer known on what to do.

### What is the equivalent emitter of a group without any cooling?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `group-without-cooling` · §8.1.3.2, p. 520, with Eqs. 802, 807 and 809, pp. 521 to 524

- `all-zero` **(chosen)**: One with zeros only, as the text gives. The caller must see that it cools nothing.
- `none`: There is none, and the sheet is not applied for cooling. Not calculated here.

In 2012: Page 517 has the same sentence.

Status: No official answer known.

### Does an emitter that only heats count in Eq. 797 for cooling?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `emitters-that-only-heat` · Eqs. 797 and 798, p. 520, with idem_froid in Table 81, p. 506

- `left-out` **(chosen)**: No. Give it a Rat_s_fr of 0.
- `counted`: Yes, if a share for cooling was entered for it. List it with that share. Cold would then disappear, because Eq. 810 multiplies its part by 0.

In 2012: Eqs. 862 and 863, p. 517, have no condition either.

Status: No official answer known. The balance of heat supports the choice.

### Which column of Table 82 holds for a ceiling of exactly 8 m?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `ceiling-of-eight-metres` · Table 82, p. 514

- `last-column`: The last, with the higher ceilings.
- `third-column` **(chosen)**: The third, with those from 6 m.

In 2012: Table 78, p. 513, has the same headings and values.

Status: No official answer known.

### Which height counts if an emitter heats rooms with different ceilings?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `rooms-of-different-heights` · §8.1.3.1.2, p. 513, which speaks of the height of the room served

- `room-by-room` **(chosen)**: Each its own. Give the emitter once for every height, with the floor area of those rooms in Rat_s_ch.
- `one-height`: One height for the emitter, for example the average weighted by floor area. The caller works it out.

In 2012: The same sentence, p. 512.

Status: No official answer known. No effect if all ceilings are below 4 m.

### Is a hot water radiator a radiant emitter (class B3) or one of the other cases (class C)?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `class-of-a-water-radiator` · List of classes, p. 513, and Table 85, p. 515

- `B3` **(chosen)**: Radiant. The variation in space is 0.2 K under a ceiling below 4 m.
- `C`: One of the others. It is 0.4 K.

In 2012: The same list, p. 512, and the same table, p. 514.

Status: No official answer known. Uncertain.

### Which share of convection has a gas stove?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `convection-of-a-gas-stove` · Table 85, p. 515, which names inserts and wood stoves, and §8.2.5, p. 535

- `as-a-wood-stove` **(chosen)**: 0.50, the row floor-or-stove.
- `as-warm-air`: 0.95, the row warm-air.

In 2012: The table has the same rows, p. 514.

Status: No official answer known.

### Which share of convection has an emitter that Table 85 does not name, such as a beam that heats?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `emitter-in-no-row` · Table 85, p. 515, against the classes on p. 513 and Table 86, p. 517

- `nearest-row` **(chosen)**: The row of the emitters that heat in the same way. For a beam that is warm-air, 0.95.
- `as-a-cold-beam`: For a beam 0.80, the value of Table 86 for cooling. Not calculated here.

In 2012: The table has the same rows, p. 514.

Status: No official answer known.

### Which variation in space has a stove or insert that heats more than two storeys?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `stove-on-three-storeys` · Table 83, p. 514, which has columns for one and two

- `as-two` **(chosen)**: 1.4 K, the value for two storeys. Enter 2 as levels.
- `refuse`: None. Such a stove cannot be described.

In 2012: Table 79, p. 513, has the same two columns.

Status: No official answer known.

### Which variation in time has a stove whose control is neither a room thermostat nor manual?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `other-control-of-a-stove` · Table 88, p. 518, with §8.2.4.1, p. 533

- `by-the-indoor-temperature` **(chosen)**: 2 K if it follows the indoor temperature by itself, as with a room thermostat. Otherwise 2.5 K, as with manual control.
- `always-manual`: 2.5 K for everything without a room thermostat.

In 2012: Table 84, p. 516, has the same two rows.

Status: No official answer known. It is a matter of 0.5 K.

### What happens to a certified value below that limit?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `certified-value-below-the-limit` · §8.1.3.1.6, p. 517

- `refuse` **(chosen)**: It cannot be entered. The component refuses it.
- `raise-to-the-limit`: The limit is used instead. To calculate it, pass the limit as delta_vt_own.

In 2012: Page 515 has no limit. Table 77, p. 507, allows no less than 0.

Status: No official answer known.

### Does the limit of 0.2 or 0.4 K also hold for a tested value, before 0.5 K is added?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `limit-of-a-tested-value` · §8.1.3.1.6, p. 517

- `no-limit` **(chosen)**: No. The result is at least 0.5 K, which is above both limits.
- `before-the-addition`: Yes. The result is then at least 0.7 or 0.9 K. To calculate it, pass at least the limit as delta_vt_own.

In 2012: Page 515 adds the same 0.5 K and has no limit.

Status: No official answer known.

### What is the back loss of an emitter of which only a part has outdoors or an unheated space behind it?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `floor-partly-over-a-heated-room` · §8.1.3.1.5, p. 517

- `two-emitters` **(chosen)**: Give the two parts as two emitters, each with its area and its own loss.
- `average`: One emitter with the average loss, weighted by area. The caller works it out and enters it through R_i and U_e.

Status: No official answer known.

### What does a heated wall or ceiling lose behind it?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `heated-walls-and-ceilings` · §8.1.3.1.5, p. 517

- `same-formula` **(chosen)**: The same product, with the resistance and the transmittance of that wall or ceiling.
- `nothing`: Nothing. To calculate it, set loses_behind to no.

In 2012: Page 515 has the same demand without a formula.

Status: No official answer known.

### Is the back loss smaller if an unheated space, and not outdoors, lies behind the emitter?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `unheated-space-behind` · Eq. 795, p. 517, whose heading puts outdoors, crawl space, ground and unheated room together

- `as-given` **(chosen)**: Only as far as U_e contains it. No other reduction is made.
- `with-the-reduction-factor`: Yes, by the factor b_therm of that space. To calculate it, pass U_e × b_therm as U_e.

In 2012: Page 515 prints no formula.

Status: No official answer known.

### Are the 0.5 of the thermostat and the −0.15 K of presence detection fixed, or defaults that a project may replace?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `conventional-values` · Table 81, p. 508, which gives each a column of limits and a conventional value, and §8.1.3.1.7, p. 518

- `fixed` **(chosen)**: Fixed, for every emitter.
- `default`: Defaults. An emitter could have its own values, within 0 to 1 for the first and without limits for the second. Not calculated here.

In 2012: Page 516 has the same sentence on 0.5, and Table 77, p. 507, the same limits. There was no presence detection.

Status: Settled by p. 518 for the 0.5. No official answer known for the −0.15 K.

### What happens if the shares add up to more than 1?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `shares-above-one` · The sentence above Eq. 797, p. 520

- `refuse` **(chosen)**: The input is wrong, and is refused.
- `normalise`: Calculate Eq. 797 all the same. To do so, first divide each Rat_t_ch by the sum of the shares. Rat_em_eq_ch is then 1.

In 2012: Page 517 has the same sentence.

Status: No official answer known on what to do.

### What is the equivalent emitter of a group without any heating?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `group-without-emitters` · §8.1.3.2, p. 520, with Eqs. 802, 809 and 810, pp. 521 and 524

- `all-zero` **(chosen)**: One with zeros only, as the text gives. The caller must see that it heats nothing.
- `default-electric`: In a home that is delivered without any heating, the electric convectors of chapter 8.33. Take the inputs of this component from default-heating-of-a-home.

In 2012: Page 517 has the same sentence.

Status: For homes, FAQ RE2020 038 of the ministry (5 February 2026) asks for the default heating of chapter 8.33, so for the other option. The zeros are what p. 520 gives, and hold for other buildings. Both stand, and default-heating-of-a-home covers the homes.

### Does an emitter that only cools count in Eq. 797 for heating?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `emitters-that-only-cool` · Eqs. 797 and 798, p. 520, with idem_chaud in Table 81, p. 506

- `left-out` **(chosen)**: No. Do not list it, or give it a Rat_s_ch of 0. Both give the same.
- `counted`: Yes, if a share for heating was entered for it. List it with that share. Heat would then disappear, because Eq. 810 multiplies its part by 0.

In 2012: Eqs. 862 and 863, p. 517, have no condition either.

Status: No official answer known. The balance of heat supports the choice.

### How does a mass per hour and a height give a power?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `mass-on-the-escalator` · Eq. 2321, p. 1316, against Eqs. 2311 to 2314, p. 1314

- `work-of-the-hour` **(chosen)**: The work to lift this mass by this height, divided by the hour and by the efficiency.
- `standing-on-it`: The mass of the whole hour stands on the machine all the time, as M in Eqs. 2311 to 2314 with the slope and the speed. The height does not count.
- `without-the-hour`: The mass times gravity times the second argument of Eq. 2321, taken as W. That is the work of an hour done in one second.

Status: Algebra. No official answer known.

### Is the mass M carried up and again down, or half of it each way?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `up-and-down` · Step 1, p. 1314, and Eqs. 2318 and 2321, pp. 1315 and 1316

- `whole-each-way` **(chosen)**: All of it up, and as much down.
- `half-each-way`: Half of it up and half of it down.

Status: No official answer known.

### In which hours are the escalators at rest?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `when-closed` · Page 1315, and step 4, pp. 1316 and 1317

- `no-traffic` **(chosen)**: When T(h) is 0, so nobody rides.
- `nobody-in-the-zones`: When the timetable of occupation says that all zones with C = 1 are empty.

Status: Settled by p. 1315, if the two timetables agree.

### What is Pslowspeed for the two directions?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `slow-speed-by-direction` · Eqs. 2312 and 2314, p. 1314, and Table 318, p. 1311

- `by-direction` **(chosen)**: One value for the machines up and one for those down, as for Pnoload.
- `one-number`: One number for both. To calculate it, give it twice.
- `one-for-all`: One number for all machines together. To calculate it, give half of it for each direction.

Status: No official answer known.

### What if only some of the machines slow down?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `some-machines-slow-down` · Steps 2 and 4, pp. 1315 and 1316, with Eqs. 2311 to 2314, p. 1314

- `add-up` **(chosen)**: Add up what each machine takes when it is empty. Give Slowspeed yes, and as Pslowspeed the low power of those that slow down plus the Pnoload of the others, for each direction.
- `not-covered`: The method covers only buildings in which all machines are alike.

Status: No official answer known.

### How much warmer than the tank is the fluid of the heater?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `rise-through-the-exchanger` · Step 1, p. 1149, and step 3, p. 1161

- `as-in-2012` **(chosen)**: By the heat that passes in the hour, divided by the coefficient UA. That heat is what is asked, and at most what the machines can give.
- `all-that-is-asked`: By the heat that is asked, divided by UA, also if the machines cannot give that much.
- `while-the-machine-runs`: By the greatest power divided by UA, whenever heat is asked. A machine that goes on and off passes that power as long as it runs, also when it runs for a few minutes only.
- `nothing`: Not at all. The heater meets the temperature of the tank.

In 2012: The formula as we use it (Eq. 1496, p. 990), beside the same words and the same figure as in 2020 (pp. 993 and 994).

Status: No official answer known for 2020. The previous official text prints the formula.

### Which coefficient UA has an exchanger for which none is entered, as for a heat pump water heater?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `coefficient-that-is-not-known` · Figure 197, p. 1150, and the data of sheet 9.22, pp. 1270–1271 and 1279–1280

- `from-the-volume` **(chosen)**: The one of 2012, a straight line through 1200 W/K at 200 litres and 12000 W/K at 2000 litres.
- `fixed`: 800 W/K for every tank.
- `must-be-entered`: The text has no value, so the calculation stops without one. Do not use unknown.

In 2012: The formula and its four numbers (Eq. 1497, p. 990). Table 219 (p. 989) also has a constant UAhx of 800 W/K, which no formula there uses.

Status: No official answer known for 2020. The previous official text prints the formula.

### Does the straight line also hold for a tank below 200 or above 2000 litres?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `volume-outside-the-two-tanks` · Eq. 1497 of 2012, p. 990

- `line-goes-on` **(chosen)**: Yes.
- `value-of-the-nearest-tank`: No. A smaller tank has 1200 W/K and a larger one 12000 W/K.

In 2012: No limit is printed (pp. 989 and 990).

Status: No official answer known.

### Which volume gives the coefficient if there is a backup heater too, in the same tank or in a second one?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `volume-that-counts` · Vtot in Table 219 of 2012, p. 989, with the kinds of assembly on p. 1155 of 2020

- `whole-tank-of-the-exchanger` **(chosen)**: The whole volume of the tank in which this exchanger stands. Two exchangers in one tank have the same coefficient.
- `part-that-the-heater-warms`: Only the part above the exchanger. Pass that volume as V_tot.
- `both-tanks`: The volume of the main tank and the second tank together. Pass the sum.

In 2012: The sheet names the main heater and the backup together, with one formula (pp. 989 and 990).

Status: No official answer known.

### The power of a heat pump depends on the temperature that is sought here. At which temperature is P_max taken?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `temperature-of-the-greatest-power` · Pmax in Table 219 of 2012, p. 989

- `of-the-tank` **(chosen)**: At theta_b_moy_ech, the temperature of the tank at the exchanger. Run heat-pump-at-full-load twice.
- `of-the-result`: At theta_aval itself. Repeat this component and heat-pump-at-full-load until theta_aval no longer changes.
- `of-the-hour-before`: At theta_aval of the hour before.

In 2012: The same order (p. 993), and no word on this question.

Status: No official answer known.

### Does P_max contain the limits of the machine, those of its temperatures and that of the extracted air?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `limits-of-the-machine` · Pmax in Table 219 of 2012, p. 989, with Eqs. 1291 and 1296, pp. 813 and 814

- `with-the-limits` **(chosen)**: Yes. P_max is 0 if the machine may not work at these temperatures, and with extracted air it is the smaller of Pfou_pc_brut and Pfou_source_amont_maxi, both at theta_b_moy_ech.
- `without-the-limits`: No. P_max is always Pfou_pc_brut.

Status: No official answer known.

### Is theta_aval the mean temperature of the fluid of the heater, or that of the fluid when it leaves the heater?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `mean-or-hottest-fluid` · The words “température de fluide primaire”, p. 1149

- `mean` **(chosen)**: The mean of what leaves the heater and what returns.
- `leaving`: That of the fluid that leaves. It is warmer than the mean by half the difference between the two. Not calculated here, because no page gives that difference for a tank.

In 2012: Table 219 calls it only the downstream temperature of the heater (p. 989).

Status: No official answer known.

### Does a heat pump water heater, whose refrigerant pipe is wound around the tank, have this exchanger too?

[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml), `condenser-of-a-water-heater` · p. 1147, with pp. 1155 and 1269

- `yes` **(chosen)**: Yes, like a heat pump that warms a coil with water.
- `no`: No. Its fluid is not water. Use theta_b_moy_ech as theta_aval.

Status: No official answer known.

### Does the function depend on whether people are there, or on whether the heating or the cooling runs?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `other-conditions` · The title of Figure 81, p. 467, and Table 75, p. 462, against Eq. 766, p. 466

- `no-other-condition` **(chosen)**: No. Only the four factors of Eq. 766 count.
- `empty-rooms-only`: It runs only in hours without occupation. This needs the occupation of the zone, so it is not calculated here.
- `not-while-cooling`: It stops while the cooling system runs. This needs the state of the cooling, so it is not calculated here.
- `not-in-the-heating-season`: With codes 2 and 4 it stops while the groups are in their heating season. This needs that season, so it is not calculated here.

Status: No official answer known.

### Which hours must pass the test of Eq. 767?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `hours-that-are-tested` · Eq. 767, pp. 466 and 467

- `those-in-use` **(chosen)**: With code 1 the pair for the cooling season, with code 2 both pairs, otherwise none.
- `both-pairs`: With codes 1 and 2 both pairs. This is a matter of the domain, and no formula changes.

Status: No official answer known. It decides only which inputs are refused.

### Which temperature do the indoor settings refer to?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `temperature-of-the-sensor` · Table 75, p. 463, against Eqs. 771 to 774, p. 468

- `operative` **(chosen)**: The operative temperature. The settings are compared with it as they are.
- `as-the-sensor-sees-it`: That of a sensor, which may follow the air more than the walls. The sheet gives no conversion, so it is not calculated here.

Status: The equations support the choice. No official answer known.

### Do the ducts of a side without extra flow leak while the other side runs faster?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `leaks-of-a-side-that-stands-still` · Eq. 775, p. 468, against p. 339

- `as-in-other-hours` **(chosen)**: Yes. The leaks are the same in every hour.
- `none`: No. Ducts in which no air moves have no pressure.

Status: No official answer known.

### Do ducts leak at the extra flow if they carry no air in other hours?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `leaks-of-a-side-used-for-extra-flow-only` · Eq. 775, p. 468, against p. 339

- `none` **(chosen)**: No. The leaks are those of sheet 6.2, which are 0 there.
- `at-the-usual-pressure`: Yes. No formula changes here. The caller then calculates q_rep_fuites or q_souf_fuites by Eq. 419 or 420 with the pressure of Table 60.

Status: The pages lead to the choice. No official answer known.

### May the temperature at which the function stops lie above the one at which it starts?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `stop-above-start` · Eq. 774 and Figure 81, pp. 467 and 468

- `accept` **(chosen)**: Yes. The lower setting then has no effect. The function is on while the coldest group is at or above the upper one.
- `refuse`: No. Such settings are an error. This is a matter of the domain, and no formula changes.

Status: No official answer known. Such settings are probably a mistake of the project.

### Did the rooms call for cooling before the first hour of the year?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `first-hour` · Eq. 774, p. 468

- `False`: No. The value is 0.
- `True`: Yes. The value is 1. A state input changes, no formula.

Status: No official answer known.

### Which calculations use this sheet?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `calculations-that-use-it` · §6.5.1, p. 400, which names only the calculation of the C. No page of the sheet names Th-B or Th-D

- `consumption-and-summer` **(chosen)**: The electricity counts in the consumption. The air behind the fan is calculated in Th-C and in Th-D, for a machine that works on it. The Bbio uses nothing of it.
- `consumption-only`: Nothing of it is used in Th-D, not even the air behind the fan. No formula changes.
- `every-calculation`: The Bbio uses it too, because no equation has a condition. No formula changes.

In 2012: Page 431 names only the calculation of the Cep.

Status: No official answer known.

### Which density does the extracted air have?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `density-of-the-air` · ρi,g,prev in Eqs. 647 and 652 to 654, p. 408, and in Table 64, p. 401, against Eq. 656, p. 408

- `moist` **(chosen)**: That of Eq. 132 (p. 142), from the temperature and the humidity of the group at the end of the previous hour.
- `dry`: That of Eq. 656, which leaves out the humidity.
- `dry-at-20`: The same with the reference temperature of sheet 6.3, 20 °C (Table 61, p. 352).
- `one-hour-older`: The density that the air balance used one hour earlier, from the end of the hour before that. Not calculated here, because it needs an older state.

In 2012: Table 65, p. 432, has the same input, and pp. 435 and 436 give no formula for it.

Status: No official answer known.

### How humid is the extracted air?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `humidity-of-the-extracted-air` · §6.5.1, p. 400, and §6.5.3, p. 406, which announce humidities, against §6.5.3.4.1, p. 408, which has none

- `as-with-double-flow` **(chosen)**: As in sheet 6.3, the mean of the groups at the end of the previous hour, weighted by the mass that passes the fan. The leaks count as air of the group.
- `leaks-with-their-own-humidity`: The leaks outside the heated volume bring the humidity of the air around the ducts. Not calculated here, because no page gives that humidity.
- `not-given`: The sheet calculates no such value, so there is none. The other results are the same.

In 2012: The sheet on pp. 431 to 436 announces humidities (pp. 431 and 435) and has none for extraction on p. 436.

Status: No official answer known.

### What do the equations give for a group from which the system draws no air?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `group-without-air` · Eqs. 647 and 648, p. 408

- `as-printed`: They divide by the flow and have no value.
- `does-not-count` **(chosen)**: The group adds nothing to the mixture and pays nothing for the fan. Its two duct temperatures are then set to that of the group, which no result uses.

In 2012: Eqs. 766 and 767, p. 436, divide by the flow too.

Status: Algebra.

### Do the leaks have the density of the air of the group, or that of the colder or warmer air around the ducts?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `density-of-the-leaks` · Eq. 648, p. 408, which mixes volumes and does not mention density

- `same-density` **(chosen)**: That of the group. Mixing volumes is then the same as mixing masses.
- `own-density`: That of their own temperature, at the same share of water. Cold leaks weigh more. Only the mixture changes here, not the mass that passes the fan.

In 2012: Eq. 767, p. 436, is the same.

Status: No official answer known.

### What does a system give that draws no air from any group?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `system-without-air` · Eqs. 642, 647, 648, 652 and 653, pp. 407 and 408, which all divide by a flow

- `refused` **(chosen)**: It has no result. The caller leaves the system out.
- `power-only`: Equation 641 gives the power without any flow, so the fan keeps using it. Not calculated here, because Eq. 642 cannot divide it over the groups.

In 2012: Eqs. 761, 766, 767, 771 and 772, pp. 435 and 436, divide by a flow too.

Status: No official answer known.

### At which flow is the power of the fan entered, that of the outlets or that of the fan with excess and leaks?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `flow-of-the-fan-power` · Pventbase and Pventpointe in Table 64, p. 402, with the words above Eq. 430, p. 341

- `through-the-fan` **(chosen)**: The flow that passes the fan, with the excess Cdep and all leaks of the ducts. No formula changes. The caller takes the power of the fan at that flow, once with the normal and once with the high flow of the outlets.
- `asked-of-the-terminals`: The flow asked of the outlets, without excess and leaks. No formula changes. The caller takes the power at that flow, which is lower.

In 2012: Page 382 has the same words on the flow of the fan, and p. 432 the same names of the powers.

Status: No official answer known.

### Which calculations use this sheet?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `calculations-that-use-it` · §6.5.1, p. 400, which names only the calculation of the C. No page of the sheet names Th-B or Th-D

- `consumption-and-summer` **(chosen)**: Consumption, and the summer indicator Th-D for the air that it blows in. The Bbio does not. No formula changes.
- `consumption-only`: Only consumption. Th-D then has the imaginary system of the Bbio.

In 2012: Page 431 names only the calculation of the Cep.

Status: No official answer known.

### At which flow is the power of the fan entered, that of the inlets or that of the fan with excess and leaks?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `flow-of-the-fan-power` · Pventbase and Pventpointe in Table 64, p. 402, with the words above Eq. 430, p. 341

- `through-the-fan` **(chosen)**: The flow that passes the fan, with the excess Cdep and all leaks of the ducts. No formula changes. The caller takes the power of the fan at that flow, once with the normal and once with the high flow of the inlets.
- `asked-of-the-terminals`: The flow asked of the inlets, without excess and leaks. No formula changes. The caller takes the power at that flow, which is lower.

In 2012: Page 382 has the same words on the flow of the fan, and p. 432 the same names of the powers.

Status: No official answer known.

### What does the fan get if it takes its air from a sunspace or another buffer space?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `air-from-a-buffer-space` · Iclimatique in Table 64, p. 402, against Eqs. 657 and 658, p. 409

- `air-of-the-buffer-space` **(chosen)**: Air with the temperature of that space. The caller gives it as theta_an. The humidity stays that of the outdoor air.
- `outdoor-air`: Air with the outdoor temperature. No formula changes. The caller gives theta_ext.

In 2012: Table 65, p. 432, has the same words, and Eqs. 775 and 776, p. 437, name only the ground duct.

Status: No official answer known.

### Which density is ρair_souffle,prev?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `density-in-the-fan-and-the-ducts` · Eqs. 663 and 664, p. 410. Table 64 does not list it

- `supplied-air-of-the-hour-before` **(chosen)**: That of the air blown into the group, Eq. 670, one hour earlier.
- `fresh-air`: That of the fresh air in this hour, Eq. 662.
- `indoor-air`: That of the group at the end of the previous hour, Eq. 656.

In 2012: Eqs. 777 and 778, p. 437, have the same symbol, and the sheet has neither of the other two densities for supply.

Status: Read in the symbol. No official answer known.

### At which temperature does air weigh 1.2 kg/m³ in this sheet?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `reference-temperature` · θref in Eqs. 656, 662 and 670, pp. 408 to 410. Table 64 gives ρref but not θref

- `nineteen` **(chosen)**: At 19 °C, as in sheet 5.6 (Table 21, p. 141).
- `twenty`: At 20 °C, as in sheet 6.3 (Table 61, p. 352). The mass flow of Eq. 155 stays that of sheet 5.6.

In 2012: Table 65, pp. 432 to 434, has neither value.

Status: No official answer known.

### What does Eq. 664 give for a group into which the system blows no air?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `group-without-air` · Eq. 664, p. 410

- `as-printed`: It divides by the flow and has no value.
- `does-not-count` **(chosen)**: The group gets no air and pays nothing for the fan. Its supplied air has the temperature behind the fan, but there is none of it.
- `as-around-the-ducts`: The same, but its supplied air has the temperature around the ducts.

In 2012: Eq. 778, p. 437, divides by the flow too.

Status: Algebra.

### If several ducts of the system reach one group, is Eq. 664 calculated for each duct or once for the group?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `several-ducts-in-a-group` · Eqs. 664, 666 and 667, p. 410, against pp. 339 and 340

- `once-for-the-group` **(chosen)**: Once, with the area and the flow of all its ducts together. The caller gives one resistance, one share and one b for them.
- `each-duct`: For each duct. No formula changes. The caller gives each duct an entry of its own in the list of groups, with the temperature of its group, and mixes the air of these entries by mass flow afterwards.

In 2012: Eqs. 778, 780 and 781, p. 437, have no index of a duct either.

Status: No official answer known.

### What does a system give that blows no air into any group?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `system-without-air` · Eqs. 644, 663 and 671, pp. 407 and 410, which divide by a flow

- `refused` **(chosen)**: It has no result. The caller leaves the system out.
- `power-only`: Equation 643 gives the power without any flow, so the fan keeps using it. Not calculated here, because Eq. 644 cannot divide it over the groups.

In 2012: Eqs. 763, 777 and 785, pp. 435, 437 and 438, divide by a flow too.

Status: No official answer known.

### What density does the supplied air have before the first hour?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `first-hour` · ρair_souffle,prev in Eqs. 663 and 664, p. 410

- `supplied-by-the-caller` **(chosen)**: The component asks for it.
- `reference`: That of air at 19 °C, 1.2 kg/m³. No formula changes.

Status: No official answer known.

### With which density does Eq. 671 weigh the groups, if the ground duct needs the result before this system is calculated?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `temperature-for-the-ground-duct` · Eq. 671, p. 410, which prints ρair_souffle without the mark prev, with p. 409

- `this-hour` **(chosen)**: With that of this hour, as printed.
- `hour-before`: With that of the hour before, which is known when the duct is calculated.

In 2012: Eq. 785, p. 438, is the same.

Status: No official answer known.

### Which mass of fresh air does the ground duct get from this system?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `air-for-the-ground-duct` · The sentence above Eq. 658, p. 409, which names the flows of fresh air at the end of the previous hour, without a formula

- `mass-through-the-fan` **(chosen)**: The sum in Eq. 672, with the density of the air as it is blown in.
- `density-of-the-fresh-air`: The same volume with the density of the fresh air, Eq. 662.

In 2012: Page 437 has no density of the fresh air.

Status: No official answer known.

### Does the summer indicator Th-D use the installed ventilation, or the imaginary system of the Bbio?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `system-in-th-d` · §6.2.3, p. 331, which names the Bbio and consumption only, and pp. 28, 321, 342, 400, 456, 458, 461, 993 and 1397

- `installed` **(chosen)**: The installed one, as for consumption. This component applies.
- `as-the-bbio`: That of the Bbio. Use bbio-ventilation-flows and bbio-ventilation instead of this component.

Status: No official answer known.

### Does Cdep also multiply the mean flow Qvarepspec of an assessment, or does that flow already include the excess?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `excess-on-an-assessed-flow` · Table 58 and Eq. 412, p. 338, with note 4, p. 337

- `multiply` **(chosen)**: Cdep multiplies it like any other flow.
- `already-included`: It is included. Cdep is 1 for an outlet with such a flow.

In 2012: Page 377 has a note like note 4. In Table 59, p. 379, the third line covers all products with an assessment, not only those that follow humidity.

Status: No official answer known.

### Are the ducts free of leaks when their own outlet draws no air, or only when the whole network draws none?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `outlet-without-flow` · The condition qrep,dep = 0, p. 339, whose flow has the index of the group and the system

- `whole-network` **(chosen)**: Only when the network draws none. A fan that draws air through one outlet keeps all ducts under pressure.
- `each-outlet`: For each outlet by itself. No formula changes. The caller leaves the ducts of an outlet without flow out of A_cond_projet.

In 2012: Page 380 has the same condition.

Status: No official answer known.

### What if the formula for systems that follow humidity gives a normal flow below 0?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `negative-normal-flow` · The formula without a number, p. 332, with Table 56, p. 327, whose lower bound is 0, and note 4, p. 337

- `keep-it` **(chosen)**: Keep it. The weekly mean is then still the flow of the assessment.
- `at-least-0`: The normal flow is 0. The mean is then above that of the assessment.
- `refuse`: Refuse the data, because they contradict each other. Not calculated here.

In 2012: Page 374 says only that these flows follow from the assessment, and p. 377 has a note like note 4. Neither has the formula.

Status: No official answer known.

### Do attached houses get the default ducts of a house or those of collective housing?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `attached-houses` · Eqs. 421 and 424 and Table 60, pp. 339 and 340, which name "maison individuelle" and "bâtiment collectif", against Table 4, p. 57

- `as-a-house` **(chosen)**: Those of a house.
- `as-collective-housing`: Those of collective housing. No formula changes. The caller gives Usage_number 2.

In 2012: Table 61 and the title above Eq. 559, p. 381, print "Maison individuelle ou accolée", and so does Table 58, p. 377. This supports the choice.

Status: No official answer known for 2020. The previous official text names attached houses with houses.

### If a house has two separate extract systems in one group, does each get the default ducts for the whole living area?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `several-networks-in-a-group` · Eq. 421, p. 339, and the note on p. 340

- `each-system`: Yes. No formula changes. The caller gives every run the whole living area of the group.
- `shared` **(chosen)**: No. The systems share them by normal flow. No formula changes. The caller divides the living area of the group over the systems, in proportion to the normal flow of their outlets.

In 2012: Eq. 559, p. 381, has the same indexes and no note.

Status: No official answer known. For a house with two kitchens FAQ RE2020 233 of the ministry (11 December 2026) gives each system the living area of its part. That is evidence for the choice, not an answer.

### If one system serves several zones of collective housing, does the rule to share by floor area also change the air drawn out of each group?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `system-for-several-zones` · The first paragraph of chapter 6, p. 321, against §6.2.3, p. 331

- `fan-only` **(chosen)**: No. Each group keeps the flows of its own outlets. Only the power and the flow of the fan are shared.
- `all-flows`: Yes. No formula changes. The caller then gives each zone its part, by floor area, of the outlets of the whole system.

Status: No official answer known.

### Whose living area gives the ducts of a house with several groups?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `whose-living-area` · Eq. 421, p. 339, where SHAB has no index

- `group` **(chosen)**: That of the group. The groups together then have the ducts of the whole house.
- `dwelling`: That of the dwelling, divided over all its outlets by their normal flow. No formula changes. The caller then gives each group its part of the living area.
- `dwelling-in-each-group`: That of the dwelling, for every group. No formula changes. The caller then gives each group the whole living area.

In 2012: Eq. 559, p. 381, has the same indexes and no note.

Status: No official answer known.

### Can a project give its own Ratfuitevc and keep the default area of the ducts?

[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml), `own-share-with-default-area` · The two cases of Is_surf_cond_def, p. 339, against Table 60, p. 340

- `both-or-none` **(chosen)**: No. With the default area comes the default share.
- `separately`: Yes. No formula changes. The caller then chooses 0 for Is_surf_cond_def and gives the result of Eq. 421 or 424 as the area.

In 2012: Table 61, p. 381, has the same two words. Page 380 has no choice between default and own values.

Status: No official answer known.

### Does the cold that dries the air count in the need that sets the speed?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `need-to-dry-the-air` · Eq. 812, pp. 525 and 526, with Eq. 828, p. 529

- `without` **(chosen)**: No. Only the need of Eq. 810 counts.
- `with`: Yes, the sum of Eq. 828 counts. Not calculated here.

Status: Settled by the order of the sheet.

### Does a fan react to a need, or a restart, for a use that its emitter does not have?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `need-of-the-other-use` · Eq. 812, pp. 525 and 526

- `as-printed` **(chosen)**: Yes. A fan coil that only cools runs at low speed while the radiators heat, if its season is open.
- `own-use-only`: No. For the automatic controls only a need that the emitter can serve counts. For a restart this is not calculated here.

In 2012: Eq. 876, pp. 523 and 524, has no such condition either.

Status: No official answer known. No effect if every fan coil heats and cools.

### Are the 20 and −20 Wh/m² fixed, or defaults that a project may replace?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `conventional-thresholds` · Table 81, p. 507, which gives them as conventional values, with limits

- `fixed` **(chosen)**: Fixed, for every emitter.
- `default`: Defaults. An emitter could have its own thresholds. Not calculated here.

In 2012: Table 77, p. 506, has the same values and limits.

Status: No official answer known.

### Does the generation serve a group that gets its heat or cold only through an air handling unit?

[Share of each group in the heat that a boiler room gives off to the building](components/floor-area-shares-of-a-generation.yaml), `groups-reached-by-air-only` · Eq. 988, p. 666, with p. 656

- `served` **(chosen)**: Yes. List the group.
- `not-served`: No. Leave it out of the list. The other groups then get its part.

Status: No official answer known. No effect without such a unit.

### Which floor area of a group counts?

[Share of each group in the heat that a boiler room gives off to the building](components/floor-area-shares-of-a-generation.yaml), `which-floor-area` · Agr in Table 110, p. 658, and Eq. 988, p. 666

- `whole-group` **(chosen)**: The useful floor area of the whole group, as in the other sheets on heat.
- `served-part`: Only the part that the heaters of this generation serve, for example without a bathroom that has an electric radiator.

In 2012: The same symbol in Eq. 1040, p. 645.

Status: No official answer known.

### Is the default electric power that at nominal power, or that of every hour?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `auxiliaries-at-which-load` · Eq. 1124, p. 716, and Eq. 1137, p. 721

- `at-nominal-power` **(chosen)**: At nominal power, Waux,nom. It falls with the load to that at rest.
- `in-every-hour`: At every load. Pass it as Wveille_saisi too.

In 2012: Eq. 1189, p. 700, and Eq. 1148, p. 692, leave it open too.

Status: No official answer known.

### May the default be used when a declared value, multiplied by 0.8, is worse?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `default-better-than-declared` · The four ways, pp. 719–720

- `as-the-status-says` **(chosen)**: No. The status follows from what is known. A declared 90 % becomes 72 %, below the default of 80 to 84 % for a radiator.
- `best-of-both`: Yes. Pass the status default then.

Status: No official answer known.

### What is the default electric power of a radiant tube without a fan, or of a radiant panel?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `missing-default-electricity` · Table 128, p. 717

- `must-be-given` **(chosen)**: There is none. The value must be measured.
- `zero`: 0. Pass the status measured and the value 0.

In 2012: Table 124, p. 702, is the same.

Status: No official answer known.

### What is the electric power at rest if it is not known?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `unknown-electricity-at-rest` · Eq. 1124 and Table 128, pp. 716–717, with Wveille in Table 123, p. 712

- `must-be-given` **(chosen)**: There is no result.
- `zero`: 0. Pass 0.

In 2012: Table 124, p. 702, is the same.

Status: No official answer known.

### What does the appliance use outside the heating season?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `outside-the-season` · Eq. 1156, p. 724, with p. 677

- `nothing` **(chosen)**: Nothing. It is switched off.
- `as-at-rest`: The electricity of an hour without demand, with that of a pilot light.

Status: The text itself settles it, in sheet 8.17.

### Is a water heater that works alone connected all the time, or can it be shut off?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `connection-of-a-single-heater` · idraccord_gnr in Table 123, p. 711, and p. 724

- `isolated` **(chosen)**: It can be shut off, the default of the table. After one hour of rest it loses nothing more.
- `permanent`: It stays connected, and loses heat in every hour of the day.

In 2012: Page 696 has the same two cases, in the same words.

Status: No official answer known.

### Is a gas heater with a tank calculated as a heater that gives its heat at once, or with the sheets of the tanks?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `heater-with-a-tank` · Table 124, p. 715, and §8.20.3.7, p. 721, against p. 673

- `as-one-heater` **(chosen)**: As one heater, here. The loss at rest is that of the whole appliance, tank included.
- `tank-and-burner`: As a tank with a burner, with tank-draw and the components around it. This is not calculated here.

In 2012: Table 111, p. 681, lists the type in the same way.

Status: No official answer known.

### What is the default efficiency of a heater without a tank of exactly 10 kW?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `exactly-10-kW` · Table 126, p. 717, with the lists on pp. 710 and 715

- `as-above` **(chosen)**: 84 %, as above 10 kW.
- `as-below`: 82 %, as below 10 kW.
- `no-default`: There is none. The heater needs a certified value. Not calculated here.

In 2012: Table 121, p. 701, is the same.

Status: No official answer known.

### What does the heater do if the water should be hotter than 100 °C?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `water-above-the-highest-temperature` · §8.20.3.2.1 and Eq. 1119, p. 716

- `refused` **(chosen)**: Such an installation is refused.
- `limited`: The heater works at 100 °C. The domain excludes this.

In 2012: Eq. 1114, p. 682, has a lower limit only too. The default for the highest temperature of water heaters was 70 °C.

Status: The text itself settles it.

### What is the electric power at rest if it is not known?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `unknown-electricity-at-rest` · Eq. 1124 and Table 128, pp. 716–717, with Wveille in Table 123, p. 712

- `zero` **(chosen)**: 0. Pass 0.
- `must-be-given`: There is no result.

In 2012: Table 124, p. 702, is the same.

Status: No official answer known.

### Which part of the losses goes through the walls if the heater has both a fan and a damper in the flue?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `fan-and-damper` · Table 131, p. 725

- `damper` **(chosen)**: 1, that of the damper.
- `fan`: 0.75, that of the fan.

In 2012: Table 117, p. 697, is the same.

Status: No official answer known.

### Which temperature of the water counts for the loss at rest in an hour without demand?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `water-in-an-hour-without-demand` · Eqs. 1127 and 1157, pp. 718 and 724, with Eq. 1009, p. 671

- `of-this-hour` **(chosen)**: That which the generation gives for this hour, theta_aval_ecs. It is the same all year.
- `of-the-last-work`: That of the last hour of work, for as long as the rest lasts.

In 2012: Eq. 1170, p. 696, is the same as Eq. 1157.

Status: No official answer known.

### What if the efficiency is known from a test or from the maker, but not certified?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `value-without-a-certificate` · The two ways on p. 721, against the four on pp. 719–720

- `default` **(chosen)**: It is not used. The default counts.
- `lowered`: It is lowered as for a gas radiator, to 0.9 or 0.8 times the value. Pass the result as if it were certified.

In 2012: Page 692 has the same two ways.

Status: No official answer known. The page is clear on the ways. FAQ RE2020 046 of the ministry (last changed on 20 June 2024) is evidence against the choice, without a figure to use.

### Which part of the losses at rest goes through the walls if nothing is known of a fan or a damper?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `unknown-walls` · idpertes_parois in Table 123, p. 712, and Table 131, p. 725

- `must-be-given` **(chosen)**: There is no result.
- `no-fan`: 0.50, the smallest part.

In 2012: Table 117, p. 697, names no default either.

Status: No official answer known.

### What does the heater use on a day on which no water is heated?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `day-without-hot-water` · §8.20.3.8.2, p. 724, with p. 674

- `nothing` **(chosen)**: Nothing. It is switched off.
- `as-at-rest`: The losses and electricity of an hour without demand.

Status: The text itself settles it, in sheet 8.17.

### What did the heater do before the first hour of the calculation?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `first-hour` · Table 123, p. 713

- `nothing` **(chosen)**: Nothing. Pass 0 for the state.
- `warm-up`: What a calculation of the hours before gives. Pass those values.

Status: The text itself settles it.

### What is left if the heater gave a little more than it was asked, only through rounding?

[What a heater is asked for in one hour](components/generation-control.yaml), `remainder-of-rounding` · Eq. 1028, p. 677

- `nothing` **(chosen)**: Nothing. The domain accepts at most a billionth more.
- `as-printed`: The small negative number. The next demand is then lower by it.

Status: Our choice. It changes no result by more than rounding.

### What happens to heat that is still missing when the heater is switched off for the season?

[What a heater is asked for in one hour](components/generation-control.yaml), `demand-outside-the-season` · pp. 674 and 677, with Eq. 1028, p. 677

- `it-waits` **(chosen)**: It stays, hour after hour, until the heater works again.
- `it-is-dropped`: It is dropped. While the heater is off, nothing is taken over from the hour before.

In 2012: The same words and the same equation (pp. 655 and 656, and Eq. 1071, p. 657).

Status: No official answer known.

### What is left over before the first hour of the calculation?

[What a heater is asked for in one hour](components/generation-control.yaml), `first-hour` · Table 110, p. 657, and Eqs. 1014 and 1016, p. 673

- `nothing` **(chosen)**: Nothing. Pass 0 for the three values of the hour before.
- `warm-up`: What a calculation of the hours before gives. Pass those values.

In 2012: The table of names has no first value either (p. 634).

Status: No official answer known.

### Which of the three modes applies to a service with one heater?

[What a heater is asked for in one hour](components/generation-control.yaml), `mode-of-a-single-heater` · p. 673, with p. 670 (restart of heating) and pp. 678–681

- `without-priority` **(chosen)**: Mode 1, without priority, which these equations follow.
- `cascade`: Mode 2, a cascade of one. The load and the heat left over are the same, except while heating restarts after an absence. To calculate that, run heat-of-several-heaters with this one heater, and take the heat and the energies that count from there: Q_fou_tot goes back here as Q_fou_1, and Q_cef_50_compte and Q_cef_engen_compte go to generation-totals.

In 2012: The three modes are the same (p. 653). Eq. 1072, p. 658, prints Qreq_tot_ar. The rule for the restart is not between Eqs. 1052 and 1053, p. 649.

Status: No official answer known.

### Do the electric radiators and the electric tank of a house form one generation or two?

[What a heater is asked for in one hour](components/generation-control.yaml), `one-generation-or-two` · p. 653, with pp. 658, 664, 667, 670 and 673, and Eq. 2497, p. 1389

- `two` **(chosen)**: Two, one for heating and one for hot water. Neither depends on the other.
- `one`: One, for both services. It must then be a cascade, because it has a tank. Pass Aut_ch of that one generation to air-around-the-generation and to the tank as well.

In 2012: The same definition (p. 630) and the same rule for tanks (pp. 646 and 652).

Status: No official answer known.

### Does one run stand for one heater or for all equal ones, such as the radiators of a house?

[What a heater is asked for in one hour](components/generation-control.yaml), `equal-heaters` · Rat_dim, p. 658, with Eqs. 1017 and 1018 and Figure 112, p. 674

- `all-together` **(chosen)**: For all. Q_req is asked of all of them, so pass their power together, and Q_fou_1 is what all gave.
- `one-by-one`: For one. Divide Q_req by the number of heaters, and multiply the heat and the electricity by it afterwards.

In 2012: The number is there (p. 636), and Figure 90, p. 653, says the same.

Status: No official answer known.

### What becomes of the demand on the heater that does not count during a restart?

[What a heater is asked for in one hour](components/generation-control.yaml), `heater-left-out-in-a-restart` · §8.17.3.5.6, p. 670, with Eq. 1034, p. 681

- `asked-again` **(chosen)**: Its heat was not given, so the demand is asked again in the next hour.
- `given-for-nothing`: It gives its heat, and neither that nor its consumption is counted. Only what it could not give is asked again. Pass Q_req_tot_ar less Q_rep of heat-of-several-heaters here as Q_fou_1.

In 2012: The rule is not between Eqs. 1052 and 1053, p. 649.

Status: No official answer known.

### What does an hour in which the heating restarts do to the count?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `hour-of-a-restart` · Eq. 1059, p. 688

- `back-to-zero` **(chosen)**: It sets it back to 0, as printed, also when hot water is missing.
- `left-out`: Nothing. If heat is missing the count waits and goes on after the restart.
- `for-heating-only`: It sets it back to 0, unless hot water is missing.

In 2012: Eq. 1101, p. 671, has no exception for a restart.

Status: No official answer known.

### Do the heaters count as too weak while they are switched off for the season and some heat is still missing?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `heat-that-waits-for-the-season` · Eq. 1059, p. 688, with Eq. 1028 and the words on p. 677

- `counted` **(chosen)**: Yes, as printed. Heat that was missing in the last hour of the season gives the long warning after 73 hours.
- `not-counted`: No. Pass 0 for Q_rep_ch while the heating is off.

In 2012: The same condition, without the restart (Eq. 1101, p. 671).

Status: No official answer known.

### Does hot water that a tank could not give count as an hour in which the heaters were too weak?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `rest-of-a-tank` · Eq. 1059 and the sentence above it, p. 688

- `not-counted` **(chosen)**: No. Pass 0 for Q_rep_ecs.
- `counted`: Yes. Pass for Q_rep_ecs what the tank could not give, Q_rest_ECS of tank-totals.

In 2012: The same sentence and the same names (pp. 671 and 637).

Status: No official answer known.

### What is the factor when it is exactly as warm outdoors as indoors?

[Hourly heat balance of a veranda or other glazed space](components/glazed-buffer-space.yaml), `equal-temperatures` · Eq. 126, p. 127

- `no-reduction` **(chosen)**: It is 1, as if there were no space.
- `refuse`: Eq. 126 divides by zero, so there is no result.
- `by-the-side`: It is −15 if the space is warmer than the rooms, 1 if it is colder and 0 if it is equal, which is what Eq. 126 gives when it is a trace colder outdoors.

In 2012: Eq. 165, p. 140, divides by the same difference.

Status: No official answer known.

### May a project give its own heat capacity instead of 200 kJ/(m²K)?

[Hourly heat balance of a veranda or other glazed space](components/glazed-buffer-space.yaml), `heat-capacity` · Table 19, p. 120, and Table 14, p. 105

- `fixed` **(chosen)**: No. The 200 is the same for every space.
- `own-value`: Yes. The 200 is for projects that know nothing better. The caller then replaces the constant.

In 2012: Table 19, p. 133, prints the same range and the same 200.

Status: No official answer known.

### Which wind limit holds for outside blinds if the project gives none?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `wind-limit` · Table 15, p. 110

- `as-in-2012` **(chosen)**: 15 m/s.
- `none`: There is no default. The project must give a limit.

In 2012: Table 15, p. 122, prints 15 m/s as the conventional value.

Status: No official answer known for 2020. The previous official text prints 15 m/s.

### Do the blinds move while people sleep and it is already light?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `blinds-at-dawn` · Eq. 100, p. 114, against §5.3.3.1.2, p. 112

- `as-by-day` **(chosen)**: Yes. Eq. 100 holds in every hour.
- `as-in-the-evening`: No. They stay all night as they were when people went to bed, open or closed, also in the dark.

In 2012: Eq. 139 (p. 126) and the sentence on p. 124 are the same.

Status: No official answer known. It matters on warm summer mornings and evenings, when it is light and people sleep.

### What do the state inputs hold in the first hour of the year?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `first-hour` · Eqs. 98, 100, 104 and 105

- `shut-and-open` **(chosen)**: Walls shut (0), blinds open (0), nobody absent (1), and the temperature people react to equal to 10 °C, that of the space. The rooms have their own initial temperature.
- `free`: Whatever the caller likes.

In 2012: Table 15 (p. 121) also gives 10 °C for the space and no value for the rest.

Status: No official answer known.

### Does the lump sum for cooling of an uncooled building give off greenhouse gas?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `lump-sum-for-cooling` · Eqs. 72 and 74, page numbered 71, and Annexe III, p. 1385

- `not-counted`: The text does not name it, and it is not counted.
- `counted` **(chosen)**: Count it as electricity for cooling.

Status: Follows from p. 1385 of Annexe III. The Guide RE2020 of the ministries and Cerema, version of September 2026, p. 88, says the same.

### Which year does the yearly dynamic result stand for?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `year-of-the-yearly-result` · Eq. 75, page numbered 72

- `as-printed` **(chosen)**: Year a. There is one result for each year, and together they give Eq. 74.
- `mean`: The mean of the period, as Eq. 73 does for the static result. It is then the same for every year.

Status: No official answer known.

### Is a kilowatt-hour of fuel counted on the lower or on the higher heating value?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `heating-value-of-the-kilowatt-hour` · Section 4.3, pages numbered 71 and 72, and Annexe III, p. 721

- `lower` **(chosen)**: On the lower one, as Annexe III delivers it. DE must be for the same kilowatt-hour.
- `higher`: On the higher one. Then multiply the energy by the ratio of the two values first. Not calculated here.

Status: No official answer known.

### In a building with several uses, by which area is the energy of one part divided?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `area-of-a-part-of-a-building` · Section 4.3, page numbered 72, the paragraph on such buildings

- `area-of-the-part` **(chosen)**: By its own. The result of the building is then the mean of the parts, weighted by their areas.
- `area-of-the-building`: By that of the whole building. The results of the parts then add up to that of the building. Give the whole area as SREF, and the energy per m² of the whole building, to calculate it.

Status: No official answer known.

### What if the pump needs more than an hour for the water of one hour?

[Electricity of the pump that lifts waste water to a heat exchanger](components/grey-water-lift-pump.yaml), `longer-than-an-hour` · Eqs. 2220 and 2221, p. 1267

- `as-printed` **(chosen)**: The energy follows from the whole time.
- `at-most-one-hour`: The energy follows from one hour at most. The rest of the water is forgotten.

Status: No official answer known.

### To which use does the electricity of the pump belong?

[Electricity of the pump that lifts waste water to a heat exchanger](components/grey-water-lift-pump.yaml), `use-of-the-electricity` · Eq. 2224, p. 1268, and Eqs. 2503 and 2505, p. 1390

- `hot-water` **(chosen)**: To hot water, with that of the generators.
- `pumps`: To the pumps of the water networks.
- `none`: To none. It is a result that is only shown.

Status: No official answer known. The choice is ours.

### Which temperature enters a tank that serves several emitters or groups?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `one-tank-for-several-emitters` · Eq. 2191, p. 1257, and Eqs. 1774 and 1775, p. 1094, which have one emitter

- `mean-by-need` **(chosen)**: The mean of theta_entrant over the emitters, weighted by Q_w_em. An emitter without recovery counts with the cold water.
- `one-emitter-only`: The text covers one emitter per tank. Do not calculate the others.

Status: No official answer known. The mean is ours.

### What happens in an hour, or in a unit, in which no water is drawn?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `no-draw` · Eqs. 2170 to 2177, pp. 1250–1251, and Eqs. 2218 and 2219, p. 1267

- `as-printed`: The number of showers is 0. The formulas then divide by 0 and take the root of −1, and have no value.
- `nothing-flows` **(chosen)**: The flows are 0, the efficiency is 0 as Eq. 2215 says, and both waters keep their temperature.

Status: No official answer known. No other result makes sense.

### What does Eq. 2196 give for an exchanger right under the shower?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `no-drain` · Eq. 2196, p. 1260

- `as-printed`: With both lengths 0 it divides 0 by 0 and has no value.
- `no-loss` **(chosen)**: Any share will do, because F_am is 1 and nothing is lost.

Status: Algebra.

### What is the temperature of the preheated water if one emitter has different kinds of units?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `several-kinds-of-units` · Eqs. 2185, 2188 and 2191, pp. 1253–1257, against Eq. 2157, p. 1248

- `mean-by-volume` **(chosen)**: The showers and baths of each unit get the water of their own exchanger, as Eq. 2184 says. The tank and the other taps get the mean of the units, weighted by the water that their showers and baths draw.
- `one-kind-only`: The text covers one kind of unit per emitter. It is not calculated here if there are more.

Status: No official answer known. The formula is ours.

### What does the duct give in an hour in which no unit takes air?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `no-air` · Eqs. 723 and 724, p. 437

- `as-printed`: They divide by the flow and by h_i, which are 0, and have no value.
- `very-slow-air` **(chosen)**: The air becomes as warm as the ground. That is what the equations tend to as the flow goes to 0.
- `no-exchange`: The air keeps the temperature outdoors, because nothing passes the duct.

In 2012: Eqs. 837 and 838, p. 465, have no value there either.

Status: Algebra, as a limit. No official answer known.

### How is a duct without a bypass calculated?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `duct-without-a-bypass` · Page 432, which says that a bypass is generally planned, and Table 69, p. 434, which has two kinds of control and no value for none

- `limits-that-never-act` **(chosen)**: With the control outdoor, a very high limit in winter and the lowest limit, 0 °C, in summer. All air then passes the duct, except outside the heating season at 0 °C or less.
- `not-foreseen`: The method has no such duct. This component calculates every duct as if it had a bypass.

In 2012: The table of p. 468 has the value 0 for no bypass.

Status: No official answer known.

### What do several units on one duct do, if each needs the air flow of the others?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `several-units` · Eq. 722, p. 437, with pp. 364, 376 and 409, against pp. 458 and 460

- `all-flows-first` **(chosen)**: First the run flow-of-the-previous-hour, once for all. Then every unit finds its flow of this hour. Then the run flow-of-this-hour, once, with all these flows, for the balanced units. A unit that just blows air in keeps the result of the first run.
- `one-temperature`: The same, but every unit takes the result of the second run.

In 2012: Page 476 also says that the temperature is the same for all.

Status: No official answer known.

### Does the summer comfort calculation Th-D have the ground duct?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `duct-in-summer-comfort` · Eqs. 756 and 757, p. 458, and Table 74, p. 455, against Table 1, p. 28

- `with-the-duct` **(chosen)**: Yes, like the calculation of energy use.
- `without-the-duct`: No, like the Bbio.

In 2012: Eqs. 850 and 851, p. 476, are the same, with the numbers 0 to 3 in the table of p. 473.

Status: No official answer known.

### What does Eq. 754 give in an hour in which no unit takes air?

[Bypass of a ground duct that the room temperature steers](components/ground-duct-bypass-by-indoor-air.yaml), `no-air` · Eq. 754, p. 456

- `as-printed`: It divides by the flow, which is 0, and has no value.
- `plain-mean` **(chosen)**: The mean of the units, each counted once.

In 2012: Eq. 848, p. 475, has no value there either.

Status: No official answer known.

### Which room temperature does a unit with several groups give?

[Bypass of a ground duct that the room temperature steers](components/ground-duct-bypass-by-indoor-air.yaml), `rooms-of-a-unit` · Table 74, p. 455, and Eq. 671, p. 410

- `weighted-by-its-air` **(chosen)**: The mean of its groups, weighted with the mass of air. For a unit that only blows air in, Eq. 671 prints it, with the air blown in (theta_i_fin_s of supply-fan). For a balanced unit, take the mean that steers the bypass of its own exchanger, theta_i_bypass in balanced-ventilation-of-a-dwelling, which weighs with the air drawn out.
- `mean-of-the-groups`: Another mean, for example one weighted by floor area. No page seen has it.

Status: Printed for one kind of unit. No official answer known for the other.

### Is the first hour of the year number 1 or number 0 in Eq. 721?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `number-of-the-hour` · Table 69, p. 435, and Eq. 721, p. 437

- `one` **(chosen)**: Number 1, so the number stands for the end of the hour.
- `zero`: Number 0, for the start of the hour.

In 2012: The table of p. 461 gives no range either.

Status: No official answer known.

### To which point of the duct does the depth Z run?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `depth-of-a-round-duct` · Table 69, p. 435

- `axis` **(chosen)**: To its axis.
- `top`: To its top. To calculate the ground at the axis, half of the outer diameter would have to be added. The page does not ask for that.

In 2012: The table of p. 461 has the same words.

Status: No official answer known.

### Is the month that of the calendar, or that of the scenarios of use?

[Temperature of the ground, the ground water or the water loop in a month](components/ground-temperature-of-the-month.yaml), `which-month` · idmois(j) in Eqs. 1408, p. 920, 1437, p. 925, and 1461, p. 933

- `calendar` **(chosen)**: That of the calendar. Pass IMOIS of legal-time.
- `scenarios`: That of the scenarios, which ends on other days. Pass m of legal-time.

In 2012: Eq. 1254 (p. 872) has the same symbol.

Status: No official answer known. It matters on a few days around the end of a month.

### Is a mass flow that of dry air or of moist air?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `dry-or-moist-air` · Eqs. 333 to 337, p. 315, and Table 52, p. 307, against pp. 136 and 163

- `dry-air` **(chosen)**: Dry air. The flows are used as they are given.
- `moist-air`: Moist air. Divide each flow by 1 + omega_ma to get the dry air that Eqs. 333 and 337 need.

In 2012: Page 172 also gives mass flows in dry air. Table 54, p. 352, gives the humidity in kg/kg and says no more.

Status: Read in another sheet of the same text (5.6). No official answer known for 2020. The previous official text gives flows in dry air too.

### What if the humidity of outdoor air comes out below zero?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `negative-humidity` · Eqs. 333 to 337, p. 315, with the altitude correction on pp. 31–32 and Table 1, p. 28

- `as-it-comes` **(chosen)**: Use the negative value. The formulas still have a result.
- `limit-to-zero`: Take 0 instead, because air cannot hold less than no water.

In 2012: Page 41 prints the same formula without a limit. Page 39 gives the same bounds for we0, and pp. 41–42 the same altitudes.

Status: No official answer known for 2020. The previous official text has the same gap.

### What are the humidity and temperature of the entering air when none enters?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `no-entering-air` · Eqs. 335, 336 and 338, p. 315

- `as-printed`: The averages divide by a flow of zero and have no value.
- `dry-outdoor-air` **(chosen)**: Take dry air at the outdoor temperature. Eq. 338 then gives the outdoor temperature.

In 2012: Eqs. 469 and 483, pp. 358–359, divide by the same sum of flows. No rule for zero.

Status: A convention without effect on the heat balance.

### What are H_gemq and theta_em when walls and thermal bridges together conduct nothing?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-nothing` · Eq. 339, p. 315, and Eq. 344, p. 316

- `as-printed`: Eq. 339 divides by H_TH_kpt, and Eq. 344 by H_gemq. Neither has a value.
- `continuous-form` **(chosen)**: Multiply Eq. 339 through by both conductances. By Eq. 339 the bracket of Eq. 344 is 1 / H_TH_kpt. The results are identical wherever the printed forms have a value. At zero H_gemq is 0, and theta_em is the outdoor temperature.

In 2012: Eqs. 475 and 480, pp. 358–359, are the same formulas. No rule for zero.

Status: Algebra. No interpretation needed when H_TH_kpt is not 0.

### What is theta_es in a group without windows?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `windows-that-conduct-nothing` · Eq. 342, p. 315

- `as-printed`: The formula divides by H_ges and has no value.
- `outdoor-temperature` **(chosen)**: The outdoor temperature.

In 2012: Eq. 478, p. 359, is the same formula. No rule for zero.

Status: A convention without effect on the heat balance.

### What if walls or windows conduct nothing and still pass heat of the sun or the sky?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `heat-through-what-conducts-nothing` · Eqs. 339, 342 and 344, pp. 315–316, with Eqs. 126 and 127, p. 127

- `refuse` **(chosen)**: The component refuses the hour. This is a limit of the component. The text allows such an hour, but its formulas divide by zero.

In 2012: Eqs. 475, 478 and 480, pp. 358–359, are the same formulas and leave the same gap.

Status: No official answer known for 2020. The previous official text has the same gap.

### What is H_gemq when H_TH_kpt is larger than H_gmqs?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-more-than-the-room-side` · Eq. 339, p. 315

- `as-printed` **(chosen)**: The formula gives a negative conductance, below −H_gmqs. It is used as it is.

In 2012: Eq. 475, p. 358, is the same formula, also without a limit.

Status: No official answer known for 2020. The previous official text prints the same formula.

### What is H_gemq when H_TH_kpt equals H_gmqs?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-as-much-as-the-room-side` · Eq. 339, p. 315

- `refuse` **(chosen)**: The formula divides by zero. The component refuses the case.

In 2012: Eq. 475, p. 358, is the same formula, and says nothing of this case.

Status: No official answer known for 2020. The previous official text has the same gap.

### Which share f_rs of the radiant power of the emitters goes to the surface point?

[Where the heat gains of a group go](components/group-gains.yaml), `emitter-share-of-the-surface-point` · Eq. 372, p. 320, and Table 52, p. 309. No formula is printed.

- `net-of-the-window-loss` **(chosen)**: What does not reach the mass, less what the windows lose. The windows' share, reduced as in Eq. 361, plus the light walls' share. The area of the windows cancels out.
- `all-but-the-mass`: Everything that does not reach the mass. Nothing is lost through the windows.
- `windows-only-net`: The windows' share, reduced as in Eq. 361. This is what Eqs. 347 and 361 print for the other radiant gains, so it goes with as-printed in sunlight-on-the-light-walls and other-radiant-heat-on-the-light-walls here, and in heat-on-the-light-walls of group-heat-balance. The light walls' share disappears.
- `windows-only`: The windows' share of Eq. 349 without any loss, if f_rs is another name of f_rl,baies. The light walls' share disappears.
- `light-walls-only`: The light walls' share alone, if f_rs is f_rld without the exclusion of the windows. The windows' share disappears.
- `the-loss-of-the-windows`: What does not reach the mass, all of it reduced by the factor of Eq. 361. It treats the emitters as the option of the same name in window-loss-of-the-light-walls treats the other radiant gains.

In 2012: Eq. 488, p. 360, prints f_rs = (A_tgroupe − A_m − H_ges / h_is) / A_tgroupe, which is the chosen formula, with h_is = h_ci + h_rs (Eq. 471, p. 358). Eq. 511, p. 363, applies it to the emitters as Eq. 372 does. The table of names lists f_rs among the internal variables (p. 355), not among the constants (p. 356).

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### What if the heavy walls and the windows together exceed the total interior area?

[Where the heat gains of a group go](components/group-gains.yaml), `heavy-area-above-the-room` · Eqs. 350 to 352, pp. 316–317, with Eqs. 313 and 317, pp. 312–313

- `no-limit` **(chosen)**: Use the formulas as they are. The light walls receive a negative heat, and the mass more than its part.
- `cut-the-light-walls`: Give the light walls nothing and leave the other shares as they are. More heat arrives than enters.
- `cut-at-the-room`: In the shares, limit A_mq to the area that is not window. The light walls then receive nothing.

In 2012: Eqs. 488 to 491, p. 360, have no limit either, and give θs the light walls' share even where it is negative. The highest value allowed for A_m_surf is also infinite (p. 353).

Status: No official answer known for 2020. The previous official text prints no limit.

### Do the losses of pipes, tanks and heaters warm the group in the Bbio?

[Where the heat gains of a group go](components/group-gains.yaml), `recovered-losses-in-bbio` · Eqs. 346 to 348, p. 316, with §11.1, pp. 1333 and 1339, and Annexe II, §5.2.1, p. 93

- `none` **(chosen)**: No. Pass 0 for phi_recup_conv and phi_recup_rad in Th-B.
- `as-in-energy-use`: Yes, those of the systems of the project. The Bbio would then depend on them.

Status: The words of Annexe II. This sheet does not repeat them.

### How much heat from the systems does the group receive in the first hour of the year?

[Where the heat gains of a group go](components/group-gains.yaml), `first-hour` · §11.1, pp. 1333 and 1339, and Table 52, p. 308

- `nothing` **(chosen)**: None. Pass 0 for phi_recup_conv and phi_recup_rad.
- `last-hour-of-the-year`: What the systems gave off in the last hour of the year.

Status: Ours. No official answer known.

### What is the mass temperature before the first hour of the year?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `first-hour` · Eq. 365, p. 319, against the notes under Eqs. 353, 354 and 358, pp. 317–318

- `supplied-by-the-caller` **(chosen)**: The component asks for it, because the text gives none.
- `eighteen-degrees`: 18 °C, as the notes give for the daily mean of this temperature and for the two slower masses.

Status: No official answer known.

### What happens in an hour without entering air (H_gei = 0)?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `no-entering-air` · Eqs. 362, 364, 366 and 367, pp. 318–319

- `as-printed`: The formulas divide by H_gei, and by U2 if there are no windows either, and have no value.
- `continuous-form` **(chosen)**: Multiply through by H_gei and by U2. The result is identical when both are positive and has a value at zero.

Status: Algebra. No interpretation needed when H_gei > 0.

### What does Eq. 361 give in a group without windows?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `no-windows` · Eq. 361, p. 318

- `as-printed`: The formula divides by A_baies and has no value.
- `zero` **(chosen)**: No window receives radiant heat (Eqs. 347 and 349 give phi_l = 0), so the result is 0.

Status: Algebra, given Eq. 349.

### Which average of the mass temperature enters case 1?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `mean-mass-temperature` · §5.21.3.14, p. 320

- `half-sum` **(chosen)**: The mean of the previous and the new end temperatures.

In 2012: Eq. 508, p. 362, prints this mean.

Status: Not printed for this mass in 2020. No other reading conserves heat.

### What are the shares by direction in a group without vertical windows?

[Totals of the windows of a group](components/group-windows.yaml), `no-vertical-windows` · Eqs. 271, 273, 275 and 277, pp. 278–279

- `as-printed`: The formulas divide by zero and have no value.
- `zero` **(chosen)**: No window faces any direction, so each share is 0, and so is each area by direction.

In 2012: The same divisions in Eqs. 434 to 440, pp. 324–325. It does not help.

Status: No official answer known.

### What is the horizontal share in a group without windows?

[Totals of the windows of a group](components/group-windows.yaml), `no-windows` · Eq. 280, p. 280

- `as-printed`: The formula divides by zero and has no value.
- `zero` **(chosen)**: The share is 0.

In 2012: The same division in Eq. 443, p. 325. It does not help.

Status: No official answer known.

### Is A_baies the interior area that the heat balance uses?

[Totals of the windows of a group](components/group-windows.yaml), `which-area` · Eq. 282, p. 280, against Table 52, p. 308

- `the-same` **(chosen)**: One area per window serves everywhere. A_baies goes to group-gains and group-heat-balance as it is.
- `another-area`: Table 52 describes A_baies as the interior area of the windows. Page 225 calls A_b the area of the window and does not say how it is measured, or whether the frame counts. If the two differ, a second area per window is needed, which the sheets do not list. The option cannot be calculated here.

Status: No official answer known.

### What becomes of the demand on the heater that does not count during a restart?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `demand-in-a-restart` · §8.17.3.5.6, p. 670, with Eq. 1034, p. 681

- `asked-again` **(chosen)**: Its heat was not given, so the demand is asked again in the next hour.
- `given-for-nothing`: The heater works, and what it gives is not asked again. Neither that heat nor its consumption appears in the results. In this option pass Q_req_tot_ar less Q_rep to generation-control in place of Q_fou_tot.

In 2012: The rule is not there (p. 649).

Status: No official answer known.

### Does the heater that is left out in a restart work without being counted, or does it not work at all?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `not-called-or-not-counted` · §8.17.3.5.6, p. 670

- `not-counted`: Its sheet is calculated, and its heat and its consumption are then left out. Its losses, its load and the pumps of its source stay as calculated, and the caller passes them on.
- `not-called` **(chosen)**: It does not work for the heating in this hour. The caller takes 0 for what the heating would add to its losses, its load and its pumps too.

In 2012: The rule is not there (p. 649).

Status: No official answer known.

### Does the rule for the restart also hold for a cascade with only one heater for the rooms?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `only-heater-in-a-restart` · §8.17.3.5.6, p. 670, with p. 673

- `not-for-a-single-heater`: No. The only heater for the rooms always counts, also in a restart.
- `as-printed` **(chosen)**: Yes. The only heater has the highest number, so its heat does not count while the heating restarts. It is asked again in the next hour.

In 2012: The rule is not there (p. 649).

Status: No official answer known.

### In a cascade, is what is missing kept apart for hot water and heating?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `one-rest-for-two-services` · Eqs. 1029, 1030 and 1034, pp. 678 and 681

- `apart` **(chosen)**: Yes. Each service begins with its own demand and ends with its own rest.
- `one-value`: No. The first step stands once before both, and the last once after both, so Qrest is that of the last heater for heating, for both services. This is not calculated here.

In 2012: The same steps (Eqs. 1072 and 1079, pp. 658 and 661).

Status: No official answer known.

### What happens if the heaters give more than they were asked for?

[Heat that several heaters gave together, and what is left](components/heat-of-several-heaters.yaml), `heater-that-gives-more` · Eq. 1028, p. 677

- `refused` **(chosen)**: It is refused.
- `less-in-the-next-hour`: The rest is negative, as the equation gives, and lowers the demand of the next hour. This is not calculated here.
- `nothing-is-left`: The rest is 0. This is not calculated here.

In 2012: The same equation (Eq. 1071, p. 657).

Status: No official answer known.

### Some air handling units calculate their hour twice, before and after the heating and cooling of the rooms. Which stale air does the heat pump get?

[Temperature of the air that a heat pump draws on](components/heat-pump-air-source.yaml), `hour-of-the-stale-air` · Eq. 1407, p. 919, with Figure 72, p. 358, and p. 388

- `last-result` **(chosen)**: That of the second calculation if there is one, with the mean temperature of the rooms in this hour.
- `first-result`: Always that of the first, with the rooms at the end of the hour before.

Status: No official answer known. It does not matter for the ventilation of a dwelling in this specification.

### What is the temperature for a heat pump water heater that stands in a heated room and takes its heat from the air there?

[Temperature of the air that a heat pump draws on](components/heat-pump-air-source.yaml), `air-of-a-heated-room` · p. 919, with the kinds of source in Table 243, p. 915, and “air ambiant”, p. 786

- `not-covered` **(chosen)**: The sheet has no such source. It is not calculated here.
- `temperature-of-the-room`: The indoor temperature. Not calculated here, because no page says whether it is that at the end of the hour before or the mean of this hour.

In 2012: The same three kinds (p. 867) and the same formulas (p. 871).

Status: No official answer known.

### If a generator stands for several equal machines, are Pngen and Pvent,gaine those of one or of all?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `equal-machines` · Eqs. 1402, p. 919, and 1443, p. 926, against Eq. 1018, p. 674

- `all-of-them` **(chosen)**: Of all of them. Multiply the values of one machine by their number.
- `one-machine`: Of one machine, as Eq. 1402 has no Rdim.

In 2012: Eqs. 1248 (p. 871) and 1289 (p. 878) have no such number either.

Status: No official answer known. No effect with one machine.

### Which nominal power has a machine that both heats and cools?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `power-of-a-reversible-machine` · Eq. 1402, p. 919, against p. 674

- `heating` **(chosen)**: That for heating, all year.
- `cooling`: That for cooling, all year.
- `service-of-the-hour`: That of the service it gives in this hour. The shares of Eq. 1402 then change from hour to hour.

In 2012: Eq. 1248 (p. 871) has one power too, once per simulation.

Status: No official answer known. No effect with one machine.

### What is Pvent,gaine for a machine on extract air, whose air the ventilation fan already moves?

[Fans that bring air to a heat pump through ducts](components/heat-pump-air-source-fans.yaml), `fan-of-the-ventilation` · p. 926, with p. 1708

- `only-what-the-machine-adds` **(chosen)**: Only power that the ventilation sheet does not count. It is 0 if the ventilation fan does all the work.
- `all-ducts`: The power for all ducts, although the ventilation counts its fan too.

Status: No official answer known.

### What holds if the table has only one row or column, and the hour is exactly at its temperature?

[What an electric heat pump gives and uses at full load in one hour](components/heat-pump-at-full-load.yaml), `table-with-one-temperature` · Eqs. 1283 and 1284, pp. 811 and 812

- `its-value` **(chosen)**: The value of that row or column.
- `nothing-defined`: The loop starts at the second temperature, so no line gives a result. This cannot be calculated.

Status: No official answer known.

### What is the limit for a machine that gives no more heat than the electricity it uses?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `cop-of-one-or-less` · Eq. 1455, p. 929

- `as-printed`: The equation divides by zero, or gives a negative power.
- `no-limit` **(chosen)**: There is none, because the machine takes no heat from the air. Its own full-load power is returned, which leaves the minimum of Eq. 1291 unchanged.

In 2012: Eq. 1301, p. 880, is the same.

Status: No official answer known.

### For a machine that first made hot water in this hour, is Pfou,pc,brut for heating already reduced to the time that is left?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `time-left-after-hot-water` · Eq. 1455, p. 929, with Eq. 1293, p. 813

- `whole-hour` **(chosen)**: No. Pass the product of Eq. 1289.
- `time-left`: Yes. Pass the result of Eq. 1293, which multiplies the product by the part of the hour that is left.

Status: No official answer known. No effect on a machine with one service.

### If the same air serves hot water and heating in one hour, or two different machines, does each get all of it?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `air-for-several-uses` · Eqs. 1453 and 1454, p. 929

- `all-for-each` **(chosen)**: Yes. Only equal machines share the air. Pass the whole flow every time.
- `shared`: No. Pass to each run only its part of the flow. No page says how to divide it.

In 2012: Eq. 1299, p. 880, divides by the same number only.

Status: No official answer known. No effect on one machine with one service.

### What is T_air_lim if the maker gives no limit?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `machine-without-a-limit` · Table 243, p. 916, which has no default, and p. 1708

- `no-real-limit` **(chosen)**: Use −99 °C for heating and hot water, and 99 °C for cooling.
- `must-be-known`: The value is always needed. Without it there is no result.

In 2012: Page 868 has no default either.

Status: No official answer known for other products.

### Does a machine that both heats and cools have one limit for the temperature of the air, or two?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `one-limit-for-two-services` · T_air_lim in Table 243, p. 916, with p. 1708

- `one-for-each` **(chosen)**: Two, the lowest temperature for heating and the highest for cooling. Pass the one that belongs to the service.
- `one-value`: One number serves both. With 5 °C for heating the machine could then never cool.

In 2012: Page 868 has the same two meanings.

Status: No official answer known for other products.

### Does the limit hold for a machine that makes hot water and also heats or cools?

[Greatest power of a heat pump that works on extract air](components/heat-pump-extract-air-limit.yaml), `machine-for-several-services` · The conditions on Idfougen, p. 929, and Table 243, p. 916, against p. 753

- `each-service` **(chosen)**: Yes. Run this component for each service in turn.
- `no-limit`: No. Page 929 has conditions for the numbers 1, 2 and 3 only. Do not run this component for such a machine.

Status: No official answer known.

### The flow depends on the load of the machine, and the load depends on the temperature that follows from the flow. Which load counts?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `load-of-which-hour` · Eqs. 1412 and 1413, p. 921, with Eq. 1008, p. 671, and p. 687

- `hour-before` **(chosen)**: That of the hour before.
- `this-hour`: That of this hour. Pass it as tau_charge_previous, and repeat the hour until load and temperature agree.

In 2012: Eqs. 1258 and 1259 (p. 873) are written the same way.

Status: No official answer known.

### What temperature does the machine see if the pumps did not run?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `return-while-the-pumps-rest` · Eq. 1414, p. 921, with Eqs. 1422 and 1423, p. 922

- `as-it-left` **(chosen)**: That of the water that left the machine last, because nothing has warmed it since.
- `ground-water`: That of the ground water.
- `last-return`: The last temperature behind the exchanger. Not calculated here, because the sheet keeps no such value and gives none for the first hour of a season.

In 2012: Page 873 has the same gap.

Status: No official answer known. No effect on pumps that always run.

### In the first hour of a season, does the water at 12 °C go into the exchanger, or is it the result for the second hour?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `where-the-12-degrees-apply` · Note on p. 922, with Eqs. 1422 and 1424

- `into-the-exchanger` **(chosen)**: It goes into the exchanger in the first hour. Eq. 1424 then gives the temperature for the second.
- `for-the-second-hour`: It is what the first hour leaves for the second, in place of Eqs. 1414 and 1424. The first hour itself has no value then, and we use 12 °C there too.

In 2012: Page 874 has the same note.

Status: No official answer known. It matters for a few hours in a season.

### When does the water start again at 12 °C for a machine that also makes hot water, or makes nothing else?

[Exchanger between ground water and a heat pump](components/heat-pump-ground-water-exchanger.yaml), `first-hour-of-a-season` · Note on p. 922

- `heating-and-cooling-seasons` **(chosen)**: At the first hour of each heating or cooling season, for every machine. For a machine that only makes hot water, at the first hour of the year.
- `after-every-stop`: At the first hour after any period in which the source was not used.

In 2012: Page 874 has the same note.

Status: No official answer known.

### How do the limit of extracted air and the time left after hot water go together?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `air-limit-in-the-time-left` · Eqs. 1291 and 1293, p. 813

- `both` **(chosen)**: The air limits the power, and the time that is left then reduces it.
- `time-only`: Eq. 1293 replaces Eq. 1291. The air does not limit the heating of such a machine.
- `air-of-the-whole-hour`: The time reduces the heat of full load, and the air of the whole hour limits the result.

Status: No official answer known. No effect on a machine with one service, or on other air.

### Which COP has the compressor at its minimum load, when it goes on and off there?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `cop-at-the-minimum-load` · COPLRcontmin_net in Eq. 1313, p. 817

- `end-of-the-line` **(chosen)**: That of Eq. 1308 at the minimum load, the COP of the compressor alone at full load times CCP_net.
- `whole-machine`: The COP of the whole machine at that load, COPpc × Ccp.

In 2012: The same name without an equation (Eq. 1218, p. 788).

Status: No official answer known. The nomenclature and Eq. 1308 point the same way.

### What holds for a compressor that can slow down, but whose smallest load is full load?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `minimum-load-of-1` · Eq. 1308, p. 817, with LRcontmin on p. 751

- `as-on-off` **(chosen)**: It counts as one that only switches on and off. Ccp_util then has no effect.
- `as-printed`: Eq. 1308 divides by 1 − LRcontmin, which is 0. This cannot be calculated.

In 2012: Page 787 also gives such a machine the value 1.

Status: No official answer known. It matters only if someone enters 1 for a compressor that can slow down.

### Does the machine lose heat to the rooms that the calculation can use?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `losses-to-the-rooms` · The list on p. 748, against pp. 811 to 821, and φvc on p. 675

- `none` **(chosen)**: No. Pass 0 for phi_vc.
- `unknown`: Yes, but the text does not say how much. This cannot be calculated.

Status: No official answer known.

### What does the machine use if its power at full load is hardly more than its power at rest, or if its minimum load is 0?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `hours-without-a-result` · Eqs. 1300, 1307 and 1314, pp. 816 and 817, with LRcontmin on p. 751

- `refused` **(chosen)**: There is no result. The rules of the domain refuse the hour, and with it the year.
- `as-printed`: The equations divide by zero or give a negative power of the compressor.

In 2012: A warning compared the powers of the hour (p. 787).

Status: No official answer known.

### What holds if Statut_fonct_part says that nothing is known, but the compressor can slow down?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `nothing-known-about-part-load` · Section 8.23.3.6.3, pp. 809 and 810, against Figure 224, p. 1690

- `as-on-off` **(chosen)**: The machine counts as one that switches on and off, as Figure 224 shows.
- `as-a-continuous-default`: Only the kind of compressor counts. A compressor that can slow down then has the defaults 0.4 and 1.

Status: No official answer known.

### What if the correction of a justified value lifts the minimum load above 1?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `minimum-load-above-full-load` · The second case of Statut_Fonctionnement_Continu, p. 809

- `refuse` **(chosen)**: The data are refused.
- `as-calculated`: The minimum load stays above 1. The machine then never runs without stops, not even at full load.
- `at-most-1`: The minimum load is 1.

In 2012: The method takes both values as they are entered. It has no status and no correction for them (pp. 715, 787 and 788).

Status: No official answer known.

### Does the check of the data also hold for a machine that only switches on and off?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `check-of-an-on-off-machine` · Section 8.23.3.6.4, p. 810, with Figure 224, p. 1690

- `for-all` **(chosen)**: Yes, with 1 for the minimum load and for Ccp. The share at rest can then be 0.3 at most.
- `only-if-it-can-slow-down`: No. The two other numbers are defined only for a compressor that can slow down.

In 2012: A similar check of the same data, with the power of each hour in place of 0.3 times the power at the pivot (p. 787). It stands in the part on compressors that can slow down.

Status: No official answer known.

### To which power does the share at rest refer in the check, if a machine with several uses cools?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `check-of-a-shared-machine-in-cooling` · Eq. 1282, p. 810, with the text on machines with several uses, p. 808

- `share-as-it-is` **(chosen)**: To the power at the pivot of the heating. The check takes the share as it is.
- `share-of-the-cooling`: To the power at the pivot of the cooling. The check takes W_aux_0 divided by that power. It needs Pabs_pivot_usage. Where that is 0, the share stays as it is.

In 2012: The check compares the powers of the hour, so the question does not arise (p. 787).

Status: No official answer known.

### Does the calculation stop if the check of the data fails?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `message-of-the-check` · Eq. 1282, p. 810

- `it-stops` **(chosen)**: Yes. The data are refused.
- `only-a-warning`: No. The message is shown, and the calculation goes on with the same values.

In 2012: It is a warning. Its text says that the data do not allow a correct calculation, nor a verdict on conformity (p. 787).

Status: No official answer known.

### What does the power of the auxiliaries without load contain?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `content-of-the-power-at-rest` · Waux,0 and Taux, Eq. 1277, p. 808, with Taux in the table on p. 752

- `whole-machine` **(chosen)**: All that the machine itself takes while the compressor stands still. No formula changes. The caller gives Taux for that power.
- `electronics-only`: Only its control. No formula changes. The caller leaves out other parts that run at rest, such as a heater for the oil.

In 2012: Page 794 has the same words for the power, in W.

Status: No official answer known.

### Which power is compared with 100 kW?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `nominal-power-at-7-degrees` · The two headings of Table 151, p. 763, and of Table 154, p. 766

- `heat-after-correction` **(chosen)**: The heat that one machine gives at the pivot, with the COP that the calculation uses.
- `heat-as-entered`: The same heat, with the COP as it was entered or declared. Without either, the default.
- `power-absorbed`: The electric power absorbed at the pivot.
- `rated-by-the-maker`: The rated heating power of the product. It would be one more input, which the list of inputs (pp. 750 to 754) does not have.

In 2012: The same two headings without a formula (pp. 724, 730 and 731).

Status: No official answer known.

### Which coefficient holds for a machine of exactly 100 kW?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `exactly-100-kW` · The two headings of Table 151, p. 763, and of Table 154, p. 766

- `the-smaller-class` **(chosen)**: The one of the machines below 100 kW, 0.50.
- `the-larger-class`: The one of the machines above 100 kW, 0.60.

In 2012: The same gap (pp. 724, 730 and 731).

Status: No official answer known.

### How much of the electricity goes into the hot water, so that the source gives less?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `heat-from-the-source` · Pcomp,LR and Pcompma,LR in Eq. 1333, p. 820, which pp. 817 and 818 do not give for this way of working

- `compressor-alone` **(chosen)**: That of the compressor, the full power without the power at rest, for the part of the hour that it runs. The starts cost nothing.
- `all-electricity`: All that the machine absorbs in this hour.
- `with-the-starts`: That of the compressor, with the cost of the starts of Eq. 1302. The source then gives less, and that cost is in no electricity. This is not calculated here.

Status: No official answer known.

### Which part of the hour is gone for the heating?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `time-that-hot-water-takes` · R_fonct,ecs and Rat_Fonct_ECS on pp. 753 and 813, which have no equation, with R_puis_dispo on p. 749

- `the-load` **(chosen)**: The load LR, which is the time at full power.
- `not-given`: The text does not say. The heating of this hour cannot be calculated.

Status: No official answer known. The figure agrees with the choice.

### What is the temperature of the bath for soil below −5 °C or above 10 °C?

[Temperature of the soil that a heat pump draws on through its own refrigerant pipes](components/heat-pump-soil-source.yaml), `outside-the-table` · Table 245, p. 934

- `edge` **(chosen)**: That of the nearest column, −4 °C or 6.5 °C.
- `extend-the-lines`: On the first or last line, drawn further.

Status: No official answer known.

### Do pumps that always run also run in summer, for a machine that makes hot water?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `hours-of-a-machine-for-hot-water` · Eq. 1444, p. 926, and the note on p. 927, against p. 687

- `while-the-machine-may-run` **(chosen)**: Yes, in every hour in which the machine may be called. For hot water that is the whole year.
- `heating-and-cooling-seasons`: No. Only in the heating season and the cooling season. Do not run this component in other hours.
- `only-with-a-load-in-summer`: Outside those seasons they run only in hours with a load. Pass on-demand then.

In 2012: The same note (p. 879).

Status: No official answer known. No effect on a machine that only heats rooms.

### What if the test results are only declared by the maker, or there are none?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `test-without-proof` · p. 1270 and pp. 1287–1288

- `not-this-way` **(chosen)**: Sheet 9.22 has no status for them, so this component refuses them. Use the general rules, with a declared COP or the default in heat-pump-performance-table, and the default loss in tank-losses.
- `declared-pivot`: Use IdCET all the same, and give its COP the status declared. The COP is then reduced by a fifth and capped. Not calculated here.

Status: No official answer known on declared results. FAQ RE2020 036 of the ministry (last changed on 9 September 2025) differs from p. 1270 on certified tests, and both stand.

### What is the source of a water heater that takes air from a heated room?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `indoor-air` · Table 304, pp. 1270 and 1272, with Eq. 2257, p. 1288

- `as-an-unheated-space` **(chosen)**: The same as for any indoor air, the air of an unheated space. The machine must then stand in such a space.
- `other-rule-needed`: The air of the room. No page gives a rule for it. Not calculated here.

Status: No official answer known.

### The results for extracted air depend on the flow of air in the test. Which flow counts?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `flow-of-the-extracted-air` · pp. 1454–1455. Sheet 9.22 itself is silent

- `mean-flow-of-the-project` **(chosen)**: The mean flow of the project. Interpolate UA, COP and power in a straight line between the tests at the two flows around it, and pass the results.
- `nearest-test-outside-the-range`: The mean flow of the project, but outside the tested flows the results of the nearest test.
- `one-test`: That of the test. Pass its results for every flow.

Status: No official answer known.

### Which status holds if some of the test results are certified and others only justified?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `results-with-different-proof` · The conditions of Eqs. 2252 and 2254, p. 1287

- `weakest` **(chosen)**: Justified for all. Enter justified.
- `not-covered`: The sheet has no such case. Refuse the data.

Status: No official answer known.

### If the test left out the auxiliaries, is their electricity added to the power absorbed?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `share-at-rest-on-top-of-the-test` · Eq. 2250, p. 1287

- `only-the-share-at-rest` **(chosen)**: No. The year gets a share at rest of 0.02 and the power as the tool finds it. The general rules count the power at rest as a part of that power while the machine works.
- `raise-the-power-too`: Yes. Multiply the power at the pivot by 1.02 and divide the COP by 1.02 before you enter them.

Status: No official answer known.

### The tool takes 0 for the fans of the air ducts. Does that also hold in the year?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `fans-and-ducts-in-the-year` · The last sentence of p. 1281, with p. 912

- `general-rules` **(chosen)**: No. A machine with ducts has the electricity of heat-pump-air-source-fans on top.
- `nothing`: Yes, the test already contains it.

Status: No official answer known.

### The tool takes 90 °C as highest temperature of the tank and 0 as height of the exchanger. Do they also hold in the year?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `highest-temperature-and-height` · The table on p. 1280, against the list on pp. 1287–1289 and Table 281, p. 1088

- `from-the-product` **(chosen)**: No. Enter those of the product, as for every tank.
- `as-in-the-tool`: Yes. Pass 90 °C as theta_max and 0 as hrel_ech.

Status: No official answer known.

### What of an electric element inside the water heater, which the test keeps off?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `electric-element-in-the-tank` · p. 1270 and Table 304, p. 1271

- `described-apart` **(chosen)**: Describe it as a backup of the tank, with the components for a tank with a backup. The three numbers of the tool do not change.
- `left-out`: Leave it out, because Table 304 gives 0, a tank without backup, as the conventional type.

Status: No official answer known.

### Which difference applies if no heat was exchanged in the hour before?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `difference-after-an-hour-of-rest` · The two lines below Eq. 1427, p. 923, and below Eq. 1439, p. 925

- `none` **(chosen)**: None. The upstream temperature is then that of the water that comes in.
- `as-in-heating`: That of a machine that heats. Use this for a machine that heats rooms or water.
- `as-in-cooling`: That of a machine that cools.

In 2012: Page 875 has the same two lines and says nothing about 0.

Status: No official answer known.

### Which sign has the difference if the machine changes from heating to cooling, or if one machine heats while another cools?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `sign-for-several-modes` · The two lines below Eq. 1427, p. 923, with Eqs. 1404, p. 919, and 1440, p. 926

- `sum-of-the-hour-before` **(chosen)**: That of the heat of all machines in the hour before, as printed. All machines get the same temperature.
- `own-mode-of-this-hour`: Each machine gets the sign of what it does in this hour. Not calculated here, because Eq. 1440 gives one temperature to all.

In 2012: Page 875 has the same two lines.

Status: The equations settle it as printed. No official answer known on whether these cases were meant. No effect on a machine that only heats.

### Which kind of source is the water of the sea or of a lake?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `sea-and-lake` · p. 912, against idamont-eau-type in Table 243, pp. 914 and 915

- `as-ground-water` **(chosen)**: As ground water, with or without an exchanger, if the water itself is pumped. As probes if a closed pipe lies in it.
- `as-probes`: Always as probes, number 1 in the table.

In 2012: Page 864 has the same sentence.

Status: No official answer known.

### Which emitter heats the group in Th-D, the conventional one of Bbio or the one of the project?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `emitter-in-summer-comfort` · §§8.1.3.1.1 and 8.1.3.1.2, p. 513, which name Bbio and Th-C but not Th-D, and p. 168, which compares only Bbio and Cep

- `as-in-bbio`: The conventional one, without variations or losses, and without a restart or presence detection. To calculate it, pass the values of Th-B.
- `of-the-project` **(chosen)**: The real one, as in Th-C. Pass the values of equivalent-emitter-of-a-group. The restart stays off (see restart-of-heating).

In 2012: Page 512 has the same two sentences and names only Bbio and Th-C.

Status: No official answer known. Uncertain.

### Does heating that reacts to people in the room lower the setpoint in Th-B?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `presence-detection` · Eqs. 799 and 800, pp. 520–521, with −0.15 in Table 81, p. 508, against p. 513, which does not mention it

- `never` **(chosen)**: No.
- `if-the-project-has-it`: Yes, by 0.15 K. To calculate it, pass delta_presence_eq_ch = -0.15.

In 2012: Eq. 864, p. 518, has no such term.

Status: No official answer known. Pages 168 and 513 support the choice.

### What happens in a group that needs heat or cold and whose emitters cannot give it, or not all of it?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `power-without-an-emitter` · Eq. 810, p. 524, with Eqs. 797, 809 and 825, pp. 520, 524 and 528

- `refuse` **(chosen)**: The inputs contradict each other and are refused. The emitters that can heat must have all shares of the heating, and those that can cool all shares of the cooling.
- `as-printed`: The temperatures change as if the power were given, and the missing part of the energy is asked of nobody. Not calculated here.
- `no-power`: No power is given. To calculate it, pass Aut_ch_pro or Aut_fr_pro = 0.

In 2012: Eqs. 873 and 874, pp. 521 and 522, print the same.

Status: No official answer known. The balance of heat supports the choice.

### How are dwellings counted when one dwelling has two hot water systems, or lies in two groups?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `dwelling-with-two-systems` · Table 276, p. 1050, and Table 271, p. 1043, with Figure 182, p. 1045

- `count-it-for-each` **(chosen)**: Each emitter counts every dwelling that it serves, so the same house counts once for each system. Each part is then treated as a small house.
- `count-it-once`: Divide the dwelling over its emitters in proportion to the area, for example 0.5 and 0.5. The adults and the water are then those of the whole house. Pass these numbers as Nb_lgt_e.

In 2012: Pages 942 and 937 give the same description and the same minimum, and no example.

Status: No official answer known.

### Does the occupancy indicator of the zone stop the hot water in an hour without occupants?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `occupancy-indicator` · Table 276, p. 1050, against Eqs. 1680 to 1694, pp. 1053–1057

- `not-applied` **(chosen)**: No. Table 276 lists I_occ_zone among the inputs, and no formula of the sheet uses it.
- `applied`: Yes. Multiply ah by the indicator. To calculate it, pass 0 as p_s_ECS in an hour without occupants.

In 2012: Table 209, p. 942, lists the same input, and Eqs. 1412 to 1426, pp. 944–948, do not use it.

Status: No official answer known.

### Does a network of a group count in the highest temperature on days on which it is stopped?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `networks-at-rest` · Eqs. 1740, 1753 and 1762, pp. 1079, 1083 and 1085

- `all-networks` **(chosen)**: Yes. All networks on these pipes count.
- `only-those-that-run`: No. Only networks with i_ecs = 1 count. If none runs, all do, and nothing is lost anyway.

In 2012: The same equations (Eqs. 1438, 1451 and 1460, pp. 961, 964 and 966).

Status: No official answer known.

### Does the water in a pipe with a wire also leave as warm as the central tank, if the homes have backup heaters?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `wire-behind-a-central-tank` · Eq. 1741, p. 1079, against Eq. 1753, p. 1083, with p. 1205

- `only-a-loop` **(chosen)**: No. depart_ballon has no effect without a loop.
- `any-shared-pipe`: Yes, for a wire and for a direct connection too.

In 2012: The same equations in the same sections (Eqs. 1439 and 1451, pp. 961 and 964).

Status: No official answer known.

### Do the rooms get back a part of the heat that a pipe with a wire loses inside the heated volume?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `heat-of-a-wire` · Pages 1083 and 1084, with Eq. 2361, p. 1339

- `recovered` **(chosen)**: Yes, as for a loop. Pass phi_pertes_vc_prim_e to recovered-losses.
- `not-recovered`: No. Pass 0 to recovered-losses.

In 2012: The same sentences and equations (pp. 964 to 966). We did not look up the sheet on recovered heat.

Status: No official answer known.

### Does a negative need for hot water count as a draw?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `negative-need` · Eq. 1731, p. 1073

- `as-printed` **(chosen)**: Yes. Every need other than 0 is a draw, however small.
- `only-above-0`: No. Only a need above 0 is a draw, in this hour and in the one before.

In 2012: The equation has the same test (p. 955).

Status: No official answer known.

### Was water drawn in the hour before the first hour of the year?

[Heat lost by the hot water pipes inside a group](components/hot-water-pipes-of-a-group.yaml), `first-hour` · Eq. 1731, p. 1073, and Table 278, p. 1068

- `nothing-drawn` **(chosen)**: No. Pass 0 for Q_w_em_1.
- `last-hour-of-the-year`: As in the last hour of the year. Pass Q_w_em of that hour.

In 2012: Not stated either (p. 955).

Status: Ours. No official answer known.

### What if the exchanger can give the asked power only with water that leaves it warmer than it came?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `exchanger-too-small` · Eqs. 2832 to 2844, pp. 1532 to 1534

- `no-result` **(chosen)**: The description is refused.
- `as-printed`: Calculate on. The flow of Eq. 2844 is then negative. The domain excludes this, so it is not calculated here.

Status: No official answer known.

### What do the equations give in an hour in which nobody asks for hot water?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `hour-without-draw` · Eqs. 2829, 2830 and 2846, pp. 1532 and 1534, with Eqs. 2842 and 2870, pp. 1534 and 1537

- `as-printed`: Eq. 2830 divides 0 by 0, and nothing after it has a value.
- `no-power` **(chosen)**: The power and the time of the draws are 0. If no water passes the modules at all, the average return is that of Eq. 2842, 5 K below the departure.
- `no-time`: Only the time of the draws is 0. The power stays that of 12 litres per minute, with the plain average of theta_2nd_e, and so does the flow q_prim_ECS.

Status: No official answer known.

### Does water that only keeps the smallest flow going warm the average return?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `water-that-passes-by` · Eq. 2870, p. 1537, with Eq. 2869 and p. 1526

- `not-counted` **(chosen)**: No. Only water that passes a module counts, as printed.
- `comes-back-hot`: Yes. What is missing up to q_resid comes back as warm as it left.

Status: No official answer known.

### How are a, b and c found, and what does the penalty of 10 % reduce?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `ten-per-cent-less` · Pages 1532 and 1533

- `the-exchange-coefficient` **(chosen)**: The coefficient UA_HX_ECS_mod. Multiply a, b and c by 0.9 before you pass them.
- `something-else`: The measured power or the temperatures, before the curve is fitted. The coefficients then come out otherwise.

Status: No official answer known.

### Can the pump use more than its power if the flow is above the design flow?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `more-than-the-design-flow` · Eqs. 2878 and 2879, p. 1538

- `as-printed` **(chosen)**: Yes. Mod_circ can be above 1.
- `full-power-at-most`: No. Mod_circ is 1 at most.

Status: No official answer known.

### Can a module take heat from the space in which it stands?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `surroundings-warmer-than-the-module` · Eqs. 2860 and 2866, p. 1536, against Eq. 2883, p. 1540

- `as-printed` **(chosen)**: Yes. The loss is then negative.
- `not-below-0`: No. Each loss is at least 0, as in the equations for the shared pipes.

Status: No official answer known.

### How does phi_recup reach the rooms?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `where-the-recovered-heat-goes` · Eq. 2873, p. 1537, with Eqs. 2359 to 2365 of sheet 11.1, pp. 1338 and 1339, which recovered-losses holds

- `straight-to-the-group` **(chosen)**: Share it over the groups by floor area. Add all of it to what recovered-losses gives, half to phi_recup_conv and half to phi_recup_rad.
- `as-decentralised-water-heaters`: Pass the share of the group to recovered-losses as phi_dec_vc_gnr. Eq. 2359 takes 60 % of it, so 30 % of what the modules lose reaches the rooms.
- `as-a-loss-of-the-generation`: Add it to the losses of the generation, phi_vc_tot. Eq. 2362 takes 60 % of it too.

Status: No official answer known.

### To which use does the electricity of the modules belong?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `electricity-of-the-modules` · Eqs. 2871 and 2872, p. 1537

- `hot-water` **(chosen)**: Hot water. Give C_aux_gene to energy-use-of-a-zone-or-building as an amount of ecs and elec.
- `pumps`: The distribution. Add it to the electricity of the pumps.

Status: No official answer known.

### How is the share of the hot water that runs through each group of taps found?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `share-of-the-water` · §9.5.3.2 and §9.5.3.3, p. 1046

- `by-the-water` **(chosen)**: Estimate the water that each group carries. The text gives no way to do it.
- `by-the-number`: Count the taps. Two thermostatic taps out of four give 0.5.

In 2012: Pages 937 and 938 say the same.

Status: Answered by FAQ RE2020 229 of the ministry (last changed on 20 October 2026) if the kinds of taps differ between showers and baths and the other points. No official answer known for other mixtures.

### To which share does a tap belong that fits two groups, such as a thermostatic tap with a sensor?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `tap-of-two-groups` · §9.5.3.3 and Table 273, p. 1046

- `timed-or-electronic` **(chosen)**: To part_temporisateur, if it is electronic or closes by itself.
- `thermostatic`: To part_mitigeur, if it is thermostatic or economical.

In 2012: Page 938 prints the same sentence and the same examples.

Status: No official answer known.

### What if the three shares do not add up to 1?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `shares-with-another-sum` · §9.5.3.3, p. 1046

- `refused` **(chosen)**: Such shares are refused, apart from a small margin for rounding.
- `scaled`: Each share is divided by their sum. The domain excludes this.
- `rest-as-ordinary-taps`: What is missing counts as ordinary taps. Eq. 1676 as printed does this if the sum is below 1. The domain excludes this as well.

In 2012: Page 938 says the same.

Status: No official answer known.

### What is the factor for a hot water system that serves no shower and no bath, such as a small heater for a kitchen?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `neither-shower-nor-bath` · §9.5.3.4.1 and Table 275, p. 1047, with Figure 182, p. 1045

- `as-showers` **(chosen)**: The factor of showers alone, 0.96 in a home.
- `no-saving`: The factor is 1. A sink is neither a shower nor a bath.

In 2012: Pages 939 and 940 print the same sentences and the same table.

Status: No official answer known. Our confidence is low.

### Do a sink and a washbasin count when the least favourable appliance is chosen?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `sinks-and-washbasins` · The note and the third row of Table 275, with §9.5.3.4.1, p. 1047

- `left-out` **(chosen)**: No. Only showers and baths are compared.
- `as-other-appliances`: Yes, as an appliance of another kind, with a saving of 0. Pass standard-bath for a home with showers and a sink.

In 2012: Pages 939 and 940 print the same.

Status: Answered by FAQ RE2020 229 of the ministry (last changed on 20 October 2026).

### Which volume of a bath decides, the water it can hold or the water in a normal bath?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `volume-of-a-bath` · Table 275, p. 1047

- `capacity` **(chosen)**: What it holds when full, as its maker states it.
- `in-use`: The water in use, with a person in it. More baths are then small ones.

In 2012: Table 208, p. 940, is the same.

Status: No official answer known.

### What does the indicator of the days with hot water do in this sheet?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `period-of-hot-water` · Table 271, p. 1043, against Eqs. 1673 to 1679, pp. 1046–1048

- `not-used` **(chosen)**: Nothing. No formula of the sheet uses Iecs.
- `one-on-other-days`: The factor counts only on the days with Iecs = 1. On other days it is 1.
- `zero-on-other-days`: On other days the factor is 0, so no hot water is needed.

In 2012: Table 204, p. 934, lists it too, and Eqs. 1405 to 1411, pp. 937–940, do not use it.

Status: No official answer known.

### Is the temperature of the mixture the mean by mass?

[Air of the imaginary hall between the groups of a zone](components/imaginary-hall.yaml), `mean-by-mass` · Eq. (1), p. 158

- `as-printed` **(chosen)**: Yes.
- `by-heat`: No. The mixture keeps the heat of its parts, and moist air holds a little more.

In 2012: Eq. 169, p. 146, is the same.

Status: The formula as printed.

### What is the air of the hall when no group gives any?

[Air of the imaginary hall between the groups of a zone](components/imaginary-hall.yaml), `no-air-to-the-hall` · Eq. (1), p. 158

- `no-value` **(chosen)**: It has none. Do not run this component in that hour.
- `previous-value`: It keeps that of the previous hour. Not calculated here.

In 2012: Eq. 169, p. 146, is the same.

Status: Algebra.

### How are several equal heaters calculated, such as the radiators of a house?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `several-heaters` · Sheet 8.18 as a whole, pp. 690–693, against Rat_dim, p. 658, Eqs. 1017 and 1018, p. 674, and Table 262, p. 1014

- `power-of-all` **(chosen)**: Pass the power of all of them together as P_ngen. Tanks are the exception. Each has its own heater, so pass the power of one.
- `power-of-one`: Pass the power of one, as the sheet prints it. The others then add nothing, and the heat they could give is asked again in the next hour.
- `number-of-heaters`: Pass the number too. Divide the demand by it, and multiply the energies by it afterwards. The results are those of power-of-all, so this component has no input for it.

In 2012: Pages 672 to 675 have no number of heaters either.

Status: No official answer known.

### What is the load of a heater with a power of 0?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `heater-without-power` · Eq. 1069, p. 692, with Table 112, p. 690

- `refused` **(chosen)**: Such a heater is refused.
- `load-of-zero`: The load is 0 and all of the demand is left over. The formula divides by 0, so this is not calculated here.
- `load-of-one`: The load is 1, because all of the power, which is none, is in use. This is not calculated here either.

In 2012: Table 108, p. 672, and Eq. 1111, p. 674, are the same.

Status: No official answer known.

### What is the working time for hot water of a heater for rooms?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `working-time-when-heating` · Eq. 1071, p. 692

- `zero` **(chosen)**: 0. It gives no hot water.
- `equal-to-the-load`: The load, as if Eq. 1071 held for both uses.

In 2012: Eq. 1113, p. 674, stands under hot water too.

Status: No official answer known. The table agrees.

### What does the heater do if the demand is below 0?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `negative-demand` · Eq. 1067, p. 692, with Table 112, p. 690

- `refused` **(chosen)**: Such a demand is refused.
- `as-printed`: The minimum lets it through, so the heat, the electricity and the load are negative. The domain excludes this.
- `nothing-given`: The heater gives nothing. Eq. 1068 then still leaves a negative rest, unless that is set to 0 too. The domain excludes this as well.

In 2012: Table 108, p. 672, and Eq. 1109, p. 674, are the same.

Status: No official answer known.

### Does the heat that is left over go to another heater or to the next hour?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `what-becomes-of-the-rest` · Table 112, p. 691

- `decided-elsewhere` **(chosen)**: This sheet only returns it. The control of the generation, or that of the tank, decides, and Q_req already holds what came from earlier.
- `added-here`: This sheet keeps it and adds it to the demand of the next hour.

In 2012: Table 108, p. 673, has the same description.

Status: No official answer known. Sheet 8.17 answers it for heaters without a tank.

### What if heat is asked for another use than the one the heater is for?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `use-of-the-demand` · id_fonction and id_fougen in Table 112, p. 690, with p. 674

- `always-the-same` **(chosen)**: It does not happen. One input holds both.
- `use-of-the-heater`: id_fougen decides where the electricity is counted. The formulas already follow id_fougen, the only input for the use, so nothing changes.
- `use-of-the-heat`: id_fonction decides. Pass it as id_fougen.

In 2012: Table 108, p. 672, describes both in the same way.

Status: No official answer known.

### Does the offset come from the calendar of p. 56 or from the weather file?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `source-of-the-offset` · Table 1, p. 28, and p. 31, against the table of p. 56

- `calendar` **(chosen)**: From the calendar. It is 2 hours from iteration 1896 to 7031 and 1 hour otherwise.
- `weather-file`: From the file, as the parameter EHLO of Table 1, which p. 31 passes on unchanged. The change could then fall on another hour. No formula gives it, so this option is not calculated here.

In 2012: Table 1, pp. 39–40, lists the same parameter, and p. 62 has the same table.

Status: No official answer known.

### Does the month of the calendar change at midnight in UTC or in legal time?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `clock-of-the-month` · Table 1, pp. 28–29

- `utc` **(chosen)**: In UTC, with the day j.
- `legal`: In legal time, with the day j_leg. The month then starts one or two hours earlier. The last hour of the year stays in month 12.

In 2012: Table 1, pp. 39–40, lists the same number without a formula.

Status: Ours. No official answer known.

### To which month and week does the last day of the year belong?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `days-after-week-52` · Table of weeks per month, p. 56

- `none` **(chosen)**: To none. m and s are 0. The reading last-day-of-the-year of zone-schedules says which factors to take.
- `fifth-week-of-december`: To a week 5 of month 12, which the table does not have.
- `first-week-of-the-year`: To week 1 of month 1, as if the year started again.

In 2012: Page 62 has the same table and is silent too.

Status: No official answer known.

### What if the mean trip is too short to reach the nominal speed?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `short-trips` · Eqs. 2299 to 2301, pp. 1306 and 1307

- `same-formula` **(chosen)**: The same formula. The distance at steady speed is then negative.
- `refuse`: The method does not cover such a lift. Refuse it.

Status: No official answer known.

### What if a lift moves so much that its nights are longer than its whole standstill?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `lift-that-moves-at-night` · Eq. 2297, p. 1306

- `as-printed` **(chosen)**: The standstill by day is 0 and the night keeps its length. The two together are then longer than the standstill.
- `shorter-night`: The night is cut to the standstill.

Status: No official answer known.

### Does the light of the cabin go out while the lift waits?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `timer-of-the-light` · Tempec, p. 1300, and Eqs. 2274 to 2276, p. 1304

- `always-on` **(chosen)**: Not by default. The light is a part of Pti, and Pti does not fall if nothing is known.
- `timer`: Yes, after Tempec. To calculate it, take first-step with Pti as by default, dP1 = Pec and T1 = 120 s.

Status: Settled by the note on p. 1304. What the time is for is not known.

### What about a lift between two levels only?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `two-levels` · Table 309, p. 1297

- `not-covered` **(chosen)**: Refuse it. The table starts at two floors above the lowest stop.
- `count-as-two`: It counts as a lift with one stop more. To calculate it, give netage = 2.
- `count-as-one`: Calculate with netage = 1, below the limit of the table. The component does not do this.

Status: No official answer known.

### Which zones have the short nights of 8 hours?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `what-counts-as-homes` · The sentences above Eqs. 2294 and 2295, p. 1306

- `flats` **(chosen)**: Flats only, use 2.
- `all-lodging`: All uses in which people stay the night: also hotels, homes for the elderly and hospital wards.

Status: No official answer known on this sheet. FAQ RE2020 008 of the ministry (on a page last changed on 20 October 2026) is evidence for the choice.

### Are the nights of weekends and holidays counted twice?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `nights-at-the-weekend` · Eq. 2295, p. 1306

- `as-printed` **(chosen)**: Yes: 12 hours on each of 365 days, and weekends and nine days in full. Together 7,092 hours.
- `once`: No: weekends and the nine days add only the 12 hours that are not yet counted. Together 5,736 hours.

Status: No official answer known.

### What does a zone that no lift serves add?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `zone-without-a-lift` · Eqs. 2282, 2296 and 2305, pp. 1305, 1306 and 1308

- `as-printed`: Zero divided by zero. Leave such zones out.
- `nothing` **(chosen)**: Nothing.

Status: Settled by the meaning of C(i,z).

### What about a lift in a house?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `lift-in-a-house` · Table 310, pp. 1300 and 1301

- `not-covered` **(chosen)**: The method has no number of trips for it. The component does not accept the use 1.
- `as-a-flat`: It counts as a lift in a block of flats. To calculate it, give the use 2.

Status: No official answer known.

### What does ScVeille decide?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `flag-of-the-standby` · Pages 1295 and 1296, and the rules on p. 1304

- `the-rules-decide` **(chosen)**: Nothing. What is known of the five numbers decides, by the rules of p. 1304.
- `all-or-nothing`: With 0 all five numbers take their default, also those that are known. To calculate it, give nothing for veille_connue.

Status: Settled by p. 1304, unless somebody gives 0 together with known numbers.

### What does a lift use if its zones have no people?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `lift-without-passengers` · Eq. 2307, p. 1308

- `as-printed`: Nothing can be calculated. The equation divides by Tmobh, which is 0.
- `standby-only` **(chosen)**: The standstill, spread evenly over the year.

Status: Algebra.

### What if the timetable puts more than one hour of motion in an hour?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `more-than-an-hour-of-motion` · Eq. 2307, p. 1308

- `as-printed` **(chosen)**: The share of the standstill becomes negative. The total of the year stays right.
- `at-least-zero`: The share is never below 0. The total of the year is then too high.

Status: No official answer known.

### What is the temperature of a slow mass with neither extra capacity nor extra resistance?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `mass-without-any-link` · Eqs. 354 and 358, p. 318

- `as-printed`: Both formulas are 0 / 0 and have no value.
- `stays` **(chosen)**: A mass that exchanges no heat keeps its temperature. Its heat flow is 0.

Status: Algebra. No effect on the heat flows.

### Why does the 14-day mean start at 19 °C when everything else starts at 18 °C?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `start-of-the-14-day-mean` · Note under Eq. 357, against the notes under Eqs. 353, 354 and 358, pp. 317–318

- `as-printed` **(chosen)**: 19 °C.
- `same-as-the-others`: 18 °C, taking 19 as a slip.

Status: No official answer known.

### Which run of the hour gives the daily temperature that goes into the means?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `which-run-fills-the-means` · Eqs. 353 and 357, pp. 317–318, against §5.21.3.14, p. 319

- `real-power` **(chosen)**: The one with the power that the group really gets, the run real-power of group-heat-balance.
- `free-evolution`: The one without heating or cooling, the run without-power.

Status: No official answer known.

### In which mode does the long storage apply?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `mode-of-this-calculation` · Table 52, p. 308, and §5.21.3.2, p. 312

- `summer-comfort-only` **(chosen)**: In Th-D only.

Status: No official answer known.

### Which hour gives the loss of a wall, a floor or a bridge beside a buffer space?

[Heat losses of a zone in winter](components/losses-of-a-zone.yaml), `losses-that-change` · Eqs. 2402, 2403, 2405 and 2406, pp. 1361–1362, against Eqs. 295 and 304, pp. 293 and 301

- `constant`: The equations write no hour, so the losses do not change. Beside a glazed buffer space, whose reduction factor changes, there is then no result.
- `winter-mean` **(chosen)**: The mean over January and February, as for the windows. To calculate it, pass that mean of each input.

In 2012: Eqs. 196, 197, 199 and 200, pp. 163–164, write no hour either.

Status: No official answer known.

### Does the reported loss of a wall or a bridge include the reduction by a buffer space?

[Heat losses of a zone in winter](components/losses-of-a-zone.yaml), `with-the-buffer-space` · Eqs. 2402, 2403, 2405 and 2406, pp. 1361–1362, against Eqs. 295 and 296, p. 293, and Eqs. 304 and 305, p. 301

- `reduced` **(chosen)**: Yes, as Eqs. 295 and 304 give it. These are the outputs of opaque-walls and thermal-bridges.
- `without-the-space`: No. The loss is that without a buffer space, as in Eqs. 296 and 305. To calculate it, pass the sums of those. They do not change with the hour.

Status: No official answer known.

### Do the pipes inside a cooled floor or ceiling count in the length?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `pipes-in-a-cooled-floor` · Table 97, p. 582, with §8.7.1, p. 569

- `not-counted` **(chosen)**: No. Count the pipes up to the floor or ceiling, for example up to its manifold.
- `counted`: Yes. Add them to L_vc.

In 2012: The same words (pp. 553 and 566).

Status: No official answer known.

### What happens to the other half of the pump's electricity?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `rest-of-the-pump` · Eqs. 886 and 887, p. 587

- `lost` **(chosen)**: It is lost, and has no effect on the cooler.
- `warms-the-water`: It warms the water, and the cooler must take it away too.

In 2012: The same equations (Eqs. 949 and 950, p. 571).

Status: No official answer known.

### What is b_therm if the pipes outside the heated volume run through several spaces, for example a cellar and the open air?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `several-spaces-outside` · Eqs. 883 and 884, p. 587, with Table 97, p. 582

- `average-by-length` **(chosen)**: The average of the values of the spaces, weighted by the length of the pipes in each. Outdoors counts as 1.
- `highest-value`: That of the space with the highest b_therm, for all pipes. This overstates the losses while it is warmer outdoors than in the group, and understates them while it is colder.

In 2012: The same single values (p. 566) and equations (Eqs. 946 and 947, p. 571).

Status: No official answer known.

### Does the pump also warm the rooms if it stands outside the heated volume?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `pump-outside` · Eq. 886 and the sentence above it, p. 587, with Table 97, p. 583

- `always-half` **(chosen)**: Yes. Half of its electricity counts, wherever it stands.
- `only-inside`: No. Outside, pass 0 for phi_aux_vc_ds to recovered-losses.

In 2012: The same sentence (p. 571) and the same table (p. 567).

Status: No official answer known.

### Do the pipes inside a heated floor count in the length?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `pipes-in-a-heated-floor` · Table 97, p. 582, with §8.7.1, p. 569

- `not-counted` **(chosen)**: No. Count the pipes up to the floor, for example up to its manifold.
- `counted`: Yes. Add them to L_vc.

In 2012: The same words (pp. 553 and 566).

Status: No official answer known.

### What happens to the other half of the pump's electricity?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `rest-of-the-pump` · Eqs. 879 and 880, p. 586

- `lost` **(chosen)**: It is lost.
- `warms-the-water`: It warms the water, and the heaters give that much less.

In 2012: The same equations (Eqs. 942 and 943, p. 570).

Status: No official answer known.

### What is b_therm if the pipes outside the heated volume run through several spaces, for example a cellar and the open air?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `several-spaces-outside` · Eqs. 876 and 877, p. 586, with Table 97, p. 582

- `average-by-length` **(chosen)**: The average of the values of the spaces, weighted by the length of the pipes in each. Outdoors counts as 1.
- `coldest-space`: That of the space with the highest b_therm, for all pipes. This overstates the losses while it is colder outdoors than in the group.

In 2012: The same single values (p. 566) and equations (Eqs. 939 and 940, p. 570).

Status: No official answer known.

### Does the pump also warm the rooms if it stands outside the heated volume?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `pump-outside` · Eq. 879 and the sentence above it, p. 586, with Table 97, p. 583

- `always-half` **(chosen)**: Yes. Half of its electricity counts, wherever it stands.
- `only-inside`: No. Outside, pass 0 for phi_aux_vc_ds to recovered-losses.

In 2012: The same sentence (p. 570) and the same table (p. 567).

Status: No official answer known.

### What do shared pipes of type 2, individual networks only, lose?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `individual-networks` · Eqs. 914 and 917, pp. 600 and 602, against Eq. 916, p. 601, with the note on p. 595

- `by-their-length` **(chosen)**: What their length gives. Such a project has no shared pipes, so pass lengths of 0 and the pump none.
- `nothing-by-type`: Nothing, whatever length is entered. Pass lengths of 0 and the pump none in this case too.

Status: No official answer known. No effect if the entries follow the note.

### Does the electricity of the pump warm the water, so that the coolers must give more?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `heat-of-the-pump-in-the-water` · Eqs. 935 and 936, p. 609

- `lost` **(chosen)**: No. It has no effect on the coolers.
- `warms-the-water`: Yes, all that does not warm the rooms.

In 2012: The same equations (Eqs. 993 and 994, p. 590).

Status: No official answer known.

### Which part of the pump's electricity counts for each group?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `pump-of-each-group` · Eq. 2505, p. 1390, with Table 337, p. 1386, and §8.9.3.4, p. 594

- `by-cold-asked` **(chosen)**: Its share in the cold asked in that hour. If nobody asks for cold, its share in the floor area.
- `by-floor-area`: Always its share in the floor area that the pipes serve.

Status: No official answer known. No effect on the electricity of a whole building.

### What is b_therm if the shared pipes outside the heated volume run through several spaces, for example a cellar and the open air?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `several-spaces-outside` · Eqs. 932 and 933, p. 609, with Table 101, p. 604

- `average-by-length` **(chosen)**: The average of the values of the spaces, weighted by the length of the pipes in each. Outdoors counts as 1.
- `highest-value`: That of the space with the highest b_therm, for all pipes. This overstates the losses while it is warmer outdoors than 26 °C, and understates them while it is colder.

In 2012: The same equations (Eqs. 990 and 991, p. 590).

Status: No official answer known.

### Can a pump of variable speed use more than its power if the flow is above the design flow?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `more-than-the-design-flow` · Eq. 917, p. 602, with Eqs. 911, 912 and 916, pp. 600 and 601

- `as-printed` **(chosen)**: Yes. Mod_circ can be above 1.
- `full-power-at-most`: No. The flow counts up to the design flow.

In 2012: The same equation (Eq. 975, p. 583).

Status: No official answer known.

### What do shared pipes of type 2, individual networks only, lose?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `individual-networks` · Eq. 905, p. 597, against Eqs. 907 and 908, pp. 598 and 599, with the note on p. 595

- `by-their-length` **(chosen)**: What their length gives. Such a project has no shared pipes, so pass lengths of 0 and the pump none.
- `nothing-by-type`: Nothing, whatever length is entered. Pass lengths of 0 and the pump none in this case too.

Status: No official answer known. No effect if the entries follow the note.

### Does the electricity of the pump warm the water, so that the heaters give less?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `heat-of-the-pump-in-the-water` · Eqs. 927 and 928, p. 608

- `lost` **(chosen)**: No. It is lost.
- `warms-the-water`: Yes, all that does not warm the rooms.

In 2012: The same equations (Eqs. 985 and 986, p. 589).

Status: No official answer known.

### Which part of the pump's electricity counts for each group?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `pump-of-each-group` · Eq. 2505, p. 1390, with Table 337, p. 1386, and §8.9.3.4, p. 594

- `by-heat-asked` **(chosen)**: Its share in the heat asked in that hour. If nobody asks for heat, its share in the floor area.
- `by-floor-area`: Always its share in the floor area that the pipes serve.

Status: No official answer known. No effect on the electricity of a whole building.

### What is b_therm if the shared pipes outside the heated volume run through several spaces, for example a cellar and the open air?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `several-spaces-outside` · Eqs. 924 and 925, p. 608, with Table 101, p. 604

- `average-by-length` **(chosen)**: The average of the values of the spaces, weighted by the length of the pipes in each. Outdoors counts as 1.
- `coldest-space`: That of the space with the highest b_therm, for all pipes. This overstates the losses while it is colder outdoors than 20 °C.

In 2012: The same equations (Eqs. 982 and 983, p. 589).

Status: No official answer known.

### Can a pump of variable speed use more than its power if the flow is above the design flow?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `more-than-the-design-flow` · Eq. 908, p. 599, with Eqs. 902, 903 and 907, pp. 597 and 598

- `as-printed` **(chosen)**: Yes. Mod_circ can be above 1.
- `full-power-at-most`: No. The flow counts up to the design flow.

In 2012: The same equation (Eq. 968, p. 581).

Status: No official answer known.

### Which density is ρi,g?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `density-of-the-air` · Eqs. 622 and 627, p. 399. Table 63 does not list it

- `moist` **(chosen)**: That of Eq. 132 (p. 142), from the temperature and the humidity of the group at the end of the previous hour.
- `reference`: The 1.2 kg/m³ of Table 21.
- `dry`: That of Eq. 656 (p. 408), from the temperature alone.

In 2012: Eqs. 749 and 754, p. 430, print the same symbol.

Status: No official answer known.

### What does each group get of the electricity of a fan that serves several groups?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `fan-for-several-groups` · §6.4.4.1 and §6.4.4.2, p. 399, against Eqs. 642 and 646, pp. 407 and 408

- `whole-fan` **(chosen)**: The sheet does not divide it. Cvent is that of the whole fan. No formula changes. The caller must count it once.
- `divided-by-flow`: In proportion to the flow of the groups, as in sheet 6.5. No formula changes. The caller uses extract-fan, which has the same equations for the rest.

In 2012: Page 430 has no division either.

Status: No official answer known.

### What does a system give that draws no air?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `duct-without-air` · Eqs. 622, 623 and 627, p. 399, which divide by the flow

- `refused` **(chosen)**: It has no result. The caller leaves the system out.
- `power-only`: Equation 620 gives the power without any flow. Not calculated here, because the temperatures have no value.

In 2012: Eqs. 749, 750 and 754, p. 430, divide by the flow too.

Status: No official answer known.

### Where are the flows and the humidity that the sheet announces?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `what-the-sheet-announces` · §6.4.1, p. 396, and the first sentence of §6.4.4, p. 399

- `elsewhere-or-nowhere` **(chosen)**: The flows come from sheet 6.2. The humidity of the extracted air is not calculated.
- `as-extract-fan`: The humidity is that of the group, as extract-fan chooses. No formula changes here. The caller takes omega_i_fin.

In 2012: Page 430 has the same first sentence and no humidity.

Status: Read in the sheet. No official answer known.

### At which flow is the power of the fan entered, that of the outlets or that of the fan with excess and leaks?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `flow-of-the-fan-power` · Pventbase and Pventpointe in Table 63, p. 397, with the words above Eq. 430, p. 341

- `through-the-fan` **(chosen)**: The flow that passes the fan, with the excess Cdep and all leaks of the shaft. No formula changes. The caller takes the power of the fan at that flow, once with the normal and once with the high flow of the outlets.
- `asked-of-the-terminals`: The flow asked of the outlets, without excess and leaks. No formula changes. The caller takes the power at that flow, which is lower.

In 2012: Page 382 has the same words on the flow of the fan, and p. 428 the same names of the powers.

Status: No official answer known.

### Are these the months of the calendar or the months of 4 or 5 weeks of the scenarios?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `which-month` · Eqs. 2379 to 2384, p. 1359, which only write that the hour is in the month

- `calendar` **(chosen)**: Those of the calendar, 31 days for January.
- `scenarios`: Those of the scenarios. To calculate it, pass the hours to which legal-time gives this month m, and add the last 25, which have none, to month 12.

In 2012: Eqs. 87 to 89, p. 108, do not say it either.

Status: No official answer known. It changes the months, not the Bbio of the year.

### What does a group with a reference area of 0 add to Bbio?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `group-without-area` · Eqs. 2379 to 2381, p. 1359, which divide by that area

- `refused` **(chosen)**: It has no result. The component refuses it.
- `energy-counts`: Its energy still counts for the zone, whose area is not 0. Not calculated here, because the next components take needs per square metre of the group.

In 2012: Eqs. 87, p. 108, and 204, p. 165, divide only by the area of the building or the zone. There the energy of such a group would count.

Status: No official answer known.

### Does the light of shared halls, stairs and car parks count in Bbio?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `light-outside-the-rooms` · Eq. 2381, p. 1359, beside sheets 7.2 (p. 502) and 10.4 (p. 1327)

- `groups-only` **(chosen)**: No. Only the light of the groups counts.
- `all-light`: Yes. Those sheets give it per zone or per car park, not per group. Not calculated here.

In 2012: Eq. 91, p. 109, also adds only the lighting of the groups.

Status: No page says it in words. FAQ RE2020 004 of the ministry (last changed on 8 October 2026) is evidence for the choice. For the Cep it contradicts the printed sheets on car parks, and both stand.

### Do the flows that the fan must reach count for one duct or for all identical ones?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `flow-of-identical-ducts` · Eq. 706, p. 426, which multiplies the leaks by Nid and not the flow of the vents

- `all` **(chosen)**: For all of them together.
- `each`: For each duct. The flow of the vents is then multiplied as well.

In 2012: Eq. 820, p. 454, is the same.

Status: No official answer known.

### Which flow cools in the duct when the fan runs?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `flow-that-cools` · qv,cond in Eq. 709, p. 428, which only the natural balance gives

- `as-printed`: That of the natural balance, also in these hours.
- `flow-of-the-fan` **(chosen)**: That which the fan moves through one duct: vents and all leaks, divided by the number of ducts.

In 2012: Eq. 823, p. 456, is the same.

Status: No official answer known.

### Which temperature has the air at the top of a duct in which nothing moves?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `duct-without-air` · Eq. 709, p. 428

- `as-printed`: The formula divides by the flow and has no value.
- `surroundings` **(chosen)**: That of the surroundings of the duct, which the formula approaches when the flow becomes small. Without an area that loses heat it stays that of the group.

In 2012: Eq. 823, p. 456, is the same.

Status: Algebra.

### Is Acond,rep in Eq. 712 the area of one duct or of all identical ones?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `area-that-loses-heat` · Eq. 712, p. 428. Table 65 does not list Acond,rep

- `one-duct` **(chosen)**: That of one duct, the Acond of the leaks.
- `all-ducts`: That of all identical ducts.

In 2012: Eq. 826, p. 456, is the same.

Status: Settled by Eq. 709.

### Is the power that of one fan, or of all fans of identical ducts?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `power-of-identical-fans` · Eq. 708, p. 427, which has no Nid, with Table 65, pp. 414 and 416

- `all` **(chosen)**: That of all of them together.
- `each`: That of one fan, so it is multiplied by the number of ducts.

In 2012: Eq. 822, p. 455, is the same.

Status: No official answer known.

### Which pressure does the zone have before the first hour?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `pressure-of-the-first-hour` · Eq. 698, p. 423, which takes Pib(h-1)

- `none` **(chosen)**: That of the air outdoors at the floor. No formula changes. The caller gives P_ib = 0 and rho_ext_prev = rho_int_prev.
- `from-the-balance`: That which the balance of the zone gives without the ducts. No formula changes. The caller runs zone-air-balance once before.

Status: No official answer known.

### How is the flow divided over vents and leaks when the vents are self-regulating?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `leaks-beside-a-self-regulating-vent` · Eqs. 701 and 704, p. 424, which use Aboucheeq, and §6.6.3.1.1, p. 418, which defines it for fixed vents only

- `as-printed`: With Aboucheeq, for all vents. The caller must then give an opening for a self-regulating vent.
- `from-the-measurements` **(chosen)**: With the flows and leaks of the measurements between which the vent works, as in Eqs. 679 to 682. Fixed vents follow the equation.
- `own-law`: The leaks follow their own law, Eq. 678, at the pressure of the vent. The vents get the rest. Fixed vents follow the equation.

In 2012: Eqs. 815 and 818, p. 452, and Eq. 788, p. 446, are the same.

Status: No official answer known.

### Which density is ρref in the law of the vent?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `density-at-the-vent` · Eqs. 676, 701 and 704, pp. 418 and 424. Table 65 does not list it

- `reference` **(chosen)**: The 1.2 kg/m³ of Table 21, whatever the air.
- `indoor-air`: That of the air of the group, which passes the vent.

In 2012: Eqs. 790 and 815, pp. 446 and 452, are the same.

Status: No official answer known.

### Whose air is in a shared duct that serves several groups?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `duct-of-several-groups` · §6.6.3, p. 417, and Table 65, p. 412, which has the temperature of one group

- `each-group-its-own` **(chosen)**: The sheet runs for each group with its own air and the vents of that group. No formula changes.
- `mixed`: The mixed air of all groups on the duct. It is not calculated, because no page says how to mix it or how to divide the flow.

Status: No official answer known.

### Which area of the duct counts for the leaks if the project gives none?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `area-of-the-duct` · Table 65, p. 413, with Eqs. 421 and 424, pp. 339 and 340, and note 2 on p. 332

- `default-values` **(chosen)**: The default values of sheet 6.2, divided over the N_id ducts. In a house 0.05 m² per m² of living area. In collective housing 0.05 m² per m³/h of the high flow. The caller gives A_cond.
- `own-value-only`: None. The project must give the area. The caller gives A_cond.

Status: No official answer known.

### Which density has the air in the duct when it comes down from outdoors?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `density-of-air-that-comes-down` · Eqs. 686 and 687, p. 420, with p. 419 and Eq. 713, p. 428

- `as-printed` **(chosen)**: That of the group, whichever way the air goes.
- `outdoors`: That of the outdoor air when it comes down.

In 2012: Eqs. 800 and 801, p. 448, are the same.

Status: No official answer known.

### What if a cowl takes so little pressure without wind that 20 steps do not reach the end of the test?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `weak-loss-in-the-cowl` · The loop of Eq. 692, p. 421, which stops at n = 20

- `refuse`: Refuse the data of the cowl.
- `as-printed` **(chosen)**: Go on with n = 20, where the loop ends. The pressure of the cowl can then fall while the flow rises.

In 2012: Eq. 806, p. 449, stops at 20 too.

Status: No official answer known.

### In which band does a distance lie that is exactly a limit, such as 65 m?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `limits-of-the-bands` · The tables of §5.11.7, pp. 249 and 250

- `nearer-band` **(chosen)**: In the nearer one. 65 m belongs to 0–65 m.
- `farther-band`: In the farther one. 65 m belongs to 65–125 m. The greatest distance stays in the last band, because the row after it says "more than".

Status: No official answer known.

### Is a view of exactly 90° direct or partial?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `exactly-90-degrees` · §5.11.6, p. 247

- `partial` **(chosen)**: Partial.
- `direct`: Direct.

Status: No official answer known.

### Which column holds if the road is out of sight, part of it behind very protective obstacles and part behind slightly protective ones?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `hidden-by-both-kinds` · §5.11.6, p. 247, and the heads of the columns, pp. 249 and 250

- `slightly-protective` **(chosen)**: That of slightly protective obstacles, as soon as they are all that hides some part of the road.
- `very-protective`: That of very protective obstacles, as soon as one of them hides some part. The inputs do not tell whether there is one, so this cannot be calculated here.

Status: No official answer known.

### Has a roof window in the slope that faces away from the road a rear view?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `roof-window-on-the-far-side` · The special case of an inclined window, p. 248, against the definition of vue arrière, p. 247

- `rear` **(chosen)**: Yes, like a vertical window at the back.
- `hidden`: No. Its view is hidden, by very protective obstacles if nothing else counts.

Status: No official answer known.

### Can a roof window have a view hidden by slightly protective obstacles?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `hidden-roof-window` · The special case of an inclined window, p. 248, against the definitions on p. 247

- `by-the-obstacle` **(chosen)**: Yes, if the road would be in sight without such an obstacle.
- `always-very-protective`: No. A roof window that does not see the road has a view hidden by very protective obstacles.

Status: No official answer known.

### Which walls are the rear façade? And what is the view of a wall that has no road in front of it, without any obstacle?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `which-side-is-the-rear` · The definitions of vue partielle, vue masquée and vue arrière, p. 247

- `road-behind-the-wall` **(chosen)**: Every wall that has the whole road behind its plane is a rear one. If the road runs in front of the wall and a wing of the building hides it, the wing is an obstacle like any other.
- `only-the-opposite-wall`: Only the wall opposite the one that faces the road. A side wall without a road in front of it has a view hidden by very protective obstacles, as if the building were one. rear is then no and alpha 0.
- `every-shielded-wall`: Every wall from which the building hides the road, also by a wing.
- `partial-without-obstacle`: Only the opposite wall. A side wall without a road in front of it has a partial view, because 0° is less than 90°. The inputs do not tell it from a wall behind an obstacle, so this cannot be calculated here.

Status: No official answer known.

### Is the view from the back still a rear one if an obstacle hides the road too, or if the road bends and can be seen?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `obstacle-at-the-back` · The definitions of vue masquée and vue arrière, p. 247

- `rear-if-out-of-sight` **(chosen)**: With an obstacle, yes. If a bend brings some part of the road in front of the wall, no. Angle and obstacles then decide.
- `hidden-if-any-obstacle`: With an obstacle the view is a hidden one. The inputs do not tell whether there is one at the back, so this cannot be calculated here.

Status: No official answer known.

### Do the 10 m also count when judging whether a far obstacle hides the road at all?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `ten-metres-for-which-test` · §5.11.5.1 and the figure above it, p. 247

- `both-tests` **(chosen)**: Yes. Its top is taken 10 m lower for both tests.
- `very-protective-only`: No. They only count when its top is compared with the storey.
- `raise-the-window`: The window is taken 10 m higher, and the line of sight to the road is drawn from there. At the obstacle that line rises by less than 10 m.

Status: No official answer known. The figure shows it.

### Is an obstacle very protective if it is higher than the storey and the road can be seen over it, as with a road on a viaduct?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `high-obstacle-that-hides-nothing` · The definition of très protecteur, §5.11.5, p. 247

- `must-hide` **(chosen)**: No. An obstacle counts only if it hides some part of the road.
- `by-its-height`: Yes. Its height alone decides.

Status: No official answer known.

### With which height is the top of an obstacle compared?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `height-of-the-storey` · §5.11.5, p. 247

- `floor-of-the-storey` **(chosen)**: With the floor of the storey.
- `middle-of-the-window`: With the middle of the window.
- `top-of-the-window`: With the top of the window. An obstacle is then very protective only if it covers all of it.

Status: No official answer known.

### Is the distance that to the nearest point of the road if that point is hidden?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `nearest-point-out-of-sight` · §5.11.4, p. 246

- `nearest-point` **(chosen)**: Yes, seen or not.
- `nearest-visible-point`: No, that to the nearest part that can be seen.

Status: No official answer known.

### What if the category changes along a road?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `road-that-changes-category` · §5.11.3 to §5.11.7, pp. 246 to 250

- `one-element-each` **(chosen)**: Each part is a road of its own, with its own distance and angle.
- `noisiest-for-all`: The whole road has its noisiest category.

Status: No official answer known.

### From where is the distance to a railway measured?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `edge-of-a-railway` · §5.11.4, p. 246

- `nearest-edge` **(chosen)**: From the edge nearest to the building, as for a road.
- `not-said`: The rule is for roads only, and another text must say it for a railway.

Status: No official answer known.

### Which zone counts if the limit between two noise zones crosses the building?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `building-in-two-zones` · §5.11.3.1, p. 246

- `noisiest-zone` **(chosen)**: The noisier one, for all windows.
- `zone-of-the-window`: That in which each window lies.

Status: No official answer known.

### Does a road or railway count that the prefect has not put in a category?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `road-without-a-category` · §5.11.1, p. 245, and the tables, pp. 249 and 250

- `not-counted` **(chosen)**: No.
- `estimated`: Yes, with a category estimated from its traffic.

Status: No official answer known.

### Which class has a window with no road in range and outside all airport zones?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `no-source-near` · The sheet as a whole, pp. 245 to 250

- `BR1` **(chosen)**: BR1.
- `no-class`: None. The sheet does not apply.

Status: Settled by the last rows of the tables.

### Which class has a window of a room where people only pass through?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `rooms-of-passing-occupation` · The last line of §5.11.2.1, p. 245

- `by-the-tables` **(chosen)**: That of the tables, like any other window.
- `always-BR1`: BR1, whatever the noise.
- `never-BR1`: Never BR1. Nothing says which class it has instead, so this cannot be calculated here.
- `no-class`: None. Such rooms are left out.

In 2012: The table on p. 238 lists expo_BR as a number from 1 to 3 and does not say how it is found. A search of the text finds no sheet on it.

Status: No official answer known.

### Which holds if the tables and the order of 30 May 1996 on noise near roads and railways give different results?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `order-of-1996` · §5.11.2.1, p. 245

- `tables` **(chosen)**: The tables of this sheet.
- `the-order`: The order. A window is BR3 where that order asks for more than 30 dB of sound insulation.

Status: No official answer known.

### Are 7 and 22 numbers of hours in the table or times on the clock?

[Whether an empty zone counts as empty by day or by night](components/occupancy-for-shutters.yaml), `hours-7-and-22` · Eq. 52, p. 62, with the calendar on p. 56

- `numbers` **(chosen)**: Numbers of the table. An absence by day starts at 6 h or later and ends at 22 h or earlier.
- `start-of-the-hour`: Times at which the hour starts. It then starts at 7 h or later and ends at 23 h or earlier.

In 2012: Eq. 44, p. 68, has the same loops.

Status: The numbering of p. 56. No official answer known.

### How many dwellings has a zone of houses?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `dwellings-in-a-house` · Table 3, p. 53, and Eq. 32, p. 60, with Figure 11, p. 66

- `as-many-as-there-are` **(chosen)**: All the dwellings in the zone.
- `one-if-not-attached`: One, if the building counts as a detached house, even if it holds two dwellings. To calculate it, pass 1.

In 2012: Eq. 24, p. 66, has no number of dwellings for houses.

Status: The purpose of the formula. No official answer known.

### How many of the people of a zone are in a group?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `people-of-a-group` · Table 3, p. 53, against Eqs. 37 and 38, pp. 60–61

- `by-area` **(chosen)**: A part in proportion to its floor area.
- `all`: All of them. The number is that of the zone.

In 2012: Page 67 stops at the same point.

Status: The rule of the next two equations. No official answer known.

### Which week of the scenarios holds in the last 25 hours of the year?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `last-day-of-the-year` · §4.1.3.1, p. 56

- `first-week-of-january` **(chosen)**: Week 1 of month 1, as if the count started again. Pass its factors as the t_a_ inputs. The day and the hour stay those of legal-time, a Monday and one hour of a Tuesday.
- `last-week-of-december`: Week 4 of month 12, as if that week were longer. Pass its factors.

In 2012: Page 62 has the same table and is silent too.

Status: Ours. No official answer known.

### What happens with a declared transmittance of zero?

[Opaque walls of a group](components/opaque-walls.yaml), `wall-without-transmission` · §5.17.3.4, p. 292, against Table 48, p. 289

- `as-printed`: The formula for Rth divides by U_k and has no value, although Table 48 admits 0.
- `zero` **(chosen)**: A wall that conducts nothing conducts nothing in any position. R_total_k is given as 0 there, and neither it nor Rth_k is used.

In 2012: Page 337 divides by U_k in the same way, and Table 50, p. 334, admits 0.

Status: Algebra. No interpretation needed when U_k > 0.

### What if the declared transmittance leaves the wall itself a negative resistance?

[Opaque walls of a group](components/opaque-walls.yaml), `very-high-transmittance` · §5.17.3.4, p. 292, against Table 48, p. 289

- `as-printed` **(chosen)**: Calculate with the negative Rth_k. It occurs above 5.88 W/(m²·K) for a vertical wall, 7.14 upward and 4.76 downward. The domain refuses only what gives a transmittance without a positive value.
- `not-below-zero`: Take Rth_k as 0 at least. The wall then no longer keeps its declared transmittance in its own position.

In 2012: Page 337 and Table 50, p. 334, print the same, also without a limit.

Status: No official answer known.

### Is the first hour of the year number 0 or number 1?

[Opaque walls of a group](components/opaque-walls.yaml), `number-of-the-hour` · §5.17.3.3, p. 291, and Table 48, p. 289, against pp. 28, 56 and 1325

- `from-1` **(chosen)**: The first hour is 1 and the last 8760. Page 1325, in the sheet on car parks, numbers the time steps h of the year this way.
- `from-0`: The first hour is 0 and the last 8759. The table on p. 56 numbers the iterations of the simulation this way. The text then compares the input h less 1 with the ends of the season.

In 2012: Page 62 prints the same table of iterations from 0, and Table 50, p. 334, the same hours 2161 and 6553.

Status: No official answer known. The choice moves both ends of the growing season by one hour. The formulas stay the same.

### What is b_voute for a wall that leads outdoors?

[Opaque walls of a group](components/opaque-walls.yaml), `sky-without-a-buffer` · §5.17.3.2, p. 291

- `as-printed`: The only value printed is 0. Taken for every wall, no wall would ever exchange heat with the sky.
- `one-without-a-buffer` **(chosen)**: 0 holds for a wall next to a buffer space. Any other wall has 1.

In 2012: Page 336 prints the same value 0 and the same sentence, and nothing for a wall without a buffer space. For windows, Eq. 399, p. 306, writes both cases as in 2020.

Status: No official answer known.

### How does a floor above a crawl space or an unheated cellar enter, or a wall against the ground?

[Opaque walls of a group](components/opaque-walls.yaml), `ground-crawl-space-or-cellar` · §5.17.3.2, p. 291, with the Th-Bat rules (Annexe IV), §1.4.3, p. 20, and §§4.3.1.2.1 and 4.3.1.2.3, pp. 243 and 253

- `as-outdoors` **(chosen)**: As a wall that leads outdoors, with other_side outdoors, both b equal to 1, no sun and no exchange with the sky. U_k is the equivalent transmittance Ue of the Th-Bat rules.
- `as-a-buffer-space`: As a wall beside a buffer space, with a b of its own for the space below.

Status: The Th-Bat rules for the loss. No official answer known for sun and sky.

### What if the humidity comes out below zero?

[Outdoor climate at the site](components/outdoor-climate.yaml), `negative-humidity` · §3.1.3, pp. 31–32, and Table 1, p. 28

- `as-it-comes` **(chosen)**: Use the negative value.
- `limit-to-zero`: Take 0 instead, because air cannot hold less than no water.

In 2012: Page 41 prints the same formula without a limit, and p. 39 the same bounds for we0.

Status: No official answer known. Two editions have the same gap.

### What if the cold water comes out at or below 0 °C?

[Outdoor climate at the site](components/outdoor-climate.yaml), `cold-water-below-zero` · §3.1.3, pp. 31–32, and Table 1, p. 28

- `as-it-comes` **(chosen)**: Use the value, also when it is negative.
- `limit-to-zero`: Take 0 °C instead, because water in a pipe is not colder than ice.

In 2012: Page 41 prints the same formula without a limit, and p. 39 gives none for Teau0.

Status: No official answer known. Two editions have the same gap.

### What if the colder air at the site cannot hold the water vapour that is left?

[Outdoor climate at the site](components/outdoor-climate.yaml), `more-vapour-than-air-can-hold` · §3.1.3, p. 31, and Table 1, pp. 28–30

- `as-it-comes` **(chosen)**: Use the corrected humidity, also above saturation.
- `limit-to-saturation`: Take the most that the air can hold at its corrected temperature. Table 1 lists the saturation pressure Pvs and the pressure P, but this sheet prints no formula with them, so this option cannot be calculated here.

In 2012: Page 41 prints the same two formulas, and p. 40 lists Pvs and P, also without a formula on those pages.

Status: No official answer known.

### Does the sky temperature follow the altitude correction of the air temperature?

[Outdoor climate at the site](components/outdoor-climate.yaml), `sky-temperature-at-altitude` · §3.1.3, p. 31, and Table 1, pp. 28–29

- `as-given` **(chosen)**: No. The sky temperature of the file is used unchanged, as p. 31 says of outputs that have the name of an input. The air is 0.5, 2.5 or 4.5 K colder at the site, so the difference with a cold sky shrinks by as much.
- `same-difference`: Yes. Keep the difference between sky and air that the file has. Table 1 calls it dTeciel. The text does not print this.

In 2012: Table 1, pp. 39–40, has dTeciel too, and p. 41 the same list of corrections, without a sky temperature.

Status: No official answer known.

### Must a value outside the minimum and maximum of Table 1 be refused?

[Outdoor climate at the site](components/outdoor-climate.yaml), `limits-of-table-1` · Table 1, p. 28, with §3.1.3, pp. 31–32

- `only-the-impossible` **(chosen)**: Refuse only what cannot exist: negative water vapour, wind or sunlight in the file. Calculate an air temperature outside −20 to 50 °C, more than 25 g/kg of water vapour, more than 1370 W/m² of sunlight and a site below sea level.
- `every-limit`: Refuse everything outside the table. No formula changes, so this option is not calculated here.

In 2012: Table 1, p. 39, prints the same limits, and pp. 41–42 the same cases without a word on them.

Status: No official answer known. The choice changes no result that both options give.

### What do the distances to the sea and to the town, and the other unused names of Table 1, change?

[Outdoor climate at the site](components/outdoor-climate.yaml), `listed-but-never-used` · Table 1, pp. 28–30, and §3.1.3, pp. 31–33

- `nothing` **(chosen)**: Nothing. No input stands for them here.
- `local-correction`: They correct the weather for the place of the building. The text prints no formula for that, so this option cannot be calculated here.

In 2012: Table 1, pp. 39–40, lists the same names, and pp. 41–42 use none of them.

Status: No official answer known.

### Are these the temperatures of the site, or those of the weather file at sea level?

[Mean outdoor temperature of the year and its swing](components/outdoor-temperatures-of-the-year.yaml), `temperature-at-the-site` · Table 69, pp. 434–435, and p. 437

- `site` **(chosen)**: Those of the site, after the correction for altitude.
- `sea-level`: Those of the weather file. To calculate it, pass Te0 of the file as theta_ext.

In 2012: Page 464 has a table of both numbers for the summer comfort calculation, by climate zone and by this class of altitude. From one class to the next the mean falls by 2 K, and the swing stays. That is the correction of outdoor-climate.

Status: No official answer known for 2020. The previous official text lowers the mean with the altitude.

### Which year gives these two numbers in the summer comfort calculation, Th-D?

[Mean outdoor temperature of the year and its swing](components/outdoor-temperatures-of-the-year.yaml), `year-for-summer-comfort` · Page 437, which mentions no calculation

- `weather-of-the-calculation` **(chosen)**: The year of weather that this calculation uses, as in every other calculation.
- `table-of-2012`: Fixed values by climate zone and altitude. Only the previous method prints them. This component does not have them.

In 2012: Page 464 says that summer comfort is calculated on a hot sequence of a few days, from which no monthly means can be taken, and prints a table instead. The 2020 sheet has neither.

Status: No official answer known.

### Are the months those of the calendar, or those of the scenarios?

[Mean outdoor temperature of the year and its swing](components/outdoor-temperatures-of-the-year.yaml), `months-of-the-calendar` · Page 437

- `calendar` **(chosen)**: Those of the calendar.
- `scenarios`: Those of the scenarios, which have 4 or 5 whole weeks. To calculate it, pass the output m of legal-time as IMOIS. An hour for which m is 0 has to be left out.

In 2012: Page 464 does not say either.

Status: No official answer known.

### Which share of the panels on the plot does a building get in an hour when no building uses electricity?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `nobody-uses-electricity` · Eq. 2525, p. 1393, which then divides 0 by 0

- `as-printed`: Undefined.
- `none` **(chosen)**: None.
- `equal-parts`: The same share for every building of the project.

In 2012: No panels on a plot were found.

Status: No official answer known.

### What is TAP in an hour when the building uses no electricity?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `the-building-uses-nothing` · Eq. 2529, p. 1394, which then divides 0 by 0, and the note below it, which speaks of TAC only

- `as-printed`: Undefined.
- `zero` **(chosen)**: 0, as the note does for TAC.

In 2012: Nothing comparable was found.

Status: No official answer known.

### How much of the solar electricity belongs to one zone, and does the balance of a zone close?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `production-of-a-zone` · Eqs. 2532 to 2534 and 2536, p. 1394. The first two use a production of the zone that no equation gives

- `not-calculated` **(chosen)**: Left out here. Multiply TAC by the production that you attribute to the zone. The imports of a zone do not need it.
- `by-use`: Divide it by the electricity that each zone uses, as Eq. 2525 does between buildings. Not calculated here.

In 2012: Eqs. 116 (p. 113) and 119 (p. 114) give both kinds of production for the building, the second as a sum over its groups.

Status: No official answer known.

### Do networks at rest count in the highest departure temperature?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `networks-at-rest` · Eq. 907, p. 598, with Eqs. 859 to 861, pp. 576 and 577

- `all-networks` **(chosen)**: Yes, with the temperature of their room.
- `only-those-that-run`: No.

In 2012: The same equation (Eq. 967, p. 580) and introduction (p. 572).

Status: No official answer known.

### Does the lowest flow of a network also count while that network is at rest?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `lowest-flow-of-the-others` · Eqs. 903 and 907, pp. 597 and 598, with Eq. 918, p. 602

- `all-networks` **(chosen)**: Yes. While one network runs, the lowest flows of all count.
- `only-those-that-run`: No. Then nothing passes by the emitters as long as each network keeps to its own lowest flow.

In 2012: The same equations (Eqs. 965 and 967, p. 580, and Eq. 976, p. 583).

Status: No official answer known.

### Does a restart of cooling count as a restart for a heating network?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `restart-of-cooling` · Eq. 888, p. 593, with Eq. 848, p. 561, and Eq. 1005, p. 670

- `any-restart` **(chosen)**: Yes. A group has one mark for both.
- `heating-only`: No. Pass 1 only if theta_iich_relance of restart-of-heating is above 0 °C.

In 2012: The same equations (Eq. 951, p. 577, and Eq. 1052, p. 649).

Status: No official answer known.

### Do the main pipes lose heat in an hour in which no water flows at all?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `main-pipes-without-a-flow` · Eq. 2883, p. 1540, against Eqs. 2885 and 2888, pp. 1540 and 1541

- `as-printed` **(chosen)**: Yes. Only the pipes to the modules stop losing heat.
- `False`: No. Without a flow nothing is lost.

In 2012: Eq. 981, p. 589, has no condition on the flow either.

Status: No official answer known.

### How are the losses and the electricity of the shared pipes divided among the groups?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `shares-of-the-groups` · Table of inputs, p. 1527, with Eqs. 2883 and 2889, pp. 1540 and 1541

- `by-floor-area` **(chosen)**: By the floor area that each network serves, as for shared hot water pipes.
- `not-said`: The sheet does not say. The caller decides, and W_aux_dp_e and the two losses are for the whole network.

Status: No official answer known.

### Do the losses of the systems also warm the group in Th-D, the calculation of the summer indicator?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `in-which-calculations` · §11.1, pp. 1333–1339, with §8.32.3.1, p. 993, and Figure 14, p. 101

- `th-c-and-th-d` **(chosen)**: Yes, as in Th-C. Run this component in both.
- `th-c-only`: No. Pass 0 for phi_recup_conv and phi_recup_rad in Th-D.
- `fans-only-in-th-d`: In Th-D only the heat of ceiling fans counts. Pass phi_th_BA_vc, and nothing for all other equipment.

In 2012: The sheet names no calculation either (p. 1121), and its first equation has no term for ceiling fans (Eq. 1752, p. 1125).

Status: No official answer known.

### Do the pipes and pumps that supply air handling units warm the group?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `networks-of-air-handling-units` · §11.1.3.2, p. 1338, with Eq. 944, p. 616, and Table 105, p. 621

- `as-shared-networks` **(chosen)**: Yes. Pass each of them as one more element of dp. Rat_surf_dp is its ratio for the group (Eq. 944), phi_pertes_vc_dp its loss and phi_aux_vc_dp the heat of its pump, printed φpertes_vc and φaux_vc in Table 105. If it both heats and cools, do so for each.
- `left-out`: No. This sheet has no term for them.

In 2012: This sheet has no term for them either (pp. 1122–1126).

Status: No official answer known.

### Where does the heat lost by the pipes of a solar installation enter?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `solar-pipes` · The list on p. 1334 and the figure on p. 1035 against Eqs. 2355 to 2362

- `with-the-generation` **(chosen)**: In phi_vc_tot. No further term is needed.
- `separate-term`: In a term of its own, which the sheet forgot. Pass it as one more element of phi_vc_tot. Its share is not stated.

In 2012: The list is the same (p. 1121), and so is the sentence on the sum (p. 1002).

Status: The words of p. 1170. This sheet does not repeat them.

### How does a group count that a generation supplies for one service only, such as hot water?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `area-share-of-a-generation` · Table 324, p. 1335, and p. 1173

- `in-full` **(chosen)**: With its whole floor area, once, whatever the number of services.
- `by-service`: Each service has its own share, with the groups that it supplies. The text does not say how to divide the heat of the generation among the services.

In 2012: The same words in the table of this sheet (p. 1122).

Status: No official answer known.

### How much of the heat of direct geocooling goes to the air?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `geocooling-to-the-air` · Eq. 1632, p. 986, with p. 1339

- `fan-in-full` **(chosen)**: All of the local fan and half of the pipes.
- `half-of-everything`: Half of the total, fan included.

Status: No official answer known.

### Do cooling pipes and cold equipment cool the group or warm it?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `sign-of-cooling-pipes` · Eqs. 2356 and 2360, p. 1338, with Eq. 882, p. 587, and Eq. 931, p. 609

- `negative` **(chosen)**: They cool it. Pass the negative number that sheets 8.8 and 8.10 give, and a negative one for the cold that a generation or geocooling loses to the rooms.
- `positive-amount`: They warm it like heating pipes. Pass the number without its sign.

Status: Follows from Eqs. 882 and 931. This sheet does not say it.

### Does a restart begin for people who return on a day on which the season is closed?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `return-out-of-season` · §8.5.3.3, pp. 560–561, with Table 91, p. 557, and p. 554

- `season-of-this-hour` **(chosen)**: Yes. Only the season of the calculated hour counts. At the change of day the restart stops.
- `season-of-the-return-too`: No. To calculate it, pass 0 instead of 1 in p_ch for the hours of a day on which the heating season is closed, and the same in p_fr for cooling.

In 2012: Page 544 has the same condition for heating and p. 545 for cooling.

Status: No official answer known. The indicator with the day j supports the choice.

### What holds for heating without any programmer?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `no-programmer` · §8.5.3.1, p. 559, with Table 91, p. 557

- `one-of-the-three` **(chosen)**: The sheet does not provide for it. The type must be given, and the component takes no default.
- `no-restart`: There is no restart. To calculate it, pass Aut_ch_eff = 0 to this component only.

In 2012: Page 543 has the same types.

Status: No official answer known.

### Which hour says whether the absence is a short or a long one?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `which-absence` · Tables 92 and 93, p. 559, which print pch(t) and pfr(t), with Eqs. 846 and 847, pp. 560–561

- `this-hour` **(chosen)**: The hour that is calculated.
- `last-hour`: The last hour before the return. Not calculated here.
- `whole-absence`: The absence as a whole, so a long one stays long until people come back. Not calculated here, since the component does not see the hours before.

In 2012: Tables 88 and 89, p. 543, print the same.

Status: No official answer known. The argument h in the equations supports the choice.

### To which whole number is a half rounded?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `half-an-hour` · Eq. 844 and the sentence above it, p. 560

- `up` **(chosen)**: Up, so 2.5 h becomes 3 h.
- `down`: Down, so 2.5 h becomes 2 h.
- `to-even`: To the even number, as some programming languages do. 0.5 h becomes 0 h, and 1.5 h and 2.5 h become 2 h.

In 2012: Eq. 907, p. 544, is the same.

Status: No official answer known.

### What if a normal setpoint is 0 °C or lower for heating, or 100 °C or higher for cooling?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `signs-for-no-restart` · Table 91, p. 557, with the limits −∞ and +∞, and Eqs. 845 to 848, pp. 560–561

- `refused`: It is refused, because 0 °C and 100 °C stand for no restart.
- `as-printed` **(chosen)**: It is calculated as printed. The previous value, 0 °C or 100 °C, is then not below the heating setpoint or not above the cooling setpoint, and is kept. So no restart with a clock or an optimiser ever begins. Cooling without a clock gives its setpoint, and i_relance does not count it.

In 2012: Table 87, p. 541, and Eqs. 908 to 911, pp. 544–545, do the same.

Status: Ours. It concerns no ordinary building.

### Are 0 °C and 100 °C the values before the first hour of the year or those of the first hour itself?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `first-hour` · Eq. 845 and the sentence below it, p. 560, with p. 56

- `before-the-first-hour` **(chosen)**: Those before it. The first hour is calculated like every other.
- `of-the-first-hour`: Those of the first hour. To calculate it, pass Aut_ch_eff = 0 and Aut_fr_eff = 0 in that hour.

In 2012: Eq. 908, p. 544, is the same.

Status: No official answer known. Uncertain.

### What do the last six hours of the year see ahead of them?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `end-of-the-year` · Table 91, p. 557, which asks for the values up to h+6

- `first-hours-of-the-year` **(chosen)**: The first hours of the same year, as if it began again. Pass their values.
- `nobody-comes-back`: No return. Pass 0 for the hours after the last.

In 2012: Table 87, p. 541, asks for the same hours and is silent too.

Status: Ours. No official answer known.

### What holds for a group that no generation serves?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `group-without-a-generation` · The condition above Eq. 840, p. 554

- `own-season` **(chosen)**: It keeps its own season.
- `refuse`: There is no result, because there is nothing to take a maximum of.

In 2012: The same condition (p. 538).

Status: No official answer known.

### What is id_raccord_reseau if some networks of a generation can be shut off and others cannot?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `one-type-per-generation` · Table 90, p. 552, against p. 551

- `permanent` **(chosen)**: 1 for all its groups. It is 0 only if every network can be shut off.
- `by-group`: 1 for a group whose own network cannot be shut off, and 0 for the others.

In 2012: The same words (p. 535) and table (p. 536).

Status: No official answer known.

### What is id_raccord_reseau for electric radiators, stoves and other equipment without pipes?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `equipment-without-pipes` · Table 90, p. 552, with p. 588

- `can-be-shut-off` **(chosen)**: 0. Each group keeps its own season.
- `permanent`: 1. All groups on the same generation share a season.

In 2012: Nothing on it in the sheet (pp. 535 to 539). The sheets on networks were not looked at.

Status: No official answer known.

### What does Aut_ch_eff equal in Th-D?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `summer-comfort` · §8.4.3, p. 554, with Eq. 91, p. 93, and Eq. 78, p. 88

- `own-season` **(chosen)**: The season of the group itself. Pass no generation, as in Th-B.
- `as-in-the-energy-calculation`: The same as in Th-C. Pass the generations.

In 2012: The same sentence (p. 538). Its comfort calculation, Th-E, was not looked at for this.

Status: No official answer known.

### What does day 1 compare with?

[Start and end of the seasons](components/season-dates.yaml), `day-one` · Eq. 92, p. 94, with p. 85

- `nothing` **(chosen)**: Nothing. The heating season is already running when the year starts, so day 1 is no start.
- `a-day-without-heating`: A permission of 0. The heating season then starts on day 1, until the start in autumn replaces the date.

In 2012: Page 83 has the same initial value.

Status: The text itself for heating. Cooling is 0 on day 1 in any case.

### What is the date of a season that never starts or never ends?

[Start and end of the seasons](components/season-dates.yaml), `no-change` · Eq. 92, p. 94

- `zero` **(chosen)**: 0, a number that is no day. Whoever shows the date should say that there is none.
- `ends-of-the-year`: Day 1 for a start and day 365 for an end. This option is not calculated.

In 2012: Eq. 84, p. 93, has the same gap.

Status: Our convention. No official answer known.

### Which need counts in Th-D?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `needs-in-summer-comfort` · §§4.6.3.1.2 and 4.6.3.1.3, pp. 86–87, and §§4.6.3.2.3 and 4.6.3.2.4, p. 92

- `at-the-generators` **(chosen)**: The one at the generators, as in Th-C.
- `at-the-emitters`: The one at the emitters, as in Th-B.

In 2012: Pages 85, 86 and 90 reserve each section for one of two calculations. Its comfort calculation, Th-E, needed neither, because its seasons were fixed (Eqs. 82 and 83, p. 92).

Status: No official answer known.

### Does the hour at 9 h belong to the day that ends, to the day that starts, or to both?

[Needs and discomfort of one day, for the seasons](components/season-day-totals.yaml), `both-ends-at-nine` · The limits of the sums in Eqs. 68 to 75, pp. 86–87, and 82 to 86, pp. 91–92, with Table 8, p. 81, and p. 80

- `nine-to-nine` **(chosen)**: To one of them. A day is the time between nine o'clock and nine o'clock, 24 hours.
- `twenty-five-terms`: To both, as both limits are printed. The hour then counts twice in a sum built up day by day, and Eqs. 71 and 85 have 673 terms. To calculate it, pass 25 hours. On the day in autumn with 25 hours that makes 26, which is refused.
- `eight-to-eight`: To the day that starts, if hleg = 9 is the hour that ends at 9 h. The test at that hour then sees the time from 8 to 8 h. To calculate it, pass those 24 hours.

In 2012: Its sums run over whole days, and the test is made at the first step of the day (pp. 84 to 91).

Status: The number of hours is settled by the text. Which hour drops out is not.

### When does a generation serve a group for heating, or for cooling?

[Days on which the heaters or coolers may run](components/season-of-a-generation.yaml), `who-is-served` · §8.4.3.1, p. 554, with Table 90, p. 552, and p. 588

- `whole-path` **(chosen)**: If some path from the generation to the group can do it. The network between groups must have the function (idfonction_ch or idfonction_fr with dp above), and so must the network inside the group (with ds above) if the path goes to emitters. On a path through an air handling unit there is only the first.
- `first-network-only`: If a network between groups that leads to it has the function, whatever the network inside the group can do.

In 2012: The same table (p. 536) and the same words (p. 538).

Status: No official answer known. The rule is our construction from inputs that have no other use.

### Is a network that can only cool in season when its groups are heated?

[Days on which a network of pipes or an air handling unit runs](components/season-of-a-network.yaml), `function-of-the-network` · Eqs. 842 and 843, p. 555, with Table 90, p. 552, and Figure 95, p. 566

- `as-printed` **(chosen)**: Yes, by name. The value for the service that it does not have must then not be used.
- `only-its-function`: No. Multiply the results by idfonction_ch and idfonction_fr of the network, but not those of an air handling unit itself. This option is not calculated.

In 2012: The same formulas (Eqs. 905 and 906, p. 539) and table (p. 536).

Status: No official answer known.

### A group is kept in season by one generation. Are its pipes from another generation in season too?

[Days on which a network of pipes or an air handling unit runs](components/season-of-a-network.yaml), `group-on-two-generations` · Eqs. 840 and 842, pp. 554 and 555, against p. 551

- `as-printed` **(chosen)**: Yes. A group has one season for all its networks, whichever generation gave it.
- `by-its-own-generation`: No. A network follows its own generation. If that generation can shut it off, only the own seasons of its groups count. This option is not calculated.

In 2012: The same formulas (pp. 538 and 539) and words (p. 535).

Status: The equation. No official answer known.

### What is Aut_ch_eff in Th-D?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `effective-season-in-summer-comfort` · Eq. 78, p. 88, with §4.6.3.3, p. 93, and §8.4.3, p. 554

- `given-by-the-caller` **(chosen)**: The component asks for it, as in Th-C.
- `own-season`: The permission of the group itself, as in Th-B.

In 2012: Page 92 has the same rule for Bbio. Its comfort calculation has fixed seasons.

Status: No official answer known.

### Does a group without a heating system have a heating season?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `group-without-heating` · §4.6.3.1, pp. 85 to 89, against p. 90

- `the-same-rules` **(chosen)**: Yes, by the same equations. Heating is allowed for the first eight weeks, can stop from day 57 on, and can start again when the rooms are cold.
- `never`: No, as for a group without cooling. No input here says that there is no heating system, so the caller then sets Aut_ch_pro to 0.

In 2012: The same. Page 88 has the exception for cooling only.

Status: No official answer known.

### What is the threshold if the ordinary week has no occupied hour?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `nobody-ever-there` · Eqs. 78 and 81, pp. 88–89, and Eq. 88, p. 93

- `only-where-it-decides` **(chosen)**: It is not known, but it is at least half of 40 °C.h, whatever the share. Below that no season starts. A sum of half or more on a day on which it is tested is refused.
- `half`: Half of 40 °C.h. Such a sum then starts the season. This option is not calculated.
- `refuse`: There is none, so there is no result, not even on days on which no start is tested. This option is not calculated.

In 2012: The same division and the same maximum (pp. 87 and 91).

Status: Algebra. No official answer known.

### In Th-D, does the sum of degree-hours too cold go on through the days of the adaptive comfort period?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `cold-sum-in-the-comfort-period` · §4.6.3.1.1, p. 86, with Eqs. 77 and 80, pp. 88–89

- `goes-on` **(chosen)**: Yes. It runs on every day on which the heating is off and could start again, whatever the reason.
- `starts-afresh`: No. It stops in the period and starts with one day after it. This component does not know the period, so the option is not calculated.

In 2012: The method has no such period.

Status: No official answer known.

### What happens to the 672 hours when the clock changes?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `clock-change` · Eqs. 71 to 75, 85 and 86, pp. 87 and 92, with p. 31

- `twenty-eight-days` **(chosen)**: The sums run from 9 h to 9 h over 28 days. In spring that is 671 hours and in autumn 673. The divisor stays 672.
- `last-672-hours`: The sums run over the last 672 hours, whatever the clock says. The totals of whole days cannot give that, so it is not calculated here.

In 2012: Its days start at the first step of the day of the weather file (pp. 84 to 91), so the question does not arise.

Status: No official answer known.

### To which sector does a sun belong that stands exactly between two of them?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `edges-of-the-sectors` · §3.2.3.14.1 and Figure 10, p. 49

- `to-the-next` **(chosen)**: Clockwise, a sector holds the edge at which it starts. A sun straight in front is in sector 19, and one straight behind in sector 1.
- `to-the-previous`: A sector holds the edge at which it ends. The same suns are in sectors 18 and 36.

In 2012: Page 55 is silent too. It has 18 sectors of 10°, and its Figure 4 is an example with 4 of them in front of the wall.

Status: No official answer known.

### From which direction are the sectors of a horizontal surface counted?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `horizontal-surface` · Figure 10, p. 49, with Table 2, p. 35

- `from-alpha` **(chosen)**: From alpha, as for every slope. The caller chooses alpha and describes the sectors from it.
- `from-the-south`: From the south, whatever alpha is. This is the same as giving alpha = 0 here.

In 2012: Page 55 also admits every slope, and Table 2, p. 44, has the same words on alpha.

Status: No official answer known.

### Do the trees have their own heights, or those of the horizon?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `heights-of-the-trees` · §3.2.3.15.1, p. 50, with Table 2, p. 36

- `their-own` **(chosen)**: The trees have a list of 36 heights of their own.
- `the-same-list`: Table 2 lists one set of heights γi. Use it for both masks.

In 2012: Table 2, p. 45, and pp. 55 and 56 are the same.

Status: No official answer known.

### Is the first hour of the year number 0 or number 1?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `number-of-the-hour` · §3.2.3.15, p. 50, and Table 2, p. 36, against pp. 28, 56 and 1325

- `from-1` **(chosen)**: The first hour is 1 and the last 8760. Page 1325, in the sheet on car parks, numbers the time steps of the year this way.
- `from-0`: The first hour is 0 and the last 8759. The table on p. 56 numbers the iterations of the simulation this way. The text then compares the input h less 1 with the ends of the season.

In 2012: Page 62 prints the same table of iterations from 0, and Table 2, p. 45, the same two hours.

Status: No official answer known.

### What is the angle Az of Table 2 for?

[Shading by the horizon and by deciduous trees](components/shading-by-horizon.yaml), `unused-angle-of-the-sectors` · Table 2, p. 36, and Table 326, p. 1344, against §3.2.3.14.1, p. 49

- `not-used` **(chosen)**: Nothing. The 36 sectors of 10° follow from the text and Figure 10.
- `free-edges`: The user gives the angles of the sectors, which need not be 10° apart.

In 2012: Page 55 also fixes the width at 10°, with 18 sectors, and Table 2, p. 45, has the same row Az.

Status: No official answer known.

### What is dhg, the distance that Eq. 20 takes off the shadow of the overhang?

[Shading of a surface by masks](components/shading-by-masks.yaml), `undefined-distance-of-the-overhang` · Eq. 20, p. 44, against Figure 8, p. 44, Table 2, p. 36, and Eq. 21, p. 46

- `height-of-the-overhang-above-the-surface` **(chosen)**: dhg is dhp, the distance between the surface and the overhang.
- `distance-of-the-left-fin`: dhg is dpg, because g stands for left elsewhere.
- `zero`: Take off nothing, as if the overhang touched the surface.

In 2012: Eq. 14, p. 52, prints dhp at this place. The letter changed in 2020.

Status: No official answer known for 2020. The previous official text prints dhp.

### Which direction does alpha give for a distant plane beside a horizontal surface?

[Shading of a surface by masks](components/shading-by-masks.yaml), `direction-of-a-mask-beside-a-flat-surface` · Table 2, p. 35, with Eq. 22, p. 47

- `towards-the-mask` **(chosen)**: The direction in which one sees the mask from the surface. A building south of a flat roof has alpha = 0.
- `the-side-that-the-mask-shows`: The direction that the mask itself faces. The same building shows the roof its north side and has alpha = 180.

In 2012: The same words in Table 2, p. 44, and the same equation (Eq. 16, p. 54).

Status: No official answer known.

### What if a distant plane stands in another direction than the surface faces?

[Shading of a surface by masks](components/shading-by-masks.yaml), `mask-in-another-direction` · Eq. 22, p. 47, with Table 2, p. 35

- `direction-of-the-surface` **(chosen)**: As printed, the plane always stands in front of the surface, square to alpha. It shades only when the sun is on that side.
- `direction-of-the-mask`: Use the direction of the mask in phi_E for every slope. A building behind the ridge could then shade a sloping roof. The text has no input for this direction unless the surface is horizontal, so this option cannot be calculated here.

In 2012: Table 2, p. 44, and Eq. 16, p. 54, are the same.

Status: No official answer known.

### Is the surface lit when the ray over the distant plane meets its centre exactly?

[Shading of a surface by masks](components/shading-by-masks.yaml), `ray-through-the-centre` · Eq. 22, p. 47

- `in-the-sun` **(chosen)**: The text prints only dhE > hpE (1) and dhE < hpE (0). Leave the factor at 1 when neither holds.
- `in-the-shade`: Count equality as shade.

In 2012: Eq. 16, p. 54, has the same gap, p. 47 the same start at 1, and p. 55 the same rule for sectors.

Status: No official answer known.

### Is the total on a horizontal surface taken with or without its masks?

[Shading of a surface by masks](components/shading-by-masks.yaml), `total-on-a-horizontal-surface` · Eq. 26, p. 51, against Table 2, p. 37

- `with-masks` **(chosen)**: Add the three irradiances after shading, those with a star. Each horizontal surface then has its own total.
- `without-masks`: One value for the whole site, before any shading.

In 2012: Page 57 has no such equation.

Status: No official answer known.

### What happens when the weather gives a sun below the horizon?

[Shading of a surface by masks](components/shading-by-masks.yaml), `sun-below-the-horizon` · Eqs. 20 and 22, pp. 44 and 47, against Table 1, p. 28

- `only-without-direct-sunlight` **(chosen)**: Calculate with a negative height if the direct irradiance and illuminance are 0, and refuse the hour if they are not.
- `refuse`: Table 1 gives 0 as the minimum height. Refuse every negative one, so that the weather must give 0 at night.

In 2012: Table 1, p. 39, has the same minimum, and Eqs. 14 and 16, pp. 52 and 54, have no test either.

Status: No official answer known.

### Does a tank that has reached its highest temperature still get its share?

[One solar loop shared by the tanks of several homes](components/shared-solar-loop.yaml), `tank-that-is-full` · The first sentences of step 2 and Eq. 2008, p. 1186

- `yes-it-does` **(chosen)**: Yes. The tank sheds what is too much (Eq. 1779 in tank-zones), and the heat is lost.
- `the-others-take-it`: No. The other tanks share it. Not calculated here, because the page has no formula for it.

In 2012: Page 1075 has the same sentence and the same equation.

Status: No official answer known.

### Does the clock look at the legal time at the start or at the end of the hour?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `start-or-end-of-the-hour` · Eq. 182, p. 191, and Table 33, p. 180, with p. 31

- `end` **(chosen)**: At the end. A day from 8 to 18 lasts from 8 to 18 h.
- `start`: At the start. It then lasts from 9 to 19 h.

In 2012: Page 262 prints the same condition, and Table 39, p. 250, the same range of 1 to 24. Page 41 has the same formula for the hour.

Status: No official answer known.

### What if the day ends before it starts, for example from 7 to 1 h?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `a-day-past-midnight` · Eq. 182, p. 191

- `always-night` **(chosen)**: The condition is then never met, so it is always night.
- `past-midnight`: The day runs past midnight and ends on the next morning. If both times are equal, it lasts 24 hours.

In 2012: Page 262 prints the same condition.

Status: No official answer known.

### What happens when the temperature is exactly at one of the two limits?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `exactly-at-a-limit` · §5.9.3.2.8 and Figure 31, p. 193

- `keep` **(chosen)**: The control keeps what it had, as between the limits.
- `switch`: It changes at the limit itself, where Figure 31 draws the vertical line.

In 2012: Page 264 has the same conditions and the same figure.

Status: No official answer known.

### Between the two temperatures, does the control keep the column or the ratio?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `what-is-remembered` · §5.9.3.2.8 and Figure 31, p. 193

- `the-column` **(chosen)**: The column, warm or cool. When night falls, or people leave, the ratio changes to that of the same column in the new situation.
- `the-ratio`: The ratio itself. The shutter then does not move until the room gets warmer or cooler than the limits.

In 2012: Page 264 is the same.

Status: No official answer known.

### Does the control go on watching the temperature while the wind holds the blind up?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `while-the-wind-blows` · §5.9.3.2.8, p. 193, and Eqs. 190 and 191, pp. 209 and 210

- `goes-on` **(chosen)**: Yes. branche follows the temperature in every hour.
- `stops`: No. After the wind the control takes up what it had before. In such an hour the caller passes branche_previous on instead of branche. The formulas stay the same.

Status: No official answer known. No effect on shutters and on blinds indoors.

### Does the automatic control follow another table in Th-D after a hot day?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `table-in-th-d` · Eqs. 202 to 204, pp. 216 and 217, and Table 34, p. 218

- `same-table` **(chosen)**: No. Figures 44 and 45 hold in Th-D too.
- `table-34`: Yes, that of Table 34, in the adaptive period when the day before reached its limit. That table has no row for an automatic control, so this cannot be calculated.

Status: No official answer known.

### What does branche_previous hold in the first hour of the year?

[What an automatic shutter or roller blind does](components/shutter-automation.yaml), `first-hour` · §5.9.3.2.8, p. 193

- `cool` **(chosen)**: 0. The room counts as cool until it gets warmer than the upper limit.
- `warm`: 1. It counts as warm until it gets cooler than the lower limit.

In 2012: Page 264 says nothing either.

Status: No official answer known.

### What if the two indicators of occupancy disagree?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `two-indicators-of-occupancy` · Eqs. 183 and 188 to 193, pp. 192 and 208 to 212, with Table 33, p. 180

- `each-as-printed` **(chosen)**: i_occ_gpm decides between day and night. i_occ_zone decides everything else.
- `only-gpm`: Use i_occ_gpm for both. The caller then gives i_occ_zone = 1 exactly when i_occ_gpm = 1. The formulas stay the same.

In 2012: Pages 262, 278 and 282 use the two in the same places.

Status: No official answer known. No effect if the scenarios agree.

### Who decides between day and night where someone overrules the automatic control?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `day-of-an-overruled-window` · Eqs. 186 and 190, pp. 206 and 209, with §5.9.3.2.7.1, pp. 191 and 192

- `the-clock` **(chosen)**: The clock of the automatic control (Eq. 182), as for the other windows.
- `the-light`: The light on the window and the occupancy (Eq. 183), as for manual management.

In 2012: Pages 262 and 276 are the same.

Status: No official answer known.

### Which reduction of the light holds for a window that several buffer spaces touch?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `several-buffer-spaces` · Eq. 176, p. 187, with Table 33, p. 180, and Table 20, p. 129

- `one-space` **(chosen)**: The method treats a window as lying behind one space at most. Give the value of that space.
- `product`: The light passes through all of them. The caller gives the product of their values. The formulas stay the same.

In 2012: The same. Eq. 354 (p. 257) has one value, and the table on p. 250 one for each space.

Status: No official answer known. No effect with one buffer space or none.

### After a hot day in the summer comfort calculation, which column holds for a window with a second protection?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `second-protection-switched-off` · Eq. 201 and the paragraph above it, p. 216, against Eqs. 186 to 192, pp. 206 to 212

- `as-without` **(chosen)**: The column for a window without one, with the light. Is_PM2_active takes the place of PM2.
- `as-present`: The column for a window with one, as the equations test PM2 itself. Table 34 then changes nothing for occupied rooms by day.

In 2012: Page 287 has a simpler rule for summer comfort (Th-E): the first protection is closed for 90 or 100 %, and the second counts for nothing.

Status: No official answer known.

### Does Table 34 also apply when the group is not in its cooling season?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `hot-days-outside-the-cooling-season` · §5.9.3.6, pp. 216 and 217

- `whenever-hot` **(chosen)**: Yes. Only the adaptive comfort period and the day before count. The ordinary value inside max and min (valeur Th-BC) and the light limit Eclman are those of the season.
- `with-the-hot-summer-row`: Yes, and the ordinary values and the light limit are then those of a hot day in summer, whatever the season.
- `cooling-season`: No. Only the summer rows of the tables distinguish hot days.

In 2012: Page 287 has another rule for summer comfort, without seasons or hot days.

Status: No official answer known.

### Does strong wind still raise the blinds when Table 34 applies?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `wind-after-a-hot-day` · §5.9.3.6, pp. 216 to 218

- `raised` **(chosen)**: Yes, as in the other calculations.
- `not-raised`: No. Table 34 gives the ratio. An automatic control still raises its own blinds.

In 2012: Page 287 does not mention the wind for summer comfort either.

Status: No official answer known.

### Is the 50 % for roller blinds at night a value or a maximum?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `a-ratio-or-a-maximum` · Table 34, p. 218

- `value` **(chosen)**: A value. Homes, offices and teaching print 50 % alone. The blinds are then closed further than the 10 to 20 % of an ordinary night.
- `maximum`: A maximum, as for the shutters of the same families. The blinds then stay as on an ordinary night.

In 2012: The method has no such table.

Status: No official answer known.

### What holds for the uses that Figure 34 does not list?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `uses-without-a-row` · Table 33, p. 182, against §5.9.3.3.1 and Figure 34, pp. 195 and 196

- `refuse` **(chosen)**: Table 33 admits the numbers 1 to 31. Figure 34 has 28 rows. The other numbers have no values and are refused here.

In 2012: Figure 29, p. 266, has another list, numbered up to 38 with gaps, and speaks of 34 uses.

Status: No official answer known.

### Are the loads of a measured curve the power taken in or the power given, divided by the nominal power?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `load-of-the-curve` · Xi in the third case of ηOND, p. 1354, against Eq. 2374, p. 1354

- `power-taken-in` **(chosen)**: The power taken in, as in Eq. 2374.
- `power-given`: The power given to the grid. A load of 0.5 at an efficiency of 0.96 then belongs to 0.52 in Eq. 2374. The points would have to be moved first, and the loads that the text asks for would no longer be there, so this option cannot be calculated here.

In 2012: Page 1140 prints the same.

Status: No official answer known.

### What if panels with two slopes or of two kinds share one inverter?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `different-panels-on-one-inverter` · Page 1343, and Figure 212, p. 1342

- `an-inverter-each` **(chosen)**: Each set has a calculation of its own, with an inverter. The text does not say how to divide the nominal power of the real one between them. A share in proportion to N × Pc keeps the load of the inverter right when all sets get the same sun.
- `one-load`: The inverter gets the sum of the powers. Give that sum as P_PV, and as its nominal power by default the sum of 0.8 × N × Pc. The formulas stay as they are.

In 2012: Page 1130 prints the sentence of p. 1343 in the same words.

Status: No official answer known. Without different panels on one inverter the two are the same.

### Is Pc in the default 0.8 × N × Pc the peak power as entered, or the lower one for the calculation?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `peak-power-in-the-default` · The default of PAC NOM, p. 1354, and the four ways on p. 1349

- `for-the-calculation` **(chosen)**: The lower one, after the factor 0.9 or 0.8. It is the result Pc of solar-panels.
- `as-entered`: The one that was entered. Give Pc_saisie of solar-panels in the place of Pc. The formulas stay as they are.

In 2012: Page 1140 prints the same sentence.

Status: No official answer known.

### Do the rooms lose the heat that a loop colder than the room takes from them?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `heat-from-a-warmer-room` · Eq. 1964, p. 1168, against Eq. 1973, p. 1170

- `never` **(chosen)**: No. phi_vc is at least 0, as printed.
- `counted`: Yes, while the pump runs. phi_vc is then negative.

In 2012: Eqs. 1501, p. 1000, and 1509, p. 1002, are the same.

Status: No official answer known. The equation is clear.

### What happens if the pump runs although the loop would cool the tank?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `loop-that-cools-the-tank` · Eq. 1971 and the sentence under Eq. 1970, p. 1169

- `as-printed` **(chosen)**: The tank loses that heat. Q_sol is negative.
- `never-below-zero`: Q_sol is at least 0. The pump still uses electricity.
- `pump-stops`: The pump stops too, with either control. Q_sol and the electricity are 0.

In 2012: Eqs. 1506 and 1507, p. 1001, are the same.

Status: No official answer known.

### Does the pump stop when the tank has reached its highest temperature?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `tank-at-its-highest-temperature` · p. 1186, against Eqs. 1970 and 1971, p. 1169

- `tank-limits` **(chosen)**: The loop does not know. It returns its heat and the electricity of the pump, and the tank sheds what is too much (Eq. 1779 in tank-zones).
- `pump-stops`: Yes. Q_sol, the electricity and phi_vc are then 0. This component has no input for the highest temperature, so it is not calculated here.

Status: No official answer known.

### Which solution of Eq. 1966 is the temperature of the loop?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `root-of-the-equation` · Eq. 1966, p. 1168, with Table 293, p. 1167

- `larger` **(chosen)**: The larger one, or the only one if a_2 is 0.
- `smaller`: The smaller one. It lies below every temperature around the loop, so it is not calculated here.

In 2012: Eq. 1503, p. 1000, and Table 222, p. 999, are the same.

Status: No official answer known. The physics leaves one answer.

### Where is the electricity of the pump counted if the tank is not only for hot water?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `other-uses-of-the-tank` · Eq. 1972 and the sentence below it, p. 1170, with id_fousto in Table 292, p. 1165

- `use-of-the-tank` **(chosen)**: For the use that the tank serves. Take P_p and count it for heating (1) or cooling (2). With heating and hot water (4), share it by the demand. For heating and cooling (5) do the same.
- `printed-uses-only`: Only hot water (3) and heating with hot water (4) have a rule. For the others the electricity is counted nowhere.

In 2012: Page 1001 has the same two rules, and Table 221, p. 997, the same five uses.

Status: No official answer known.

### May the user enter other values than those in the column for conventional values?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `conventional-values` · Table 292, pp. 1165–1166

- `parameters-only` **(chosen)**: Yes for the exchanger, the heat of the pump and the least sunlight. No for the flow of heat in the loop, which the table lists among the constants.
- `all-fixed`: No. Pass 100 W/K for each m², 0.5 and 200 W/m².
- `all-free`: Yes for the flow of heat too. This component has no input for it.

In 2012: Table 221, p. 997, lists the flow of heat among the parameters, with 84 times the area.

Status: No official answer known.

### What is the factor for the angle of the sunlight, and does it change during the day?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `angle-factor` · K_theta in Table 292, p. 1165, with Eqs. 1964 to 1967, p. 1168

- `one-value` **(chosen)**: One value for the collectors, entered by the user, for all sunlight in all hours.
- `each-hour`: A value for each hour, from the angle of the sun. The text has no formula for it. Pass that value.

In 2012: Table 221, p. 997, is the same.

Status: No official answer known.

### Do the losses inside the building count as heat for the rooms if the tank and pipes stand outside the heated volume?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `pipes-outside-the-heated-volume` · Eq. 1973, p. 1170, against Eqs. 2137 and 2139, p. 1228

- `always` **(chosen)**: Yes, as printed.
- `only-inside`: No. Pass 0 for phi_vc to generation-totals if the generation stands outside the heated volume.

In 2012: Eq. 1509, p. 1002, is the same.

Status: No official answer known.

### Is Pc in Eq. 2366 the peak power as entered, or the lower one for the calculation?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `peak-power-in-the-efficiency` · Eq. 2366, p. 1350, and the four ways on p. 1349

- `for-the-calculation` **(chosen)**: The lower one, after the factor 0.9 or 0.8.
- `as-entered`: The one that was entered. The panel then stays a little cooler, because more of the sunlight leaves it as electricity.

In 2012: Pages 1136 and 1137 print the same ways and the same formula, with the same doubt.

Status: No official answer known.

### May the user give a Γ of his own?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `own-correction-for-weak-light` · Γ in Table 327, p. 1347, against Table 329, p. 1350

- `from-the-table` **(chosen)**: No. Table 329 gives it for each technology.
- `own-value`: Yes, any value from 0 up. This component has no input for it, so this option cannot be calculated here.

In 2012: Page 1135 prints the same table. Page 1134 gives Γ no limits.

Status: No official answer known.

### Can the peak power be certified while μ or the NOCT is only declared?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `one-way-for-all-three` · The four ways on p. 1349

- `each-its-own`: Yes. Each of the three has its own way. No formula changes. The caller gives each its own word.
- `together` **(chosen)**: No. One way holds for all three, that of the value with the weakest support. No formula changes. The caller gives the same word three times.

In 2012: Page 1136 prints the same list, without the factor for Pc in the last way.

Status: No official answer known. If the three values have the same support, both options give the same results.

### Do the limits of Table 327 for μ and the NOCT hold for the values entered, or after the factors 1.10 and 1.20?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `limits-of-the-maker-data` · Table 327, p. 1347, and the ways on p. 1349

- `as-entered` **(chosen)**: For the values entered. After the factor μ can reach 0.0072 and the NOCT 108 °C.
- `after-the-factor`: For the values of the calculation too. They are cut down to the limits.

In 2012: Page 1134 prints the same limits, and p. 1136 the same factors.

Status: No official answer known.

### What is the power when μ × (Tm − 25) is above 1?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `very-hot-panels` · Eq. 2372, p. 1350

- `as-printed` **(chosen)**: Negative. The panels would take electricity.
- `nothing`: Zero.

In 2012: Page 1137 prints the same factor without a limit.

Status: No official answer known.

### Which factor for the angle of the sunlight does a kit have?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `angle-factor-of-a-kit` · Kθ in the list on p. 1293, with Table 292, p. 1165

- `one` **(chosen)**: 1, so the factor changes nothing.
- `four-fifths`: 0.8. It cancels the 0.8 of Eq. 2266, and the heat from the sun is then the sunlight times the equivalent area.
- `of-the-collectors`: The factor of the collectors in the kit, which the user enters in solar-loop in place of the value given here.

Status: No official answer known.

### What if the equivalent area is more than 0.8 times the real area?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `efficiency-above-1` · Eq. 2266, p. 1293, with η0 in Table 292, p. 1165

- `refused` **(chosen)**: The efficiency would be above 1. The values are refused.
- `cut-at-1`: The efficiency is 1, and Eq. 2267 uses that 1.
- `cut-with-the-full-loss`: The efficiency is 1, and Eq. 2267 uses the value before the cut.
- `no-limit`: The value counts as calculated, also above 1. solar-loop refuses it, so it is not calculated here.

Status: No official answer known.

### Should the loss for each m² of collector add up to the loss that the test found?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `loss-for-each-square-metre` · Eq. 2267 with Eq. 2266, p. 1293, against UC* on p. 1292

- `as-printed` **(chosen)**: No. UC* times the efficiency, as Eq. 2267 prints. All collectors together then lose 1.25 times UC* times AC*.
- `as-in-the-test`: Yes. UC* times the equivalent area, divided by the real area.

Status: No official answer known. The equation is clear.

### May a kit without a backup heater in its tank be entered this way?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `kit-without-a-heater-inside` · p. 1290 and the sentence above Eq. 2263, p. 1292, with Eq. 1950, p. 1157

- `with-share-0` **(chosen)**: Yes. f_aux and V_ap are 0. Calculate the tank as one with a separate heater behind it, with four equal zones.
- `not-covered`: No. Do not use this component if the backup heater is not in the tank.

Status: No official answer known.

### Are Eqs. 2263 to 2273 all that the official tool does?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `whole-of-the-tool` · pp. 1290, 1292 and 1293

- `all-of-it` **(chosen)**: Yes. The results of the test are entered as they are, also if the laboratory calculated them for another size of the kit.
- `more`: The tool may do more. The pages do not say what, and it is not calculated here.

Status: No official answer known.

### Does the pump of a kit follow the temperatures or the sunlight?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `kind-of-control` · Eq. 2273, p. 1293, with Type_regul_BS in Table 292, p. 1165

- `temperatures` **(chosen)**: The temperatures, with the control value of Eq. 2273.
- `of-the-product`: Whatever the kit has. Enter irradiance in solar-loop for a kit whose pump follows the sunlight. Eq. 2273 then has no effect.

Status: No official answer known.

### Does the loop of a kit still have an exchanger, or does the test already contain it?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `exchanger-of-a-kit` · The sentence below Eq. 2273, p. 1293, with (UA)hx in Table 292, p. 1165

- `conventional` **(chosen)**: It has one, with the conventional 100 W/K for each m² of collector. Enter with as echangeur in solar-loop.
- `in-the-test`: The test contains it. Enter without as echangeur in solar-loop.

Status: No official answer known.

### Is the load for heating a part of the whole hour or of the time that hot water has left?

[Load of a heat pump for both services, and where its fans and pumps count](components/source-electricity-by-use.yaml), `load-in-the-time-left` · The updates after the call of the heater, pp. 677 and 680

- `of-the-time-left` **(chosen)**: Of the time that is left. So it is multiplied by that time, as the page prints.
- `of-the-whole-hour`: Of the whole hour. The loads are simply added.

In 2012: The same line (pp. 657 and 661).

Status: No official answer known.

### In which hours do the fans and pumps of the source count?

[Load of a heat pump for both services, and where its fans and pumps count](components/source-electricity-by-use.yaml), `hours-in-which-it-counts` · The sentence above Eq. 1053, p. 687, with Eq. 1055

- `in-its-season` **(chosen)**: In every hour in which one of its services is in season, also without load. Outside the heating season nothing counts for a machine for heating alone, so both parts are 0. For a machine for hot water alone the caller leaves out the days without hot water.
- `with-load`: Only in hours in which it works. Without load all parts are 0.
- `always`: In all hours. Eq. 1055 gives this when it is taken alone, without the sentence on p. 687. A machine for heating alone then has electricity for hot water in summer.

In 2012: The same words and the same lines (p. 670).

Status: No official answer known.

### Is hleg in Eq. 2544 the legal time at the start or at the end of the hour?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `start-or-end-of-the-hour` · Eq. 2544, p. 1401, and Table 339, p. 1397, with pp. 31, 56, 62, 462, 1000, 1001 and 1112

- `end` **(chosen)**: At the end. The limit of a home adapts from 6 to 22 h.
- `start`: At the start. It adapts from 7 to 23 h.

In 2012: The limit does not depend on the hour of the day (Eq. 50, p. 75).

Status: No official answer known. The example in the Guide RE2020 of the ministries and Cerema, version of September 2026, p. 73, speaks for the choice, its text only in part.

### What is Δθconf_adapt outside the summer comfort calculation?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `gap-in-other-modes` · The condition above Eq. 2546, p. 1402, and Eq. 2542, p. 1400, with p. 262 and pp. 993 and 998

- `zero` **(chosen)**: 0. Windows and fans then follow the setpoint alone.
- `same-formula`: The same as in Th-D.

In 2012: The method has no such gap.

Status: A convention. No official answer known.

### Which effects make up the correction Δθcorr_syst?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `what-the-correction-contains` · Eq. 2547, p. 1403, Table 339, p. 1397, and Figure 215, p. 1399, with Eq. 1661, p. 1001

- `fans-only` **(chosen)**: That of the fans alone, Δθop^BA. It is a matter of which number is passed.
- `air-speed-and-humidity`: That of the fans and one of humidity together. No page gives the second or says how to join them, so this option is not calculated.

In 2012: The method has no such correction.

Status: Open for direct humidification. No official answer known.

### Whose running mean holds in the hour after midnight in legal time, when the day in UTC has not ended?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `day-of-the-running-mean` · Eq. 2543, with the index j, and Eqs. 2544 and 2545, with h, p. 1401

- `utc-day` **(chosen)**: That of the day in UTC, for which running-mean-outdoor-temperature gives it.
- `legal-day`: That of the new legal day. It is only a matter of which number is passed as theta_rm, so this option is not calculated.

In 2012: Eq. 49 and Eq. 50 (p. 75) leave the same question.

Status: No official answer known.

### At which moment of the hour does the position of the sun hold?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `moment-of-the-sun-position` · Table 1, pp. 28–29

- `as-given` **(chosen)**: Use the γ and ψ that the weather gives for the hour, whatever moment they stand for.
- `recalculated`: Calculate the position for a chosen moment, such as the middle of the hour. Table 1 has a latitude and a longitude but the sheet prints no formula, so this option cannot be calculated here.

In 2012: The same lists, pp. 39–40, without a moment either.

Status: No official answer known.

### What happens when the weather gives a sun below the horizon?

[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml), `sun-below-the-horizon` · Eqs. 7, 8, 11, 13, 16 and 18, pp. 40–41, against Table 1, p. 28

- `only-without-direct-sunlight` **(chosen)**: Calculate with a negative height if there is no direct sunlight in that hour, and refuse the hour if there is.
- `refuse`: Table 1 gives 0 as the minimum height. Refuse every negative one, so that the weather must give 0 at night.
- `as-printed`: No equation tests the height. A negative one with direct sunlight would light a surface from below, make I_Dh negative and, below −0.19°, E_Dn too. The domain excludes it, so this option cannot be calculated here.
- `no-direct-sunlight`: Take the direct terms and I_Dh as 0 when the sun is down. The text does not print this. The domain excludes the case, so this option cannot be calculated here.

In 2012: Table 1, p. 39, has the same minimum, and Eqs. 1, 2, 5, 7 and 10, pp. 47 and 49, have no test either.

Status: No official answer known.

### Are the four zones equal if the backup heater stands outside the tank?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `zones-of-a-tank-for-preheating` · The list on p. 1091, with Eq. 1950, p. 1157

- `equal` **(chosen)**: Yes. Pass V_z of tank-losses, a quarter of the tank.
- `two-sizes`: No. The two upper zones share f_aux of the tank and the two lower ones the rest. Pass the smallest of the two volumes. tank-zones covers only equal zones.

Status: No official answer known.

### Can the tank take heat from air that is warmer than its water?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `air-warmer-than-the-water` · Eq. 1770, p. 1092

- `as-printed` **(chosen)**: Yes. The loss of that zone is then negative, and warms the water. It is a normal result and not an error.
- `not-below-0`: No. A zone never loses less than 0.

In 2012: The same equation without a limit (Eq. 1465, p. 971).

Status: No official answer known.

### Does a tank that takes heat from the room also count as a loss that the room gets back?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `losses-that-can-warm-the-room` · Eq. 1961, p. 1163, with the sentence above Eq. 1771, p. 1092

- `also-when-negative` **(chosen)**: Yes. Pass on phi_pertes as it is. In such an hour the room loses heat to the tank.
- `only-if-positive`: No. Pass on 0 in an hour in which phi_pertes is negative.

In 2012: The same formula without a limit (Eq. 1518, p. 1009).

Status: No official answer known.

### Tests of tanks can give a loss in kWh per day. How does it become UA_S?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `value-from-a-test` · The list on p. 1091, with Eq. 1768, p. 1092

- `by-the-user-as-for-the-default` **(chosen)**: The user converts it as Eq. 1768 converts the default, and enters W/K.
- `by-the-conditions-of-the-test`: The user divides by the difference in temperature that the test really had, and enters W/K.

In 2012: The same reference to the table (p. 970), without any equation for the conversion (pp. 970 and 971).

Status: No official answer known.

### What height counts if that of the exchanger is not known?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `no-height-known` · Table 281, p. 1088

- `must-be-entered` **(chosen)**: The text has no value, so it must be entered.
- `one-zone`: 0, an exchanger in one zone.

Status: No official answer known.

### Does the heater of a tank stay off on a day on which no water is heated, as in the holidays of a school?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `days-without-hot-water` · §9.10.3.2, pp. 1109 and 1110, and pp. 1156 to 1161, against pp. 674 and 678

- `stays-warm` **(chosen)**: No. Only the programme and the thermostat decide. The tank keeps losing heat, and the heater replaces it.
- `switched-off`: Yes, if id_encl of generation-control is 0. Pass 0 to the heater instead of Q_req_sto_base, and 0 for en_service to a heat pump. The tank then cools, and is heated again on the first day with hot water.

Status: No official answer known.

### Must Eq. 1814 hold as well as Eq. 1813, or is one of them enough?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `second-condition` · The sentence above Eq. 1814, p. 1110

- `both` **(chosen)**: Both must hold. After a draw, the heater still waits if the sensor read more than about 55 °C.
- `either`: One is enough.
- `second-alone`: Eq. 1814 replaces Eq. 1813 for a tank with one heater. “The condition above” is in the singular.
- `last-line-only`: Eq. 1814 belongs only to the last of the three lines of Eq. 1813, because “and” goes before “or”.

In 2012: The same condition is Eq. 1489 (p. 983). There the words “and if” lead on to Eq. 1490, the three conditions of Eq. 1813.

Status: No official answer known. The 2012 text agrees.

### In which zone is the temperature sensor?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `zone-of-the-sensor` · Table 284, p. 1102, with Eq. 1947, p. 1156, and Figure 183, p. 1086

- `entered` **(chosen)**: The zone that the user enters.
- `with-the-heater`: Zone 1, with the heater. Pass 1.

In 2012: The table gives no value either (p. 978). For another assembly, Eq. 1569 (p. 1050) puts both in zone 1.

Status: No official answer known.

### What did the sensor read one hour before the start of the calculation?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `temperature-before-the-first-hour` · Eq. 1813, p. 1110, with the note on p. 1092

- `fifty` **(chosen)**: 50 °C, like the whole tank at the start. The water is then not rising.
- `cooler`: Less, for example the 0 of a memory that was never filled. The water then counts as rising.

In 2012: The same note stands beside a table that says 55 °C (pp. 971 and 968).

Status: No official answer known.

### Is the backup switched on in an hour in which its programme forbids it to work?

[Thermostat of a backup heater inside a hot water tank](components/tank-thermostat-of-a-backup.yaml), `forbidden-hour` · The sentence with f_p, p. 1109, and the last sentences of §9.10.3.2.2, p. 1110

- `off` **(chosen)**: No. It is then off, whatever the temperatures.
- `as-printed`: Eq. 1813 is used in a forbidden hour too, although p. 1109 calls for it only in the other hours. The thermostat then decides i_active,appoint alone, and the programme only sets the heat to 0.

Status: No official answer known.

### In which zone does the backup give its heat, and how much of the tank does it heat?

[Thermostat of a backup heater inside a hot water tank](components/tank-thermostat-of-a-backup.yaml), `zone-of-the-backup` · Table 284, p. 1102, and Eq. 1815, p. 1110, with Table 281, pp. 1087 and 1090, p. 1091 and Figure 183, p. 1086

- `entered` **(chosen)**: In the zone that the user enters. It heats that zone and all zones above it.
- `third-zone`: Always in zone 3, so that the two upper zones are its part of the tank. Pass 3.
- `always-the-upper-half`: In the zone that the user enters, but the part of the tank that it heats is always the two upper zones.

Status: No official answer known.

### If there are several equal tanks and several equal machines, which number multiplies the electricity?

[What an electric hot water tank gave, used and lost](components/tank-totals.yaml), `machines-and-tanks` · nb_assembl in Eq. 1960, p. 1163, and Rdim in Eqs. 1295 and 1327, pp. 814 and 820

- `each-its-own` **(chosen)**: Both, one after the other. Rdim counts the machines that warm one tank together, and heat-pump-in-an-hour has multiplied by it. Nb_assembl counts the tanks, and multiplies here.
- `machines-of-all-tanks`: Only one of them. If Rdim already counts the machines of all tanks, pass Q_cons and W_aux_pro divided by the number of tanks.

In 2012: Eq. 1516, p. 1008, has the same factor for the tanks.

Status: No official answer known. No effect with one tank and one machine.

### Does the electricity of the fans or pumps at the source of a heat pump count if the machine warms a tank?

[What an electric hot water tank gave, used and lost](components/tank-totals.yaml), `pumps-and-fans-at-the-source` · Eq. 1960, p. 1163, and its first note, against §8.17.3.8, p. 687

- `in-the-generation` **(chosen)**: Yes, but not here. generation-totals adds it.
- `nowhere`: No. Eq. 1960 replaces what the machine hands over and does not name it. Pass 0 for W_aux_am_gnr to generation-totals.

In 2012: Page 670 has the same step for every machine with a source, and Eq. 1516 (p. 1008) does not name this electricity either.

Status: No official answer known.

### What does the mixing loop compare when it has moved up and there are no longer three zones above?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `zones-above-the-top` · Eq. 1778, p. 1094

- `zones-that-exist` **(chosen)**: Only the zones up to the fourth.
- `all-four-every-time`: All four zones, from the bottom, whatever the zone at which the loop has arrived. The result is the same. The zones below the one at which the loop has arrived are always in order, so comparing them again changes nothing.

In 2012: The same condition (Eq. 1468, p. 973).

Status: Algebra. It changes no result.

### In which of the two heating passes of a tank with a backup do the losses count?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `losses-with-a-backup` · The note under Eq. 1786, p. 1097, with §9.14.3.2.2, pp. 1160–1161, and step 6 of sheet 9.16, p. 1188

- `with-the-base` **(chosen)**: In the first, with the heat of the main heater or the sun. Pass 0 for them with the heat of the backup.
- `with-the-backup`: In the second. The backup then decides on warmer water. Not calculated here, because the domain keeps the losses and the heat of the backup apart.

Status: No official answer known for sheet 9.14.

### Does the tank lose heat in an hour in which the heater does not run?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `hour-without-heating` · §9.9.3.2.5, p. 1097, and §9.14.3.2.2, pp. 1160–1161

- `losses-always` **(chosen)**: Yes. Do the run that counts the losses in every hour, with 0 for the heat.
- `only-with-the-heater`: No. Skip that run when the heater is off.

In 2012: The paragraph has no such sentence. It speaks only of what comes after the draws (p. 976).

Status: No official answer known.

### What happens to the heat that the limit cuts off?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `heat-above-the-maximum` · Eq. 1779, p. 1095, with Eq. 1067, p. 692

- `lost` **(chosen)**: It disappears. The heater has used its electricity all the same.
- `heater-supplies-less`: The heater stops at the maximum and uses less. Take the heat that was cut off away from its supply and its electricity. Not calculated here.

In 2012: The same equation, and nothing on this heat either (Eq. 1469, p. 974).

Status: No official answer known.

### Which maximum temperature must the user enter?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `value-of-the-maximum` · Table 281, p. 1088, with Eqs. 1948, p. 1156, and 1815, p. 1110

- `that-of-the-product` **(chosen)**: The one given by the maker. If there is none, 100 °C, the highest value that the table allows.
- `not-below-the-setpoint`: The same, but refuse a value below the setpoint of 55 °C.

In 2012: The same limits and no conventional value (p. 968).

Status: The choice of 100 °C is ours. No official answer known.

### Which temperature enters the tank if the hot water circulates in a loop, and in an hour in which nothing flows?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `water-from-a-loop` · Eq. 1951, p. 1159

- `mixture` **(chosen)**: Pass the mean of the cold water and the water that returns, weighted by their flows (Eq. 1951). If nothing flows, that is 0/0. Pass the cold water then.
- `cold-water`: Pass the cold water also with a loop.

Status: No official answer known.

### At which temperature is hot water made while it is used?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `value-for-hot-water` · Table 110, p. 658

- `entered` **(chosen)**: At the value that the user enters.
- `fixed`: At a conventional value, which the text does not give here. Not calculated here.

In 2012: The table has no conventional value either, and does not use the word (p. 636).

Status: No official answer known.

### Do two groups of a house that share a heater have one network between them and the heater, or one each?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `one-shared-network-or-several` · §8.9.1, p. 588, and §8.10.1, p. 603, with the notes on pp. 595 and 607

- `one` **(chosen)**: One, with a length of 0. The water of the groups mixes, or their air counts by floor area.
- `one-each`: One for each network of a group. The warmest network then decides, or the air counts by demand.

In 2012: The same rules and notes (pp. 572, 579, 584 and 588).

Status: No official answer known.

### Which temperature is that of the hour before, if the heating season has ended in between?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `hour-before-outside-the-season` · Eq. 1010, p. 672, with p. 677

- `every-hour` **(chosen)**: That of the hour just before. The equation holds in every hour of the year.
- `last-heating-hour`: That of the last hour of the season. Pass it.

In 2012: The same equation (Eq. 1057, p. 651).

Status: No official answer known.

### Can several emitters share one network, and does their demand then add up?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `several-emitters` · §8.7.1, p. 569, with Eq. 863, p. 578, and Eq. 887, p. 587

- `add-them-up` **(chosen)**: Yes. Add up the demand of all emitters on the network. Flow and temperatures are those of the whole network.
- `one-each`: No. Describe one network for each emitter, and pass one emitter here.

In 2012: The same rules (p. 553) and the same equations (pp. 562 and 571).

Status: No official answer known.

### Can the water come back warmer than the room that it cools?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `return-warmer-than-the-room` · Eqs. 868 and 869, p. 579, with Eq. 866, p. 578, and Eq. 871, p. 580

- `as-printed` **(chosen)**: Yes, on paper. Nothing keeps the return at the temperature of the room.
- `not-above-the-room`: No. The return stops at the temperature of the room, or at that of the departure if the water leaves warmer than the room. The emitters still get all their cold, so the water then changes less in temperature than that cold asks for.

In 2012: The same equations (Eqs. 929, 931, 932 and 934, pp. 562 to 564).

Status: No official answer known.

### What happens with intermittent flow if the emitters ask for more than the design flow and difference can bring?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `more-than-the-design-power` · Eq. 865, p. 578

- `as-printed` **(chosen)**: The pump runs for the whole hour and the difference stays at its design value. The emitters get their cold all the same.
- `larger-difference`: The difference grows until the water brings the cold, as with continuous.

In 2012: The same equation (Eq. 928, p. 562).

Status: No official answer known.

### Can a variable flow, and the electricity of its pump, exceed the design values?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `more-than-the-design-flow` · Eq. 864, p. 578, and Eq. 870, p. 579

- `as-printed` **(chosen)**: Yes. The flow follows the demand without an upper limit, and Mod_circ can be above 1.
- `design-flow-at-most`: No. The flow stops at q_nom_fr, and the difference grows.

In 2012: The same equations (Eq. 927, p. 562, and Eq. 933, p. 563).

Status: No official answer known.

### Can several emitters share one network, and does their demand then add up?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `several-emitters` · §8.7.1, p. 569, with Eq. 854, p. 575, and Eq. 880, p. 586

- `add-them-up` **(chosen)**: Yes. Add up the demand of all emitters on the network. Flow and temperatures are those of the whole network.
- `one-each`: No. Describe one network for each emitter, and pass one emitter here.

In 2012: The same rules (p. 553) and the same equations (pp. 559 and 570).

Status: No official answer known.

### With a constant departure or a constant return, can the water come back colder than the room?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `return-colder-than-the-room` · Eqs. 859 and 860, p. 576, with Eq. 857, p. 575, and Eq. 871, p. 580

- `as-printed` **(chosen)**: Yes, on paper. Nothing keeps the return at the temperature of the room.
- `not-below-the-room`: No. The return stops at the temperature of the room, or at that of the departure if the water leaves colder than the room. The emitters still get all their heat.

In 2012: The same equations (Eqs. 920, 922 and 923, pp. 559 and 560, and Eq. 934, p. 564) and the same sentence (p. 560).

Status: No official answer known.

### What is θdim_ch, from which the line of the departure temperature starts?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `undefined-design-temperature` · Eq. 861, p. 577, third case

- `design-departure` **(chosen)**: The design departure temperature, theta_dep_dim_ch.
- `design-average`: The average of departure and return under design conditions.

In 2012: The same symbol (Eq. 924, p. 561).

Status: No official answer known.

### What holds if the lowest departure temperature is above the design one?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `lowest-above-the-design` · Eq. 861, p. 577, with Figure 97, p. 576

- `as-printed` **(chosen)**: The equation is followed. The line then rises with the outdoor temperature.
- `refused`: Such a network is refused.

In 2012: The same equation (Eq. 924, p. 561).

Status: No official answer known.

### What happens with intermittent flow if the emitters ask for more than the design flow and drop can bring?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `more-than-the-design-power` · Eq. 856, p. 575, with §8.7.3.3.2.4, p. 576

- `as-printed` **(chosen)**: The pump runs for the whole hour and the drop stays at its design value. The emitters get their heat all the same.
- `larger-drop`: The drop grows until the water brings the heat, as with continuous.

In 2012: The same equation (Eq. 919, p. 559) and the same sentence (p. 560).

Status: No official answer known.

### Can a variable flow, and the electricity of its pump, exceed the design values?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `more-than-the-design-flow` · Eq. 855, p. 575, and Eq. 862, p. 577

- `as-printed` **(chosen)**: Yes. The flow follows the demand without an upper limit, and Mod_circ can be above 1.
- `design-flow-at-most`: No. The flow stops at q_nom_ch, and the drop grows.

In 2012: The same equations (Eq. 918, p. 559, and Eq. 925, p. 561).

Status: No official answer known.

### What are the reduction coefficients of a bridge that leads outdoors?

[Thermal bridges of a group](components/thermal-bridges.yaml), `sky-without-a-buffer` · §5.19.3.2, p. 301

- `as-printed`: The only value printed is 0. Taken for every bridge, no bridge would ever exchange heat with the sky.
- `zero-in-the-detailed-calculation`: The heading limits the paragraph to the detailed calculation, so 0 could hold for every detailed bridge and 1 for the simplified ones. Those are vertical and Eq. 17 gives them no exchange, so the results are those of as-printed.
- `one-without-a-buffer` **(chosen)**: 0 holds for a bridge that leads to a buffer space. Any other bridge has 1.

In 2012: §7.21.3.2, p. 346, prints the same value 0 and the same sentence, and nothing for a bridge without a buffer space. For windows, Eq. 399, p. 306, writes both cases as in 2020.

Status: No official answer known.

### Is the heat that a water heater takes from the space a negative or a positive number?

[Unheated space without glass](components/unglazed-buffer-space.yaml), `sign-of-the-heat` · Eqs. 109 and 110, p. 124, and Table 19, p. 119

- `negative` **(chosen)**: Negative. In winter Eq. 110 then raises the factor, and the space becomes colder.
- `positive`: Positive. The formulas stay the same, and the water heater then warms the space.

In 2012: Eq. 149, p. 137, has the same minus sign. It uses Due, the conductance from the space to outdoors, where 2020 has a term with b_et_ns and H_et_th_int_eq. The two are equal if b_et_ns is Due divided by the sum of Due and H_et_th_int_eq.

Status: No official answer known. Page 820 settles the sign of the generator.

### Does only the heat for hot water count, or all heat that the generator exchanges with the space?

[Unheated space without glass](components/unglazed-buffer-space.yaml), `which-heat-counts` · Eq. 109, p. 124, and Table 19, p. 119, with Eq. 1338, p. 821

- `all-of-a-water-heater` **(chosen)**: All heat of a generator that makes hot water, also when it heats or cools rooms. Cooling gives heat to the space, a positive number.
- `hot-water`: Only the part for hot water, Eq. 1333.
- `every-generator`: All heat of every generator that draws on the space, also one that makes no hot water.

Status: No official answer known.

### What happens with a water heater when Eq. 110 divides by zero, because it is exactly as warm outdoors as indoors or because b_et_ns is 0?

[Unheated space without glass](components/unglazed-buffer-space.yaml), `division-by-zero` · Eqs. 110, 111 and 114, p. 124, with Table 19, p. 120, which allows 0

- `from-the-heat-balance` **(chosen)**: The space gets the temperature of its heat balance, which needs neither division. With b_et_ns = 0 the factor is the product of Eqs. 110 and 111, in which b_et_ns cancels. At equal temperatures it keeps its value b_et_ns.
- `no-correction`: The factor keeps its value b_et_ns, as if no heat were taken in that hour.
- `refuse`: There is no result.

In 2012: Eq. 149, p. 137, divides by the same difference.

Status: No official answer known.

### Is b_therm kept between −15 and 1, as for a glazed space?

[Unheated space without glass](components/unglazed-buffer-space.yaml), `limits-of-the-factor` · Eq. 111, p. 124, against Eq. 126, p. 127

- `none` **(chosen)**: No. Eq. 111 stands as printed.
- `as-for-a-glazed-space`: Yes, with the limits of Eq. 126.

In 2012: Eq. 150, p. 137, prints no limit either.

Status: No official answer known. It matters only with a water heater in the space.

### When does air from the house count?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `air-from-the-house` · The line on Qiu, p. 21, "généralement nul"

- `zero-unless-known` **(chosen)**: Q_iu is 0, unless the project has a system that blows air from the house into the space.
- `always-zero`: It is 0 in every project. The caller gives 0.

Status: No official answer known.

### Does the door between the house and the garage count, and how?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `door-to-the-house` · §1.5.1, p. 21, with §1.3.3.1, p. 13

- `as-a-wall` **(chosen)**: Yes. Its area times its transmittance is part of H_iu, and it is an opaque wall in the hourly calculation.
- `left-out`: No.

Status: No official answer known.

### Do the losses H_ue and H_iu include thermal bridges?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `thermal-bridges-of-the-space` · Formula 5, p. 21, which does not define them, with the definition of H on p. 8

- `counted` **(chosen)**: Yes, area times transmittance plus length times ψ.
- `left-out`: No, area times transmittance only.

Status: No official answer known.

### How does a wall to another unheated space count, for example between a garage and the attic above it?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `another-unheated-space` · The line on Aue, p. 21, against the line on Due

- `as-outdoors` **(chosen)**: As if the other space were as cold as outdoors. The wall is part of H_ue and of A_ue, and air from there is part of Q_ue.
- `left-out`: Not at all.
- `together`: The temperatures of both spaces follow from one balance. Not calculated here.

Status: No official answer known.

### May the default air loss of Table 6 be used in the calculation?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `default-air-in-formula-4` · Formula 7, p. 21, with §1.5.2.2, p. 26

- `allowed` **(chosen)**: Yes, if the air flow is not known.
- `only-in-the-tables`: No, it serves only to enter Tables 2 to 5. The calculation needs a flow.

Status: No official answer known.

### Does a space that touches several groups of rooms have one factor or one for each group?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `several-groups` · The line on Diu, p. 21, "du volume chauffé", with Annexe III, p. 118

- `one` **(chosen)**: One. H_iu and Q_iu are the sums over all heated rooms that touch the space.
- `each`: One for each group, with the walls of that group only.

Status: No official answer known.

### Does a space with large permanent openings count as outdoors, with a factor 1?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `open-space` · Note 1 of Table 1, p. 13, against §1.5.1, p. 21

- `still-a-space` **(chosen)**: No. It has a factor like any other unheated space.
- `outdoors`: Yes, from 0.005 m² of openings per m³. The factor is then 1.

Status: No official answer known.

### Does the floor of the space on the ground count in its heat loss H_ue and its outer area A_ue?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `floor-on-the-ground` · §1.5.1, p. 21, with Formula 230, p. 240

- `left-out` **(chosen)**: No.
- `counted`: Yes, in both.
- `loss-only`: Its loss counts in H_ue. Its area does not count in A_ue.

Status: No official answer known.

### Does this factor apply to a crawl space or an unheated basement?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `crawl-space-or-basement` · §1.4.1, p. 19, with §1.4.2 and §1.4.3, p. 20, against §1.5.1, p. 21

- `one` **(chosen)**: No. Their factor is 1, and they are no buffer space in the hourly calculation.
- `calculated`: Yes, as for any unheated space.

Status: No official answer known.

### May the resistance Ru of an uninsulated attic or garage replace the factor?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `resistance-instead` · §4.3.1.1.1.4, pp. 239 and 240, with the note on p. 21

- `factor` **(chosen)**: Use the factor. The wall keeps its own transmittance.
- `resistance`: Add Ru to the resistance of the wall, which then faces outdoors with a factor 1. The outer envelope of the space must be uninsulated. It is for an insulated ceiling below an attic that is not in use (Table 58, p. 239), or for a small space beside the building, such as a garage (Formula 230, p. 240). Not calculated here.

Status: Both ways are official. The choice is the project's.

### When may a project take the default instead of the calculation?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `when-allowed` · §1.5.2.1, p. 22, "en absence de toute justification particulière"

- `without-the-losses` **(chosen)**: If it has no calculation of the losses of the space. A known air flow may still replace Table 6.
- `always`: Whenever it likes.

Status: No official answer known.

### When does a side count as insulated if its walls differ?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `insulated-side` · Tables 2 to 5, pp. 22 to 25, with the definition on p. 7

- `every-opaque-wall` **(chosen)**: If each opaque wall of that side has a transmittance of at most 0.5 W/(m²K). Doors and windows do not decide.
- `everything`: If each wall, door and window of that side has a transmittance of at most 0.5 W/(m²K).
- `larger-part`: If more than half of its area has a transmittance of at most 0.5 W/(m²K).
- `on-average`: If the average transmittance of the side, weighted by area, is at most 0.5 W/(m²K).

Status: No official answer known.

### What is the air loss of a space that Table 6 does not name, such as a workshop of a house or the attic of an office?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `space-not-in-table-6` · Table 6, p. 26

- `as-other` **(chosen)**: A space of a house has 3 W/(m²K), as "autres dépendances" of flats and other buildings. An attic of any building has the values for the attic of a house.
- `no-default`: There is none. The flow must be known. Not calculated here.

Status: No official answer known.

### Is the area of an attic that of its floor or that of its roof?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `area-of-an-attic` · The line on Ac, p. 27, "la surface du comble"

- `floor` **(chosen)**: Its floor.
- `roof`: The slopes of the roof. The caller gives that area.

Status: No official answer known.

### What is the factor for a wall to a building next door?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `building-next-door` · Last row of Table 6, p. 27, "Bâtiments adjacents chauffés par intermittence autres que d'habitation (b = 0,2)"

- `fixed` **(chosen)**: 0.2 if it is heated from time to time and is no dwelling, whatever its losses and whatever stands beside it. A dwelling, or a building that is heated all the time, is a heated space: its wall loses nothing.
- `default-only`: 0.2 only for want of a calculation with Formula 4. The rest is the same.
- `after-the-tertiary-list`: 0.2 only beside an office or another building that is no dwelling.

Status: Answered by FAQ RE2020 218 of the ministry (last changed on 29 January 2026). It does not speak of a dwelling next door.

### How is an attic ventilated whose openings are exactly 0.0003 or 0.003 of its area?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `exact-limits` · Table 6, p. 26

- `the-stronger` **(chosen)**: As in the class above, with more air.
- `the-weaker`: As in the class below.
- `weakly-at-both`: Weakly ventilated at both limits.

Status: No official answer known.

### What is the value between two columns?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `between-the-columns` · Tables 2 and 4, pp. 22 and 24, against the notes under Tables 3 and 5, pp. 23 and 25

- `interpolate` **(chosen)**: Interpolate in all four tables.
- `next-column`: Take the next column to the right, with the larger loss. Tables 3 and 5 are interpolated.
- `next-column-everywhere`: Take the next column to the right in all four tables.
- `no-value`: There is no value in Tables 2 and 4. Use Formula 4. Not calculated here.

Status: No official answer known.

### Is the ratio of the areas interpolated too?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `between-the-rows` · The notes under Tables 3 and 5, pp. 23 and 25

- `steps` **(chosen)**: No. A row holds for its whole range, limit included.
- `interpolate`: Yes, with each value at the upper limit of its row. Not calculated here.

Status: No official answer known.

### What if U_V_ue is above 9 W/(m²K)?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `beyond-the-last-column` · Tables 2 to 5, pp. 22 to 25

- `refuse` **(chosen)**: There is no value. Use Formula 4.
- `last-column`: The value under 9. Not calculated here.
- `extend`: Go on along the line from 7 to 9, which can pass 1. Not calculated here.

Status: No official answer known.

### Does Table 34 also hold when the group is not in its cooling season?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `outside-the-cooling-season` · §5.9.3.6, pp. 216 and 217

- `any-season` **(chosen)**: Yes. Only the adaptive comfort period counts.
- `cooling-season`: No. In the other seasons the ordinary values hold.

In 2012: The rule on p. 287 names no season either.

Status: No official answer known.

### In the adaptive comfort period, how far are these blinds lowered in little light?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `little-light-in-table-34` · Table 34, p. 218

- `ordinary` **(chosen)**: As in the other calculations. Table 34 has rows for bright light only.
- `also-90-and-70`: The two values of Table 34 hold all day.

In 2012: The method has no such table. Its rule on p. 287 does not look at the light on the window.

Status: No official answer known.

### Does Table 34 hold in an hour that counts as night although the light is bright, such as a sunny Sunday in an office?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `bright-light-at-night` · Table 34, p. 218, with Eq. 185, p. 193, and Figures 41 to 43-3, pp. 203 and 204

- `by-day-only` **(chosen)**: No. The ordinary value for the night holds.
- `whenever-bright`: Yes. The rows of Table 34 name the light and nothing else.

In 2012: The method has no such table.

Status: No official answer known. No effect in empty homes and hospitals, where both values are 70 %.

### Which reduction of the light holds for a window that several buffer spaces touch?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `several-buffer-spaces` · Eq. 176, p. 187, with Table 33, p. 180, and Table 20, p. 129

- `one-space` **(chosen)**: The method treats a window as lying behind one space at most. Give the value of that space.
- `product`: The light passes through all of them. The caller gives the product of their values. The formulas stay the same.

In 2012: The same. Eq. 354 (p. 257) has one value, and the table on p. 250 one for each space.

Status: No official answer known. No effect with one buffer space or none.

### Does the automatic control follow another table in the summer comfort calculation?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `automatic-control-in-th-d` · Eqs. 202 and 205, pp. 216 and 217, and Table 34, p. 218

- `same-table` **(chosen)**: No. Figures 46 and 47 hold there too. Table 34 changes the ratio only where someone overrules the control.
- `table-34`: Yes, that of Table 34. It has no row for an automatic control, so this cannot be calculated.

In 2012: Page 287 has one rule for both kinds of management.

Status: No official answer known.

### Is a manual blind on the outside raised in strong wind when the zone is empty?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `wind-in-an-empty-zone` · Eq. 197, p. 214, with Eqs. 195 and 196, p. 213

- `as-the-equation` **(chosen)**: No. Eq. 197 has no condition on the wind. In an occupied zone Eq. 196 raises both shares.
- `always`: Yes, as in the other three cases.

In 2012: Eqs. 374 and 375, p. 284, have the same difference.

Status: No official answer known.

### Does strong wind still raise the blinds when Table 34 applies?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `wind-in-th-d` · §5.9.3.6, pp. 216 to 218

- `raised` **(chosen)**: Yes, as in the other calculations.
- `not-raised`: No. Table 34 gives the ratio. An automatic control still raises its own blinds.

In 2012: Page 287 does not mention the wind for summer comfort either.

Status: No official answer known.

### Who decides between day and night where someone overrules the automatic control?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `day-of-an-overruled-window` · Eq. 194, pp. 212 and 213, with §5.9.3.2.7.2, pp. 192 and 193

- `the-clock` **(chosen)**: The clock of the automatic control (Eq. 184), as for the other windows.
- `the-light`: The light on the window and the occupancy (Eq. 185), as for manual management. The other windows keep the clock.

In 2012: Pages 263 and 283 are the same.

Status: No official answer known.

### What if the two indicators of occupancy disagree?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `two-indicators-of-occupancy` · Eq. 185, p. 193, and Eqs. 194 to 197, pp. 212 to 214, with Table 33, p. 180

- `each-as-printed` **(chosen)**: i_occ_gpm decides between day and night. i_occ_zone decides everything else.
- `only-gpm`: Use i_occ_gpm for both. The caller then gives i_occ_zone = 1 exactly when i_occ_gpm = 1. The formulas stay the same.

In 2012: Pages 263, 283 and 284 use the two in the same places.

Status: No official answer known. No effect with the components zone-schedules and occupancy-for-shutters, which always agree.

### Which flow enters through the windows?

[Air of a group that is ventilated by opening its windows](components/ventilation-by-opening-windows.yaml), `where-the-flow-comes-from` · §6.7.1, p. 429, which announces the flows, and Table 68, p. 430, which lists the same flow as an input and as an output

- `sheet-6-2` **(chosen)**: That of sheet 6.2. The caller supplies it. No formula changes.
- `calculated-here`: One from the size of the windows and the weather. Not calculated here, because no equation of the sheet gives it.

Status: Read in both sheets.

### Does the air keep the humidity of outdoors when it has passed a buffer space?

[Air of a group that is ventilated by opening its windows](components/ventilation-by-opening-windows.yaml), `humidity-after-a-buffer-space` · Eq. 718, p. 431, which has no condition, beside Eqs. 715 and 716, which have one

- `outdoors` **(chosen)**: Yes.
- `of-the-buffer-space`: No, it takes that of the buffer space. Not calculated here, because no page of the sheet gives one.

In 2012: Eq. 832, p. 459, is the same.

Status: Read in the equation.

### What is the humidity of a group before the first hour of the year?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `first-hour` · Table 89, p. 544, Eq. 834, p. 548, and Table 21, p. 137

- `outdoor-air` **(chosen)**: That of the outdoor air in the first hour, we of outdoor-climate. The caller gives it as omega_i_fin.
- `other-value`: Any other plausible value, which the caller chooses and reports.

In 2012: Table 85, p. 528, and Eq. 897, p. 532, give none either.

Status: Ours. No official answer known.

### What is the humidity after an hour in which no air enters?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `no-air-enters` · Eq. 831, p. 547

- `as-printed`: A division by zero, so no value.
- `moisture-stays` **(chosen)**: All moisture given off in the group stays in its air.

In 2012: Eqs. 892 and 894, pp. 530–531, are the same.

Status: Algebra, from the equation on p. 546.

### Which volume of the group counts?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `which-volume` · Table 89, p. 544

- `air-inside` **(chosen)**: That of the air inside the group, measured between the inner faces of its walls, floor and ceiling.
- `another-volume`: Another one, such as the volume by outer dimensions. No formula changes. The caller then gives that value.

In 2012: Table 85, p. 528, says the same.

Status: No official answer known.

### What if the air comes out more humid than it can be at its temperature?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `damp-air` · Eqs. 829 to 834, pp. 546–548

- `no-limit` **(chosen)**: Keep the value. Nothing condenses.
- `limit-at-saturation`: Limit it to the humidity of saturated air. Not calculated here, because the section on the Bbio gives no such value for the air of the group.

In 2012: Pages 530 to 532 have no limit either.

Status: The formulas as printed.

### What is the humidity in an hour in which no air enters?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `no-air-enters` · Eqs. 831 to 833, pp. 547 and 548

- `as-printed`: Without entering air and without air over the coil, a division by zero, so no value.
- `moisture-stays` **(chosen)**: All moisture given off in the group stays in its air until the coil takes it out. So without drying the humidity rises in a straight line.

In 2012: Eqs. 894 to 896, pp. 531 and 532, are the same.

Status: Algebra, from the equation on p. 546.

### What happens to an emitter with a share of 0?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `emitter-without-rooms` · Eqs. 831 to 835, pp. 547 to 550

- `dries-nothing` **(chosen)**: It has no rooms to cool, so it dries nothing. Its rooms get the humidity without drying, which does not count in the group.
- `as-printed`: The equations divide by zero, so no value.

In 2012: Eqs. 894 to 898, pp. 531 to 534, are the same.

Status: Algebra. The flow of an emitter without rooms is ignored, which is ours.

### What is the mean humidity during a drying that stops as soon as it starts?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `drying-of-no-length` · Eqs. 832 and 835, pp. 547 and 549

- `humidity-of-the-coil` **(chosen)**: That of saturated air at the coil. No cold follows from it.
- `as-printed`: The equation divides by zero, so no value.

In 2012: Eqs. 895 and 898, pp. 531 and 533, are the same.

Status: Algebra. It changes no other result.

### What is the humidity of a group that no emitter cools?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `group-without-cooling` · Eq. 837, p. 550, against p. 549

- `as-in-bbio` **(chosen)**: That of the whole group without drying, as in Bbio.
- `as-printed`: The sum has no terms, or only shares of 0. So 0, perfectly dry air.

In 2012: Page 533 says the same.

Status: Settled by p. 549.

### What is the mean humidity of the group, which Table 89 lists as a result?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `mean-humidity-of-the-hour` · Table 89, p. 545, ωi,g,moy(h)

- `not-given` **(chosen)**: It is left out.
- `mean-over-the-hour`: The mean over all parts of the hour, weighted by the shares. Not calculated here.
- `mean-of-start-and-end`: Halfway between the humidity at the start and at the end of the hour. Not calculated here.

Status: No official answer known. No result here depends on it.

### Equation 2227 gives Wh/K. With which difference in temperature does it become heat?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `from-kelvins-to-heat` · Eq. 2227, p. 1275, and p. 1278

- `forty-less-cold` **(chosen)**: 40 °C less the temperature of the cold water, 30 K in the test.
- `setpoint-less-cold`: The setpoint of the tank less the cold water. The heat is then about half as much again.

Status: The tables of the sheet settle it.

### Which part of its last hour does the heat pump need to finish the heating?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `part-of-the-last-hour` · The ratio RatfoncECS, pp. 1282 and 1283

- `load` **(chosen)**: Its load, the heat asked divided by the heat that it can give in an hour.
- `with-the-start`: A little more, with the time that a start costs. At most 0.005 hours for the whole stage.
- `whole-hour`: The whole hour, as if any use counted.

Status: No official answer known.

### The hour without demand that ends stage C, is it also the first hour of stage D?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `first-hour-of-stage-D` · Eqs. 2239 and 2241, p. 1283

- `next-hour` **(chosen)**: No. Stage D starts with the hour after it.
- `same-hour`: Yes. That hour then already holds a first stop, and one stop fewer is left until the sixth.

Status: No official answer known.

### Does the hour in which the compressor is found to stand still count in the length of stage E?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `hour-that-ends-stage-E` · The lines before Eq. 2245, p. 1285

- `does-not-count` **(chosen)**: No, as printed. The stage ends when the compressor stops, and that is at the start of this hour.
- `counts`: Yes, as in the cycles of stage D. The COP is then a little higher.

Status: No official answer known.

### If the tank cannot give all the heat in an hour, does the rest count again in the next one?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `heat-that-is-asked-twice` · Qreq,ecs in Eq. 2244, p. 1284

- `once` **(chosen)**: No. The heat of the programme counts once, in its own hour, also if it comes later or never.
- `as-asked`: Yes. Pass Q_req_ECS of tank-draw, which contains what was left from earlier hours. The same heat then counts in every hour in which it is still missing.
- `as-delivered`: No. Pass Q_fou_ECS of tank-totals, the heat that really leaves the tank.
- `asked-of-the-heat-pump`: Pass Q_req. The heat then contains what the tank loses.

Status: No official answer known.

### With which method, and from which numbers, does the search start?

[Does the simulated test of a water heater agree with the laboratory test?](components/water-heater-test-match.yaml), `way-to-search` · pp. 1285 and 1286

- `any-method` **(chosen)**: Any method that comes to rest at an error below 0.0001.
- `as-described`: The method of Nelder and Mead, until the points that it compares are less than 1e-9 apart. If the error is then 0.0001 or more, start again from random numbers.

Status: No official answer known.

### How warm must the water be to leave the tank in the test?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `temperature-to-deliver` · Sheet 9.22 is silent. p. 1275, with Table 271, p. 1044, and Table 278, p. 1069

- `forty-eight` **(chosen)**: 48 °C, the value of the sheet on the taps.
- `fifty-three`: 53 °C, the value of the sheet on the pipes and our choice for the year. A tank whose top is not above 53 °C then gives nothing.

Status: No official answer known.

### In which zone of the tank is the sensor of the thermostat?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `zone-of-the-sensor-in-the-test` · Table on p. 1280, with Table 284, p. 1102

- `lowest` **(chosen)**: In zone 1, with the heat pump.
- `highest`: In zone 4, at the top. The heat pump then starts later after a draw.

Status: No official answer known.

### What is Sors if fewer than two groups have open windows?

[Outdoor air through open windows](components/window-airflow.yaml), `windows-in-one-group` · Eqs. 252 and 253, with the note and the box, pp. 269 and 270

- `outside-the-method`: It is not defined. Eq. 252 divides by 0, and the note under it assumes at least two groups. The hour then has no result, so this option is not calculated here.
- `no-wind` **(chosen)**: 0. The wind does not drive air through the group, and only the difference in temperature counts. This holds too for a group with open windows in the roof only, or with none.
- `as-not-crossed`: 0, and the group then follows Eq. 251, as one that air cannot cross. The same goes for a group with roof windows only.

In 2012: With one group C_corr is 1 (Eq. 420, p. 317), and Eq. 422 (p. 318) is then the same as Eq. 418 (p. 316). Both add the effects of wind and temperature, where 2020 takes the larger.

Status: No official answer known.

### Which dCp holds for windows 15 m above the ground or higher, or on a site that is not normally exposed to wind?

[Outdoor air through open windows](components/window-airflow.yaml), `tall-buildings-and-windy-sites` · The note on dCp, p. 270

- `always-this-value` **(chosen)**: 0.75 as well.
- `another-value`: Another one. The text gives none, so this option is not calculated here.

In 2012: The method has no such coefficient.

Status: No official answer known.

### Which difference in height counts in a group of several houses with different ones?

[Outdoor air through open windows](components/window-airflow.yaml), `several-houses` · The first exception for Httf, p. 266

- `smallest` **(chosen)**: That of the house where it is smallest. If it is 4 m or less there, the general 1.5 m holds.
- `whole-group`: That between the lowest and the highest opening of all the houses together.
- `one-group-each`: None. Such houses must be separate groups.

In 2012: Page 315 takes the difference over the whole group for houses, whatever it is. Houses had no limit of 4 m then.

Status: No official answer known.

### Which closing ratio counts if the shutter stands differently in the two shares of a window?

[Outdoor air through open windows](components/window-airflow.yaml), `two-shares-of-a-window` · Eq. 239, pp. 253 and 254, against Eq. 209, p. 232

- `average` **(chosen)**: The average of Eq. 209, once for the window.
- `each-share`: Each its own. Eqs. 239, 248 and 249 then run for each share, and the two open areas are added. This needs the two ratios and the shares, which are no inputs here, so it is not calculated.

In 2012: Eq. 416, p. 316, takes no account of a protection.

Status: No official answer known.

### Which factors does a venetian blind have when the sun stands between two heights of the table?

[Solar and light factors of one window](components/window-factors.yaml), `heights-between-the-values` · Eq. 212, p. 236, and the tables on pp. 235 and 236

- `only-the-six-heights`: Eq. 212 allows the heights 0, 15, 30, 45, 60 and 75 degrees and no other. Any other height is refused.
- `straight-line` **(chosen)**: The factors change along a straight line from one height to the next. For slats that follow the sun this holds for diffuse and reflected light too, because the angle of the slats changes along with the height.
- `nearest-height`: The values of the nearest height count. Halfway, those of the upper one.
- `height-below`: The values of the height just below count, until the sun reaches the next one.

In 2012: Eq. 389, p. 303, allows the same six heights and says nothing of others.

Status: No official answer known.

### Which factors hold when the sun is above 75 degrees or below 0?

[Solar and light factors of one window](components/window-factors.yaml), `heights-outside-the-table` · Eq. 212, p. 236, against Eq. 6, p. 40

- `refused`: The table ends at 0 and 75 degrees, so the hour cannot be calculated.
- `nearest-end` **(chosen)**: Above 75 degrees the values of 75 hold, and below 0 those of 0. Slats that follow the sun then stand at 15 and at 90 degrees.
- `down-to-zero`: Above 75 degrees the factors for direct sunlight and direct light go along a straight line to 0 at 90 degrees. The others would need a rule of their own, so this option is not calculated here.
- `line-extended`: The straight line between the last two heights goes on beyond them, up to 90 degrees and down to −90. Factors below 0 are possible. For fixed slats only the factors for direct sunlight and direct light change.

In 2012: Eq. 389, p. 303, has the same six heights.

Status: No official answer known.

### How is the default solar factor divided into its three parts?

[Solar and light factors of one window](components/window-factors.yaml), `parts-of-the-default` · Eq. 215 and the sentence below Eq. 216, p. 238

- `from-the-heat-given-off` **(chosen)**: What is taken off comes from the second part first, then from the third and last from the first. The sunlight that enters directly stays the same as long as possible.
- `in-proportion`: Each part shrinks by the same share.
- `from-the-direct-sunlight`: The 0.1 comes off the first part and the others stay. Where the first part is smaller than what comes off, it falls below 0.
- `by-the-th-s-rules`: The page refers to the Th-S rules for the division. They are not part of Annexe III, so this option cannot be calculated here. A caller who has the three parts gives them as known values.

In 2012: Page 305 has the same sentence.

Status: No official answer known.

### What do Eqs. 235 to 237 say beyond the right edge?

[Heat and light through one window](components/window-heat-and-light.yaml), `cut-off-formulas` · Eqs. 235, 236 and 237, p. 244

- `completed` **(chosen)**: The last factor of each bracket is that of the bare window, as its first letters show. The three brackets of Eq. 236 are multiplied by the direct, the diffuse and the reflected illuminance, in that order.
- `as-shown`: The page is cut off after the first letters, and Eq. 236 shows no illuminance at all. It cannot be calculated.

In 2012: Eqs. 412 to 414, p. 310, print the three formulas in full. They are the completed ones.

Status: Settled by the two official documents.

### Can a window have a second protection without a first one?

[Heat and light through one window](components/window-heat-and-light.yaml), `second-protection-without-a-first` · Eqs. 235 to 237, p. 244, against Eqs. 178 and 179, p. 188, and Eq. 198, pp. 214–215

- `calculated` **(chosen)**: Eqs. 235 to 237 apply with closing ratios of 0 for the first protection, as Eq. 209 prints them. The caller must decide on partGPM and Rprot2.
- `refused`: The text provides for no such window, so it cannot be calculated. This option has no formulas here.

Status: No official answer known.

### Does a buffer space count in the calculation of summer comfort (Th-D)?

[Heat and light through one window](components/window-heat-and-light.yaml), `buffer-spaces-in-summer` · §5.10.3.4, pp. 230–231

- `in-every-calculation` **(chosen)**: The factors of the buffer space apply whenever there is one.
- `not-in-summer-comfort`: In Th-D the window is treated as if it led outdoors. This component does not know which calculation is running, so a caller follows this option by giving other_side outdoors and the three factors 1.

In 2012: The same section, p. 297, ends with a sentence that leaves buffer spaces out of the calculation of summer comfort. It is absent in 2020. We do not know whether it was dropped on purpose.

Status: No official answer known.

### How does the opening move between the two branches of Figure 62?

[How far a window is opened against the heat](components/window-opening.yaml), `path-between-the-branches` · Figure 62, p. 262, and Table 41, p. 256

- `by-the-direction` **(chosen)**: If the room got warmer in the last hour, the window can only open further, along the branch on the right. If it got cooler, it can only close, along the one on the left. Elsewhere it stays as it was.
- `between-the-branches`: The window stays as it was, unless that lies outside the area between the two branches at the present temperature. Then it moves to the nearest branch.
- `on-one-branch-or-the-other`: The window follows the branch on the right in every hour in which the room gets warmer, and the branch on the left in every hour in which it cools down. The opening then jumps when the temperature turns.
- `whole-loop`: Once it starts to open, the window follows the branch on the right in both directions until it is fully open, and then the one on the left until it is shut. It remembers the branch for that. An opening of 0 for another reason, such as an absence in Th-B, also starts the loop again. An opening that is kept, as at night, stays on its branch. These two rules are ours.
- `half-open-after-an-absence`: As by-the-direction, but a manual window is half open when a room cools down, is not yet at the closing branch and was empty in the previous hour. It needs the occupation of that hour, so this option is not calculated here.

In 2012: Eqs. 345 and 346, pp. 244–245, print the rule by direction, for the same figure. Eq. 345 has the half-open window after an absence, Eq. 346 for automatic windows has not.

Status: No official answer known for 2020. The previous official text prints the chosen rule, with the half-open window.

### What does the opening by room temperature do at night and while nobody is there?

[How far a window is opened against the heat](components/window-opening.yaml), `nights-and-absences` · The sentence above Figure 62, p. 262, and Eq. 245, p. 263

- `kept` **(chosen)**: It keeps its last value. At night in an occupied zone the window stays as people left it, apart from the noise and the outdoor temperature. After an absence people find that value again, except in Th-B.
- `every-occupied-hour`: It follows Figure 62 at night too, and keeps its value in an absence.
- `every-hour`: It follows Figure 62 in every hour. In an absence no window opens by hand anyway.
- `shut`: It is 0 outside the hours that the sentence names. No manual window is then open at night.
- `whole-opening-in-lodgings`: In homes and lodgings a manual window keeps its whole opening of the last hour of the evening until the morning, with the noise and the outdoor temperature of that hour, as in 2012. The hours are those outside the sentence on p. 262. An absence shuts the window, and it then stays shut until the morning. Figure 62 goes on in every hour, so that the morning starts from the value of the night. Elsewhere, and for the share of an automatic window that people operate, it counts at night too.

In 2012: Eq. 351, p. 247, keeps the whole opening at night in homes and lodgings, and calculates it in every hour elsewhere. Eq. 345 (p. 244) follows the figure in an absence too, with one exception: if nobody was there in the previous hour, and the room cools down but is still at or above theta_fer1, the value is 0.5.

Status: No official answer known. FAQ RE2020 018 (7 January 2022, updated 7 November 2025) speaks of cooling at night through open windows, « surventilation nocturne par ouverture des fenêtres ». That speaks against shut and does not choose between the others.

### Which opening of the previous hour does Figure 62 start from?

[How far a window is opened against the heat](components/window-opening.yaml), `which-previous-opening` · Figure 62, p. 262, and Table 41, p. 258

- `by-room-temperature` **(chosen)**: The one that the room temperature asked for, Rouv_op_man or Rouv_op_auto, each with its own memory.
- `of-the-window`: The opening of the window itself, Rouv. The other factors of Eq. 240 would then count again in every hour, and the window would close by itself. Only Figure 62 changes. What is kept outside its hours stays the opening by room temperature, by the reading nights-and-absences. That is our choice.

In 2012: Eqs. 345 and 346, pp. 244–245, use the previous ratio by room temperature. Eq. 351, p. 247, uses the previous Rouv, for the nights only.

Status: No official answer known for 2020. The previous official text prints the chosen option.

### Does this sheet count the hour by its start or by its end?

[How far a window is opened against the heat](components/window-opening.yaml), `start-or-end-of-the-hour` · Table 42, p. 261, and the condition on p. 262, against p. 31

- `start` **(chosen)**: By its start. The day of Table 42 runs from 7 to 22 h, and people adapt the opening from 8 to 23 h.
- `end`: By its end, as the formula of p. 31 gives it. Those periods are then 6 to 21 h and 7 to 22 h.
- `each-its-own`: Table 42 by the start and the condition by the end. Both periods are then 7 to 22 h.

In 2012: Table 38, p. 246, and the sentence above Eq. 350, p. 247. Page 41 has the formula for the end of the hour.

Status: No official answer known.

### Do the windows of a cooled group open during the cooling season?

[How far a window is opened against the heat](components/window-opening.yaml), `cooled-groups` · The hypotheses on p. 255, against Eqs. 240 and 246, pp. 260 and 264

- `as-the-equations`: Yes. No equation looks at it.
- `shut-in-the-cooling-season` **(chosen)**: No, on no day of the cooling season of the group, except in Th-B.
- `shut-while-cooling-is-on`: They are shut only in the hours in which the cooling setpoint is that of normal occupation. This needs the indicator Pfr_s of Table 41 (p. 256), which no equation uses, so it is not calculated here.

In 2012: Page 241 forbids manual opening in that case, and Eq. 352 (p. 247) shuts automatic windows only while cooling is on in occupied hours.

Status: The sentence on p. 255. No official answer known on the indicator.

### Is the window shut above the limit when that limit lies below the end of the ramp?

[How far a window is opened against the heat](components/window-opening.yaml), `cool-room` · Figure 61, p. 261

- `shut-above-the-limit` **(chosen)**: Yes, at any outdoor temperature.
- `ramp-ends-at-the-limit`: Yes, and the ramp is steeper, so that the window is fully open just at the limit. In Th-B the text shortens the ramp in this way for a low setpoint (p. 263).
- `ramp-first`: No. Up to the end of the ramp the ramp counts, and the limit only above it.

In 2012: Eqs. 339 and 340, p. 242, test the ramp first.

Status: No official answer known for 2020. The previous official text prints the other option.

### Is the window open when the outdoor temperature is exactly the limit?

[How far a window is opened against the heat](components/window-opening.yaml), `exactly-at-the-limit` · Figure 61, p. 261, which draws a vertical line there

- `open` **(chosen)**: Yes. It is shut above the limit only.
- `shut`: No.

In 2012: Eqs. 339 and 340, p. 242, have the window open at the limit.

Status: No official answer known for 2020. The previous official text prints the chosen option.

### What do the state inputs hold in the first hour of the year?

[How far a window is opened against the heat](components/window-opening.yaml), `first-hour` · Table 41, p. 256, and Figure 62, p. 262

- `shut-and-steady` **(chosen)**: The openings are 0, and the temperature of two hours ago equals the first known temperature.
- `open-and-steady`: The same with the openings at 1.

Status: No official answer known.

### What are the mean flows of a zone that is never occupied?

[Losses of a group in winter and its air flows in use](components/winter-and-occupation-means.yaml), `never-occupied` · Eqs. 2409 to 2411, p. 1364

- `undefined`: They have no value, because the equations divide by 0 hours. Such a zone is then refused, also for its losses in winter.
- `zero` **(chosen)**: They are 0.

In 2012: Page 222 takes the same means and does not help.

Status: No official answer known.

### What is the efficiency in an hour in which the stove burns nothing?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `efficiency-without-demand` · Eq. 1236, p. 747

- `as-printed`: Zero divided by zero. There is no result.
- `zero` **(chosen)**: 0.
- `measured-value`: The measured efficiency, which Eq. 1236 gives in every other hour.

In 2012: Eq. 1209, p. 712, is the same.

Status: No official answer known.

### Which power counts for a stove that can burn at several?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `several-powers` · P_ngen in Table 141, p. 744, with §8.22.3.1.2, p. 746

- `nominal` **(chosen)**: The nominal one only. At a lower demand the stove burns at nominal power for part of the hour.
- `power-of-the-hour`: The power at which it burns, with the efficiency measured there. The sheet has no input for it.

In 2012: Page 711 has the same sentence.

Status: The text itself settles it.

### Is the average efficiency the one at nominal power?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `average-or-nominal-efficiency` · eta_H_sys_n in Table 141, p. 744, and Eq. 1228, p. 746

- `nominal` **(chosen)**: Yes. Pass the efficiency measured at nominal power.
- `average-of-several`: No. Pass an average over several powers. The text does not say which powers, or with what weights.

In 2012: Table 127, p. 709, and Eq. 1201, p. 711, are the same.

Status: No official answer known.

### Is the stove a generation of its own, or one heater of a generation that it shares with the other heaters of the house?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `own-generation` · p. 653 and Eq. 1026, p. 677, with p. 532

- `own` **(chosen)**: Of its own. It is asked for the heat of its own emitters.
- `shared`: Shared. The heat of all emitters is added up and divided again, without priority in proportion to the nominal powers. Not calculated here.

In 2012: Page 656 divides the demand in the same way.

Status: No official answer known.

### Does a stove that stores heat, or that still burns, warm the room in a later hour?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `heat-that-is-released-later` · Eq. 1226, p. 746, with NF EN 15250 in Table 141, p. 744

- `same-hour` **(chosen)**: No. All heat is given in the hour in which it is asked, and never more than is asked.
- `later`: Yes. The sheet has no formula for it.

In 2012: Page 711 has the same equations for the same standards.

Status: No official answer known.

### Is the energy of the wood counted on its lower or on its higher heating value?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `heating-value` · eta_H_sys_n in Table 141, p. 744, and Eq. 1231, p. 746

- `as-measured` **(chosen)**: On the one that the efficiency was measured with. Nothing is converted.
- `converted`: On the other one. Multiply or divide the wood by 1.08, the ratio that Table 136 (p. 732) gives for wood. Not calculated here.

In 2012: Table 127, p. 709, says nothing about it either.

Status: No official answer known.

### What if the efficiency or the power was not measured by one of the four standards?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `value-that-is-not-known` · Table 141, p. 744, whose column for a conventional value has no number

- `refused` **(chosen)**: There is no result. The value must be given.
- `own-estimate`: Take an estimate. The sheet offers none.

In 2012: Table 127, p. 709, is the same.

Status: No official answer known.

### Is the efficiency lowered if it is declared by the maker and not certified?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `proof-of-the-value` · eta_H_sys_n in Table 141, p. 744, against sheet 8.20, pp. 719 and 720

- `unchanged` **(chosen)**: No. The value is taken as it was measured, whatever its proof.
- `lowered`: Yes, as for gas stoves. To calculate it, lower the value before passing it.

In 2012: Table 127, p. 709, says nothing about it either. Page 690 has the same rules for gas radiators.

Status: No official answer known. FAQ RE2020 046 of the ministry (last changed on 20 June 2024) is evidence against the choice, without a figure to use.

### What happens with a power or an efficiency of 0, or above 100?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `limits-of-the-table` · Table 141, p. 744, with Eqs. 1227 and 1228, p. 746

- `refused` **(chosen)**: All of them are refused.
- `zero-allowed`: 0 is allowed, as the table has it. The formulas then divide by 0, so this is not calculated here.

In 2012: Table 127, p. 709, has the same limits.

Status: No official answer known.

### What does the stove do if the demand is below 0?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `negative-demand` · Eq. 1226, p. 746

- `refused` **(chosen)**: Such a demand is refused.
- `as-printed`: The minimum lets it through, and the energy of the wood is negative. The domain excludes this.

In 2012: Table 127, p. 709, and Eq. 1199, p. 711, are the same.

Status: No official answer known.

### Does the heat that is left over go to another heater or to the next hour?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `what-becomes-of-the-rest` · Table 141, p. 745

- `decided-elsewhere` **(chosen)**: This sheet only returns it. The control of the generation decides, and Q_req already holds what came from earlier.
- `added-here`: This sheet keeps it and adds it to the demand of the next hour.

In 2012: Table 127, p. 710, has the same description.

Status: Sheet 8.17 settles it.

### With which factor does coal count as primary energy?

[Final and primary energy of a boiler room by use and by kind of energy](components/yearly-energy-of-a-generation.yaml), `factor-of-coal` · Table 251, p. 948, which has no line 30, against Table 252, p. 948, and Eqs. 1537, 1549 and 1561, pp. 960 and 961

- `as-fossil-energy` **(chosen)**: With 1, the factor of fossil energy.
- `no-factor`: It has none. Primary energy cannot be calculated for a coal boiler.

In 2012: Table 198, p. 895, has a line for coal, with 1.

Status: No official answer known for 2020.

### Does the day change at midnight UTC or at midnight legal time?

[Highest temperature of the day before](components/yesterdays-highest-temperature.yaml), `utc-or-legal-day` · Eq. 175, p. 187, and Table 33, p. 180, with p. 31

- `utc` **(chosen)**: At midnight UTC.
- `legal`: At midnight legal time, one or two hours earlier. The caller then gives j_leg as j and h_jour as IHJ. The formulas stay the same. The last hour then falls on day 366, which the domain must allow.

In 2012: Eq. 353, p. 257, prints the same condition, and Table 39, p. 250, lists the number at the same place.

Status: No official answer known.

### What do the state inputs hold in the first hour of the year?

[Highest temperature of the day before](components/yesterdays-highest-temperature.yaml), `first-hour` · Eq. 175 and its note, p. 187

- `start-again-at-zero` **(chosen)**: Topjmax_previous is 0 °C, as at the start of every other day, and theta_op_1 is the temperature with which the group starts.
- `only-the-year`: The same, but theta_op_1 is 0 °C, so that the start does not count as a temperature of day 1.

In 2012: The note on p. 257 gives the same start for the day before, and says that it has little effect. The text of 2020 says none.

Status: No official answer known.

### Where are flows per hour converted to flows per second?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `hours-and-seconds` · Eqs. 150, 151 and 161, pp. 151, 153 and 156, against Table 21, pp. 138–141, and §5.6.3.10, p. 160

- `as-printed`: Nowhere for leaks and inlets. The mass flow through a leak would be 3600 times too large beside those of the fans. The units forbid it, so it is not calculated here.
- `convert-where-needed` **(chosen)**: Divide the volume of Eq. 151 by 3600 in Eq. 161. Multiply that of Eq. 141 by 3600 in §5.6.3.10.

In 2012: Eqs. 260, p. 186, 261, p. 189, and 272, p. 191, print no conversion either.

Status: Units. No official answer known. The previous official text prints the same.

### What is the air outside an inlet that takes its air from a buffer space?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `inlets-behind-a-buffer-space` · Eqs. 134 and 136 and the text between Eqs. 133 and 134, pp. 142–143

- `only-the-density-of-the-entering-air` **(chosen)**: It has the temperature T_air_out in Eq. 134. In Eq. 136 the inlet keeps the full wind and the density of the outdoor air.
- `pressure-of-the-buffer-space`: The pressure outside the inlet is that inside the buffer space. The text does not calculate that pressure, so neither does this component.

In 2012: Page 178 defines T_AN with the same T_air_out.

Status: No official answer known. The previous official text prints the same.

### What is the pressure of a zone whose envelope has no leaks?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `zone-without-leaks` · Eq. 167, p. 157, and Table 21, p. 138, which allows a permeability of 0

- `as-printed`: Solve Eq. 167 in every case. It may have no solution, one, or many. With closed anti-backflow devices, for example, no inside pressure lets blown-in air out.
- `where-one-exists` **(chosen)**: Solve Eq. 167 if the inlets are fixed and either some of them let air flow back or the fans draw out more than they blow in. Refuse the other zones without leaks.

In 2012: Eq. 279, p. 192, and Table 22, p. 174, are the same.

Status: A limit of this component. No official answer known.

### What are the temperature and the humidity of a group before the first hour of the year?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `first-hour` · Table 21, p. 137, against Table 19, p. 119

- `supplied-by-the-caller` **(chosen)**: The component asks for both, because its sheet gives neither.
- `nineteen-degrees`: The temperature is 19 °C, as Table 19 gives for the same quantity. The humidity must still be supplied.

In 2012: Page 132 gives the same 19 °C in the sheet on buffer spaces.

Status: No official answer known.

### Which week of the scenarios holds in the last 25 hours of the year?

[What a zone does in one hour](components/zone-schedules.yaml), `last-day-of-the-year` · §4.1.3.1, p. 56

- `first-week-of-january` **(chosen)**: Week 1 of month 1, as if the count started again. Pass its factors as the p_a_ inputs. The day and the hour stay those of legal-time, a Monday and one hour of a Tuesday.
- `last-week-of-december`: Week 4 of month 12, as if that week were longer. Pass its factors.

In 2012: Page 62 has the same table and is silent too.

Status: Ours. No official answer known.

### Which row of Table 23 holds at a mean height of exactly 15 m or 50 m?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `exactly-at-a-limit` · Table 23, p. 145

- `lower-row` **(chosen)**: That for the lower zones.
- `higher-row`: That for the higher zones.

In 2012: Table 23, p. 179, is the same.

Status: No official answer known. Our choice.

### Is the 1 for use 20, the night part of health establishments, meant?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `night-part-of-hospitals` · Table 22, p. 144

- `as-printed` **(chosen)**: Yes. Air can cross such a zone.
- `like-the-others`: No. It should be 0, as for hotels at night (8, 9) and use 19.

In 2012: Table 22, p. 174, has an indicator that the user enters.

Status: As printed. No official answer known.

### Is a wall at exactly 30° from the vertical a facade or a roof?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `exactly-thirty-degrees` · The definitions on p. 146, against Eqs. 279, 281 and 287, pp. 279–280 and 287

- `facade` **(chosen)**: A facade.
- `roof`: A roof. Not calculated here, because the inputs are already sorted.

In 2012: Page 181 leaves it out too.

Status: Read in other sheets of the same text (5.14 and 5.16).

### What is the share of a group when the zone has no roof, or no facade?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `zone-without-facade-or-roof` · Eq. 140, p. 146

- `as-printed`: 0/0, which has no value.
- `zero` **(chosen)**: 0. The group then has no such leak.

In 2012: Eq. 249, p. 181, is the same.

Status: Algebra.

### Is 0.3 m³/(h·m²) also added to a default value?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `remaining-work-and-default-values` · The two corrections and the sentence before Table 30, p. 153

- `measured-only` **(chosen)**: No. Only to a value from a test.
- `default-too`: Yes.

In 2012: Page 189 has a table of default values and no corrections.

Status: No official answer known.

## Unclear wording

### What happens on day 0, where the first search starts, and when does a search stop?

[Adaptive comfort period](components/adaptive-comfort-period.yaml), `day-zero` · The two searches, pp. 32–33

- `nothing` **(chosen)**: Nothing. The first search tries days 1 to 365 and the second 365 to 1. Each stops at the first day that is warm enough.

In 2012: The method has no such period.

Status: The text itself, read as a whole.

### What is the temperature when neither the heating nor the cooling may run?

[Temperature of the air around the heaters and tanks](components/air-around-the-generation.yaml), `neither-heating-nor-cooling` · p. 670, the sentence against the cases

- `mean` **(chosen)**: 23 °C, as when both may run.
- `not-said`: The sentence gives 23 °C for a mixed period, which may mean only that both run. Then the text gives nothing for this case, and it is not calculated here.

In 2012: The same words and cases (p. 649).

Status: The text itself settles it.

### Is the humidity of air from the hall or another group that of this hour or of the previous one?

[Air that enters a group](components/air-entering-a-group.yaml), `humidity-from-another-group` · The lists of §5.6.3.8, p. 159, with Table 21, p. 137, Eq. 174, pp. 159–160, and §8.3.3.3, p. 548

- `previous-hour` **(chosen)**: That at the end of the previous hour. For an imaginary hall, the mixture of such values with the flows of this hour. See the reading mixed-now-or-an-hour-before of imaginary-hall.
- `this-hour`: That at the end of this hour. No formula changes. The caller then gives the new value.

In 2012: Table 22, p. 173, the lists on p. 194, Eq. 286 on p. 195 and p. 532 say the same.

Status: Settled by Table 21, Eq. 174 and p. 548.

### If a group gets its fresh air by opening windows, is that air both supplied air and air through windows?

[Air that enters a group](components/air-entering-a-group.yaml), `airing-by-windows` · Eqs. 162 and 164, p. 156, and the lists of p. 159, with Eq. 256, p. 271

- `once` **(chosen)**: No. It is already in the flow through the windows, which is the larger of the two needs. Leave the entry of the system out.
- `twice`: Yes. Add q_m_spec_souffle of that system as well. No formula changes. The caller then gives both entries.

In 2012: Page 319 says the same as p. 271, and Eq. 276, p. 192, is Eq. 164.

Status: Settled by p. 271.

### Is the hyphen in front of the unnumbered formula a minus sign?

[Air flow through one air inlet](components/air-inlets.yaml), `hyphen-before-the-upper-piece` · Above Eq. 143, p. 148

- `list-dash` **(chosen)**: It belongs to the layout, like the one alone in the margin above it.
- `minus-sign`: It changes the sign of the flow.

In 2012: Eq. 251, p. 183, prints the same hyphen, set apart from the formula, with its number in the margin. The curve (Figure 14, p. 182) is positive there too.

Status: No official answer known for 2020. The previous official text prints the same.

### What does the black square mean that is printed behind max and min?

[Volume of air on one side of the balanced ventilation of a dwelling](components/balanced-ventilation-flows.yaml), `black-square-in-the-equations` · Eqs. 387 to 390, p. 332, and other equations of the sheet, such as 409 and 410, p. 338

- `nothing` **(chosen)**: Nothing. It is a sign that went wrong in the print.
- `hour`: It stands for the hour, (h). No formula changes, because the flows of a home are the same in every hour.

Status: The meaning makes no difference here.

### Does Eq. 505, which lowers the efficiency if more air is blown in than drawn out, also hold for the simplified method?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `efficiency-at-unequal-flows` · Eq. 505, p. 379, after the last case of the detailed method and without a heading of its own, against Eq. 498, p. 378

- `detailed-method-only` **(chosen)**: No. The simplified method uses the efficiency of its documents as it is.
- `both-methods`: Yes.

In 2012: Page 415 separates the two. Eq. 667 weighs the flows for the detailed method, and Eq. 668 does not for the simplified one.

Status: Settled by the text. The previous official text agrees.

### Has the exchanger one efficiency, or one for heating and one for cooling?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `heating-and-cooling-efficiency` · εmodeCH_saisi, εmodeFR_saisi, idstatut_echangeur_ch and idstatut_echangeur_fr, pp. 360 and 361, against Table 61, p. 346

- `one` **(chosen)**: One efficiency with one status, all year.
- `two`: One for each. No formula changes. The caller then gives the value for the season.

In 2012: Page 412 has one efficiency, with the same three kinds of support.

Status: Settled by the table and the equations.

### Which code stands for an exchanger that is given by an efficiency, 0 or 1?

[Air that a heat-recovery unit blows into a dwelling](components/balanced-ventilation-of-a-dwelling.yaml), `codes-of-the-exchanger` · Eqs. 496 and 498, p. 378, against idniveau_detail_echangeur in Table 61, p. 346

- `as-the-equations` **(chosen)**: 1. In the equations type_échangeur is 0 without an exchanger, 1 for the simplified and 2 for the detailed method.
- `as-the-table`: 0. In the table 0 is the simplified and 1 the detailed method. With that code Eq. 496 would find no exchanger. No formula changes. This component does not use the code, so all results are the same.

In 2012: Page 415 has the other order in its headings, niveau_détail_échangeur 0 for the detailed and 1 for the simplified method. So the 1 of the equations is not new.

Status: Settled by the text.

### Over which groups does the sum for the building run?

[Bbio of a zone or of the building](components/bbio-of-a-zone-or-building.yaml), `groups-of-the-building` · The paragraph for each building, p. 1360, which repeats that the groups belong to the zone

- `all-groups` **(chosen)**: Over all groups of all its zones.
- `one-zone`: Over the groups of one zone.

In 2012: Eqs. 87 to 90, p. 108, run over the groups of the building.

Status: Settled by p. 1355.

### Does the lowest flow of 60 m³/h also hold for a use whose Param_inoccupation is 0?

[Volume of air that ventilation moves in the Bbio calculation](components/bbio-ventilation-flows.yaml), `floor-where-the-table-has-0` · Eqs. 405 and 408 and Table 56-1, pp. 334–335

- `still-60` **(chosen)**: Yes.
- `no-ventilation`: No. A 0 means that ventilation stops in empty hours.

In 2012: The sheet has no such floor on pp. 373 to 378.

Status: The formula as printed.

### Is log the decimal or the natural logarithm?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `base-of-the-logarithm` · Eqs. 1072 and 1073, p. 701

- `decimal` **(chosen)**: Decimal. log(10) is 1.
- `natural`: Natural. log(10) is 2.303.

In 2012: Eqs. 1186 and 1187, p. 700, print Log.

Status: The text itself settles it.

### Does a boiler that does not condense get the same default efficiencies as one that does?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `same-defaults-for-all` · Table 118, p. 701, with Tables 115, p. 699, and 120, p. 703

- `same` **(chosen)**: Yes. Only the size of a gas or oil boiler counts. They still differ in combustion-boiler, through the temperature of the water.
- `condensing-only`: No. The defaults are for condensing boilers, and the others have none. The caller must then refuse them.

In 2012: Table 121, p. 701, has three rows. 84 and 80 for a standard boiler, 87.5 and 87.5 for a low-temperature one, 91 and 97 for a condensing one.

Status: The text itself settles it.

### Is the reduction of 10 % or 20 % a part of the entered efficiency, or a number of points?

[Efficiencies, losses and electric power of a gas or oil boiler](components/boiler-performance.yaml), `reduction-in-points` · The statuses justifiée and déclarée, p. 700

- `part-of-the-value` **(chosen)**: A part. A declared 90 % becomes 72 %.
- `points`: Points. A declared 90 % becomes 70 %.

In 2012: Page 684 multiplies a declared value by 0.8.

Status: The text itself settles it.

### How long do the fans of homes run for each car that moves, if they have a control?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `time-for-each-movement` · Eq. 2343, p. 1326, with p. 1319

- `whole-hour` **(chosen)**: One hour at 600 m³/h for each movement.
- `while-it-moves`: Only as long as the engine runs, about a minute.

Status: Settled by Eq. 2343.

### What is the ratio Effvent of 0.5?

[Electricity of the fans of a car park in one hour, and the share of each zone](components/car-park-fans.yaml), `mean-or-maximum` · Table 320, p. 1322, with Eq. 2337, p. 1325

- `mean-over-maximum` **(chosen)**: The mean amount of gas in the car park divided by the highest.
- `maximum-over-mean`: The highest divided by the mean, as the table says. The number 0.5 and the equation that divides by it are printed and stay as they are, so the result is the same.

Status: Settled by the number. No effect on the result.

### Does detection work in the hour that the second number of its range names?

[Electricity of the light of a car park in one hour, and the share of each zone](components/car-park-light.yaml), `end-of-detection` · Eq. 2351, p. 1332, and Table 322, p. 1328

- `included`: Yes, as for the opening hours. {20; 23} runs until midnight.
- `excluded` **(chosen)**: No, as the open bracket has it. {20; 23} runs until 23 h.

Status: Eq. 2351 as printed. No official answer known.

### Can a group with cooling have fans in the summer comfort calculation?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `cooled-groups` · §8.32.3.1, p. 993, with §13.5.3.1, p. 1399

- `indicator-of-this-calculation` **(chosen)**: Yes, in Th-D only. Pass is_climatise_gr = 0 there for every group. In Th-C a cooled group with fans is refused.
- `indicator-of-the-project`: No. Pass the value of the project in every calculation. Such a group is always refused if it has fans.

Status: No official answer known. FAQ RE2020 011 of the ministry (last changed on 20 June 2024) is evidence for the choice, not an answer.

### Do the tests on the areas use the share that the user gives, or the one after the limit of 15 m² per fan?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `which-share-is-tested` · §8.32.3.2.3, p. 997

- `given-by-the-user` **(chosen)**: The share as given.
- `after-the-limit`: The share after the limit.

Status: No official answer known.

### Do the later equations use the share as given, or the one after the limit of 15 m² per fan?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `share-after-the-limit` · §8.32.3.2.3, p. 997, with Eqs. 1657 and 1660, pp. 1000 and 1001

- `after` **(chosen)**: The one after the limit.
- `as-given`: The share as given. The limit then has no effect.

Status: Algebra.

### Are the occupied shares of Table 257 fixed, or defaults that a project can replace?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `own-shares` · The title of Table 257, p. 996, and Table 256, p. 991, against p. 995

- `table` **(chosen)**: They are fixed for each use of a zone.
- `own-value`: A project can give its own. No page says under which conditions, so this option is not calculated.

Status: No official answer known.

### Does the control see the room as warm as it is, or as cool as the fans make it feel?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `felt-temperature` · §8.32.1, p. 989, against Table 256, p. 990, and Eq. 1654, p. 1000

- `without-the-fans` **(chosen)**: As warm as it is. The operative temperature of the heat balance decides.
- `with-the-fans`: As cool as it feels. No formula changes: take dtheta_op_BA of the previous hour off theta_op_1. A fan can then switch itself off.

Status: The equations. No official answer known.

### Does a fan that is left alone at night run on in an empty zone or out of season?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `held-in-an-empty-zone` · The last lines before §8.32.3.4, p. 1000, against §8.32.3.3.3.1, p. 999

- `False`: No. What forces it to be off comes first. When people come back in the same night it stays off, because it was off in the hour before.
- `runs-on`: Yes. The line that keeps the flow of the previous hour is printed last and replaces everything above it.
- `back-to-23-h`: No, but afterwards it goes back to its position of 23 h. No formula changes: for the hours after the gap, pass that position as position_previous.

Status: The words of p. 999 for the gap itself. No official answer known for the hours after it.

### Is a fan set by hand also left alone at night where nobody sleeps, such as in a restaurant or a workshop with a night shift?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `held-in-other-uses` · The lines before §8.32.3.4, p. 1000

- `lodging-only` **(chosen)**: No. Only in homes, hotels and other uses where people stay the night.
- `every-use`: Yes, in every use.

Status: The sentence on p. 1000.

### What is the flow of the previous hour if the fan was forced to be off then, or kept from full speed?

[Ceiling fans of a group in one hour](components/ceiling-fans.yaml), `what-is-remembered` · Eq. 1654, p. 1000, with Eqs. 1651 to 1653, p. 999, and the minimum below Eq. 1654

- `real-flow` **(chosen)**: The flow that it really had: 0 if it was forced off, the middle one if the night kept it from full speed. A fan that was off starts again only when the start temperature is reached.
- `last-setting`: The setting before it was forced off, as if somebody had cut the power. It is a matter of which number is passed as position_previous.
- `before-the-limit-of-the-night`: The flow that the temperature asked for. A studio fan could then go back to full speed at 6 h between two limits. The control and the fan left alone at night would need two memories, so this option is not calculated.

Status: The equations.

### Does a zone that is warmer than the loop reduce what the colder zones get?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `zones-warmer-than-the-loop` · Eq. 2078 and the sentence above it, p. 1206

- `whole-tank` **(chosen)**: Yes. The four differences are added first, and only a negative sum becomes 0.
- `zone-by-zone`: No. Only the zones that are colder than the loop count.
- `lowest-zone-only`: Only zone 1 counts, the zone that gets the heat.

In 2012: The same sentence and equation (Eq. 1676, pp. 1090 and 1091).

Status: The equation settles it.

### Does the central tank get the heat that a loop colder than its surroundings takes in?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `heat-that-a-cool-loop-takes-in` · Eq. 2080, p. 1208

- `only-against-what-is-taken` **(chosen)**: Only as far as it makes up for the heat that the flats take in the same hour. The rest is ignored.
- `all-of-it`: Yes. Qi,4 can then be positive.

In 2012: The same equation (Eq. 1678, p. 1092).

Status: The equation settles it.

### By which volume is the heat divided among the sets?

[Heat from a central solar tank for the tanks of the flats](components/central-solar-tank.yaml), `which-volume` · Eq. 2077, p. 1205

- `lowest-zone` **(chosen)**: The volume of the lowest zone, as printed.
- `whole-tank`: The volume of the whole tank.
- `number-of-tanks`: One volume for all sets, because the symbol has no index for the set. It then drops out, and the number of tanks decides. Not calculated here.

In 2012: The same equation (Eq. 1675, p. 1090).

Status: No official answer known.

### Does the lump sum of an uncooled building enter Cep, and how often?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `lump-sum-for-cooling` · Eqs. 2477 and 2478, p. 1377, against Eq. 2496 and the text below it, p. 1385

- `as-printed`: Not at all. The equations of this sheet have no such term. Eq. 2478 adds months, and the months have no part of the lump sum (p. 1384).
- `added-once` **(chosen)**: Add it to the energy for cooling and to the electricity. Cep adds up kinds of energy, so it counts it once.
- `added-twice`: Twice in the electricity. Page 1385 adds it to electricity for cooling and again to all electricity. For a group, Eq. 2424 has already carried the first into the second.

In 2012: Nothing comparable was found.

Status: Settled by pp. 1384 and 1385.

### Does Cep count the energy that is used or the energy that is imported?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `imported-or-used` · Eq. 2478, p. 1377, whose left side does not say, and p. 1365

- `imported` **(chosen)**: The energy imported. What the building makes and uses itself is left out. What it exports changes nothing.
- `used`: The energy used, whatever its origin. Give the energy used as Q_imp to calculate it.

In 2012: Eqs. 133 and 134, p. 115, start from all energy used and take off all electricity produced, exported or not.

Status: Settled by Annexe II.

### Which line of Table 333 holds for hot water from a district heating network?

[Cep and Cep,nr of a building](components/cep-of-a-building.yaml), `hot-water-from-a-network` · Table 333, p. 1371, whose line names heating only

- `as-heating` **(chosen)**: That of heating. Only the use for cooling takes the line for cold.
- `full-factor`: Hot water has no line, and counts with the factor 1.

Status: Settled by p. 1371.

### What is the loss at rest if the air is warmer than the water?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `water-colder-than-the-air` · Eq. 1080, p. 704

- `no-loss` **(chosen)**: 0. Take the larger of 0 and the difference before raising it to the power 1.25.
- `as-printed`: The larger of 0 and the power of a negative number. That number does not exist, so there is no result.

In 2012: Eq. 1119, p. 683, takes the larger inside the power. So does Eq. 1127, p. 718, of the other 2020 sheet.

Status: The text itself settles it.

### Which temperature of the air counts for the losses of a boiler that worked in the hour before?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `air-of-which-hour` · Eqs. 1089, 1105 and 1106, pp. 705 and 707, with Eq. 1080, p. 704

- `this-hour` **(chosen)**: That of this hour. Only the temperature of the water is that of the hour before.
- `hour-before`: That of the hour before, as the water. Not calculated here.

In 2012: Eq. 1178, p. 697, keeps the whole loss of the last hour of work, so with the air of that hour.

Status: The text itself settles it.

### Is the electricity in the heat for the house multiplied twice by the number of boilers?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `heat-of-several-boilers` · The two sentences on R_dim, p. 708, on either side of Eq. 1118

- `once` **(chosen)**: No. The heat is that of one boiler times their number.
- `electricity-twice`: Yes. Waux,pro is multiplied as an output, goes into Eq. 1118, and the result is multiplied again.

In 2012: Eq. 1183, p. 698, multiplies the heat of one boiler once. Eq. 1180 does the same for the electricity.

Status: No official answer known.

### Does a boiler at rest lose less after an hour with hot water than after an hour with heating?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `rest-after-hot-water` · Eqs. 1089 and 1106 against Eq. 1105, pp. 705 and 707

- `as-printed` **(chosen)**: Yes. After hot water the loss counts only for the part of the hour before in which hot water ran, Rfonct,ecs. After heating it counts for the whole hour.
- `whole-hour`: No. It counts for the whole hour after hot water too.

In 2012: Eq. 1166, p. 695, is the same.

Status: The text itself settles it.

### Are the slopes of Table 120 points of an efficiency on the higher or on the lower heating value?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `slopes-on-which-heating-value` · Table 120 with Eqs. 1078 and 1079, p. 703

- `higher` **(chosen)**: The higher (PCS), as the efficiencies to which they are added.
- `lower`: The lower (PCI). Divide them by PCSI. A condensing gas boiler then gains 7.2 points at 30 °C instead of 8.

In 2012: Tables 113 and 114, p. 685, have the same slopes, for efficiencies on PCI (Eq. 1115, p. 682, divides them by PCSI).

Status: The text itself settles it.

### Does the reduction for an efficiency without a certificate also lower the power of the boiler?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `reduced-efficiency-and-power` · Eqs. 1082, 1086 and 1100, pp. 704–706, with the statuses on p. 700

- `False` **(chosen)**: No. The reduced efficiency stands above and below the line. Only the fuel rises.
- `True`: Yes. The efficiency as entered stands below the line. Not calculated here.

In 2012: Page 684 gives the name Rpn to the lowered value too, and Eq. 1124, p. 686, divides by it.

Status: The text itself settles it.

### Is Pmax the power of one boiler or of all equal boilers?

[Gas or oil boiler for heating and hot water](components/combustion-boiler.yaml), `greatest-power-of-several-boilers` · Eq. 1115, p. 707, with the sentence on R_dim, p. 708

- `one` **(chosen)**: Of one.
- `all`: Of all.

Status: The text itself settles it.

### Which operative temperature is θop,moy(0;0)?

[How far a group is too cold or too warm in one hour](components/comfort-gaps.yaml), `which-temperature` · Table 7, p. 72, and pp. 75 and 79, with Table 52, p. 311, and §5.21.3.14, p. 319

- `mean-of-this-hour` **(chosen)**: The mean over this hour, without power in this hour. The hour starts from the real state of the group, which earlier hours may have heated or cooled.
- `end-of-this-hour`: That at the end of the same run. To calculate it, pass theta_op_end.
- `whole-year-without-systems`: The mean over this hour in a second simulation, in which nothing heats or cools the group from the start of the year. To calculate it, pass the temperature of that simulation.

In 2012: Pages 71 and 74 have the same symbol and words.

Status: Table 52 and p. 319 settle the symbol. No official answer known on the words of p. 79.

### Does Qsys_fr in Eqs. 820 and 822 include the cold that dries the air?

[How cold the cooling coils in the emitters are, and how much air they cool, in one hour](components/cooling-coils-of-the-emitters.yaml), `need-without-drying` · Eqs. 820 and 822, p. 527, with Eq. 828, p. 529

- `without` **(chosen)**: No. It is the need of Eq. 810.
- `with`: Yes, the sum of Eq. 828, which has the same name. Not calculated here.

Status: Settled by the text.

### A group with cooling counts as uncooled in the calculation of its degree-hours. Does it then get the lump sum?

[Lump sum for cooling in an uncooled building](components/cooling-lump-sum.yaml), `cooled-in-which-calculation` · The paragraph on cooled groups, p. 1383, against p. 1399

- `as-in-the-project` **(chosen)**: No. A group that has cooling in the project counts as cooled here.
- `as-in-the-calculation-of-the-degree-hours`: Yes. That calculation, Th-D, treats every group as uncooled, and the sheet takes the degree-hours from it. Give 0 for every group to calculate it.

In 2012: Nothing comparable was found.

Status: Settled by p. 1383. FAQ RE2020 010, 027 and 032 of the ministry, all last changed on 20 June 2024, are evidence for what counts as cooling. None of them speaks of the lump sum.

### Does the largest useful EER also limit the cells beside the pivot?

[Performance of an electric cooling machine at full load, for all pairs of temperatures](components/cooling-machine-performance-table.yaml), `cap-on-other-cells` · Val_util_max on p. 755, against p. 756 and Eq. 1238, p. 763

- `only-a-declared-pivot` **(chosen)**: No. It limits a declared EER at the pivot, and gives the default there. Cells that are calculated from the pivot, and measured cells, can be higher.
- `every-cell`: Yes. No cell of the table counts for more. EER_pivot is then the value before this limit.

Status: The equation settles it. No official answer known.

### Is a declared EER capped before or after it is reduced by 20 %?

[Performance of an electric cooling machine at full load, for all pairs of temperatures](components/cooling-machine-performance-table.yaml), `cap-and-reduction` · Page 756 against Eq. 1238, p. 763

- `after` **(chosen)**: After. The EER used can reach the largest useful value itself.
- `before`: Before. A declared EER then never counts for more than the default.

In 2012: The same order for cooling, with the cap cut off at the edge of the page (p. 765).

Status: The equation settles it. No official answer known.

### Is the cold that dries the air added to the need for cold or taken from it?

[The need for cold of a group, with the drying of the air](components/cooling-need-with-drying.yaml), `sign-of-the-drying` · Eq. 828, p. 529, with Eq. 836, p. 550

- `added` **(chosen)**: Added. Both are negative, so the need becomes larger.
- `positive-number`: The drying is given as a positive number. To calculate it, pass its opposite.

In 2012: Eq. 891, p. 526, prints the same sum.

Status: Settled by p. 550.

### Does it matter that the generation stands outside the heated volume, although convectors stand in the rooms?

[Electric heating assumed for a home that is delivered without heating](components/default-heating-of-a-home.yaml), `outside-the-heated-volume` · Table 261, p. 1014, with Eqs. 1667 and 1672, p. 1015

- `as-the-table-says` **(chosen)**: No. It is entered as outside.
- `in-the-rooms`: It would be entered as inside.

Status: The text itself settles it.

### Does heat that the heaters could not give in the hour before count again?

[Heat and cold that one group asks of all its generators](components/demand-of-a-group-on-the-generators.yaml), `what-was-left-over` · Eqs. 1002 and 1003, p. 669, with Table 110, p. 660

- `without` **(chosen)**: No. Only the demand of this hour counts.
- `with`: Yes, the demand that the heaters see. The same heat would then count in every hour in which it is still missing.

In 2012: Eq. 1050, p. 648, has the same name.

Status: The text itself settles it.

### What becomes of the demand on a heater of a cascade that is not switched on?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `heater-that-is-passed-over` · The lines Rreq = Rrest, pp. 678 and 680, which stand inside the condition for the call

- `passes-on-whole` **(chosen)**: The next heater finds the same demand. Pass Q_dem of the heater that was passed over as Q_rest_prec.
- `is-left-until-the-next-hour`: The next heater gets nothing of it. Pass 0.

In 2012: The same place in the loop (pp. 660 and 661).

Status: The text itself settles it.

### Does the time that a heater needs for a tank of hot water also leave less for the rooms?

[What one of several heaters is asked for in one hour](components/demand-on-one-of-several-heaters.yaml), `time-for-a-tank` · §8.17.3.6, p. 673, with pp. 667 and 680

- `yes-it-does` **(chosen)**: Yes. Pass for R_fonctecs what the heater needed for the tank.
- `only-direct-hot-water`: No. Pass 0 with a tank, because Rfonct_ecs is only set where the heater is called for hot water directly.

In 2012: The same rule (p. 652).

Status: The text itself settles it.

### Heaters also use energy for heat that was missing in an earlier hour, for a tank and for their own losses. Whose demand shares that out?

[Share of one group in what a boiler room is asked for](components/demand-shares-of-a-generation.yaml), `demand-of-which-hour` · Eqs. 996 to 998, pp. 668 and 669, with Table 110, p. 660, and the sentence above Eq. 1484, p. 948

- `this-hour` **(chosen)**: That of the hour in which the energy is used. If nobody asks for anything in it, the floor areas decide.
- `with-what-was-left-over`: The demand that the heaters see, with what was left over from earlier hours and from each group.

In 2012: The same equations (Eqs. 1046 to 1049, p. 648).

Status: The text itself settles it.

### Does the floor area of a group count twice if two shared networks serve it with the same service?

[Share of one group in what a boiler room is asked for](components/demand-shares-of-a-generation.yaml), `networks-that-serve-the-same-group` · Eqs. 990 to 992, pp. 666 and 667, against the words above them

- `twice` **(chosen)**: Yes. The areas of the networks are added, so their shares add up to 1.
- `once`: No. The whole area served counts every group once. The shares of the networks can then add up to more than 1.

In 2012: The same words and equation (Eq. 1042, p. 645).

Status: The text itself settles it.

### How can an energy be compared with a power, and a loss in Wh follow from W/K?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `power-over-one-hour` · Eqs. 1468, 1470, 1471 and 1482, pp. 937–940

- `one-hour` **(chosen)**: Each holds for one hour. A substation of 10 kW gives at most 10000 Wh in a time step.
- `as-printed`: Wh are compared with W. The numbers are the same, but the units do not agree, so this is not calculated here. A time step lasts one hour, so a power in W and its energy in Wh have the same number.

In 2012: Eqs. 1305, 1307 (p. 884), 1308 (p. 885) and 1319 (p. 887) leave it out too.

Status: The text itself settles it.

### Does the substation lose heat in an hour in which nothing is asked of it?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `loss-without-demand` · Eqs. 1471 and 1482, pp. 938 and 940, with pp. 675 and 677

- `yes-while-in-service` **(chosen)**: Yes, in every hour of the heating season, and in the rest of the year if it makes hot water. The loss does not depend on the demand.
- `only-with-demand`: No. It loses heat only in the part of the hour in which it works.

In 2012: Eqs. 1308, p. 885, and 1319, p. 887, are the same.

Status: The text itself settles it.

### Is the demand for cold a positive number?

[Substation that takes heat or cold from a district network](components/district-network-substation.yaml), `sign-of-the-cold` · p. 940, which says that cooling is calculated as heating, with Eq. 994, p. 668, and Eq. 1468, p. 937

- `size` **(chosen)**: Yes. It is the size of the need.
- `negative`: No. The minimum then lets any demand through, also above the power of the substation. The domain excludes this.

In 2012: Page 887 has the same sentence.

Status: Eq. 994 settles it.

### What does the maximum in the area of the ducts contain?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `bracket-of-the-maximum` · Eqs. 760 and 761, p. 465

- `both-flows` **(chosen)**: The two flows. The larger one is multiplied by Ratdebcond.
- `flow-and-area`: The normal flow and the product of the other flow with Ratdebcond. It would compare m³/h with m², so it cannot be calculated here.

Status: The units settle it.

### Is the larger flow taken for each terminal, or for all terminals of the group together?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `area-for-each-terminal` · Eqs. 760 and 761, p. 465

- `each-terminal` **(chosen)**: For each terminal. Then the areas are added.
- `group-totals`: For the two sums.

Status: The marks in the equations support the choice.

### Do the larger ducts also leak and lose heat in the hours with the normal flow?

[Flow and ducts of a ventilation system that runs faster to cool the rooms](components/ducts-for-extra-ventilation.yaml), `when-the-larger-ducts-count` · The sentence above Eq. 760, p. 465

- `all-year` **(chosen)**: Yes. There is one area for the whole year.
- `only-while-it-runs`: No. In other hours the area of sheet 6.2 counts. No formula changes here. The caller then uses A_cond only in the hours with the extra flow.

Status: The sentence on p. 465.

### In the alternating configuration, which system heats in cold weather?

[How two heaters with linked controls share the same rooms](components/emitter-shares-of-linked-emitters.yaml), `which-one-is-the-first` · The table on p. 542, which has no numbers, with Figure 91, p. 539

- `first` **(chosen)**: The first. It has 0.77 or 0.64, and the second, which runs in the mid-season, 0.23 or 0.36.
- `second`: The second. To calculate it, exchange the two results.

Status: Settled by Figure 91.

### Do the bathrooms and the rooms out of reach count in the condition?

[Which part of a house a stove heats](components/emitter-shares-with-a-stove.yaml), `rooms-in-the-condition` · The condition on p. 533

- `whole-house` **(chosen)**: Yes, the emitters of the whole house.
- `rooms-of-the-stove`: No, only the emitters in parts A and B.

Status: No official answer known. The text supports the choice.

### What are the shares if the unit cannot give 1.3 times the need of part A?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `unit-that-is-too-small` · p. 531

- `only-its-own-room` **(chosen)**: The unit heats part A alone, and the other emitters provide all heat of part B.
- `no-shares`: The table does not apply, and the text gives no other one.

Status: Settled by p. 531 for the unit. The share of the others follows from it.

### Is the power of the unit that at the design outdoor temperature, or its nominal one?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `power-at-which-temperature` · p. 531

- `at-the-design-temperature` **(chosen)**: What it can give at the design outdoor temperature. That of a heat pump is then lower than on its label.
- `nominal`: The nominal power. To calculate it, pass that.

Status: No official answer known. The text supports the choice.

### Which floor area is meant?

[Which part of a home an air unit without ducts heats](components/emitter-shares-with-an-air-unit.yaml), `kind-of-area` · p. 531, against the 100 m² on the same page and pp. 533 and 534

- `useful-area` **(chosen)**: The useful area (surface utile), for all parts.
- `living-area`: The living area (surface habitable), as for a home with a wood stove. No formula changes.

Status: The text itself settles the shares, not the limit.

### Does the energy of the generation contain that of its heat pumps on the water loop?

[Energy of a boiler room, shared among the groups that it serves](components/energy-of-a-generation-by-group.yaml), `loop-in-the-total` · The text above Eq. 1484, p. 948, with p. 637 and Eq. 1056, p. 688

- `included` **(chosen)**: Yes. Eqs. 1484 and 1485 take it out before they share the rest.
- `added-later`: No. Leave these machines out of Q_cef. The equations then take away energy that was never in it, and the groups together bear too little.

In 2012: The same words and equations (p. 895).

Status: The text itself settles it.

### Is the electricity of one ventilation system counted, or that of all systems of the group?

[Energy that a group, a zone or a building uses in one hour](components/energy-use-of-a-zone-or-building.yaml), `several-ventilation-systems` · Eq. 2504, p. 1390, whose first term has the index s and no sum

- `all` **(chosen)**: That of all systems.
- `one`: That of one system. Give only that one to calculate it.

In 2012: Eq. 311, p. 224, prints the same term without a sum, below the same sentence.

Status: Settled by the sentence on p. 1390.

### Does the variation in space raise or lower the cooling setpoint?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `sign-of-the-variation-in-space` · Table 84, p. 515, with Eq. 800, p. 521, and the note on p. 517

- `raises` **(chosen)**: It raises it. A high ceiling makes cooling a little easier.
- `lowers`: It lowers it, as the variation in time does. The values of Table 84 and justified values are then sizes.
- `table-raises-own-value-lowers`: Table 84 raises it, but a justified value that is given as a positive number lowers it. To calculate it, pass the opposite as delta_vs_own.

In 2012: Table 80, p. 514, has the same values, and p. 515 has a like note, also about time only.

Status: Follows the equation. No official answer known. FAQ RE2020 013 of the ministry (last changed on 19 June 2024) is evidence for the choice, not an answer. No effect if all ceilings are below 4 m and no value is justified.

### What if the shares add up to less than 1, because some rooms have no cooling?

[One equivalent cooling emitter for a group](components/equivalent-cooling-emitter-of-a-group.yaml), `rooms-without-cooling` · Eqs. 797 and 798, p. 520

- `emitters-cool-it-all` **(chosen)**: The emitters that are there provide the cooling of the whole group. The shares are raised until they add up to 1.
- `only-their-part`: The shares stay as they are. The averages then fall short too, as if the missing part had an emitter with only zeros.

In 2012: Eqs. 862 and 863, p. 517, print the same.

Status: Settled by Eq. 797.

### Does the height of the ceiling count for a stove or insert?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `stove-under-a-high-ceiling` · Tables 82 and 83, p. 514

- `False`: No. Only the number of storeys counts.
- `higher-value`: The higher of the two tables counts. Give the class of the stove in class_em, for example C.

In 2012: Tables 78 and 79, p. 513, have the same form.

Status: Follows the text, which does not mention high ceilings. No effect below 4 m.

### May a stove or insert use a justified, certified or tested value instead of its tables?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `own-value-for-a-stove` · Tables 83 and 88, pp. 514 and 518, against pp. 513 and 517

- `tables-only` **(chosen)**: No. Tables 83 and 88 always hold.
- `own-value-first`: Yes. The tables hold only where no such value is given.

In 2012: Page 513 says that the values for the variation in space are proposed, where 2020 says fixed. Page 516 has the same sentence about time.

Status: No official answer known. The change of one word since 2012 supports the choice.

### Is the back loss a share of the heat that the emitter receives or of the heat that the room receives?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `share-of-which-heat` · §8.1.3.1.5, p. 517, with Table 81, p. 507, and Eq. 810, p. 524

- `of-the-heat-received` **(chosen)**: Of the heat that the emitter receives.
- `of-the-heat-given-to-the-room`: Of the heat that reaches the room. The value is converted here, so that Eq. 810 stays as it is.

In 2012: Page 515 has the same words and no formula for the loss.

Status: Settled by Eq. 810.

### Is the back loss a fraction or a percentage?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `percentage` · §8.1.3.1.5, p. 517, with Eq. 795, Table 81, p. 507, and Eq. 810, p. 524

- `fraction` **(chosen)**: A fraction, 0.08 for a loss of 8 %.
- `percentage`: The number 8 for a loss of 8 %. The domain refuses it, because Eq. 810 would then give a negative demand.

In 2012: Page 515 does not speak of a percentage.

Status: Settled by Eqs. 795 and 810.

### What if the shares add up to less than 1, because some rooms have no emitter?

[One equivalent heating emitter for a group](components/equivalent-emitter-of-a-group.yaml), `rooms-without-heating` · Eqs. 797 and 798, p. 520, and Rat_em_eq_ch in Table 81, p. 511

- `emitters-heat-it-all` **(chosen)**: The emitters that are there provide the whole heating of the group. The shares are raised until they add up to 1.
- `only-their-part`: The shares stay as they are. The averages then fall short too, as if the missing part had an emitter with only zeros.

In 2012: Eqs. 862 and 863, p. 517, print the same.

Status: Settled by Eq. 797.

### Which number of people counts for a zone?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `number-of-people` · Eq. 2315, p. 1315, against Table 318, p. 1310

- `peak` **(chosen)**: The most people that the timetables put in the zone at one moment.
- `nominal`: The nominal density times the area, whatever the timetables. To calculate it, give that number as NB.

Status: Settled by the equation.

### Does a moving walkway take Pnoload in every hour?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `moving-walkway` · Eq. 2325, p. 1317

- `same-model` **(chosen)**: Only in the open hours. In the closed ones it is at rest like an escalator, and if it slows down it takes Pslowspeed.
- `every-hour`: Yes, day and night. To calculate it, give Pnoload as Pstandby.

Status: No official answer known.

### Which table holds the trips per person?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `which-table-of-trips` · Page 1313, which names Table 311

- `table-310` **(chosen)**: Table 310, in the sheet on lifts.
- `table-311`: Table 311.

Status: Settled by the two tables.

### What is NBVz in the share of a zone?

[Electricity of the escalators of a building in one hour, and the share of each zone](components/escalators.yaml), `share-of-a-zone` · Eq. 2324, p. 1317

- `trips-of-the-zone` **(chosen)**: BVz · NBz, the trips of its people in a year.
- `trips-of-the-hour`: The trips in this hour, BVz · NBz · Uz(h).

Status: Settled by that sentence.

### Does the function still run in the hour that begins at the end time?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `last-hour-of-the-period` · Eqs. 768 and 769, p. 467, and Table 75, p. 463

- `True`: Yes. A period from 22 to 6 has nine hours and ends at 7 h.
- `False`: No. It ends at 6 h, after eight hours. A period with equal start and end is then empty.

Status: The equations and the table settle it. Someone who enters the time on a clock at which the system stops must subtract an hour.

### May the period start and end with the same hour?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `start-equal-to-end` · The sentence above Eq. 767, p. 466, against Eqs. 767 and 768, p. 467

- `one-hour` **(chosen)**: Yes. The function may then run in that one hour.
- `refuse`: No. Such settings are an error. This is a matter of the domain, and no formula changes.

Status: The equations support the choice.

### Does an extra flow that is lower than the normal one replace it?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `extra-flow-below-the-normal-flow` · Eq. 775, p. 468, against p. 461

- `replace` **(chosen)**: Yes. The project gives the flow, and it counts as given.
- `larger-of-the-two`: No. The larger flow counts. The powers of the fans do not change with this option.

Status: The equation supports the choice.

### Do the supply ducts still exchange heat with their surroundings while the function runs?

[When ventilation runs faster to cool the rooms, and what it then does](components/extra-ventilation.yaml), `ducts-after-the-fan` · Eq. 778, p. 469, against Eqs. 560 and 562, p. 385

- `True`: Yes. Equation 562 follows as in any hour. No formula changes here.
- `False`: No. The air reaches the rooms with the temperature behind the fan. No formula changes here. The caller then leaves Eq. 562 out.

Status: The definitions support the choice.

### Is Dugd in Eq. 640 one number for the system or one for each outlet?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `hours-at-the-high-flow` · Eq. 640, p. 407, which prints Dugd with the index s of the system and takes the largest over the outlets

- `each-outlet` **(chosen)**: One for each outlet. The fan follows the outlet with the most hours.
- `one-per-system`: The system has one number already, and the maximum changes nothing. Not calculated here, because no page says how the outlets would give it.

In 2012: Eq. 759, p. 435, and Table 65, p. 434, are the same.

Status: Read in the equation.

### Is Ratfuitevc the share of the leaks or the share of the ducts inside the heated volume?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `share-of-leaks-or-of-ducts` · Table 64, p. 402, and p. 339, which speak of leaks, against Table 60, p. 340, which speaks of ducts

- `both` **(chosen)**: Both. One number serves for the leaks (Eq. 428, p. 341) and for the area (Eq. 651).

In 2012: Table 65, p. 433, speaks of leaks, and Eq. 770, p. 436, uses the number for the area.

Status: Settled by the equations.

### Is pel the share of the electricity that becomes heat in the air, or the efficiency of the fan?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `heat-or-efficiency` · Table 64, p. 403, which calls it a rate of recovery, against Table 61, p. 352, and Table 63, p. 397, which call the same 0.8 an efficiency

- `heat` **(chosen)**: The share that warms the air. The other 20 % does not reach it.
- `efficiency`: The efficiency of the fan. The printed equations still multiply by it, so no formula changes.

In 2012: Table 65, p. 433, calls it an efficiency, and Eq. 772, p. 436, uses it in the same way.

Status: Settled by the equation. No effect on the results.

### Which unit does the 0.02 in Eq. 650 have?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `unit-of-the-added-resistance` · Eq. 650, p. 408

- `m2-kelvin-per-watt` **(chosen)**: m²·K/W, like the resistance to which it is added.

In 2012: Eq. 769, p. 436, has the same number without a unit.

Status: Settled by the units.

### Which power is Pvent_rep in Eq. 653?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `power-that-warms-the-air` · Eq. 653, p. 408. Table 64 does not list the symbol

- `whole-fan` **(chosen)**: That of the fan of the system, Pvent of Eq. 641.

In 2012: Eq. 772, p. 436, has the same symbol.

Status: Read in the sheet. No other power fits.

### Is the consumption Cvent a power in W or an energy in Wh?

[Fan of an extract ventilation system in dwellings, and the air it throws out](components/extract-fan.yaml), `power-or-energy` · The sentence above Eq. 645, p. 408, which has Wh, against Table 64, p. 404, which has W

- `power` **(chosen)**: The mean power over the hour, in W.
- `energy`: The energy of the hour, in Wh. The number is the same. No formula changes.

In 2012: Page 436 has the same sentence, and Table 65, p. 434, has W.

Status: No effect with steps of one hour.

### Is Dugd in Eq. 640 one number for the system or one for each inlet?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `hours-at-the-high-flow` · Eq. 640, p. 407, which prints Dugd with the index s of the system and takes the largest over the "bouches"

- `each-terminal` **(chosen)**: One for each inlet. The fan follows the inlet with the most hours.
- `one-per-system`: The system has one number already, and the maximum changes nothing. Not calculated here, because no page says how the inlets would give it.

In 2012: Eq. 759, p. 435, and Table 65, p. 434, are the same.

Status: Read in the equation.

### Is pel the share of the electricity that becomes heat in the air, or the efficiency of the fan?

[Fan that blows fresh air into dwellings, and the air it brings](components/supply-fan.yaml), `heat-or-efficiency` · Table 64, p. 403, which calls it a rate of recovery, against Table 61, p. 352, and Table 63, p. 397, which call the same 0.8 an efficiency

- `heat` **(chosen)**: The share that warms the air. The other 20 % does not reach it.
- `efficiency`: The efficiency of the fan. The printed equation still multiplies by it, so no formula changes.

In 2012: Table 65, p. 433, calls it an efficiency, and Eq. 777, p. 437, uses it in the same way.

Status: Settled by the equation. No effect on the results.

### Which density of the air is that of the previous hour?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `density-of-the-previous-hour` · Eq. 814, p. 526, with Eq. 132, p. 142

- `end-of-the-previous-hour` **(chosen)**: The one that follows from the temperature and humidity at the end of the previous hour. It is the rho_int that zone-air-balance calculates in this hour.
- `result-of-the-previous-hour`: The rho_int that zone-air-balance calculated one hour ago, from the state at the end of the hour before that. To calculate it, pass that value.

Status: No official answer known. It changes only Q_m_recirc, and that very little.

### Is the power that of one fan coil or of all fan coils of the emitter?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `one-unit-or-all` · Table 81, p. 507, which speaks of the fan coil, with Eq. 815, p. 526

- `all-units` **(chosen)**: All of them together. The same holds for the flows. The caller adds them up.
- `one-unit`: One. The number of units would have to be multiplied in. Not calculated here.

In 2012: Table 77, p. 506, has the same words, and Eq. 878, p. 524, the same sum.

Status: Settled by Eqs. 812 and 815.

### Is Wvent_loc a power or the electricity of an hour?

[Fans inside the heating and cooling emitters of a group, in one hour](components/fans-of-the-emitters.yaml), `power-or-energy` · Eq. 812, pp. 525 and 526, against Table 81, p. 512

- `energy-of-an-hour` **(chosen)**: The electricity of one hour in Wh.
- `power`: A power in W. The number is the same.

In 2012: Eq. 876, pp. 523 and 524, prints the same.

Status: Settled by Table 81. The number does not change.

### Is the reduction of 10 % for a tested value a part of the efficiency, or 10 points?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `reduction-in-points` · The second way, pp. 719–720

- `part-of-the-value` **(chosen)**: A part. A tested 90 % becomes 81 %.
- `points`: Points. A tested 90 % becomes 80 %.

In 2012: Page 690 has the same words.

Status: The text itself settles it.

### Is the efficiency tested as it is entered, or after the reduction for a tested or declared value?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `test-before-the-reduction` · Eq. 1120 and the sentences above it, p. 716, with pp. 719–720

- `as-entered` **(chosen)**: As entered. A declared 112 % is refused.
- `after-the-reduction`: After the reduction. A declared 112 % is then used as 86 %.

In 2012: Page 682 has the same words.

Status: The text itself settles it.

### Do the losses that warm the rooms include the heat of the water vapour in the flue gas?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `heat-of-the-flue-gas` · Eqs. 1134 and 1164, pp. 720 and 725

- `with-the-vapour` **(chosen)**: Yes. 30 % of the losses on the higher heating value count.
- `without-the-vapour`: No. 30 % of the losses on the lower heating value count.

In 2012: Eqs. 1145 and 1177, pp. 691 and 697, are the same.

Status: The text itself settles it.

### What is the default efficiency of a radiator of exactly 5 kW?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `exactly-5-kW` · Table 126, p. 717, against the lists on pp. 710 and 715

- `as-above` **(chosen)**: 82 or 84 %, as above 5 kW.
- `as-below`: 80 %, as below 5 kW.

In 2012: Table 121, p. 701, is the same.

Status: The text itself settles it.

### Which coefficients are in the two columns of Table 128?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `columns-without-a-heading` · Table 128, p. 717, with Eq. 1124, p. 716

- `in-order` **(chosen)**: G in W, and then H in W/kW. A radiant tube of 20 kW has 1080 W, and a radiator 40 W for each fan.
- `other-order`: The other way round. The tube has 54 W, and a radiator of 5 kW has 200 W for each fan. Not calculated here.

In 2012: Table 124, p. 702, has the same numbers, under the headings G (W) and H (W/kW).

Status: No official answer known for 2020. The previous official text prints the headings.

### How does the gas of a pilot light count, and in which part of the hour?

[Gas radiator, gas stove, radiant tube or radiant panel](components/gas-radiator.yaml), `pilot-light` · The last sentence of §8.20.3.4, p. 717, with Eqs. 1137 and 1156, pp. 721 and 724

- `as-electricity` **(chosen)**: As electricity at rest, divided by 2.58. It falls with the load, to nothing at full load. 129 W counts as 25 Wh in an hour at half load.
- `as-electricity-in-every-hour`: As electricity, divided by 2.58, at every load. The same pilot light counts as 50 Wh.
- `standby-divided-too`: As electricity at rest, but the standby electricity is divided by 2.58 with it. 10 W and a pilot light of 129 W then make 54 W instead of 60.
- `as-gas`: As gas, in every hour of the season, and not as electricity.

In 2012: Section 10.18.3, pp. 700–702, has no such sentence.

Status: No official answer known. The sentence is clear on electricity, and the equations on when it counts.

### Does a heater that can be shut off lose heat at rest in an hour in which it works?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `rest-of-a-working-hour` · Eqs. 1144 to 1146, pp. 722–723, with p. 724

- `as-printed` **(chosen)**: Yes. The remainder of the hour counts at the full loss at rest, whatever the connection.
- `only-if-connected`: No. Only a heater that stays connected does.

In 2012: Eqs. 1157 and 1159, pp. 693–694, are the same in this respect.

Status: The text itself settles it.

### Is the default loss that for a difference of 30 K, or that of the hour?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `name-of-the-default-loss` · Eq. 1123, p. 716, which prints Qp0, against Table 123, p. 712, and Eq. 1127, p. 718

- `at-30-K` **(chosen)**: That for 30 K, Qpo30. Eq. 1127 then brings it to the temperature of the hour.
- `of-the-hour`: That of the hour, Qp0, at any temperature.

In 2012: Eq. 1188, p. 700, prints Qp0 too.

Status: The text itself settles it.

### Which coefficients are in the two columns of Tables 127 and 128?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `columns-without-a-heading` · p. 717, with Eqs. 1123 and 1124, p. 716

- `in-order` **(chosen)**: E and F in Table 127, G and H in Table 128.
- `other-order`: The other way round. Not calculated here.

In 2012: Tables 122 and 124, pp. 701–702, have the headings E and F, G and H. Table 122 has no row for heaters without a tank.

Status: The text itself settles it.

### How does the gas of a pilot light count, and in which part of the hour?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `pilot-light` · The last sentence of §8.20.3.4, p. 717, with Eqs. 1146 and 1163, pp. 723 and 725

- `as-electricity` **(chosen)**: As electricity, divided by 2.58, and only while the burner is off.
- `as-electricity-in-every-hour`: As electricity, divided by 2.58, in the whole hour, also while the burner works.
- `standby-divided-too`: As electricity at rest, but the standby electricity is divided by 2.58 with it. 10 W and a pilot light of 129 W then make 54 W instead of 60.
- `as-gas`: As gas, in every hour, and not as electricity.

In 2012: Section 10.18.3, pp. 700–702, has no such sentence.

Status: No official answer known. The sentence is clear on electricity, and the equations on when it counts.

### Which part of the losses at rest reaches the rooms in an hour in which the heater also works?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `walls-in-a-working-hour` · Eq. 1164 and Tables 131 and 132, p. 725

- `as-printed` **(chosen)**: 30 %, as for the losses of the flame.
- `each-its-own`: That of Table 131, 50 to 100 %, and 30 % for the flame.

In 2012: Eq. 1177 and Tables 117 and 118, p. 697, are the same.

Status: The text itself settles it.

### Do the losses that warm the house include the heat of the water vapour in the flue gas?

[Gas water heater, with or without a tank](components/gas-water-heater.yaml), `heat-of-the-flue-gas` · Eqs. 1144 and 1164, pp. 722 and 725

- `with-the-vapour` **(chosen)**: Yes. 30 % of the losses of the flame on the higher heating value count. At 84 %, 1000 Wh of heat gives the house 96.4 Wh.
- `without-the-vapour`: No. 30 % of those on the lower heating value count. The same heat gives 57.1 Wh.

In 2012: Eq. 1177, p. 697, uses QPX too, and Eq. 1157, p. 693, has the higher heating value in it.

Status: The text itself settles it.

### Eq. 1054 adds the electricity at the source to the auxiliaries of the machine, and Eq. 1055 adds it to its consumption. Does it count twice?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `electricity-at-the-source-once` · Eqs. 1054 and 1055, p. 687, with Table 110, p. 659, and Eq. 2497, p. 1389

- `once` **(chosen)**: No. The auxiliaries are a result of their own, which this component does not give. Only the consumption goes on.
- `twice`: Yes, if somebody adds the auxiliaries to the consumption afterwards.

In 2012: Eqs. 1096 and 1097, p. 670, print the same two steps.

Status: The text itself settles it.

### Does a warning go out when the heaters can meet the demand again?

[Energy and warnings of all heaters together](components/generation-totals.yaml), `warning-that-stays` · Eqs. 1060 and 1061, p. 688, with Table 110, p. 659

- `stays` **(chosen)**: No. Once given, it stays until the end of the calculation.
- `goes-out`: Yes. It says how things are in this hour.

In 2012: The same words (p. 637) and formulas (p. 671).

Status: The text itself settles it.

### Is it the opening that people wanted in the evening that is kept, or the one that was real?

[Blinds and openings of a veranda or other glazed space](components/glazed-buffer-space-control.yaml), `which-opening-is-kept` · Eq. 105 against the sentence above it, p. 117, and Table 15

- `wanted` **(chosen)**: The one that they wanted, as printed. Walls that were shut in the evening because of the weather then open when people go to bed.
- `real`: The real one. Walls that were shut because of the weather stay shut.

In 2012: The same sentence and the same equation (144), on p. 130.

Status: No official answer known.

### Does the energy of plug loads count?

[Greenhouse gas of the energy that a building uses](components/greenhouse-gas-of-energy.yaml), `plug-loads` · Eq. 72, page numbered 71, which adds all uses, against section 1.1, page numbered 6

- `not-counted` **(chosen)**: No.
- `counted`: Yes, like any other use.

Status: Settled by section 1.1.

### What do the formulas mean that give the efficiency from itself?

[Heat that the drains of showers give back to the cold water](components/grey-water-recovery.yaml), `efficiency-corrected-once` · p. 1266, the three lines at the bottom

- `once` **(chosen)**: The name on the right is the value from the certificate, the test or the maker. The one on the left is the value that is used. The factors apply once.
- `as-printed`: Both are the same number. That holds only if it is 0 or the factors are 1. It is not calculated here.

Status: The text itself.

### Is L the length of each pipe, or of all pipes together?

[Outdoor air that passes through a buried duct](components/ground-duct.yaml), `length-of-one-pipe` · Table 69, p. 434, and Eq. 723, p. 437

- `each` **(chosen)**: Of each pipe.
- `together`: Of all pipes together.

In 2012: Eq. 837, p. 465, is the same.

Status: Settled by Eq. 723.

### Does the end of Eq. 721 add 24 times 25, or 24.25?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `twenty-five-days` · Eq. 721, p. 437, which prints "24 · 25". Equation 720 just above prints its decimals with a point

- `product` **(chosen)**: 24 times 25, which is 600 hours or 25 days.
- `decimal`: 24.25 hours.

In 2012: Eq. 835, p. 464, prints the same dot.

Status: No official answer known.

### Does gm multiply the temperature in °C, or only its swing?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `factor-on-degrees-celsius` · Eq. 721, p. 437, and Table 70

- `whole-temperature` **(chosen)**: The whole temperature in °C, the mean of the year and the swing, as the brackets have it.
- `swing-only`: The swing only. The mean of the year then stays that of the outdoor air.

In 2012: Eq. 835, p. 464, has the same brackets.

Status: Settled by Eq. 721.

### Can a project give its own gm?

[Temperature of the ground around a buried duct](components/ground-temperature.yaml), `default-values-of-gm` · The sentence above Table 70, p. 437, which calls the values "par défaut", against Table 69

- `table` **(chosen)**: No. The kind of ground gives it.
- `own-value`: Yes, another value may replace that of the table. This component has no input for it.

In 2012: Page 465 has the same sentence, and the title of its table calls the values proposals.

Status: No official answer known.

### Whose lowest and highest temperature do the formulas for water sources use?

[Temperature of the ground, the ground water or the water loop in a month](components/ground-temperature-of-the-month.yaml), `names-of-the-two-temperatures` · Eqs. 1409, p. 920, and 1438, p. 925, against Table 243, p. 916

- `of-the-source-in-hand` **(chosen)**: Those of the source for which the formula is used, the ground or ground water in Eq. 1409 and the loop in Eq. 1438.
- `of-the-soil`: θmin_sol and θmax_sol, as both equations print. Table 243 does not have these names.

In 2012: Eq. 1255 (p. 872) prints the index source, and Eq. 1284 (p. 877) the index boucle.

Status: The text around the equations settles it.

### Does the temperature change from day to day, or from month to month?

[Temperature of the ground, the ground water or the water loop in a month](components/ground-temperature-of-the-month.yaml), `one-value-for-a-month` · θb(j) in Eq. 1408, p. 920, with the sentences above it

- `by-month` **(chosen)**: From month to month. All days of a month have the same value.
- `by-day`: From day to day, along a smooth curve through the year. Not calculated here.

In 2012: The same sentence and formula (p. 872).

Status: The text settles it.

### Which area does Eq. 317 multiply?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `area-of-the-heavy-surface` · Eq. 317, p. 313, against Eqs. 313 and 320, pp. 312–313, and Table 52, p. 308

- `useful-area` **(chosen)**: The useful area of the group, A_gr, as in Eqs. 313 and 320.
- `reference-area`: The reference area SREFgr that Table 52 lists. The component has no such input, so this option is not calculated here.

In 2012: Eq. 474, p. 358, prints Agr in this formula, and Table 54, p. 353, calls it the useful area of the group.

Status: No official answer known for 2020. The previous official text prints this area.

### Are Qma and meq in Eqs. 335 and 336 the same as qma and qm,eq in Eq. 334?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `mass-or-mass-flow` · Eqs. 334 to 336, p. 315, and Table 52, pp. 307 and 310

- `the-same-flows` **(chosen)**: Yes, all in kg/s. The component writes q_ma and q_m_eq everywhere.

In 2012: Eqs. 467 to 469, p. 358, and 483, p. 359, use only Qma and meq, both in kg/s (Table 54, pp. 352 and 354).

Status: No official answer known for 2020. The previous official text has one name for each.

### Which temperature is θei in Eqs. 342 and 344?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `outdoor-temperature-symbol` · Eqs. 342 and 344, pp. 315–316, and Figure 65, p. 306

- `outdoor-air` **(chosen)**: The temperature of the outdoor air.
- `entering-air`: The equivalent temperature of the entering air, because Figure 65 writes θei where the air enters.

In 2012: Eqs. 478 and 480, p. 359, print the same θei, and the table of that sheet does not define it either. Two other sheets do, and differ: « Température de l'air extérieur » (Table 35, p. 237) and « Température équivalente de l'air extérieur » (Table 44, p. 312). The second speaks for the other option. Figure 61, p. 351, writes θeieq where the air enters, not θei.

Status: No official answer known for 2020. The previous official text defines θei as the outdoor temperature in one table and as an equivalent one in another.

### Can any heat pump take its heat from any unheated space?

[Temperature of the air that a heat pump draws on](components/heat-pump-air-source.yaml), `which-machines-use-an-unheated-space` · Eq. 1406, p. 919, against pp. 124 and 748

- `hot-water-and-no-glass` **(chosen)**: No. Only a machine that makes hot water, and only a space that is not glazed.
- `any`: Yes, as Eq. 1406 has no condition. For a glazed space pass theta_et of glazed-buffer-space.

Status: Pages 124 and 748 settle it for electric heat pumps.

### What holds for air or water that is colder than the first temperature of the table?

[What an electric heat pump gives and uses at full load in one hour](components/heat-pump-at-full-load.yaml), `below-the-table` · Eqs. 1283 and 1284, pp. 811 and 812

- `nearest-value` **(chosen)**: The value at the edge of the table stays. It is the same rule as above the table.
- `extend-the-line`: The line through the first two temperatures goes on. This follows if the last part of the algorithm belongs to the second test only and so also runs for cold air.

In 2012: The same tests, with the remark that the calculation then uses the lowest values (pp. 726 and 727).

Status: No official answer known. The 2012 text says it in words.

### When does a machine of the second kind stop, the one with a limit on both temperatures?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `two-kinds-of-limit` · Lim_θ on p. 751 and Eqs. 1296 and 1297, pp. 814 and 815

- `both-passed` **(chosen)**: Only if both limits are passed in the same hour.
- `either-passed`: If one of them is passed. Each temperature has its limit, and each stops the machine.
- `side-of-the-heat-alone`: If both are passed, or if only the one on the side of the heat is, or for cooling that of what is cooled. Read from left to right, the second line of the equation holds for every machine with limits as soon as θaval is past its limit.

In 2012: The same line (p. 729), and the same words for cooling (p. 769).

Status: The text itself settles it. No official answer known.

### What does a machine with limits give when the temperatures are within them?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `limits-that-are-not-reached` · Eq. 1296, p. 814, and Eq. 1297, p. 815

- `as-without-limits` **(chosen)**: The same as a machine without limits.
- `nothing-defined`: The equation has no line for it. This cannot be calculated.

In 2012: The same gap (p. 729).

Status: The text itself settles it. No official answer known.

### Does a machine for three services lose 15 minutes in every hour that it cools, or only in an hour with hot water?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `time-to-change-over` · Eq. 1294 and the words above it, p. 814

- `only-after-hot-water` **(chosen)**: Only in an hour in which it made hot water first. R_puis_dispo is then below 1.
- `in-every-hour`: In every hour, as the equation has no condition. This would need one more input, which tells such a machine from one that never makes hot water. It is not calculated here.

Status: The text itself settles it. No official answer known.

### In which run does a machine that heats and cools use its power at rest, on days when both are in season?

[Heat or cold and electricity of an electric heat pump in one hour](components/heat-pump-in-an-hour.yaml), `rest-of-a-reversible-machine` · Page 819, with the condition above the call for cooling, pp. 676 and 679

- `heating-unless-it-cools` **(chosen)**: In that for heating, but in an hour with a demand for cooling in that for cooling. For cooling, pass 1 for en_service only if cooling is in season and either something is asked or heating is not in season.
- `both`: In both runs, in every hour in which both are in season. Pass 1 to both.

In 2012: Page 789 says that a machine is always on in its season and absorbs 0 outside it.

Status: Page 819 settles it. No official answer known.

### Does the check use the values as entered or after their correction?

[What a heat pump uses at rest, and how it works below full load](components/heat-pump-part-load-data.yaml), `values-in-the-check` · Section 8.23.3.6.4, p. 810

- `corrected` **(chosen)**: After their correction, as the calculation uses them.
- `as-entered`: As entered. Defaults stay as they are.

In 2012: A similar check, in a method that has no correction for these values (p. 787).

Status: No official answer known.

### Which column is completed first for a water heater on extracted air, ground water or brine?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `pivot-column-of-extract-air` · The reference to Eq. 1256, pp. 785, 789 and 793, against the pivots (5,4), p. 784, and (5,2), pp. 788 and 792

- `the-column-of-the-pivot` **(chosen)**: The one with the pivot, the fourth for extracted air and the second for ground water and brine. Eq. 1256 gives the procedure, not the number of the column.
- `the-third-column`: The third, as Eq. 1256 is written for outdoor air. Without entered values the third column would then start from an empty cell, and so would every row but that of the pivot. This gives no usable table. It is not calculated here.

In 2012: The equation is written out, with the fourth column for extracted air (p. 754) and the second for ground water (p. 762).

Status: The text itself settles it. No official answer known.

### Does the largest useful COP also limit the cells beside the pivot?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `cap-on-other-cells` · Val_util_max on p. 755, against p. 756 and Eq. 1238, p. 763

- `only-a-declared-pivot` **(chosen)**: No. It limits a declared COP at the pivot, and gives the default there. Cells that are calculated from the pivot, and measured cells, can be higher.
- `every-cell`: Yes. No cell of the table counts for more. COP_pivot is then the value before this limit.

Status: The equation settles it. No official answer known.

### Is a declared COP capped before or after it is reduced by 20 %?

[Performance of an electric heat pump at full load, for all pairs of temperatures](components/heat-pump-performance-table.yaml), `cap-and-reduction` · Page 756 against Eq. 1238, p. 763

- `after` **(chosen)**: After. The COP used can reach the largest useful value itself.
- `before`: Before. A declared COP then never counts for more than the default.

In 2012: The same formula (p. 724).

Status: The equation settles it. No official answer known.

### When does a machine of the second kind stop, the one with a limit on both temperatures?

[Hot water in one hour from a heat pump that also heats the rooms](components/heat-pump-hot-water-before-heating.yaml), `two-kinds-of-limit` · Lim_θ on p. 751 and Eq. 1296, p. 814

- `both-passed` **(chosen)**: Only if both limits are passed in the same hour.
- `either-passed`: If one of them is passed. Each temperature has its limit, and each stops the machine.
- `side-of-the-heat-alone`: If both are passed, or if only the one on the side of the heat is, as the second line of the equation can be read on its own.

Status: The text itself settles it. No official answer known.

### The text speaks of three ways to control the pumps, and gives two numbers. What is the third?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `three-ways-of-control` · p. 912, and idgest_captage in Table 243, p. 915, with a greatest value of 3

- `variable-speed-is-the-third` **(chosen)**: Always, on demand at full speed, and on demand in proportion to the load. The second and third are both number 2, and the second choice tells them apart.
- `a-third-number`: There is a number 3 with formulas of its own, which are missing.

In 2012: The same three ways (p. 864) and the same equations (p. 878).

Status: The equations settle it.

### Is it the whole power of a pump that counts, or only a part?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `part-of-the-pump-in-the-tests` · Table 243, p. 915, with pp. 912 and 913

- `only-what-the-tests-leave-out` **(chosen)**: Only what the tested performance of the machine does not contain. That is the part for the pipes, if the tests contain the part for the exchanger of the machine.
- `always-the-whole-pump`: The whole power of every pump.

Status: The pages settle it.

### Is the electricity of this hour divided by the heat of the hour before, or by what the machines do in this hour?

[Pumps that bring water from the ground to a heat pump](components/heat-pump-source-pumps.yaml), `how-machines-share-the-pumps` · Eq. 1452, p. 928, with p. 687

- `heat-of-the-hour-before` **(chosen)**: By that heat, and by nominal power only if no machine exchanged any.
- `load-of-this-hour`: By what each gives in this hour, its nominal power times its load, or by nominal power if none has a load.

In 2012: Eq. 1298 (p. 880) is the same.

Status: The equation settles it.

### Does the tool already contain the corrections for a justified value, or does the calculation of the year make them?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `who-corrects-a-justified-value` · The note on p. 1288, with the name UAS,util

- `the-year` **(chosen)**: The calculation of the year. Enter the numbers as the tool gives them. The year then takes 0.9 times the COP and 1.1 times the loss of the tank.
- `the-tool`: The tool, as the name UAS,util suggests, which is the name of the corrected value on p. 1091. Enter the loss of the tank as certified.

Status: The text itself settles it.

### Equation 2252 sets Statut_donnees to “certified”, but Table 304 only allows the numbers 1 and 2. What is meant?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `words-of-the-status` · Eqs. 2252 and 2254, pp. 1287–1288, with Table 304, p. 1271, and Table 143, p. 750

- `measured-with-a-status-for-the-cell` **(chosen)**: Statut_donnees is 1, measured, in both cases. The word certified or justified goes to the pivot in the table COR.
- `number-of-the-same-order`: Certified is 1 and justified is 2. Then 2 would mean that no measured value exists, and a justified test would count for nothing. Not calculated here.

Status: The text itself settles it. FAQ RE2020 036 of the ministry (last changed on 9 September 2025) is evidence for it, not an answer.

### Is the power absorbed corrected too, if the test is only justified?

[Data of a heat pump water heater, from its test to the calculation](components/heat-pump-water-heater-data.yaml), `power-of-a-justified-test` · Eq. 2254, pp. 1287–1288, and the note on p. 1288

- `not-corrected` **(chosen)**: No. Only the COP and the loss of the tank are.
- `corrected`: Yes, like the COP. Not calculated here, because no page gives a factor.

Status: The text itself settles it.

### Which difference is ΔθCond_CH, which Table 243 does not list?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `name-of-the-difference` · Below Eqs. 1427, p. 923, and 1439, p. 925, against Table 243, p. 915

- `evaporator-in-heating` **(chosen)**: The same as ΔθEvap_CH, the difference over the evaporator when the machine heats.
- `condenser-in-heating`: The difference on the side of the rooms, over the condenser. Not calculated here.

In 2012: Pages 875 and 877 print ΔθCond_CH too.

Status: The page settles it.

### Is the difference always 5 K, or may the project give another one?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `difference-of-5-K` · p. 923, below Eq. 1427

- `may-be-given` **(chosen)**: It may be given. 5 K is the value without better knowledge.
- `always`: Always 5 K. Pass 5 for both.

In 2012: Page 875 says that both are fixed at 5 K by convention.

Status: The word on p. 923 settles it.

### Is L the length of one probe or of all?

[Temperature of the water that a heat pump draws on](components/heat-pump-water-source.yaml), `length-of-several-probes` · Eq. 1410, p. 920, with Table 243, p. 916

- `all-probes` **(chosen)**: Of all probes on the source together.
- `one-probe`: Of one probe.

In 2012: Eq. 1256 (p. 872) is the same.

Status: The equation settles it.

### Is the extra heating before people come back part of Bbio?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `restart-after-an-absence` · Eq. 800, p. 521, which takes the higher of the setpoint and a restart temperature, against p. 168

- `left-out` **(chosen)**: No. In Th-B pass 0 °C and 100 °C, which never win in Eq. 800.
- `as-printed`: Yes. To calculate it, run restart-of-heating in Th-B too and pass its temperatures.

In 2012: Eq. 864, p. 518, prints the same MAX and MIN, without the correction for presence.

Status: Settled by p. 168.

### Is the temperature to reach the setpoint with or without the corrections?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `setpoint-to-reach` · Eq. 802, p. 521, and Eq. 809, p. 524, which print θich and θifr and define them nowhere

- `corrected` **(chosen)**: With them, so θi_eq,ch or θi_eq,fr. Eq. 809 then compares with the same setpoints as Eq. 802.
- `initial`: Without them, so θiich or θiifr, also in the test of Eq. 809. A group between the two setpoints then gets no power, although an emitter is called for.

In 2012: Eq. 866, p. 518, and Table 77, p. 511, print the same.

Status: Settled by Table 81. FAQ RE2020 013 of the ministry (last changed on 19 June 2024) is evidence for it, not an answer. No effect in Th-B.

### Is the change of the setpoint through presence detection also taken off the operative temperature?

[Heat or cold that a group needs in one hour](components/heating-and-cooling-need.yaml), `presence-in-the-operative-temperature` · Last line of Eqs. 825 and 826, p. 528, against Eq. 800, p. 521

- `as-printed` **(chosen)**: No. Only the variations in space and time are.
- `taken-off-too`: Yes, like the other corrections of the setpoint.

In 2012: Eqs. 888 and 889, p. 526, have the same last line. There was no presence detection.

Status: Follows the equations.

### Is the temperature of the cold water corrected for the altitude of the site?

[Hot water that the dwellings of a group need in one hour](components/hot-water-needs.yaml), `altitude-of-the-cold-water` · Table 276, p. 1050, with Table 1, p. 29, and §3.1.3, p. 31

- `corrected` **(chosen)**: Yes. Pass Teau, which is the value of the weather file less 0.5, 2.5 or 4.5 K depending on the altitude (pp. 31–32).
- `as-in-the-file`: No. Pass Teau0, the value at sea level.

In 2012: Page 41 prints the same correction, and p. 942 the same description.

Status: The text itself, read as a whole.

### If a group also has a network on other shared pipes, does its demand count in the share of the group here?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `networks-on-other-pipes` · Eq. 1739, p. 1079, against Eq. 1737, p. 1078

- `only-these-pipes` **(chosen)**: No. Only the networks that this shared network supplies count.
- `all-of-the-group`: Yes. This component does not see those networks, so it cannot calculate it.

In 2012: The same two equations (Eqs. 1435 and 1437, pp. 960 and 961).

Status: The text itself settles it.

### Is the length of a loop the way out, or the way out and back?

[Hot water pipes shared by several groups](components/hot-water-pipes-between-groups.yaml), `length-of-a-loop` · Table 280, p. 1075, and the note under Eq. 1745, p. 1080

- `out-and-back` **(chosen)**: Both ways together.
- `one-way`: The way out only. Such a length would have to be doubled first.

In 2012: The same note and equation (p. 962).

Status: The text itself settles it, and FAQ RE2020 048 of the ministry (last changed on 19 June 2024) confirms it.

### Does one calculation cover the network or one group?

[Small substations in the flats that make hot water at once](components/hot-water-substation-of-a-dwelling.yaml), `modules-that-differ` · The first lines of 16.9.2.1, p. 1527, with Nb_mod, p. 1528

- `the-network` **(chosen)**: The network, with all its groups. All modules are alike.
- `each-group`: One group, with its own kind of module. The results are then added up before the shared pipes, but the page has no equation for that.

Status: The equations settle it.

### Does each group of taps have its own saving in Eq. 1676?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `gain-of-each-group` · Eq. 1676, p. 1047, against Table 273, p. 1046

- `its-own` **(chosen)**: Yes. Each share is multiplied by the saving of its own group.
- `one-for-all`: No. The equation prints the saving without the index i that the share has, so one saving holds for all groups. Nothing says which, so this is not calculated here.

In 2012: Eq. 1408, p. 938, prints the index too.

Status: The text itself settles it, and FAQ RE2020 229 of the ministry (last changed on 20 October 2026) confirms it.

### To which share does an ordinary mechanical mixer tap (mitigeur mécanique) belong?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `ordinary-mixer-taps` · Table 271, pp. 1043–1044, against §9.5.3.3 and Table 273, p. 1046

- `with-ordinary-taps` **(chosen)**: To part_melangeur, with a saving of 0. Only thermostatic mixer taps and the economical types C3 and CH3 belong to part_mitigeur.
- `with-mixer-taps`: To part_mitigeur, as its name suggests. A home with ordinary mixer taps would then need 5 % less hot water. Only the inputs change.

In 2012: Table 206, p. 938, is the same. The first share was called autre and the second mit_thermo (p. 934).

Status: The text itself settles it, and FAQ RE2020 229 of the ministry (last changed on 20 October 2026) confirms it.

### Which bath counts if a hot water system serves several kinds?

[Water saved by the taps, showers and baths of a group](components/hot-water-taps.yaml), `several-baths` · The note under Table 275, p. 1047

- `worst-of-the-emitter` **(chosen)**: The least favourable of all that the system serves. One large bath in one flat then counts for every flat on the same system.
- `worst-of-each-dwelling`: The least favourable of each dwelling, and then an average over the dwellings. This component has one appliance per emitter, so it cannot calculate this.

In 2012: The note under Table 208, p. 940, is the same.

Status: For one dwelling, answered by FAQ RE2020 229 of the ministry (last changed on 20 October 2026). For several dwellings on one system no official answer is known, and the words of that FAQ are evidence against the choice.

### Is the humidity of a group that gives air that of this hour or of the previous one?

[Air of the imaginary hall between the groups of a zone](components/imaginary-hall.yaml), `humidity-of-the-giving-group` · Eq. (1), p. 158, with Table 21, p. 137, Eq. 174, pp. 159–160, and §8.3.3.3, p. 548

- `previous-hour` **(chosen)**: That at the end of the previous hour.
- `this-hour`: That at the end of this hour. No formula changes. The caller then gives the new value of each group that gives air.

In 2012: Table 22, p. 173, the list on p. 194, Eq. 286 on p. 195 and p. 532 say the same.

Status: Settled by Table 21, Eq. 174 and p. 548.

### How can Eq. 1067 take the lower of an energy and a power?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `power-over-one-hour` · Eqs. 1067 and 1069, p. 692, with Table 112, p. 690

- `one-hour-at-full-power` **(chosen)**: The power stands for the energy of one hour at full power. A heater of 1000 W gives at most 1000 Wh in a time step.
- `as-printed`: Q_req in Wh is compared with P_max in W. The numbers are the same, but the units do not agree, so this is not calculated here. A time step is one hour, so the energy of one hour at full power is the same number as the power.

In 2012: Eqs. 1109 and 1111, p. 674, leave it out too.

Status: The text itself settles it.

### Is the heat left over the demand less the electricity used, or less the heat given?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `what-is-taken-off` · Eq. 1068, p. 692, against Table 112, p. 691

- `electricity-used` **(chosen)**: Less the electricity used, as printed.
- `heat-given`: Less the heat given, as the description asks.

In 2012: Eq. 1110, p. 674, takes off the electricity too.

Status: The text itself settles it. The result is the same.

### Is eta_gnr of Eq. 1065 the efficiency eta_eff that the sheet returns?

[Electric heater for rooms or for hot water](components/joule-generator.yaml), `names-of-the-efficiency` · Eq. 1065, p. 692, against Table 112, p. 691

- `same` **(chosen)**: Yes. It is 1, also in an hour without demand.
- `another-one`: No. Then no formula gives eta_eff, so this is not calculated here.

In 2012: Table 108, p. 673, and Eq. 1107, p. 674, have the same two names.

Status: The text itself settles it.

### Does the weekday change at midnight in legal time or in UTC?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `day-of-the-scenarios` · pp. 31 and 56

- `legal` **(chosen)**: In legal time. The hour that starts at 23 h UTC on a Sunday is hour 1 of Monday.
- `utc`: In UTC. That hour is then hour 1 of the Sunday that is ending.

In 2012: Pages 41 and 62 say the same.

Status: The text itself for the scenarios. It does not say how the weather file counts its weekday.

### To which time are the one or two hours added?

[Legal time and the calendar of the scenarios](components/legal-time.yaml), `utc-or-solar-time` · p. 31 against Table 1, pp. 28–29, and p. 56

- `utc` **(chosen)**: To UTC.
- `solar-time`: To the time that the sun gives at the site, as the word "solaire" says. It differs from UTC by the longitude and the season.

In 2012: Page 41 has the same words, pp. 39–40 the same table and p. 62 the same comparison.

Status: The text itself, read as a whole.

### Which number of people counts for a zone?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `number-of-people` · Eq. 2280, p. 1305, against Table 309, p. 1296

- `peak` **(chosen)**: The most people that the timetables put in the zone at one moment.
- `nominal`: The nominal density times the area, whatever the timetables. To calculate it, give that number as NB.

Status: Settled by the equation.

### What are the units of the height, of gravity and of the acceleration?

[Electricity of one lift in one hour, and the share of each zone](components/lifts.yaml), `units-of-the-table` · Table 309, pp. 1297 to 1299, against pp. 1300 and 1302

- `list` **(chosen)**: m for the height, m/s² for the two others.
- `table`: m² for the height and m²/s for the two others.

Status: Settled by pp. 1300 and 1302.

### Is the power 2.19 W for each m², or 2.19 times the reference area?

[Electricity for the light of halls and stairs in a block of flats](components/light-of-common-parts.yaml), `power-per-square-metre` · Eq. 791, p. 503, which prints 2,19 W/m².SREF, against Table 80, p. 502

- `for-each-square-metre` **(chosen)**: 2.19 W for each m² of reference area. SREF belongs to the unit.
- `times-the-area`: 2.19 times SREF. Eq. 792 then multiplies by the area once more.

Status: Settled by Table 80 and Annexe II.

### Is 18 °C the temperature of a slow mass before the first hour, or at its end?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `first-hour` · Notes under Eqs. 354 and 358, p. 318

- `before-the-first-hour` **(chosen)**: The first hour uses 18 °C as the previous temperature.
- `at-the-end-of-the-first-hour`: The second hour uses 18 °C as the previous temperature. The first is not calculated here.
- `again-on-1-January`: Each first hour of a year uses 18 °C, also when the simulation started earlier.

Status: No official answer known.

### Are the means fixed during the first 24 hours and 14 days, or only the temperatures from before the start?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `start-of-the-means` · Notes under Eqs. 353 and 357, pp. 317–318

- `the-mean-is-fixed` **(chosen)**: The mean is 18 °C in each of the first 24 hours, and 19 °C in each of the first 336.
- `the-missing-hours-are-fixed`: The hours before the start count as 18 °C or 19 °C, and the mean blends them with the hours already calculated.

Status: No official answer known.

### Do the means contain the temperature at the end of each hour or its average over the hour?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `which-daily-temperature` · Eqs. 353 and 357, pp. 317–318, against Table 52, p. 311

- `end-of-the-hour` **(chosen)**: The end, theta_mq_end of group-heat-balance.
- `average-of-the-hour`: The average, theta_mq_mean of group-heat-balance. The caller would then pass that instead.

Status: No official answer known.

### Which area do Eqs. 317 to 319 multiply?

[Heat stored over two weeks and over the year](components/long-heat-storage.yaml), `area-of-the-exchange-surfaces` · Eqs. 317 to 319, p. 313, against Eqs. 320 to 322, p. 313, and Table 52, p. 308

- `useful-area` **(chosen)**: The useful area of the group, A_gr, as in Eqs. 320 to 322.
- `another-area`: The equations print A, without the mark gr. Table 52 also lists a reference area SREFgr. This component has no such input, so the option is not calculated here.

In 2012: Eq. 474, p. 358, prints Agr in this formula, for the one mass it has.

Status: Confirmed by the ministry's Th-Bat rules of 29 April 2026, p. 309.

### Are the losses of cooling pipes negative numbers?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `sign-of-the-losses` · Eqs. 882, 884 and 887, p. 587, with Eq. 863, p. 578

- `negative` **(chosen)**: Yes, like the demand for cold. Both together make the total demand larger in size.
- `size`: No. They are sizes, and Eq. 887 then needs a minus before each.

In 2012: The same equations (Eqs. 945, 947 and 950, p. 571).

Status: The text settles it.

### Is it the average temperature of the water that must be below that of the surroundings, or the temperature in each of the two pipes?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `each-pipe-or-the-average` · Eqs. 881, 882 and 884, p. 587

- `average` **(chosen)**: The average. Supply and return are taken together.
- `each-pipe`: Each pipe by itself, with half of the length. A return pipe warmer than its surroundings then no longer makes up for the cold that the supply pipe loses.

In 2012: The same equations (Eqs. 944, 945 and 947, p. 571).

Status: The text settles it.

### How can a heat flow in W give a loss in Wh?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `losses-over-one-hour` · Eqs. 882 and 884, p. 587, with Table 97, pp. 583 and 584

- `over-one-hour` **(chosen)**: Multiply by the length of the time step.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations (Eqs. 945 and 947, p. 571) and Wh in the table (p. 567).

Status: Units. It changes no result with a time step of one hour.

### What does (.1h) mean behind the power of the pump?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `hour-of-the-pump` · Eq. 885, p. 587

- `times-one-hour` **(chosen)**: Times one hour.
- `a-tenth-of-an-hour`: 0.1 h.

In 2012: The same print (Eq. 948, p. 571).

Status: The text settles it.

### Is the length of the pipes that of supply and return together, or the distance one way?

[Heat taken up by the cooling pipes of a group, and electricity of their pump](components/losses-of-the-cooling-pipes.yaml), `supply-and-return` · Table 97, p. 582, with the sentence above Eq. 881, p. 587

- `both-pipes` **(chosen)**: Both together. For a fan coil 10 m away, enter 20 m.
- `one-way`: One way, 10 m in the example. Every metre then holds two pipes, and the losses are twice as large as the equations give.

In 2012: The same words (pp. 566 and 571).

Status: Answered by FAQ RE2020 048 of the ministry (last changed on 19 June 2024).

### Is it the average temperature of the water that must be above that of the surroundings, or the temperature in each of the two pipes?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `each-pipe-or-the-average` · Eqs. 874, 875 and 877, p. 586

- `average` **(chosen)**: The average. Supply and return are taken together.
- `each-pipe`: Each pipe by itself, with half of the length. A return pipe colder than its surroundings then no longer makes up for the heat that the supply pipe loses.

In 2012: The same equations (Eqs. 937, 938 and 940, p. 570).

Status: The text settles it.

### How can a heat flow in W give a loss in Wh?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `losses-over-one-hour` · Eqs. 875 and 877, p. 586, with Table 97, pp. 583 and 584

- `over-one-hour` **(chosen)**: Multiply by the length of the time step.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations (Eqs. 938 and 940, p. 570) and Wh in the table (p. 567).

Status: Units. It changes no result with a time step of one hour.

### What does (.1h) mean behind the power of the pump?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `hour-of-the-pump` · Eq. 878, p. 586

- `times-one-hour` **(chosen)**: Times one hour.
- `a-tenth-of-an-hour`: 0.1 h.

In 2012: The same print (Eq. 941, p. 570).

Status: The text settles it.

### Is the length of the pipes that of supply and return together, or the distance one way?

[Heat lost by the heating pipes of a group, and electricity of their pump](components/losses-of-the-heating-pipes.yaml), `supply-and-return` · Table 97, p. 582, with the sentence above Eq. 874, p. 586

- `both-pipes` **(chosen)**: Both together. For a radiator 10 m away, enter 20 m.
- `one-way`: One way, 10 m in the example. Every metre then holds two pipes, and the losses are twice as large as the equations give.

In 2012: The same words (pp. 566 and 570).

Status: Answered by FAQ RE2020 048 of the ministry (last changed on 19 June 2024).

### Does the pump follow the factor of the shared pipes, or that of the networks inside the groups?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `pump-of-which-pipes` · The sentence above Eq. 934, p. 609, with Table 101, p. 604, and Eq. 917, p. 602

- `shared-pipes` **(chosen)**: That of the shared pipes, by Eq. 917.
- `networks-of-the-groups`: That of the networks inside the groups (Eq. 870, p. 579). There can be several, and the page does not say which counts.

In 2012: The same sentence (p. 590).

Status: The text itself settles it.

### Is the air around the pipes inside the heated volume always at 26 °C, or as warm as the rooms are in that hour?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `temperature-of-the-rooms` · Eq. 930, p. 609, with Table 101, p. 605, against Eq. 882, p. 587

- `always-26` **(chosen)**: Always 26 °C.
- `entered`: The user can enter it. This component has no input for it, so theta_vc_fr would have to be replaced.
- `as-the-rooms`: The average of the groups in that hour, as for the pipes of one group. The page gives no weights for the average.

In 2012: The same equation (Eq. 988, p. 590).

Status: The text itself settles it.

### Is the space around the pipes outside the heated volume as warm as the rest of the method says, or as warm as it would be beside rooms at 26 °C?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `temperature-of-the-space-outside` · Eq. 932, p. 609, with Eq. 930

- `beside-rooms-at-26` **(chosen)**: As warm as beside rooms at 26 °C.
- `as-calculated`: As warm as unglazed-buffer-space or glazed-buffer-space gives it in that hour. Use that temperature for theta_hvc.

In 2012: The same equation (Eq. 990, p. 590).

Status: The text itself settles it.

### How can a heat flow in W give a loss in Wh?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `losses-over-one-hour` · Eqs. 931 and 933, p. 609, with Table 101, p. 606

- `over-one-hour` **(chosen)**: Multiply by the length of the time step.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations (Eqs. 989 and 991, p. 590).

Status: Units. It changes no result with a time step of one hour.

### What does (.1h) mean behind the power of the pump?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `hour-of-the-pump` · Eq. 934, p. 609

- `times-one-hour` **(chosen)**: Times one hour.
- `a-tenth-of-an-hour`: 0.1 h.

In 2012: The same print (Eq. 992, p. 590).

Status: The text itself settles it.

### Is the length of the pipes that of supply and return together, or the distance one way?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `supply-and-return` · Table 101, p. 604, with the sentence above Eq. 929, p. 609

- `both-pipes` **(chosen)**: Both together. For a flat 10 m away, enter 20 m.
- `one-way`: One way, 10 m in the example. Every metre then holds two pipes, and the losses are twice as large as the equations give.

In 2012: The same sentence and equations (p. 590).

Status: Answered by FAQ RE2020 048 of the ministry (last changed on 19 June 2024).

### If networks of the groups run for only a part of the hour, do they run at the same time, with their full flows added up?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `networks-that-take-turns` · Eq. 917, p. 602, with Eq. 916, p. 601, and Eq. 865, p. 578

- `full-flows-together` **(chosen)**: Yes, all at the same time.
- `average-flow`: Partly. The shared pipes run as long as the longest, with the average flow of that time. This component does not have the flow of each network.
- `one-after-the-other`: No. The shared pipes run for the sum of the times, at most the whole hour, with a smaller flow. They then take up heat longer too.

In 2012: The same equations (Eqs. 974 and 975, pp. 582 and 583).

Status: The text itself settles it.

### Does the heat that the shared pipes take up change the temperatures of their water?

[Cold lost by cooling pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-cooling-pipes.yaml), `losses-and-the-water-temperature` · Eqs. 929 and 936, p. 609, with §8.9.3.5.4 and Eq. 918, p. 602

- `energy-only` **(chosen)**: No. The losses are added to the demand, and the temperatures stay as they are.
- `warmer-return`: Yes, the water comes back warmer. Losses and temperatures must then be solved together.

Status: The text itself settles it.

### Does the pump follow the factor of the shared pipes, or that of the networks inside the groups?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `pump-of-which-pipes` · The sentence above Eq. 926, p. 608, with Table 101, p. 604, and Eq. 908, p. 599

- `shared-pipes` **(chosen)**: That of the shared pipes, by Eq. 908.
- `networks-of-the-groups`: That of the networks inside the groups (Eq. 862, p. 577). There can be several, and the page does not say which counts.

In 2012: The same sentence (p. 589).

Status: The text itself settles it.

### Is the air around the pipes inside the heated volume always at 20 °C, or as warm as the rooms are in that hour?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `temperature-of-the-rooms` · Eq. 922, p. 608, with Table 101, p. 605, against Eq. 875, p. 586

- `always-20` **(chosen)**: Always 20 °C.
- `entered`: The user can enter it. This component has no input for it, so theta_vc_ch would have to be replaced.
- `as-the-rooms`: The average of the groups in that hour, as for the pipes of one group. The page gives no weights for the average. Eq. 898 (p. 595) uses the floor area served, but for networks without water.

In 2012: The same equation (Eq. 980, p. 589) and the same table (p. 586).

Status: The text itself settles it.

### Is the space around the pipes outside the heated volume as warm as the rest of the method says, or as warm as it would be beside rooms at 20 °C?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `temperature-of-the-space-outside` · Eq. 924, p. 608, with Eq. 922, against Eq. 876, p. 586

- `beside-rooms-at-20` **(chosen)**: As warm as beside rooms at 20 °C.
- `as-calculated`: As warm as unglazed-buffer-space or glazed-buffer-space gives it in that hour. Use that temperature for theta_hvc.

In 2012: The same equation (Eq. 982, p. 589).

Status: The text itself settles it.

### How can a heat flow in W give a loss in Wh?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `losses-over-one-hour` · Eqs. 923 and 925, p. 608, with Table 101, p. 606

- `over-one-hour` **(chosen)**: Multiply by the length of the time step.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations (Eqs. 981 and 983, p. 589).

Status: Units. It changes no result with a time step of one hour.

### What does (.1h) mean behind the power of the pump?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `hour-of-the-pump` · Eq. 926, p. 608

- `times-one-hour` **(chosen)**: Times one hour.
- `a-tenth-of-an-hour`: 0.1 h.

In 2012: The same print (Eq. 984, p. 589).

Status: The text itself settles it.

### Is the length of the pipes that of supply and return together, or the distance one way?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `supply-and-return` · Table 101, p. 604, with the sentence above Eq. 921, p. 608

- `both-pipes` **(chosen)**: Both together. For a flat 10 m away, enter 20 m.
- `one-way`: One way, 10 m in the example. Every metre then holds two pipes, and the losses are twice as large as the equations give.

In 2012: The same sentence and equations (p. 589).

Status: Answered by FAQ RE2020 048 of the ministry (last changed on 19 June 2024).

### If networks of the groups run for only a part of the hour, do they run at the same time, with their full flows added up?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `networks-that-take-turns` · Eq. 908, p. 599, with Eq. 907, p. 598, and Eq. 856, p. 575

- `full-flows-together` **(chosen)**: Yes, all at the same time.
- `average-flow`: Partly. The shared pipes run as long as the longest, with the average flow of that time. This component does not have the flow of each network.
- `one-after-the-other`: No. The shared pipes run for the sum of the times, at most the whole hour, with a smaller flow. They then lose heat longer too.

In 2012: The same equations (Eq. 967, p. 580, and Eq. 968, p. 581).

Status: The text itself settles it.

### Does the heat that the shared pipes lose change the temperatures of their water?

[Heat lost by heating pipes that several groups share, and electricity of their pump](components/losses-of-the-shared-heating-pipes.yaml), `losses-and-the-water-temperature` · Eqs. 921 and 928, p. 608, with §8.9.3.5.4 and Eq. 918, p. 602

- `energy-only` **(chosen)**: No. The losses are added to the demand, and the temperatures stay as they are.
- `colder-return`: Yes, the water comes back colder. Losses and temperatures must then be solved together.

Status: The text itself settles it.

### Is Dugd in Eq. 619 one number for the system or one for each outlet?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `hours-at-the-high-flow` · Eq. 619, p. 399, which prints Dugd with the index s of the system and takes the largest over the outlets

- `each-outlet` **(chosen)**: One for each outlet. The fan follows the outlet with the most hours.
- `one-per-system`: The system has one number, and the maximum changes nothing. Not calculated here, because no page says how the outlets would give it.

In 2012: Eq. 746, p. 430, is the same.

Status: Read in the equation.

### Is Cvent a power in W or an energy in Wh?

[Fan of extract ventilation at low pressure in collective housing](components/low-pressure-extract-fan.yaml), `power-or-energy` · The sentence above Eq. 621, p. 399, which has Wh, against Table 63, p. 398, which has W

- `power` **(chosen)**: The mean power over the hour, in W.
- `energy`: The energy of the hour, in Wh. The number is the same. No formula changes.

In 2012: Page 430 has the same sentence.

Status: No effect with steps of one hour.

### Are the monthly needs those of one month, or a rate per year?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `yearly-unit-for-a-month` · Table 331, p. 1357, unit kWh/(m².an)

- `of-one-month` **(chosen)**: The need of one month in kWh/m². Twelve of them add up to the year.
- `yearly-rate`: A rate per year, twelve times as high. Not calculated here.

In 2012: Page 109 also calls the points of the year a sum of twelve months.

Status: Settled by the equations.

### Whose use decides between living area and useful area, that of the zone or that of the building?

[Needs of a group in one month](components/monthly-needs-of-a-group.yaml), `use-that-decides-the-area` · Eqs. 2375 and 2376, p. 1359, which name the use of the group, against p. 16, which speaks of buildings

- `zone` **(chosen)**: That of the zone, which its groups share. In a building with flats and offices the living area of the flats and the useful area of the offices are added up.
- `building`: One use for the whole building. To calculate it, pass that use for every group.

In 2012: Eqs. 87 to 92, pp. 108–109, divide by one area of the building, SHON RT, whatever the use.

Status: Settled by p. 57 and the equations. FAQ RE2020 224 of the ministry (on a page last changed on 20 October 2026) is evidence for it, not an answer.

### Must the wind be weak and the outdoor air warm, or is one of them enough?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `wind-and-temperature` · The two dashes on p. 425, which no word connects, with Eq. 706, p. 426

- `both` **(chosen)**: Both.
- `one-of-them`: One is enough.

In 2012: Eqs. 820 and 822, pp. 454 and 455, print it too.

Status: Settled by the equations.

### Is Cvent a power in W or an energy in Wh?

[Air that natural or hybrid ventilation moves, and the fan that helps it](components/natural-and-hybrid-ventilation.yaml), `power-or-energy` · Table 65, p. 416, and the last line of Eq. 708, p. 427, which have Wh, against the powers in the same equation

- `power` **(chosen)**: The mean power over the hour, in W.
- `energy`: The energy of the hour, in Wh. The number is the same. No formula changes.

In 2012: Eq. 822, p. 455, is the same.

Status: No effect with steps of one hour.

### Does Eq. 700 also count for a zone of 3 m or less in which air can move between the storeys?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `low-zones` · The words in brackets beside Eq. 700, p. 423, with Eq. 138, p. 146

- `indicator-only` **(chosen)**: Yes. Only δpermea_verticale decides.
- `above-3-m-only`: No. Such a zone follows Eq. 699.

In 2012: Page 451 has the same words.

Status: Read in the sheet.

### Is the coefficient of the cowl negative when the wind draws air out?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `sign-of-the-coefficient` · §6.6.3.1.4.1, p. 420, which calls it a coefficient of "dépression", with Eq. 673 and Figure 77, pp. 418 and 421

- `negative` **(chosen)**: Yes. dP_extr is counted as a loss.
- `positive`: No. Suction is positive. The caller changes the sign before use.

In 2012: Eqs. 787 and 811 and Figure 71, pp. 446, 450 and 449, are the same.

Status: Read in the equations and the figure.

### To which table do the columns j in Eq. 694 belong?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `table-of-the-cowl` · Eq. 694, p. 422, which names Table 66

- `cowl` **(chosen)**: To the table of the cowl on p. 420, which has no number.
- `vent`: To Table 66, that of the self-regulating vents. Not calculated here, because it has neither speeds nor coefficients.

In 2012: Eq. 808, p. 450, names a "tableau 2".

Status: Settled by the equation.

### Does a fixed vent have its large opening in the hours at the high flow only?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `mean-opening` · Eq. 674, p. 418, against Table 67, p. 425

- `weekly-mean` **(chosen)**: No. Every hour has the mean opening over the week.
- `hour-by-hour`: Yes, in the hours of Table 67. Not calculated here.

In 2012: Eq. 788, p. 446, and Table 68, p. 453, are the same.

Status: Read in the equation.

### From which flow on does Eq. 679 replace the straight lines of a self-regulating vent?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `end-of-the-measurements` · The condition of Eq. 679 against the words in italics below Eq. 680, p. 419

- `with-leaks` **(chosen)**: From the largest measured flow plus the leaks at that pressure.
- `without-leaks`: From the largest measured flow. Not calculated here, because the pressure would then fall suddenly at that flow.

In 2012: The conditions of Eqs. 793 and 795, p. 447, have no leaks. The 2020 text has them there and still not in the words.

Status: Settled by the conditions.

### Is qv,rep,cond in Eq. 685 the flow of the balance, and does it count upwards?

[Air that rises through a ventilation duct without a fan](components/natural-draught-in-a-duct.yaml), `flow-in-the-duct` · Eq. 685, p. 420. Table 65 does not list the symbol

- `upwards` **(chosen)**: Yes, it is qv,cond of one duct, positive when the air goes up.
- `seen-from-the-group`: It is a flow drawn out of the group, so negative when the air goes up. Not calculated here, because the losses would then drive the air.
- `all-ducts`: It is the flow of all identical ducts together. Not calculated here, because the section is that of one duct.

In 2012: Eq. 799, p. 448, has the same symbol.

Status: Settled by the text around it.

### Can a roof window that sees the road have a partial view?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `roof-window-in-partial-view` · The special case of an inclined window, p. 248

- `always-direct` **(chosen)**: No. Its view is direct as soon as it sees the road.
- `by-the-angle`: Yes, if the angle is below 90°, as for a vertical window.

Status: No official answer known.

### Is an obstacle very protective if it is lower than the window, or higher?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `higher-or-lower` · §5.11.5, p. 247, the first paragraph against the two definitions

- `higher` **(chosen)**: If it is at least as high.
- `lower`: If it is lower, as the order of the words in the first paragraph suggests.

Status: Settled by the definitions.

### Is the distance of a roof window that of its middle, or of the middle of the roof above its room?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `roof-window-or-its-room` · The special case of an inclined window, p. 248

- `window` **(chosen)**: That of the window.
- `roof-of-the-room`: That of the part of the roof that belongs to the room.

Status: The page allows both.

### Does the zone of the airport decide alone, or does the noisier of airport and roads count?

[How exposed a window is to traffic noise](components/noise-class-of-a-window.yaml), `airport-and-roads` · §5.11.3.1, p. 246, against §5.11.6.1, p. 248

- `the-noisier` **(chosen)**: The noisier.
- `airport-alone`: In zones A to D only the airport counts.

Status: Settled by p. 248.

### Do the loops include their last hour?

[Whether an empty zone counts as empty by day or by night](components/occupancy-for-shutters.yaml), `last-hour-of-a-loop` · Eq. 52, p. 62

- `included` **(chosen)**: Yes. "De 7 à 22" includes 22, and an absence is filled up to its last hour.
- `excluded`: No, as in some programming languages. h_deb and h_fin then go up to 21, and h up to the hour before h_fin. An absence that ends in hour 22 is night, and the last hour of others stays −1.

In 2012: Eq. 44, p. 68, has the same words.

Status: The words of the page.

### Which product joins the week and the holidays?

[Whether an empty zone counts as empty by day or by night](components/occupancy-for-shutters.yaml), `product-with-the-holidays` · Eq. 53 and the sentence below it, p. 62, with Tables 5 and 6, p. 58

- `table-5` **(chosen)**: That of Table 5, whose cells are the smaller of the two values.
- `ordinary-product`: The product of two numbers.

In 2012: Eq. 45, p. 68, is the same.

Status: The page settles it.

### Which area of a house counts for the number of adults?

[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml), `useful-or-habitable-area-of-a-house` · The formula above Eq. 32, p. 60, against pp. 19 to 21

- `useful` **(chosen)**: The useful area of the zone, with all its kinds of rooms.
- `habitable`: The area of the dwelling rooms, as in collective housing.

In 2012: Eq. 24, p. 66, takes the area of the group, which p. 64 calls useful.

Status: The formula settles it.

### Which walls does the last case of Eq. 287 cover?

[Opaque walls of a group](components/opaque-walls.yaml), `what-otherwise-covers` · Eq. 287, p. 287

- `above-120` **(chosen)**: Those that meet neither condition above it, so slopes above 120°.
- `from-60`: The second "if" is not printed as "else if", so "otherwise" could negate that one only. Vertical walls would count twice.

In 2012: Eq. 450, p. 332, prints the same conditions in the same order.

Status: No official answer known.

### Which correction applies at exactly 400 m?

[Outdoor climate at the site](components/outdoor-climate.yaml), `steps-of-the-altitude` · §3.1.3, p. 32

- `lowest` **(chosen)**: That for 100 m. The middle one starts just above 400 m and includes 800 m.
- `middle`: That for 500 m. Its case also names 400 m, and the word "inclus" could cover both ends.

In 2012: Pages 41–42 print the same three cases.

Status: The text itself.

### Are the irradiances IDn and Idi those of the weather file?

[Outdoor climate at the site](components/outdoor-climate.yaml), `two-names-for-sunlight` · Table 1, pp. 28–29, and §3.1.3, pp. 31–32

- `the-same` **(chosen)**: Yes, unchanged. IDn is RdirnDn and Idi is Rdiff.

In 2012: The same two pairs of names, pp. 39–40, and no formula on pp. 41–42.

Status: No official answer known. No other reading was found.

### Is the mean of the year the mean of its hours, or the mean of its twelve months?

[Mean outdoor temperature of the year and its swing](components/outdoor-temperatures-of-the-year.yaml), `mean-of-the-months` · Table 69, p. 435, and the text of p. 436, against p. 437

- `twelve-months` **(chosen)**: The mean of the twelve monthly means. Each month counts the same.
- `all-hours`: The mean of all hours. A month of 31 days counts for more than February.

In 2012: Page 464 has the same definition below Eq. 835.

Status: Settled by p. 437.

### Is the swing the whole distance from the coldest to the warmest month, or half of it?

[Mean outdoor temperature of the year and its swing](components/outdoor-temperatures-of-the-year.yaml), `one-side-of-the-swing` · Table 69, p. 435, which calls it the "amplitude" of the yearly variation, against p. 437

- `half` **(chosen)**: Half, from the mean to one side.
- `whole`: The whole distance.

In 2012: Page 464 prints the division by 2 as well.

Status: Settled by p. 437.

### When the building makes more than it uses, which source does it use?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `solar-first` · The sentences above Eq. 2530, p. 1394

- `as-printed` **(chosen)**: Both, in proportion to what each makes.
- `solar-first`: The solar electricity first, and then the other. The first sentence names them in that order, with the word for "then" between them.

In 2012: Nothing comparable was found.

Status: Settled by p. 1394.

### Does all production lower the electricity imported, or only what is used in the same hour?

[Electricity that a building makes, uses itself and imports in one hour](components/own-electricity-of-a-building.yaml), `all-production-or-what-is-used` · Eqs. 2527, 2529 and 2535, p. 1394

- `same-hour` **(chosen)**: Only what is used in the same hour, plug loads included.
- `all`: All of it, as in 2012. Not calculated here.

In 2012: Eqs. 133 and 134, p. 115, take all production of the year off the energy used. This is a change of the method.

Status: Settled by Eq. 2527.

### How is a house described that has water pipes but none between groups?

[What the heating networks of the groups pass on to the generation](components/pipes-between-groups.yaml), `house-without-shared-pipes` · The notes on pp. 595 and 607, with Tables 99 and 100, pp. 590 and 595

- `water-without-length` **(chosen)**: As a water network with a length of 0 and no pump.
- `fictitious`: As a fictitious network. Its water temperature is then 0 °C, so the heaters cannot be calculated.

In 2012: The same notes (pp. 579 and 588). Table 96 (p. 579) has no type 2.

Status: The text itself settles it. FAQ RE2020 048 of the ministry (last changed on 19 June 2024) is evidence for it, not an answer.

### Does the generation supply this heat as heating or as hot water?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `heating-or-hot-water` · Section 16.9.3.3.4, p. 1541, with the names Qsys_ch and Qsys_ds_req_ch in Eq. 2891

- `hot-water` **(chosen)**: Always as hot water. The modules of this sheet heat no rooms.
- `heating-when-rooms-are-heated`: As heating in an hour in which the generation also has to heat rooms, otherwise as hot water.

Status: No official answer known.

### Are the lengths those of the way out, or of the way out and back?

[Shared pipes that bring heating water to the substations in the flats](components/pipes-to-the-hot-water-substations.yaml), `length-of-the-pipes` · Table of inputs, p. 1539, with Eqs. 2880 and 2883, p. 1540

- `out-and-back` **(chosen)**: Both ways together.
- `one-way`: The way out only. Such a length would have to be doubled first.

In 2012: The same sentence and average for shared heating pipes (Eqs. 979 and 981, p. 589).

Status: The text itself settles it, though the table does not say it in so many words. FAQ RE2020 048 of the ministry (last changed on 19 June 2024) has the same rule for other networks.

### Over what does the sum run?

[Heat lost through the thermal bridges per square metre of floor](components/ratio-psi.yaml), `sum-over-the-bridges` · Eq. 440, p. 1362, which adds up the groups and leaves the bridge l of ψl free

- `every-bridge` **(chosen)**: Over every bridge of every group, each with its own length.
- `total-length`: Over the groups. Each has one ψ, one b and its total length, which works only if all bridges of a group are alike. Not calculated here.

In 2012: Eq. 86, p. 108, leaves the same l free.

Status: Settled by the Th-Bat rules.

### Do bridges with a very small ψ count?

[Heat lost through the thermal bridges per square metre of floor](components/ratio-psi.yaml), `which-bridges` · Section 13.1.3.6, p. 1362, and the Th-Bat rules, §1.3.4, p. 16

- `all-junctions` **(chosen)**: Yes, every junction between walls or floors.
- `without-the-smallest`: No. Those below 0.03 W/(m·K) may be neglected. To calculate it, leave them out.

In 2012: Page 108 also speaks of all thermal bridges.

Status: Both are allowed by the Th-Bat rules. FAQ RE2020 017 of the ministry (last changed on 19 June 2024) is evidence for the choice, not an answer on the small ones.

### Is b the reduction factor that the calculation finds for each hour?

[Heat lost through the thermal bridges per square metre of floor](components/ratio-psi.yaml), `which-reduction` · Eq. 440, p. 1362, against Eqs. 111 and 126, pp. 124 and 127, and Eq. 304, p. 301

- `fixed` **(chosen)**: No. It is the fixed factor of the Th-Bat rules.
- `hourly`: Yes. The ratio would then change from hour to hour, and the text names no hour. Not calculated here.

In 2012: Eq. 86, p. 108, has no b.

Status: Settled by the Th-Bat rules.

### What is the term of Eq. 2364 that the right margin cuts off?

[Heat from pipes, tanks, pumps and fans that warms a group](components/recovered-losses.yaml), `term-cut-off-in-print` · Eq. 2364, p. 1339

- `shared-hot-water-pumps` **(chosen)**: The heat of the pumps of shared hot water networks, phi_aux_dintgr_e_recup.
- `nothing`: No term. By Eq. 2365 the heat of these pumps is then wholly radiant.

In 2012: The equation is printed in full, with this term (Eq. 1761, p. 1126).

Status: The previous official text prints the chosen term.

### Can a restart begin for a second return, behind a shorter presence?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `second-return` · Eq. 846, p. 560, and Eq. 847, p. 561

- `as-printed` **(chosen)**: Yes. Only the hour of the return and the one before it are tested. The restart then begins too early for the first return, and stops at it.
- `first-return-only`: No. A restart begins only if nobody is there in any hour before that return.

In 2012: Eqs. 909 and 910, pp. 544 and 545, have the same tests.

Status: The equations. No official answer known.

### Is there a restart in the Bbio or in the summer comfort calculation?

[Restart of heating and cooling before people come back](components/restart-of-heating.yaml), `other-calculations` · The second sentence of p. 556, with p. 168 and Eq. 800, p. 521

- `energy-use-only` **(chosen)**: No, only in Th-C. Elsewhere take 0 °C, 100 °C and i_relance = 0.
- `always`: Yes. Run the component in every calculation, since Eq. 800 names no exception.

Status: The text of p. 556.

### Which 24 hours does the average for day j cover?

[Running mean of the outdoor temperature](components/running-mean-outdoor-temperature.yaml), `which-day-is-averaged` · Eq. 1, p. 32, and Table 1, p. 29

- `day-before` **(chosen)**: Those of day j − 1. The name θei,moy(j) carries the day for which the average serves.

In 2012: Table 7, p. 73, has the same words, and Eq. 49, p. 75, the same sum.

Status: The text itself.

### Does the day start at midnight UTC or at midnight legal time?

[Running mean of the outdoor temperature](components/running-mean-outdoor-temperature.yaml), `utc-or-legal-day` · §3.1.3, p. 32, with Table 1, pp. 28–29

- `utc` **(chosen)**: At midnight UTC. Day 1 is hours 1 to 24 of the weather file.
- `legal`: At midnight legal time, one or two hours earlier. No formula changes. The caller passes other hours. The first day and the day on which summer time starts then have 23, the day on which it ends 25, and 24 no longer divides them all.

In 2012: Table 1, pp. 39–40, has the same descriptions of IHJ and Htsm.

Status: The text itself, for the description that names a clock.

### Is the temperature at the site averaged, or the one of the weather file?

[Running mean of the outdoor temperature](components/running-mean-outdoor-temperature.yaml), `corrected-for-altitude` · Eq. 1, p. 32, and Table 1, pp. 28–29, against Eq. 57, p. 76

- `at-the-site` **(chosen)**: At the site, after the altitude correction. It is the T_e of outdoor-climate.
- `in-the-file`: At sea level. The caller then passes Te0. No formula changes, and the mean is 0.5, 2.5 or 4.5 K higher once the start has faded.

In 2012: Eq. 49, p. 75, writes θei.

Status: The text itself.

### Can other groups also start the season of a group earlier, or only keep it on longer?

[Days on which a group is really heated or cooled](components/running-season-of-a-group.yaml), `earlier-start` · Eq. 840, p. 554, with p. 551

- `both` **(chosen)**: Both.

In 2012: The same words and figure (p. 535) and formula (p. 538).

Status: The text itself.

### In which time is the first hour of the day counted?

[Days on which the heaters or coolers may run](components/season-of-a-generation.yaml), `which-clock` · Table 90, p. 552, with Table 1, p. 29, and p. 31

- `utc` **(chosen)**: In UTC.

In 2012: The table of the sheet has the same words (p. 536). The definition was not looked up there.

Status: The text itself.

### Which occupied hours stand in Eq. 78?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `occupied-hours-without-a-suffix` · Eq. 78, p. 88, against Table 8, p. 83, and Eq. 81, p. 89

- `those-of-the-cold-sum` **(chosen)**: Nb_h_occ_somme_ch. The equation prints Nb_h_occ_somme, a name that Table 8 does not have.

In 2012: Table 8, p. 82, and Eqs. 69 and 78, pp. 87 and 91, have one name without a suffix.

Status: The text itself.

### Does Eq. 89 give a group without cooling a cooling season from day 183 to 245?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `summer-without-cooling` · Eq. 89, p. 93, against p. 90

- `not-without-cooling` **(chosen)**: No. Its permission is 0 all year.

In 2012: Page 88 has the same sentence and the same condition beside the picture, and p. 91 the same equation without it.

Status: The text itself.

### The indicator of the adaptive comfort period carries an hour. Which hour decides for the day?

[Heating season, cooling season or neither](components/season-of-the-day.yaml), `hour-of-the-indicator` · Eqs. 76, 77, 80, 88 and 90, pp. 88–93, with Table 8, p. 81, against Eq. 2, p. 33

- `any-hour-of-day-j` **(chosen)**: Any. Eq. 2 gives a whole day one value, that of the day in UTC. At 9 h legal time that is day j.

In 2012: The method has no such period.

Status: The text itself.

### Is the mean heating need calculated in the first six days after a restart?

[Needs and discomfort of the last four weeks](components/season-running-sums.yaml), `before-the-first-week` · The sentence above Eq. 73, p. 87, and p. 86, §4.6.3.1.2

- `not-before-a-week` **(chosen)**: No. It starts a week after the restart. Until then it is 0 here and must not be tested.
- `by-the-condition`: Yes, whenever Aut_ch_pro(j − 1) = 1 and Aut_ch_pro(j − 8) = 0. After a stop of a week or more that is true on each of these days. After a shorter stop it is not, and there is no mean of yesterday to go on with, so such a day is refused.

In 2012: The method has no restart.

Status: The text itself.

### Is the left fin on the left of somebody outdoors who looks at the surface, or of somebody indoors who looks out?

[Shading of a surface by masks](components/shading-by-masks.yaml), `which-side-is-left` · §3.2.3.11 and Figure 7, p. 42, with Eq. 19

- `seen-from-outdoors` **(chosen)**: The left fin of a wall that faces south stands to the west and shades it in the afternoon.
- `seen-from-indoors`: The left fin of that wall stands to the east. The two fins change places.

In 2012: Eq. 13, p. 51, and Figure 1, p. 50, are the same.

Status: No official answer known. It follows from the signs in the equation.

### By which volume are the temperatures averaged and the heat divided?

[One solar loop shared by the tanks of several homes](components/shared-solar-loop.yaml), `which-volume` · The sentence above Eq. 2008 and Eqs. 2007 and 2008, p. 1186, with p. 1179

- `lowest-zone` **(chosen)**: The volume of the lowest zone, as the equations print.
- `whole-tank`: The volume of the whole tank, as the sentence can be read. Pass that volume.
- `zones-of-the-exchanger`: The volume of all zones that the exchanger covers. Pass that volume.

In 2012: Eqs. 1622 and 1623, p. 1075, and the sentence are the same.

Status: The equations settle it.

### In an occupied zone, does strong wind raise the manual blinds of the empty rooms as well?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `the-wind-and-in-all-cases` · Eq. 192, pp. 211 and 212

- `raised` **(chosen)**: Yes. The equation gives 0 for both shares above the limit.
- `overwritten`: No. The value from the table follows "dans tous les cas", which taken literally replaces that 0.

In 2012: Page 282 prints Eq. 370 with the same words.

Status: The text itself. The only reading in which every line has an effect.

### Can the season be 2 and 4 at the same time?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `season-two-and-four` · Eq. 181, p. 191

- `either` **(chosen)**: No. Seasons 2 and 4 both count as between seasons.

In 2012: Eq. 359, p. 261, prints the same.

Status: The text itself. The only reading with a meaning.

### Is Type_GPM = 3 in Table 34 a protection with a motor or one moved by hand?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `motor-in-table-34` · Table 34, p. 218, with Table 33, p. 182, and Eq. 180, p. 190

- `with-a-motor` **(chosen)**: With a motor. That is type-GPM 3.
- `by-hand`: Moved by hand. That is type-GPM-manu 3, the number by which the other tables are read.

In 2012: The method has no such table.

Status: The text itself, by the name.

### Which values hold in the summer comfort calculation when Table 34 does not apply?

[How far shutters and roller blinds are closed](components/shutter-closing.yaml), `same-values-as-which-section` · Eqs. 202 to 204, pp. 216 and 217

- `ordinary` **(chosen)**: Those of the other calculations, §5.9.3.4. Table 34 has rows for operation by hand only, so an automatic control keeps its own values.

In 2012: The method has no such rule.

Status: The text itself, read as a whole.

### Does an inverter with too much power switch off, or does it go on at its limit?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `off-or-limited` · LIM in Table 330, p. 1353, and its definition on p. 1354

- `False`: It switches off. LIM is 0 and the hour gives nothing.
- `limited`: It takes 1.15 times its nominal power and leaves the rest.

In 2012: Pages 1139 and 1140 print the same words and values.

Status: Settled by the values of p. 1354.

### What is the efficiency at a load above the last point of the curve?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `beyond-the-last-point` · The three cases of ηOND, p. 1354

- `line-extended` **(chosen)**: The last line goes on.
- `last-value`: It stays at the value of the last point.

In 2012: Page 1140 prints the same words.

Status: Settled by p. 1354.

### What if equal panels in one plane have several inverters?

[Power of solar panels after the inverter](components/solar-inverter.yaml), `one-set-on-several-inverters` · The introductions of 12.1, p. 1340, and Figure 212, p. 1342

- `panels-of-each-inverter` **(chosen)**: Each inverter has a calculation of its own, with N the number of panels on it.
- `one-large-inverter`: All the panels with one inverter that has the nominal power of all together. The formulas stay as they are. The result is the same if the inverters are equal and have equally many panels.

Status: Settled by p. 1340.

### Which temperature of the tank counts for a loop without an exchanger?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `tank-temperature-without-an-exchanger` · p. 1168, against p. 1169 and Δθce in Table 292, p. 1166

- `same-as-with` **(chosen)**: θb_moy_ech, as for an exchanger that covers the zones into which the loop brings its heat.
- `lower-part`: The temperature of the lower part of the tank, without the mean of before and after the draw. Pass that value.

In 2012: Pages 1000 and 1001 have the same words and equations.

Status: The equations settle the name. No page says how to calculate it without an exchanger.

### Which condition does the control on sunlight replace?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `condition-that-is-replaced` · The sentence above Eq. 1971, p. 1169

- `the-one-on-temperature` **(chosen)**: Eq. 1971 replaces Eq. 1970. Only one of them counts.
- `as-numbered`: Eq. 1972 replaces Eq. 1971. Eq. 1972 is about electricity, so this is not calculated here.

In 2012: Page 1001 names Eqs. 1508 and 1507 for the conditions 1507 and 1506.

Status: The text itself settles it.

### How can a heat in Wh equal a sum of powers in W?

[Solar collectors that heat a tank of water](components/solar-loop.yaml), `power-over-one-hour` · Eqs. 1964, 1965 and 1967, p. 1168, 1969, p. 1169, 1972 and 1973, p. 1170

- `one-hour` **(chosen)**: Each holds for one hour. The pump runs for the whole hour or not at all.
- `as-printed`: Wh are set equal to W. The numbers are the same, but the units do not agree, so this is not calculated here. A time step lasts one hour, so a power in W and its energy in Wh have the same number.

In 2012: Eqs. 1501 and 1502, p. 1000, are the same.

Status: The text itself settles it.

### Is "Max(0,1 + Γ.Ln(…))" the larger of 0 and 1 + Γ × ln(…), or 0.1 + Γ × ln(…)?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `zero-comma-one` · Eq. 2372, p. 1350

- `larger-of-two` **(chosen)**: The larger of 0 and 1 + Γ × ln(…). The comma separates the two.
- `one-tenth`: The comma is a decimal comma. The maximum then has only one argument.

In 2012: Page 1137 prints a space on both sides of the comma, so it separates 0 and 1.

Status: Settled by the definition of the peak power in Table 327. The previous official text prints the comma as a separator.

### Is "110⁻⁴" in the logarithm 110 to the power −4, or 1 × 10⁻⁴?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `least-irradiance` · Eq. 2372, p. 1350

- `one-times-ten`: 1 × 10⁻⁴ W/m², as if a multiplication sign were missing. It changes no power.
- `as-printed` **(chosen)**: 110⁻⁴, about 7 × 10⁻⁹ W/m².

In 2012: Page 1137 prints 110⁻⁴ too.

Status: No answer is needed, because the result is the same.

### Is S the area of one panel, or of all the panels?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `area-of-one-panel` · S in Table 327, p. 1348, and Eq. 2366, p. 1350

- `one-panel` **(chosen)**: Of one panel.
- `all-panels`: Of all the panels. The efficiency in the test is then N times too small if Pc is that of one panel.

In 2012: Page 1134 prints the same words.

Status: Settled by Table 327.

### Is the difference of −13 °C that of the sky from the air, or of the air from the sky?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `direction-of-the-sky-difference` · ΔTc,r in Table 327, p. 1347, and Eq. 2367, p. 1350

- `sky-less-air` **(chosen)**: The sky is 13 °C colder than the air in the test.
- `air-less-sky`: The sky is 13 °C warmer than the air in the test. That is the printed value with the words of the table in their order.

In 2012: Eq. 1764 (p. 1136) gives the temperature of the panel without the sky, so it has no such value.

Status: Settled by Eq. 2367.

### Do the factors 1.10 and 1.20 multiply the NOCT in °C, or its rise above the 20 °C of the test?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `factor-on-the-noct` · The four ways on p. 1349

- `number-in-celsius` **(chosen)**: The number in °C. A declared 50 °C becomes 60 °C.
- `rise-above-the-air`: The rise. A declared 50 °C becomes 56 °C.

In 2012: Page 1136 prints the same factors in the same place.

Status: Settled by the print of p. 1349.

### Is the default for μ and the NOCT 1.20 times the least value, or the least value itself?

[Power of a set of solar panels before the inverter](components/solar-panels.yaml), `default-above-the-minimum` · The last way on p. 1349, and μ_util_min and NOCT_util_min in Table 327, p. 1348

- `one-and-a-fifth` **(chosen)**: 1.20 times the least value. The NOCT is 48 °C, and μ is 0.0051 for monocrystalline panels.
- `least-value`: The least value, which is the lower limit for a declared value.

In 2012: Page 1136 prints the same.

Status: Settled by the print of p. 1349.

### Do results that are not certified get the 10 % that Eq. 1767 adds to the loss of a tank?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `proof-of-the-test` · The last paragraph of p. 1293, with Eqs. 1766 and 1767, p. 1091

- `always-certified` **(chosen)**: No. All results count as certified. The tool is for certified kits only.
- `as-the-test`: Yes. Enter justified for Statut_UA in tank-losses if the results are justified by a test and not certified.

Status: No official answer known. The limit to certified kits supports it.

### Do the units and limits of Table 308 still count, although all its rows are struck out?

[Data of a solar water heater, from its test to the calculation](components/solar-water-heater-data.yaml), `table-that-is-struck-out` · Table 308, p. 1291

- `from-other-pages` **(chosen)**: They are not needed. The equations and the tables of the solar loop and of the tank give the same.
- `as-in-the-table`: They count.

Status: The other pages settle it.

### In which uses does the limit stop adapting at night?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `uses-with-a-night` · The sentence in bold and Table 340, p. 1401, with Table 4, p. 57

- `three-named` **(chosen)**: In the three that the sentence names, uses 1, 2 and 19.
- `all-lodging`: In all uses where people stay the night: also hotels (8 and 9) and the night part of health establishments (20).
- `dwellings-only`: In houses and flats. A health establishment is not a home.

In 2012: The limit does not depend on the use.

Status: The list as printed. No official answer known on this sheet. FAQ RE2020 008 of the ministry (on a page last changed on 20 October 2026) differs from it on use 19, and both stand.

### Do fans raise the limit or lower the temperature that people feel?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `sign-of-the-correction` · Eq. 2547, p. 1403, and Table 339, p. 1397, against Table 256, p. 990, and the title of §8.32.3.4, p. 1000

- `raise-the-limit` **(chosen)**: They raise the limit. Their correction is a positive number and is added.
- `signed-effect`: They change the temperature felt. A cooling effect is a negative number, and the limit moves the other way.

In 2012: The method has no such correction.

Status: The equation. No official answer known.

### Does the maximum of 2 °C above the setpoint hold for the limit after the correction too?

[Summer comfort limit of one hour](components/summer-comfort-limit.yaml), `maximum-and-correction` · The paragraph on the maximum, p. 1401, with Eq. 2547, p. 1403

- `before` **(chosen)**: No. The maximum comes first, and fans can take the limit further.
- `after`: Yes. The corrected limit is never more than 2 °C above the setpoint.

In 2012: The method has neither the maximum nor the correction.

Status: The equation. No official answer known.

### Is water drawn if the top zone is exactly as warm as the water to deliver?

[Hot water drawn from an electric tank](components/tank-draw.yaml), `exactly-warm-enough` · Eqs. 1794 and 1797, pp. 1105 and 1106, against Eqs. 1801 and 1805, pp. 1106 and 1107

- `warmer` **(chosen)**: No. It must be warmer.
- `at-least-as-warm`: Yes, as printed for a tank with a separate backup heater.

In 2012: Eq. 1481 (p. 981) prints “more than”.

Status: The text itself settles it for this tank.

### Which number multiplies the energy that is left?

[Hot water drawn from a tank that a second heater completes](components/tank-draw-with-a-separate-backup.yaml), `two-names-for-the-number` · Eq. 2010, p. 1187, against Eq. 1985, p. 1180, and Table 294, p. 1172. Eq. 1953, p. 1159

- `tanks-of-the-set` **(chosen)**: The number of tanks of the set, by which Eq. 1985 divided.
- `one-heater`: 1, because each heater sees one tank. Q_rest_ECS is then for one tank too.

In 2012: Eq. 1605, p. 1064, has the same name, in the sheet for a single assembly.

Status: No official answer known.

### Does the user enter a justified value with the extra 10 %, or does the calculation add it?

[Heat lost by an electric hot water tank](components/tank-losses.yaml), `who-adds-ten-per-cent` · The second item of the list and Eq. 1767, p. 1091

- `the-calculation` **(chosen)**: The calculation adds it. The user enters the tested value.
- `the-user`: The user enters a value that is already 10 % higher.

In 2012: The same sentence, without an equation (p. 970).

Status: The equation settles it. No official answer known.

### Which temperatures after the draws does i − 1 mean?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `which-pass` · Eq. 1785 and the sentence above it, p. 1097

- `after-the-last-draw` **(chosen)**: Those after the last draw.
- `one-pass-earlier`: Those before the last draw. Pass them.

In 2012: The same sentence and formula (Eq. 1474, p. 975).

Status: The text itself settles it.

### Is the height of the exchanger a share of the height of the tank or of its zone?

[Temperature of the tank as an exchanger inside it meets it](components/tank-temperature-at-the-exchanger.yaml), `share-of-what` · Table 281, p. 1088, with p. 1096

- `of-the-tank` **(chosen)**: Of the tank. An exchanger over the lower half has 0.5.
- `of-the-zone`: Of the zone in which it starts. Multiply it by the share of that zone in the tank and pass the result.

In 2012: The same formulas and drawing (p. 974).

Status: The text itself settles it.

### May the heater work from 23 to 24 h at night?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `hour-from-23-to-24` · Eq. 1811, p. 1109, against p. 1111

- `False`: No. 23 is not more than 23, as the equation prints.
- `True`: Yes. The night programme then has six hours, from 23 to 5 h.

In 2012: Eq. 1488 (p. 983) does not count 23 h itself either.

Status: No official answer known.

### Which losses count in Eq. 1814, those of this hour or of the one before?

[Thermostat and permitted hours of a hot water tank with an electric element or a heat pump](components/tank-thermostat.yaml), `which-losses` · Eq. 1814 against Eq. 1815, both p. 1110

- `hour-before` **(chosen)**: Those of the hour before, as printed.
- `this-hour`: Those of this hour, which belong to the temperature that the equation compares (Eq. 1770, p. 1092).

In 2012: Eq. 1489 (p. 983) is the same.

Status: No official answer known.

### Does the condition of Eq. 1814 hold for a backup?

[Thermostat of a backup heater inside a hot water tank](components/tank-thermostat-of-a-backup.yaml), `condition-for-the-base-alone` · The sentences above and below Eq. 1814, p. 1110

- `no` **(chosen)**: No. It is only for a tank without a backup.
- `yes`: Yes. After a draw, the backup waits if the sensor read more than about 55 °C. Not calculated here, because it needs the losses of the hour before.

In 2012: The sheet of the backup has only the conditions of Eq. 1493 (p. 987). The other one stood in the sheet of the base (Eq. 1489, p. 983).

Status: The text itself settles it.

### Is Vp in Eqs. 1773 and 1776 the water of one run or of the whole hour?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `volume-of-the-run` · Eq. 1773, p. 1093, and Eq. 1776, p. 1094, with Table 281, pp. 1087 and 1090

- `of-the-run` **(chosen)**: Of this run, Vp(i).
- `of-the-hour`: Of the whole hour, Vp(h), in every run. The same water is then drawn up to four times.

In 2012: Vp stands without an index there too (Eq. 1467, p. 972), and the table lists only Vp(h) (p. 968).

Status: The text settles it.

### How is the water of one hour divided among the runs?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `cutting-the-draw` · §9.9.3.2.2, p. 1093, and Table 281, p. 1090, with §9.10.3.1.1, pp. 1105–1106

- `as-much-as-possible-each-time` **(chosen)**: Each run draws what is still needed, but at most one zone. So the first runs draw whole zones and the last one the rest.
- `equal-parts`: All runs draw the same volume. The temperatures then differ.

In 2012: This sheet leaves it to the same other sheet (p. 972).

Status: The other sheet settles it. No official answer known.

### Do the losses and the heat of the heater already count in the draws?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `losses-and-heat-in-the-draws` · §9.9.3.2, p. 1092, against §9.10.3.1, p. 1104, and §9.14.3.2.2, p. 1159

- `once-after-the-draws` **(chosen)**: No. They count once in the hour, after the last draw. Pass 0 for them in the draws.
- `in-every-pass`: Yes, in every pass. Not calculated here, because the text gives no way to divide them among the passes.

In 2012: The same list (p. 971) and the same note (p. 976).

Status: Other sheets settle it. No official answer known.

### Which zones does the only or main heater warm?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `zone-of-the-heater` · §9.9.3.2.5.1, p. 1097, against §9.9.3.2.4, p. 1095, and Eq. 1947, p. 1156

- `lowest-zone` **(chosen)**: Zone 1 only. The others get heat by mixing.
- `third-zone`: Zone 3 only. Figure 183 and the text under it (p. 1086) put the electric element of a backup heater there. The two lowest zones then stay cold.
- `several-zones`: Each zone that the heater crosses gets a share. Not calculated here, because the text gives no shares.

In 2012: The same sentence gives all the heat to one zone (p. 974), and the figure is the same (p. 967).

Status: No official answer known.

### Does the maximum temperature also limit the water after the heating?

[Temperatures of the four zones of an electric hot water tank](components/tank-zones.yaml), `limit-after-the-heating` · §9.9.3.2.5.3, p. 1099, with Eq. 1779, p. 1095

- `limited` **(chosen)**: Yes, in every run.
- `only-after-a-draw`: No, only after the draws. When nothing is drawn, the temperatures after the mixing are the results.

In 2012: The same reference (p. 976) to a paragraph with the same limit (Eq. 1469, p. 974).

Status: No official answer known.

### Is the temperature of the hour before also kept if there is new demand beside the heat left over?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `new-demand-with-a-rest` · Eq. 1010, p. 672, against the sentence at the end of p. 671

- `only-without-new-demand` **(chosen)**: No. With new demand the temperature is that of this hour, for all the heat.
- `with-any-rest`: Yes, as soon as heat is left over.

In 2012: The same sentence (p. 650) and the same equation (Eq. 1057, p. 651).

Status: The text itself settles it.

### Which demand decides whether there is only heat left over, that of this hour or that of the hour before?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `order-of-the-demand` · Eq. 1010, p. 672, with Eq. 1014, p. 673

- `this-hour` **(chosen)**: That of this hour. Eq. 1014 is calculated before Eq. 1010, although it stands after it.
- `hour-before`: The value that Eq. 1014 gave in the hour before, as the order on the pages would have it. Pass that value.

In 2012: The same order (Eq. 1057, p. 651, and Eq. 1061, p. 652).

Status: The text itself settles it.

### Do heaters that warm the air also keep the temperature of the hour before, if there is only heat left over?

[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml), `rest-with-air` · The sentence at the end of p. 671, against Eq. 1012, p. 672

- `air-of-this-hour` **(chosen)**: No. They see the air of this hour, weighted by floor area.
- `kept`: Yes, as with water.

In 2012: The sentence stands in the same part (p. 650), and Eq. 1059 (p. 651) has no such case.

Status: The text itself settles it.

### Is the design difference between departure and return a negative number, or the size of the difference?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `sign-of-the-design-difference` · Table 95, p. 571, with Eqs. 864, 865 and 869, pp. 578 and 579, and the note under Eq. 910, p. 600

- `negative` **(chosen)**: Negative, departure less return.
- `size`: The size, a positive number. To calculate it, pass its opposite.

In 2012: The same equations (Eqs. 927 and 928, p. 562), table (p. 555) and note (p. 582).

Status: The text settles it on p. 600.

### Does the water come back warmer or colder than it left?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `words-on-the-return` · Eq. 871 with the sentence above it, p. 580, and the heading above Eq. 864, p. 578

- `warmer` **(chosen)**: Warmer. The change is subtracted with its sign, which is negative.
- `colder`: Colder. The size of the change is subtracted, as the words suggest.

In 2012: The same words and equation (Eq. 934, p. 564, and the heading on p. 562).

Status: The text settles it, with the sign on p. 600.

### Is the demand in Eqs. 863 to 866 that of the emitters, or does it include what the pipes take from their surroundings?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `which-demand` · Eqs. 863 to 866, p. 578, with Table 95, p. 570, and Eq. 887, p. 587

- `of-the-emitters` **(chosen)**: That of the emitters.
- `with-the-pipes`: With the heat that the pipes take up. That depends on the temperatures found here, so both sheets must be solved together. The caller has to do that, and give the demand it finds.

In 2012: The same symbols and words (pp. 554, 562 and 571).

Status: The text settles it.

### How can an energy in Wh give a flow in m³/h?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `energy-or-power` · Eqs. 864 to 866, p. 578, with Table 95, pp. 570 to 572

- `over-one-hour` **(chosen)**: The cold is spread over the whole hour. Divide by the length of the time step too.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations and units (pp. 554, 555 and 562).

Status: Units. It changes no result with a time step of one hour.

### Which air temperature do the pipes take in an hour without flow, the average of the hour or another one?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `temperature-of-the-room` · Eqs. 868 and 869, p. 579, with Eq. 871, p. 580

- `average` **(chosen)**: The average of the hour, θi,moy.
- `end-of-the-hour`: The temperature at the end of the hour, theta_i_end of group-heat-balance. Use it for theta_i.

In 2012: The same symbols (Eqs. 931 and 932, p. 563, and Eq. 934, p. 564).

Status: The text settles it on p. 580.

### Does the heat that the pipes take up make the water come back warmer?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `gains-and-the-return` · Eq. 871, p. 580, and §8.7.3.3.3.4, p. 579

- `energy-only` **(chosen)**: No. That heat is added to the demand (Eq. 887, p. 587), and the temperatures stay as they are.
- `warmer-return`: Yes. The flow then carries that heat too. It depends on the temperatures, so both sheets must be solved together. Not calculated here.

In 2012: The same sentence (p. 563) and the same equation (Eq. 934, p. 564).

Status: The text itself settles it.

### Is the flow of an intermittent network that while the pump runs, or the average of the hour?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `flow-of-an-intermittent-network` · Eq. 865, p. 578, with Table 95, p. 572

- `while-it-runs` **(chosen)**: That while the pump runs, the design flow.
- `average-of-the-hour`: The average, the design flow times the part of the hour. The pump uses the same as with the other option.

In 2012: The same equation (Eq. 928, p. 562).

Status: The text settles it.

### What does a pump of variable speed do in a network with constant flow?

[Water temperatures and flow in the cooling pipes of a group](components/temperatures-of-the-cooling-pipes.yaml), `variable-speed-with-constant-flow` · The note above Eq. 870, p. 579

- `no-gain` **(chosen)**: It uses as much as a pump of constant speed. Eq. 870 gives this by itself.
- `refuse`: Refuse the combination.

In 2012: The note says it more clearly, that such pumps get credit only with variable flow (p. 563).

Status: The text settles it.

### Is the demand in Eqs. 854 to 857 that of the emitters, or does it include the losses of the pipes?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `which-demand` · Eqs. 854 to 857, p. 575, with Table 95, p. 570, and Eq. 880, p. 586

- `of-the-emitters` **(chosen)**: That of the emitters, before the losses.
- `with-the-losses`: With the losses. They depend on the temperatures found here, so both sheets must be solved together. The caller has to do that, and give the demand it finds.

In 2012: The same symbols and words (pp. 554, 559 and 570).

Status: The text settles it.

### How can an energy in Wh give a flow in m³/h?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `energy-or-power` · Eqs. 855 to 857, p. 575, with Table 95, pp. 570 to 572

- `over-one-hour` **(chosen)**: The heat is spread over the whole hour. Divide by the length of the time step too.
- `as-printed`: Calculate with the numbers as they are. The result is the same.

In 2012: The same equations and units (pp. 554 to 556 and 559).

Status: Units. It changes no result with a time step of one hour.

### Does the heat that the pipes lose make the water come back colder?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `losses-and-the-return` · Eq. 871, p. 580, and §8.7.3.3.2.4, p. 576

- `energy-only` **(chosen)**: No. The losses are added to the demand (Eq. 880, p. 586), and the temperatures stay as they are.
- `colder-return`: Yes. The flow then brings the losses too. They depend on the temperatures, so both sheets must be solved together. Not calculated here.

In 2012: The same sentence (p. 560) and the same equation (Eq. 934, p. 564).

Status: The text itself settles it.

### Is the flow of an intermittent network that while the pump runs, or the average of the hour?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `flow-of-an-intermittent-network` · Eq. 856, p. 575, with Table 95, p. 572

- `while-it-runs` **(chosen)**: That while the pump runs, the design flow.
- `average-of-the-hour`: The average, the design flow times the part of the hour. The pump uses the same as with the other option.

In 2012: The same equation (Eq. 919, p. 559) and the same description (p. 556).

Status: The text settles it.

### What does a pump of variable speed do in a network with constant flow?

[Water temperatures and flow in the heating pipes of a group](components/temperatures-of-the-heating-pipes.yaml), `variable-speed-with-constant-flow` · The note above Eq. 862, p. 577

- `no-gain` **(chosen)**: It uses as much as a pump of constant speed. Eq. 862 gives this by itself.
- `refuse`: Refuse the combination.

In 2012: The note says it more clearly, that such pumps get credit only with variable flow (p. 561).

Status: The text settles it.

### Does "*l" after a name multiply by the length?

[Thermal bridges of a group](components/thermal-bridges.yaml), `star-before-the-index` · Eq. 299, p. 301, and Eq. 306, p. 302, against Table 50, p. 299

- `part-of-the-name` **(chosen)**: The star belongs to the name and l is the index of the bridge, although it is printed on the line.
- `product-with-the-length`: Drp *l is Drp × l. This gives I_sr,l the unit W/m that Table 50 prints. Eq. 300 would then contain the length twice, and Eq. 306 would give W·m. The option cannot be calculated here, because its units do not close.

In 2012: Eqs. 458 and 463, pp. 346–347, print the star as a superscript with l on the line after it, and Table 52, p. 344, has the same names. It does not help.

Status: No official answer known.

### Is the factor the gap between the space and outdoors, or between the house and the space?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `what-the-factor-measures` · The first sentence of §1.5, p. 21, against Formula 4

- `house-to-space` **(chosen)**: The gap between the house and the space, divided by the gap between the house and outdoors.
- `space-to-outdoors`: The gap between the space and outdoors. That is 1 − b.

Status: Settled by the formula.

### Can the factor be below 0 or above 1?

[How cold a garage or attic is, from its heat losses](components/unheated-space-factor.yaml), `outside-0-and-1` · Formula 4, p. 21, against Annexe III, Table 19, p. 120, which allows −5 to 1

- `never` **(chosen)**: No. Losses are not negative, so Formula 4 gives 0 to 1.
- `by-a-heat-balance`: Yes, for a space with a heat source such as a boiler. The rules print nothing for it. Not calculated here.

Status: Settled for Formula 4. No use of the lower limit −5 is known.

### Which resistance of the surfaces belongs in the transmittance of a wall between the house and the space?

[How cold a garage or attic is, from the default tables](components/unheated-space-factor-default.yaml), `resistance-of-the-surfaces` · Note 2 of Table 1, p. 13

- `inside-twice` **(chosen)**: The inside value on both faces.
- `inside-and-outside`: One inside and one outside value, as for a wall to the outside.

Status: Settled by the note.

### Which values hold in the summer comfort calculation outside the adaptive comfort period?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `same-values-as-which-section` · Eq. 202, p. 216

- `ordinary` **(chosen)**: Those of the other calculations, for manual and for automatic management.
- `automatic-table`: Those of §5.9.3.3.2, to which the page refers. That section holds the tables of the automatic control only, so a manual blind would follow those. Not calculated here.

In 2012: The method has no such rule.

Status: The text itself, read as a whole.

### Is the blind raised when the wind is exactly at the limit?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `exactly-at-the-wind-limit` · Eqs. 194 to 196, pp. 212 and 213, with pp. 209 and 211

- `raised` **(chosen)**: Yes. The equations print ≥.
- `not-raised`: No. For roller blinds the sentences on pp. 209 and 211 say above the limit.

In 2012: Eqs. 372 to 374, pp. 283 and 284, print the same sign.

Status: The text itself. shutter-closing has the contradiction for roller blinds.

### Do the second protection, the day before or the room temperature change these ratios outside the summer comfort calculation?

[How far venetian blinds are lowered](components/venetian-blinds.yaml), `the-list-on-page-206` · The list on p. 206, against Eqs. 194 to 197, pp. 212 to 214, and Figures 41 to 43-3, 46 and 47

- `no-effect` **(chosen)**: No. The list is for all movable protections together.
- `as-the-list`: Yes, as the list says. No table for venetian blinds has values for it, so this cannot be calculated.

In 2012: The list on p. 275 and Eqs. 372 to 375, pp. 283 and 284, are the same.

Status: The text itself, by the equations and the tables.

### Which density has air that comes through a buffer space?

[Air of a group that is ventilated by opening its windows](components/ventilation-by-opening-windows.yaml), `mass-through-a-buffer-space` · ρair_souff in Eq. 162, p. 156

- `as-it-enters` **(chosen)**: That at the temperature at which it enters the group.
- `outdoors`: That of the outdoor air.

Status: Read in the equations.

### Is ρi,g(h−1) made from the air at the end of the previous hour, or is it the density that the previous hour worked with?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `which-density` · Eq. 831, p. 547, against the second note on p. 548. Table 89 (p. 544) does not list the symbol

- `end-of-the-previous-hour` **(chosen)**: From the temperature and the humidity at the end of the previous hour. That is the rho_int which zone-air-balance gives in this hour.
- `of-the-previous-hour`: The rho_int that zone-air-balance gave in the previous hour, so made from the values one hour older. No formula changes. The caller then gives that value.

In 2012: Page 532 has the same note.

Status: Settled by p. 548.

### Must the moisture of kitchens, toilets and bathrooms be taken out of the inputs?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `kitchens-and-bathrooms` · §8.3.3.1, p. 546, with p. 22

- `not-again` **(chosen)**: No. The scenarios are used as they are.
- `taken-out`: Yes. Leave out the moisture of such rooms. No formula changes. The caller then gives a lower w_int.

In 2012: Page 530 has the same sentence.

Status: Settled by p. 22 for homes. For other uses no official answer known.

### Does air from another group bring the humidity of this hour or of the previous one?

[Humidity of the air in a group at the end of an hour](components/water-balance-of-a-group.yaml), `air-from-another-group` · Eq. 831, p. 547, against §8.3.3.3, p. 548

- `previous-hour` **(chosen)**: That at the end of the previous hour. Then no group waits for another one.
- `this-hour`: That of this hour, as the mark (h) of ωmaj suggests. Not calculated here, because all groups would then have to be solved together.

In 2012: Page 532 says the same.

Status: Settled by p. 548.

### Has each emitter its own time of drying, or has the group one?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `one-time-or-one-per-emitter` · Eqs. 835 and 836, pp. 549 and 550, and Table 89, pp. 544 and 545

- `per-emitter` **(chosen)**: Each has its own.
- `one-for-the-group`: The group has one, such as that of the last emitter. The cold then depends on the order of the list. Not calculated here.

In 2012: Eqs. 898 and 899, pp. 533 and 534, print it without the mark too.

Status: Settled by the place in the text and by the balance of water.

### Which share divides the group into rooms?

[Humidity of the air in a group whose cooling dries the air, and the cold that this takes](components/water-balance-with-drying.yaml), `which-share` · Eqs. 831 to 837, pp. 547 to 550, with Table 89, p. 544, and Eqs. 796 to 798, pp. 519 and 520

- `share-of-the-cooling` **(chosen)**: The share of the emitter in the cooling, among the emitters that cool. The shares add up to 1, so the rooms make up the whole group, also if a part of it has no cooling.
- `share-of-the-heating`: Its share in the heating. Not calculated here.
- `share-of-the-floor-area`: Its part of the floor area. Rooms without cooling then stay apart, and nothing dries their air. Not calculated here.

In 2012: Eqs. 894 to 900, pp. 531 to 534, write it in the same ways.

Status: Settled by Table 89.

### Stage E can last longer than 24 hours. Does the programme of draws start again?

[Hot water drawn in one hour of the simulated test of a water heater](components/water-heater-test-draws.yaml), `draws-after-a-day` · p. 1284

- `no-more-draws` **(chosen)**: No. Nothing is drawn after 24 hours.
- `next-day`: Yes, the programme is repeated every day.

Status: The text itself settles it.

### When has the heat pump completed an on-off cycle in stage D?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `complete-cycle` · Third condition on p. 1286, with Eq. 2241, p. 1283

- `one-stop` **(chosen)**: When it has started and stopped once in stage D.
- `two-stops`: When it has stopped twice in stage D, because a cycle lies between two stops.

Status: No official answer known.

### From when do the 48 hours count in which the compressor must stop in stage E?

[Stages and results of the simulated test of a heat pump water heater](components/water-heater-test-hour.yaml), `end-of-the-draws` · Last condition on p. 1286

- `last-draw` **(chosen)**: From the end of the hour with the last draw, hour 15 of the stage.
- `after-24-hours`: From the end of the first 24 hours, when the stage may end.

Status: The text itself settles it.

### Does the test reduce the COP that is being tried if the results of the laboratory are only justified and not certified?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `status-of-the-numbers-that-are-tried` · Statut_donnees in the table on p. 1280, Eq. 2235, p. 1281, and the note on p. 1288

- `as-certified` **(chosen)**: No. The machine works in the test with exactly the numbers that are tried.
- `as-justified`: Yes, by the factor 0.9 for justified values.

Status: The text itself settles it.

### Which temperature and which table does the heat pump get, if the page says that they need not be given?

[Conditions of the simulated test of a heat pump water heater](components/water-heater-test-setup.yaml), `temperature-of-the-source` · pp. 1280 and 1281, with Eqs. 2225 and 2226, p. 1275

- `column-of-the-pivot` **(chosen)**: Those of its own type, at the temperature of the pivot. Only the column of the pivot then counts.
- `one-table-for-all`: The table for outdoor air at 7 °C, for every machine.

Status: The text itself settles it.

### Do holidays lower this number?

[Occupied hours of an ordinary week](components/weekly-occupied-hours.yaml), `weeks-of-absence` · Eq. 66 and the sentence above it, p. 85, with Table 8, p. 82

- `weekly-table-only` **(chosen)**: No. Only the table of the week counts, without the factor for the weeks of the year.

In 2012: Eq. 58, p. 83, is the same.

Status: The text itself.

### Can the air that the wind drives in leave through roof windows?

[Outdoor air through open windows](components/window-airflow.yaml), `roof-windows-as-outlet` · Eqs. 250, 252 and 253, pp. 268 to 270

- `yes` **(chosen)**: Yes. Aouv in Aouv − Aouv_n is the open area of all windows, as in Eq. 250.
- `no`: No. There it is the open area of the windows in façades only.

Status: The sentence on p. 269.

### Is the factor 1/4 fixed, or is it 1 over the number of groups with open windows?

[Outdoor air through open windows](components/window-airflow.yaml), `four-directions-or-open-ones` · Eqs. 252 and 253 and the note between them, pp. 269 and 270

- `four` **(chosen)**: Fixed. Sors is an average over four directions of the wind, and a side without open windows adds 0.
- `open-groups`: 1 over the number of groups of façade windows that are open. With two equal sides Sors is then twice as large.

In 2012: Eq. 420, p. 317, is another formula, without such a factor.

Status: No official answer known.

### Is the ratio Rprot of Eqs. 210, 219 to 222 and 231 to 233 the ratio Rprot1 that Eq. 209 defines?

[Heat and light through one window](components/window-heat-and-light.yaml), `one-closing-ratio` · Eq. 209, p. 232, against Eqs. 210, 219 to 222 and 231 to 233, pp. 232, 240 and 243

- `the-same` **(chosen)**: Both are the closing ratio of the first protection.
- `another-ratio`: Rprot is a quantity of its own, for example with the second protection included. The sheet prints no formula for it, so this option cannot be calculated here.

In 2012: Eq. 386, p. 299, prints Rprot on its left side. The 1 was added in 2020.

Status: No official answer known for 2020. The previous official text has one name.

### Which setpoint for cooling limits the opening in Th-B?

[How far a window is opened against the heat](components/window-opening.yaml), `setpoint-in-th-b` · The two replacements and the sentence below them, p. 263, and Table 41, p. 256

- `of-this-hour` **(chosen)**: The one in force in this hour, which the scenario may set higher in some hours.
- `of-normal-occupation`: That of normal occupation, as in Eqs. 242 and 243.

Status: No official answer known.

### Does an automatic control stop at night and in absences, as people do?

[How far a window is opened against the heat](components/window-opening.yaml), `automatic-at-night` · p. 264, against pp. 260 and 262

- `every-hour` **(chosen)**: No. It follows Figure 62 in every hour.
- `as-people`: Yes. Outside occupied hours by day its opening by room temperature keeps its last value.

In 2012: Eq. 346, p. 245, has no condition on the hour or the occupation.

Status: The sentence on p. 260.

### Is it the mean of all hours of January and February, or the mean of the two monthly means?

[Losses of a group in winter and its air flows in use](components/winter-and-occupation-means.yaml), `mean-over-two-months` · Eqs. 2404, 2407 and 2408, p. 1362

- `all-hours` **(chosen)**: The mean of all their hours. January then counts for a little more, because it is longer.
- `two-monthly-means`: The mean of each month first, then the mean of the two.

In 2012: Eqs. 198, 201 and 202, pp. 163–164, have one mean under the condition IMOIS ≤ 2.

Status: No official answer known.

### How can an energy be compared with a power, and a loss follow from a power?

[Wood stove or insert that heats a house](components/wood-stove.yaml), `power-over-one-hour` · Eqs. 1226 to 1228 and 1234, pp. 746–747

- `one-hour-at-full-power` **(chosen)**: The power stands for the energy of one hour. A stove of 6 kW gives at most 6000 Wh in a time step.
- `as-printed`: Wh are compared with W. The numbers are the same, but the units do not agree, so this is not calculated here. A time step is one hour, so the energy of one hour at full power is the same number as the power.

In 2012: Eqs. 1199 to 1201 (p. 711) and 1207 (p. 712) leave it out too.

Status: The text itself settles it.

### Eqs. 1511 and 1513 print Qcef_ch(3;en) in the primary energy for hot water. Is it another quantity?

[Final and primary energy of a boiler room by use and by kind of energy](components/yearly-energy-of-a-generation.yaml), `name-of-the-hot-water-cell` · Eqs. 1511 and 1513, p. 954

- `the-same` **(chosen)**: No. It is the energy for hot water, line 3 of the table.
- `another`: Yes. It is the energy for heating, as the letters ch say.

Status: The text itself settles it.

### What is the highest temperature of a day that stays below 0 °C?

[Highest temperature of the day before](components/yesterdays-highest-temperature.yaml), `day-below-zero` · Eq. 175, p. 187

- `zero` **(chosen)**: 0 °C, because the maximum starts again at 0 every day, as printed.
- `real-maximum`: The real one. The first value of the day then starts the maximum.

In 2012: Eq. 353, p. 257, prints the same 0.

Status: The text itself.

### To which day does the temperature at midnight belong?

[Highest temperature of the day before](components/yesterdays-highest-temperature.yaml), `last-hour-of-the-day` · Eq. 175, p. 187

- `old-day` **(chosen)**: To the day that ends. The maximum is taken first and handed over after that.
- `new-day`: To the day that starts. The handover then comes first.

In 2012: Eq. 353, p. 257, has the same order.

Status: The text itself.

### Must the inlets of all groups first be added up and then shared out?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `share-of-the-zone-inlet` · Eq. (17), Table 26 and Eqs. 147 to 149, p. 150

- `as-printed`: Add the curves of all groups, then give each group its share by the ratio of the flows (Eq. 147) or of the modules (Eqs. 148 and 149). Without any inlet the ratio is 0/0. With the ratio of the modules, air that flows back would follow a mixture of the r of all groups.
- `own-inlet` **(chosen)**: Use a quarter of the inlets of the group itself at each place.

In 2012: Eqs. 256 to 259 and the same two sentences are on p. 185.

Status: Algebra, given that each group keeps its r.

### Is the air drawn out by ventilation a negative number?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `sign-of-the-extracted-air` · Eqs. 154, 156, 159, 163, 165 and 166, pp. 155–156, against Eqs. 167 and 168, p. 157

- `negative` **(chosen)**: Yes. Eqs. 167 and 168 then add it.
- `positive`: No. Eqs. 167 and 168 would then count extracted air as air that enters. The component refuses it.

In 2012: Page 172 has the same convention, and Eqs. 265 to 278, pp. 190–192, the same signs.

Status: Read in other sheets of the same text (6.2 and 13.1). No official answer known.

### Do Eqs. 171 and 172 look at each opening or at the total of the group?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `each-opening-or-their-sum` · Eqs. 171 and 172, pp. 157–158

- `each-opening` **(chosen)**: At each opening. Air that enters windward and leaves leeward counts in both.
- `total-of-the-group`: At the totals of Eq. 169. Only the difference then counts as fresh air.

In 2012: Eqs. 283 and 284, p. 193, are the same.

Status: No official answer known. The previous official text prints the same.

### Which flow through the leaks does H_v_def take?

[The pressure inside a zone and the air it drives through leaks and inlets](components/zone-air-balance.yaml), `flow-in-H_v_def` · The equation numbered (34), p. 156, and Table 21, p. 139

- `as-printed` **(chosen)**: The flow q_m of Eq. 161, summed with its sign over the leaks. Air that leaves counts against air that enters, and the result can be negative.
- `entering-air`: Only the air that enters, which is what must be heated.

In 2012: Eq. 273, p. 191, is the same.

Status: No official answer known. The previous official text prints the same.

### Does the information for the restart after a reduction know about holidays?

[What a zone does in one hour](components/zone-schedules.yaml), `restart-in-holidays` · Eq. 55 and the sentence above it, p. 63, with Table 41, p. 256

- `week-only` **(chosen)**: No. It is the value of the weekly table, also in a week of holidays.
- `with-the-year`: Yes. It is the value that chooses the setpoint, with the weeks of the year in it.

In 2012: Eq. 47, p. 69, is the same.

Status: The equation. No official answer known.

### Does the direction of the wind decide which facades are windward?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `direction-of-the-wind` · Footnote 3 to Table 23, p. 145, with Tables 27 to 29, pp. 151–152

- `fixed-halves` **(chosen)**: No. Half of the leaks of the facades are always windward and half leeward, also in a zone with one facade.
- `by-sector`: Yes. A facade within 60° of the wind is windward and the others are leeward. Not calculated here, because no input gives directions.

In 2012: Tables 27 to 29, pp. 186–187, share the leaks in the same way.

Status: The words of the page.

### Does each group have its own mean height, and so its own row of Table 23?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `height-of-zone-or-group` · The last sentence of p. 145

- `zone` **(chosen)**: No. The height of the zone decides for all its groups.
- `group`: Yes. Not calculated here, because the inputs give only the height of the zone.

In 2012: Page 180 has the same sentence.

Status: The words of the page. No official answer known.

### Does the real slope of the roof choose the column of Table 23?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `slope-of-the-roof` · Table 23 and the note below it, p. 145

- `always-flat` **(chosen)**: No. The column for more than 80° from the vertical holds for every use.
- `real-slope`: Yes. A roof at 45° gets −0.20 and not −0.60 with normal shelter.

In 2012: Page 180 took the column for 30° to 60° for houses and flats, and that for more than 80° for the others.

Status: The words of the page.

### Must flats meet both conditions of the list to count as crossing in winter?

[Wind pressure coefficients and leakage of a zone](components/zone-wind-leaks.yaml), `two-conditions-for-flats` · The list on p. 143

- `both` **(chosen)**: Yes. They cross in the sense of summer comfort, and the inside doors leave a gap.
- `either`: One is enough.

In 2012: Table 22, p. 174, only has an indicator that the user enters.

Status: No official answer known. FAQ RE2020 018 of the ministry (last changed on 7 November 2025) is evidence for the choice, not an answer.
