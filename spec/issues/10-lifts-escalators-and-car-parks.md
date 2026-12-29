# Problems in the official text: Lifts, escalators and car parks

Sheets: 10.1 to 10.4. [Errors](#errors): 7, [Contradictions](#contradictions): 27, [Gaps](#gaps): 9, [Unclear wording](#unclear-wording): 15.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### Which weight does the motor lift while the lift speeds up?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `weight-at-the-start` · The first lines of Eq. 2299, p. 1306, and Eq. 2300, p. 1307

- `as-printed`: The cabin and the counterweight together, G + F(X). It costs energy on the way down and gives it back on the way up.
- `difference` **(chosen)**: The difference between them, G − F(X), as in the lines for steady speed.

Status: Mechanics, with the second lines of the same equations. No official answer known.

### Does a heavy cabin help or hinder while the lift brakes on its way up?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `weight-when-braking` · The last line of Eq. 2300, p. 1307

- `as-printed`: It helps: the term is + (G − F(X)), as on the way down.
- `hinders` **(chosen)**: It hinders: the term is − (G − F(X)), as at steady speed on the way up.

Status: Mechanics, with the line above. No official answer known.

### How long is the part of a trip at steady speed?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `distance-at-steady-speed` · The second lines of Eq. 2299, p. 1306, and Eq. 2300, p. 1307, against Eq. 2291, p. 1306

- `as-printed`: The trip less V²/2a.
- `less-both-ends` **(chosen)**: The trip less V²/a, which is V²/2a for speeding up and the same again for braking.

Status: Algebra, with Eq. 2291. No official answer known.

### How long does the lift keep the power dP1 before the first step of its standby?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `standby-without-a-time` · Four terms of Eq. 2303, p. 1307

- `as-printed`: A share of one second in the whole year: the share is not multiplied by a time.
- `share-of-the-standstill` **(chosen)**: The share times the standstill. By day that is T1 at every stop, but not more than the stop lasts. By night the same for one stop a night.

Status: Units and algebra. No official answer known.

### How long are the nights of a lift that serves several zones?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `mean-night` · Eq. 2296, p. 1306, and the sentence above it

- `as-printed`: The sum of the nights of its zones, each times the part of the trips of that zone that this lift makes.
- `weighted-mean` **(chosen)**: The mean of the nights of its zones, with these parts as weights.
- `weighted-by-load`: The mean with C(i,z) · Qz as weights, the shares of Eq. 2309.

Status: A year has 8,760 hours, and p. 1306 has the word for mean. The weights are our choice. No official answer known.

### What if a lift moves so much that its nights are longer than its whole standstill?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `lift-that-moves-at-night` · Eq. 2297, p. 1306

- `as-printed`: The standstill by day is 0 and the night keeps its length. The two together are then longer than the standstill.
- `shorter-night` **(chosen)**: The night is cut to the standstill.

Status: The equations as printed give more hours than a year has. No official correction known.

### Which mass do the escalators carry in this hour?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `mass-of-an-hour` · Eqs. 2319 and 2321, pp. 1315 and 1316, with Eq. 2320 and the line above it

- `as-printed`: The mass of a mean hour times the share of this hour in the year, M / 8760 · T(h).
- `share-of-the-year` **(chosen)**: The mass of the year times that share.

Status: Algebra, with the lines around Eq. 2320. No official answer known.

## Contradictions

### Is the mean load of a trip 0.2 or 0.4 of the full load?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `mean-load` · Eqs. 2283 and 2284, p. 1305, against Table 317, pp. 1303 and 1304

- `one-direction` **(chosen)**: 0.2, the printed number. Table 317 gives it for each direction.
- `both-directions`: 0.4, which is the printed sum over the loads and both directions.

Status: Settled by Table 317 and Eq. 2283.

### Which of the numbers 13, 75 and 120 belongs to the person, the door drive and the light?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `three-constants` · The list on p. 1300, against Table 309, pp. 1298 and 1299

- `list` **(chosen)**: A person weighs 75 kg, a waiting door drive takes 13 W, and the light stays on for 120 s.
- `table`: A person weighs 120 kg, the door drive takes 75 W, and the light stays on for 13 s.

Status: No official answer known.

### Does the light of the cabin go out while the lift waits?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `timer-of-the-light` · Tempec, p. 1300, and Eqs. 2274 to 2276, p. 1304

- `always-on` **(chosen)**: Not by default. The light is a part of Pti, and Pti does not fall if nothing is known.
- `timer`: Yes, after Tempec. To calculate it, take first-step with Pti as by default, dP1 = Pec and T1 = 120 s.

Status: Settled by the note on p. 1304. What the time is for is not known.

### May the kind of lift be left unknown?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `default-of-the-kind` · Page 1295 against p. 1304

- `other` **(chosen)**: Yes. Then it is other.
- `must-be-given`: No. Refuse a lift of unknown kind.

Status: No official answer known.

### May Cp be left unknown?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `default-of-the-balance` · §10.1.3.3, p. 1304, against pp. 1295 and 1302

- `table` **(chosen)**: Yes. Then it is that of Table 314.
- `must-be-given`: No. Refuse a lift without it, unless it is hydraulic.

Status: No official answer known.

### Is X only 0 or 1, or has it five values?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `load-in-steps` · The line below Eq. 2298, p. 1306, against Table 317, pp. 1303 and 1304, and Eq. 2301, p. 1307

- `five` **(chosen)**: Five: 0, 0.25, 0.5, 0.75 and 1.
- `two`: Two, the empty and the full cabin.

Status: Settled by Eq. 2301.

### Is Emoy the energy of a year in Wh, or that of one trip up and down in J?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `unit-of-the-motor-energy` · Table 309, p. 1298, against Eqs. 2301 and 2302, p. 1307

- `one-round-trip` **(chosen)**: One trip up and one down, in J.
- `year`: The whole year, in Wh, as the table has it.

Status: Settled by Eq. 2302.

### Does the efficiency count once or twice?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `efficiency-once-or-twice` · Eq. 2321, p. 1316, against Eqs. 2311 to 2314, p. 1314

- `once` **(chosen)**: Once, as it stands in the second argument of Eq. 2321.
- `twice`: Twice: in that argument, and again in the formulas of p. 1314.

Status: Physics. No official answer known.

### Is the mass M carried up and again down, or half of it each way?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `up-and-down` · Step 1, p. 1314, and Eqs. 2318 and 2321, pp. 1315 and 1316

- `whole-each-way` **(chosen)**: All of it up, and as much down.
- `half-each-way`: Half of it up and half of it down.

Status: Page 1314 and Eq. 2321 say the chosen option, Eq. 2318 the other. No official answer known.

### In which hours are the escalators at rest?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `when-closed` · Page 1315, and step 4, pp. 1316 and 1317

- `no-traffic` **(chosen)**: When T(h) is 0, so nobody rides.
- `nobody-in-the-zones`: When the timetable of occupation says that all zones with C = 1 are empty.

Status: Settled by p. 1315, if the two timetables agree.

### Which power is left in the closed hours?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `power-when-closed` · Eq. 2322, p. 1317, against step 2, pp. 1315 and 1316, and Table 318, p. 1311

- `Pstandby` **(chosen)**: Pstandby. Give the sum over all machines.
- `Poff`: Poff_m + Poff_d, which can be the power of standby, of waiting for people or of running empty. To calculate it, give this sum as Pstandby and ScVeille yes.

Status: No official answer known. Uncertain.

### Is the default of 88 W for one machine or for the building?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `default-standby` · Eq. 2323, p. 1317, against Table 318, p. 1310

- `building` **(chosen)**: For all escalators together.
- `machine`: For each machine. To calculate it, give 88 W times their number as Pstandby and ScVeille yes.

Status: No official answer known.

### Does a machine that can slow down take the low power also in hours in which people ride?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `slow-speed-with-people` · Eqs. 2312 and 2314, p. 1314, against Table 318, p. 1311

- `always` **(chosen)**: Yes, the low power and the load.
- `only-while-empty`: Only in the part of the hour in which nobody rides. The page does not give this part, so it cannot be calculated.

Status: No official answer known.

### Which of H_m and H_d is the height of the way up?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `heights-swapped` · Table 318, p. 1311, against p. 1316

- `m-is-up` **(chosen)**: H_m.
- `d-is-up`: H_d.

Status: Settled by p. 1316.

### Is an hour of Table 321 named after its start or after its end?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `start-or-end-of-the-hour` · Table 321 and the text above it, p. 1324, with p. 1331

- `end` **(chosen)**: After its end. Column 9 is the hour from 8 to 9.
- `start`: After its start. Column 9 is the hour from 9 to 10, and column 24 the one from midnight to 1.

Status: No official answer known.

### Does IsParamVentilationDefaut = 1 mean that the defaults apply?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `default-flag` · Table 320, p. 1321, against §10.3.3.1, p. 1323

- `one-is-default` **(chosen)**: Yes, 1 is yes and 0 is no.
- `zero-is-default`: No, the defaults apply with 0.

Status: No official answer known.

### Do cars move in the hour that ends at 8?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `eighth-hour` · Table 321, p. 1324, against the line above it

- `table` **(chosen)**: Yes, in homes and shops, as the first column has it.
- `line`: No. From 0 to 8 h there are none, whatever the use.

Status: No official answer known.

### Do the fans of a car park for homes stop on closed days if they have no control?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `closed-days-in-homes` · Eq. 2345, p. 1326, against p. 1319

- `as-printed` **(chosen)**: No. They always run.
- `stop`: Yes, as those with a control.

Status: No official answer known. No effect with NbjO = 1.

### Do the fans run on days on which the sheet on light keeps the car park closed?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `days-without-light` · Table 321 and the text above it, p. 1324, against pp. 1319, 1331 and 1332

- `every-day` **(chosen)**: Yes. Cars move in the same way on every day of the week.
- `only-when-open`: No. Not at weekends for offices, nor on Sundays for shops. To calculate it, give NbjO = 0 on these days.

Status: No official answer known.

### By which area is the electricity shared over the zones?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `which-area` · §10.3.3.7 and §10.3.3.8, p. 1326, against pp. 1323, 1327 and 1333

- `SREF` **(chosen)**: The reference area of the 2020 method.
- `SRT`: S_RT, the area of the 2012 method. To calculate it, give that area.

Status: No official answer known.

### Which zones pay for the car park?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `which-zones` · §10.3.3.8, p. 1326, with pp. 1323 and 1327

- `all-zones` **(chosen)**: All zones of the buildings that share it.
- `zones-of-its-use`: Only those of the use that the car park serves. To calculate it, give only these.

Status: Pages 1326 and 1327 name all zones, and p. 1323 makes a car park for each kind of use. No official answer known.

### May a car park have less than one space?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `less-than-one-space` · Table 320, p. 1321, and Table 322, p. 1328, against pp. 1323 and 1330

- `refuse` **(chosen)**: No. Npl starts at 1.
- `take-one`: It counts as one space. To calculate it, give Npl = 1.

Status: No official answer known.

### Is the hour that is looked up in a range the start or the end of the time step?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `start-or-end-of-the-hour` · §10.4.3.4 and Eq. 2351, p. 1332, against pp. 1330 and 1331

- `start` **(chosen)**: The start. The hour from 9 to 10 is hour 9.
- `end`: The end. The hour from 9 to 10 is hour 10, and the one before midnight is hour 0 of the same day.

Status: No official answer known.

### Is the car park open in the hour that the second number of the range names?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `end-of-opening` · §10.4.3.4, p. 1332, against p. 1331

- `included` **(chosen)**: Yes. {9; 18} runs until 19 h.
- `excluded`: No, as the brackets in the algorithm have it. {9; 18} runs until 18 h.

Status: No official answer known.

### Does the light of an outdoor car park that is closed burn by day too?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `closed-in-daylight` · Eq. 2353, p. 1333

- `as-printed` **(chosen)**: Yes, at full power in every closed hour, if it does not go off.
- `only-when-dark`: No. The need for light counts then too.

Status: No official answer known. No effect with Ex = 0.

### Can the user give the days and the hours in which the car park is closed?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `days-that-are-closed` · Page 1331 against pp. 1327 and 1330

- `none` **(chosen)**: No. NbjO is 1 on every day, and the hours follow from the kind of use. Give 1. NbjO = 0 remains a valid input, for whoever follows the other option.
- `given`: Yes, whole weeks and opening hours. Give 0 on the closed days. The component has no input for the hours.

Status: No official answer known.

### Which zones pay for the car park?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `which-zones` · §10.4.3.9, p. 1333, with pp. 1323, 1326 and 1327

- `all-zones` **(chosen)**: All zones of the buildings that share it.
- `zones-of-its-use`: Only those of the use that the car park serves. To calculate it, give only these.

Status: Page 1327 names all zones, and p. 1323 makes a car park for each kind of use. No official answer known.

## Gaps

### What if the mean trip is too short to reach the nominal speed?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `short-trips` · Eqs. 2299 to 2301, pp. 1306 and 1307

- `same-formula` **(chosen)**: The same formula. The distance at steady speed is then negative.
- `refuse`: The method does not cover such a lift. Refuse it.

Status: No official answer known.

### What about a lift between two levels only?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `two-levels` · Table 309, p. 1297

- `not-covered` **(chosen)**: Refuse it. The table starts at two floors above the lowest stop.
- `count-as-two`: It counts as a lift with one stop more. To calculate it, give netage = 2.
- `count-as-one`: Calculate with netage = 1, below the limit of the table. The component does not do this.

Status: No official answer known.

### Which zones have the short nights of 8 hours?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `what-counts-as-homes` · The sentences above Eqs. 2294 and 2295, p. 1306

- `flats` **(chosen)**: Flats only, use 2.
- `all-lodging`: All uses in which people stay the night: also hotels, homes for the elderly and hospital wards.

Status: No official answer known on this sheet. FAQ RE2020 008 of the ministry (on a page last changed on 20 October 2026) is evidence for the choice.

### What about a lift in a house?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `lift-in-a-house` · Table 310, pp. 1300 and 1301

- `not-covered` **(chosen)**: The method has no number of trips for it. The component does not accept the use 1.
- `as-a-flat`: It counts as a lift in a block of flats. To calculate it, give the use 2.

Status: No official answer known.

### What does a lift use if its zones have no people?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `lift-without-passengers` · Eq. 2307, p. 1308

- `as-printed`: Nothing can be calculated. The equation divides by Tmobh, which is 0.
- `standby-only` **(chosen)**: The standstill, spread evenly over the year.

Status: Algebra.

### What if the timetable puts more than one hour of motion in an hour?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `more-than-an-hour-of-motion` · Eq. 2307, p. 1308

- `as-printed` **(chosen)**: The share of the standstill becomes negative. The total of the year stays right.
- `at-least-zero`: The share is never below 0. The total of the year is then too high.

Status: No official answer known.

### How does a mass per hour and a height give a power?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `mass-on-the-escalator` · Eq. 2321, p. 1316, against Eqs. 2311 to 2314, p. 1314

- `work-of-the-hour` **(chosen)**: The work to lift this mass by this height, divided by the hour and by the efficiency.
- `standing-on-it`: The mass of the whole hour stands on the machine all the time, as M in Eqs. 2311 to 2314 with the slope and the speed. The height does not count.
- `without-the-hour`: The mass times gravity times the second argument of Eq. 2321, taken as W. That is the work of an hour done in one second.

Status: Algebra. No official answer known.

### What is Pslowspeed for the two directions?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `slow-speed-by-direction` · Eqs. 2312 and 2314, p. 1314, and Table 318, p. 1311

- `by-direction` **(chosen)**: One value for the machines up and one for those down, as for Pnoload.
- `one-number`: One number for both. To calculate it, give it twice.
- `one-for-all`: One number for all machines together. To calculate it, give half of it for each direction.

Status: No official answer known.

### What if only some of the machines slow down?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `some-machines-slow-down` · Steps 2 and 4, pp. 1315 and 1316, with Eqs. 2311 to 2314, p. 1314

- `add-up` **(chosen)**: Add up what each machine takes when it is empty. Give Slowspeed yes, and as Pslowspeed the low power of those that slow down plus the Pnoload of the others, for each direction.
- `not-covered`: The method covers only buildings in which all machines are alike.

Status: No official answer known.

## Unclear wording

### Which number of people counts for a zone?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `number-of-people` · Eq. 2280, p. 1305, against Table 309, p. 1296

- `peak` **(chosen)**: The most people that the timetables put in the zone at one moment.
- `nominal`: The nominal density times the area, whatever the timetables. To calculate it, give that number as NB.

Status: Settled by the equation.

### Are the nights of weekends and holidays counted twice?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `nights-at-the-weekend` · Eq. 2295, p. 1306

- `as-printed` **(chosen)**: Yes: 12 hours on each of 365 days, and weekends and nine days in full. Together 7,092 hours.
- `once`: No: weekends and the nine days add only the 12 hours that are not yet counted. Together 5,736 hours.

Status: Eq. 2295 settles it as printed.

### What does a zone that no lift serves add?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `zone-without-a-lift` · Eqs. 2282, 2296 and 2305, pp. 1305, 1306 and 1308

- `as-printed`: Zero divided by zero. Leave such zones out.
- `nothing` **(chosen)**: Nothing.

Status: Settled by the meaning of C(i,z).

### What does ScVeille decide?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `flag-of-the-standby` · Pages 1295 and 1296, and the rules on p. 1304

- `the-rules-decide` **(chosen)**: Nothing. What is known of the five numbers decides, by the rules of p. 1304.
- `all-or-nothing`: With 0 all five numbers take their default, also those that are known. To calculate it, give nothing for veille_connue.

Status: Settled by p. 1304, unless somebody gives 0 together with known numbers.

### What are the units of the height, of gravity and of the acceleration?

[Electricity of one lift in one hour, and the share of each zone](../components/lifts.yaml), `units-of-the-table` · Table 309, pp. 1297 to 1299, against pp. 1300 and 1302

- `list` **(chosen)**: m for the height, m/s² for the two others.
- `table`: m² for the height and m²/s for the two others.

Status: Settled by pp. 1300 and 1302.

### Which number of people counts for a zone?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `number-of-people` · Eq. 2315, p. 1315, against Table 318, p. 1310

- `peak` **(chosen)**: The most people that the timetables put in the zone at one moment.
- `nominal`: The nominal density times the area, whatever the timetables. To calculate it, give that number as NB.

Status: Settled by the equation.

### Does a moving walkway take Pnoload in every hour?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `moving-walkway` · Eq. 2325, p. 1317

- `same-model`: Only in the open hours. In the closed ones it is at rest like an escalator, and if it slows down it takes Pslowspeed.
- `every-hour` **(chosen)**: Yes, day and night. To calculate it, give Pnoload as Pstandby.

Status: No official answer known.

### Which table holds the trips per person?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `which-table-of-trips` · Page 1313, which names Table 311

- `table-310` **(chosen)**: Table 310, in the sheet on lifts.
- `table-311`: Table 311.

Status: Settled by the two tables.

### What is NBVz in the share of a zone?

[Electricity of the escalators of a building in one hour, and the share of each zone](../components/escalators.yaml), `share-of-a-zone` · Eq. 2324, p. 1317

- `trips-of-the-zone` **(chosen)**: BVz · NBz, the trips of its people in a year.
- `trips-of-the-hour`: The trips in this hour, BVz · NBz · Uz(h).

Status: Settled by that sentence.

### What is rounded up when there are spaces for motorcycles?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `rounding-up` · Page 1323

- `motorcycles` **(chosen)**: Only the number that the motorcycles give. Then add the spaces for cars.
- `total`: The sum of all spaces.

Status: Page 1323 settles it: the rule stands in the line on motorcycles and rounds « le nombre de places ainsi obtenu ».

### What if the car park needs more air than the fans give at their second speed?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `more-air-than-the-fans-give` · Eq. 2342, p. 1325

- `as-printed` **(chosen)**: The power goes on rising with the air, above that of the second speed.
- `full-speed`: The fans run at their second speed all hour, and no more.

Status: Eqs. 2341 and 2342 settle it as printed. The page has no limit.

### How long do the fans of homes run for each car that moves, if they have a control?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `time-for-each-movement` · Eq. 2343, p. 1326, with p. 1319

- `whole-hour` **(chosen)**: One hour at 600 m³/h for each movement.
- `while-it-moves`: Only as long as the engine runs, about a minute.

Status: Settled by Eq. 2343.

### What is the ratio Effvent of 0.5?

[Electricity of the fans of a car park in one hour, and the share of each zone](../components/car-park-fans.yaml), `mean-or-maximum` · Table 320, p. 1322, with Eq. 2337, p. 1325

- `mean-over-maximum` **(chosen)**: The mean amount of gas in the car park divided by the highest.
- `maximum-over-mean`: The highest divided by the mean, as the table says. The number 0.5 and the equation that divides by it are printed and stay as they are, so the result is the same.

Status: Settled by the number. No effect on the result.

### Does detection work in the hour that the second number of its range names?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `end-of-detection` · Eq. 2351, p. 1332, and Table 322, p. 1328

- `included`: Yes, as for the opening hours. {20; 23} runs until midnight.
- `excluded` **(chosen)**: No, as the open bracket has it. {20; 23} runs until 23 h.

Status: Eq. 2351 as printed. No official answer known.

### Can {0; 0} be a range of one hour?

[Electricity of the light of a car park in one hour, and the share of each zone](../components/car-park-light.yaml), `first-hour-of-the-day` · Page 1331, which has {0; 0} for no detection

- `like-any-range` **(chosen)**: It follows the rule of every range. It has no hour, because the second number does not count. The hour from midnight to 1 is {0; 1}. With the option included of end-of-detection, {0; 0} with yes is that hour.
- `never-a-range`: {0; 0} is never a range. This makes a difference only with the option included of end-of-detection.

Status: The equation settles it. It makes no difference with the chosen readings.
