# Problems in the official text: Electric lighting

Sheets: 7.1 and 7.2. [Errors](#errors): 8, [Contradictions](#contradictions): 17, [Gaps](#gaps): 8, [Unclear wording](#unclear-wording): 5.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### Does the division by 1000 give the electricity in Wh?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `unit-of-the-consumption` · Eq. 789 and the formulas below it, p. 500, against Table 77, p. 477

- `as-printed`: Divide, and take the number as Wh. The lamps then use a thousandth of their power. A lit home of 100 m² uses 0.09 Wh in a dark hour, and its lamps give off 0.09 Wh of heat.
- `watt-hours` **(chosen)**: Do not divide. The number is in Wh for the hour, that is the average power in W.
- `kilowatt-hours`: Divide, and take C_ECL_GR in kWh. The two heats must then be multiplied by 1000 before Eqs. 346 to 348 add them to powers in W. The electricity and the heat are those of watt-hours, in another unit. A name has one unit here, so this option has no formula.

In 2012: Eq. 860, p. 491, has the factor 1/1000, and Table 74, p. 484, gives the electricity in kWh, which agree. It gives the heats in Wh, although p. 502 makes them half of that number without a factor. The 2020 table changed kWh to Wh and the formula kept the division.

Status: No official answer known for 2020. The previous official text prints the same formula with a result in kWh. Its power per m² was higher, 1.4 W/m² (p. 501).

### Is the sum of the three parts of the daylight divided by the floor area once more?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `division-by-the-area` · The sentence that introduces Einat(2), p. 484, against the formulas around it

- `once` **(chosen)**: Each part is already divided by the area. Einat_2 is their sum, which is the formula in bold with K1vn, K2vn and K3vn.
- `twice`: The sentence writes 1/Aeclnat2 × (the three parts). That gives lux per m², so its units do not close and it cannot be calculated here.

In 2012: Eq. 857, p. 489, is another formula for the daylight. It divides by the area once.

Status: Units and algebra.

### Which numbers stand for the halls (Circulation Accueil) of a building with changing rooms (use 18) in Table 78?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `damaged-numbers` · Table 78, p. 489

- `as-printed`: The table prints 0?75 and 0?7 for the controls 2 and 3. These are no numbers.
- `with-a-comma` **(chosen)**: 0.75 and 0.70. The question mark stands for a comma.

Status: No official answer known.

### Does the division by 1000 give the electricity in Wh?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `unit-of-the-consumption` · Eq. 787, p. 486, against Table 77, p. 477

- `as-printed`: Divide, and take the number as Wh. The lamps then use a thousandth of their power, and so little heat comes from them.
- `watt-hours` **(chosen)**: Do not divide. The number is in Wh for the hour, that is the average power in W.
- `kilowatt-hours`: Divide, and take the number as kWh. The heat must then be multiplied by 1000 before it is added to the other gains. The electricity and the heat are those of watt-hours in another unit. A name has one unit here, so this option has no formula.

In 2012: Eq. 860, p. 491, has the factor 1/1000, and Table 74, p. 484, gives the electricity in kWh, which agree. The table of 2020 has Wh and the formula kept the division.

Status: No official answer known for 2020. The previous official text prints the same formula with a result in kWh.

### Is the sum of the three parts of the daylight divided by the floor area once more?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `division-by-the-area` · The sentences that introduce Einat(1), p. 483, and Einat(0) and Einat(2), p. 484, against the formulas around them

- `once` **(chosen)**: Each part is already divided by the area. Einat is their sum, which is the formula in bold with the three coefficients.
- `twice`: The sentences write 1/Aeclnat × (the three parts). That gives lux per m², so the units do not close.

In 2012: Eq. 857, p. 489, is another formula for the daylight. It divides by the area once.

Status: Units and algebra.

### What does a dimmer, or a control that switches off at a threshold, do in a room that needs less than 100 lux?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `needs-below-100-lux` · Points B, D and E of Table 79, pp. 496 and 497

- `as-printed`: Point B, at 100 lux, comes after point E or D, at the light that the room needs. No curve goes through the points in this order, so there is nothing to calculate.
- `at-the-light-needed` **(chosen)**: The lamps are on up to the light that the room needs. Above it a dimmer goes to its lowest power, up to twice that light, and the control that switches off switches off.
- `not-before-100-lux`: Point B holds. The lamps are fully on up to 100 lux. From there on the rest of the curve counts.

In 2012: Table 76, p. 499, has the same points, and p. 496 the same words. All rooms needed 100 lux or more, so the question did not arise.

Status: No official answer known.

### In which unit is the energy of the year?

[Electricity for the light of halls and stairs in a block of flats](../components/light-of-common-parts.yaml), `watt-hours-or-kilowatt-hours` · Eq. 794, p. 503, against its heading and Table 80, p. 502

- `as-printed`: As the equation stands, without a factor. The number is then in watt-hours.
- `kilowatt-hours` **(chosen)**: Divide by 1000.

Status: Shown from the units. No official answer known.

### How many hours does the year have?

[Electricity for the light of halls and stairs in a block of flats](../components/light-of-common-parts.yaml), `first-hour-of-the-sum` · The sum from 0 to 8760 in Eq. 794, p. 503

- `as-printed`: The numbers 0 to 8760 are 8,761 hours. To calculate it, pass one hour more.
- `hours-of-the-year` **(chosen)**: 8,760 hours.

Status: Shown by counting. No official answer known.

## Contradictions

### Which curve gives C2 in a dwelling with a manual switch?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `curve-for-dwellings` · The points on p. 501 against Table 79, p. 496

- `points-of-the-dwelling-section` **(chosen)**: The points printed in §7.1.3.6.2, with G at 200 lux and 0.05.
- `table-79`: The points of Table 79 for a manual switch (Grad_ecl = 1), with G at 700 lux and 0.3. The heading above the points on p. 501 refers to that table.

In 2012: Page 501 prints the same points for dwellings, with a figure, and also refers to the general table.

Status: No official answer known for 2020. The previous official text prints the chosen points.

### Does I_ecl = 1 mean that lighting is allowed or that it is not?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `meaning-of-the-lighting-index` · Table 77, p. 475, against Table 31, p. 162

- `one-is-allowed` **(chosen)**: 1 is an hour in which the lamps may be on, as Table 77 says.
- `zero-is-allowed`: Table 31 describes 0 as unoccupied with lighting allowed, and 1 as occupied with lighting not allowed. The lamps are then on when nobody is there.

In 2012: Table 31, p. 197, has the same two lines, and p. 482 agrees with Table 77. Eq. 860, p. 491, multiplies the power by I_ecl, so 0 means no lighting.

Status: No official answer known for 2020. The previous official text has the chosen meaning in its equation.

### Which type number do the windows of a dwelling have?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `type-of-window` · Pages 475, 482 and 484 against p. 220 and Table 76, pp. 471–472

- `type-2` **(chosen)**: Type 2, the windows of rooms of ordinary volume. Their light is Flt1(2), Flt2(2) and Flt3(2), and Eq. 784 applies. Roof windows of a dwelling are among them (pp. 277 and 495), although p. 484 speaks of vertical ones.
- `type-1`: Pages 220 and 471 give type 1 to the windows of ordinary rooms. Read with the formulas of p. 483, their light would count as that of roof windows spread evenly over a large hall. The input names keep their 2 here.

In 2012: The light has no types there (Table 74, p. 482). It does not help.

Status: No official answer known.

### Does the power of 1 W/m² also hold in Th-C and Th-D?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `power-outside-Th-B` · §7.1.3.1, p. 481, against §7.1.3.2, pp. 481–482

- `in-every-calculation` **(chosen)**: 1 W/m² in Th-B, Th-C and Th-D.
- `declared-power`: Eq. 781 stands under the heading for Th-B. Under the heading for Th-C, rooms that are not shops or offices have their lighting as input data. The lamps of a dwelling would then be declared. Pass that power in Th-C and Th-D, and 1 in Th-B. The page does not say whether it is the installed power: p. 500 counts a tenth of that as in use at once.

In 2012: Eq. 852, p. 486, for Th-B and p. 501 without a restriction print one value, which was 1.4 W/m². The structure is the same.

Status: Pages 473 and 500 say the chosen option. The heading on p. 481 speaks for the other. No official answer known.

### Which power counts in the sales area of a shop if its fixed lamps are weak?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `weak-lamps-in-a-shop` · Page 474, with p. 476, against §7.1.3.2.2, p. 481

- `at-least-4.5` **(chosen)**: That of the project, and at least 4.5 W/m². The values of p. 474 have no effect.
- `added-lamps-below-20`: Below 20 W/m² people add lamps, as in an office. No page says how many.

Status: The text itself settles it.

### A room is deeper than daylight reaches, and all its lamps have one common control. Which share of it has access to daylight?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `deep-room-with-a-common-control` · The rules for Ratio_ecl_nat, pp. 491 and 492, against the formulas for an undivided control, pp. 494 and 495

- `none`: 0. The part near the window counts only if its lamps have a control of their own. The lamps then never follow the daylight.
- `part-near-the-window` **(chosen)**: The part that lies near enough to the window, whatever the control. The formulas for an undivided control then lower the daylight for the whole room.

In 2012: Page 497 has the same two rules, and p. 498 also has a formula for a common control and a share between 0 and 1.

Status: No official answer known.

### Does a clock that switches the lamps (Gest_ecl = 2) use electricity while they are off?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `clock-that-needs-power` · The condition before Eq. 787, against the list of controls, both p. 486

- `False`: Pecl_aux is 0 for the controls 0, 1 and 2, if the daylight has no control either.
- `as-declared`: Only without any control is it 0. A clock counts as declared.

In 2012: Page 491 joins the two lines of the condition with “ou”, where 2020 has “et”. For a clock without a control by daylight both give 0, and p. 492 says for control 2 once more that Pecl_aux is 0. That remark is gone in 2020, and the list of devices with its clocks is new.

Status: No official answer known for 2020.

### Which area divides the light of a hall without evenly spread roof windows?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `area-of-a-hall` · Einat(0), pp. 483 and 484, against the two areas on p. 482 and the remark on p. 485

- `as-printed`: Aeclnat01, also in such a hall. Page 482 fills it only for a hall with evenly spread roof windows, and p. 485 says that one of the two areas is 0 if the other is not. Without an area there is no daylight, and the lamps stay on all day.
- `area-of-its-own` **(chosen)**: Aeclnat0, which p. 482 defines for this hall. A group has only one of the two, so here they have one name.

Status: Page 478 gives Aeclnat01 for windows of type 0 or 1, and pp. 482 and 485 give this hall an area of its own. The number is the same. No official answer known.

### Does the control add to the lamps in an hour in which they are on for a part of the time?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `lamps-and-control-together` · Eq. 787 against the two contributions above it, p. 486

- `the-larger-of-the-two` **(chosen)**: No. The larger of the two counts, as Eq. 787 prints.
- `each-for-its-time`: Yes. The lamps count for the time that they are on, and the control for the time that they are off, as the words above the equation say.

In 2012: Eq. 860, p. 491, has a maximum too. In its first term the control is added in hours without people only, where both options give the same.

Status: No official answer known for 2020. The previous official text has the same result.

### Is the control of a room with Fr_Grad_ecl = 0 divided?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `undivided-control-of-homes` · Table 77, p. 476, against “Si Fr_Grad_ecl,l = 1 … Sinon”, pp. 494 and 495

- `undivided` **(chosen)**: No. Table 77 describes 0 as undivided, for homes.
- `divided`: Yes. The two pages treat only 1 as undivided, and everything else as divided.
- `refused`: Neither. The number belongs to homes, so it is not allowed here.

In 2012: Page 498 prints 0 for undivided, and “Sinon” for the rest. The numbers moved in 2020.

Status: No official answer known.

### What is compared if a group has large rooms and ordinary rooms?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `large-and-ordinary-rooms` · Eq. 785, p. 485, with Eqs. 783 and 784, p. 483

- `sum` **(chosen)**: The sum of the daylight in both, as printed.
- `ordinary-rooms`: That of the ordinary rooms alone.

In 2012: Eq. 858 (p. 490) has one Einat, without the three kinds of windows.

Status: No official answer known. It informs only.

### Is daylight exactly at the threshold enough?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `exactly-enough` · Eq. 785, p. 485, against the sentence above it and p. 477

- `yes` **(chosen)**: Yes. The equation prints ≥.
- `no`: No. The words say that it must pass the threshold.

In 2012: Eq. 858 (p. 490) and its sentence are the same.

Status: No official answer known. It hardly ever happens.

### How does a large room count in the part of the floor with daylight?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `each-room-once` · Taux_eclnat, p. 485, with the three areas of p. 482

- `once` **(chosen)**: Once. Each of the three areas holds the rooms of its own kind, and every group has this part.
- `in-every-area`: In each of the areas, because all three sums run over the whole group. The part can then be more than 1.
- `only-with-large-rooms`: Only a group with large rooms has this part, as the words « Si baie de Type 1 et ou 0 » before the formula say.

In 2012: Page 490 has one area, without kinds of rooms and without the condition.

Status: No official answer known. It informs only.

### Does daylight reach the whole floor of a large room without evenly spread roof windows?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `part-of-a-large-room` · Ratioecl_nat, p. 482, with Table 77, p. 476, and pp. 491 and 494

- `as-described` **(chosen)**: As much as the project says. Only evenly spread roof windows, alone or with others, make it the whole floor.
- `always-whole`: Always the whole floor. To calculate it, pass 1.

Status: Page 494 settles it.

### Is the second share the part of a deep room with daylight or without it?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `back-of-a-deep-room` · Tauxfond_local, p. 485, against Table 77, p. 477

- `without` **(chosen)**: Without. It is the back of the room, as the formula gives it.
- `with`: With, as the words above the formula say.

In 2012: Page 490 has the same formula, with nearly the same words.

Status: The formula settles it.

### Do the correction factors t_occ reduce the light?

[Electricity for the light of halls and stairs in a block of flats](../components/light-of-common-parts.yaml), `factors-without-an-equation` · Table 80, p. 502, against Eq. 792, p. 503

- `not-used` **(chosen)**: No. The equation has only the two values for mobility.
- `as-further-factors`: Yes, both multiply the energy of the hour.

Status: The equation, supported by Annexe II. No official answer known.

### Is the energy of the year divided by the area of the building or by that of the zone?

[Electricity for the light of halls and stairs in a block of flats](../components/light-of-common-parts.yaml), `area-of-the-year` · Eq. 794, p. 503, against Table 80, p. 502

- `building` **(chosen)**: That of the building. The values of all zones then add up to that of the building.
- `zone`: That of the zone. The value is then the same for all blocks of flats with the same timetable.

Status: The equation. No official answer known. It changes only this result, not the balance of the building.

## Gaps

### Are the lamps of 7.1 counted over the whole group, circulation areas included?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `rooms-of-a-dwelling` · §7.1.3.6.2, p. 500, against p. 60 and sheet 7.2, p. 502

- `the-whole-group` **(chosen)**: The group counts as one room with the area A_gr. Several rooms with these values give the same results if their shares add up to 1, which the text does not state.
- `without-the-circulation`: Page 60 divides collective housing into a dwelling room and a circulation room, and sheet 7.2 calculates the lighting of halls and stairs apart. If a group contains such areas, leave them out here. Their share is not an input, so the option cannot be calculated here.

In 2012: Page 501 gives one set of values in the same way, for use with the sum over rooms of Eq. 859, p. 491. It does not settle the question.

Status: No official answer known. Open for collective housing whose group contains circulation areas.

### Which lamps does a bedroom of a hotel or a care home have outside the Bbio?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `conventional-bedrooms` · Pages 18 and 473, against §7.1.3.2, pp. 481 and 482

- `as-in-the-Bbio` **(chosen)**: Those that the sheet prints for the Bbio, for every use but homes. A bedroom needs 70 lux, so 1.4 W/m², with a switch and a clock.
- `as-declared`: Those of the project, as for all rooms that are not offices or shops (p. 482).

In 2012: Pages 486 and 487 print values for these bedrooms, the same in the Bbio and in C. 4 W/m² in schools, homes for young workers, student housing and care homes, 4.65 W/m² in hotels, and a switch only. The text of 2020 dropped both lists and kept the sentence. Its numbering goes from §7.1.3.2 to §7.1.3.2.2, and the part with the missing number is §9.1.3.2.1 of 2012, on these bedrooms.

Status: No official answer known.

### Do the minimum for shops and the lamps added in offices also count in Th-D?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `power-in-summer-comfort` · The heading of §7.1.3.2, p. 481, which names Th-C only

- `as-in-the-energy-use` **(chosen)**: Yes. Th-D takes the same lamps as Th-C.
- `as-declared`: No. Th-D takes the power as declared, except in the bedrooms that have the power of the Bbio.

In 2012: The heading on p. 486 names Th-C only, too.

Status: No official answer known.

### Which values has the service room of a university (use 7)?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `service-room-of-a-university` · Table 78, p. 488, against the rooms of use 7 on p. 24

- `as-printed`: Table 78 has no row for it, so such a room cannot be calculated.
- `as-in-other-uses` **(chosen)**: Those of the service rooms in all other uses.

Status: No official answer known.

### What holds in an hour whose lighting index lies between 0 and 1?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `hour-with-light-in-part` · Eq. 788, p. 487, with Eq. 54, p. 63, and the workbook to which p. 1409 refers

- `in-proportion` **(chosen)**: The lamps are allowed for that part of the hour. With 0.5 they use half as much as in a whole hour.
- `a-whole-hour`: Every value above 0 is an hour in which light is allowed, and counts as a whole one.
- `not-allowed`: Only 1 allows light. With 0.5 the lamps stay off.

In 2012: Eq. 860, p. 491, multiplies the power of the lamps by the index.

Status: No official answer known for 2020. The previous official text has the chosen product.

### Which value holds if the daylight is exactly at a threshold?

[Artificial lighting of a group in a building that is no home](../components/artificial-lighting-of-other-uses.yaml), `exactly-at-a-threshold` · Points C, D, F, H and I of Table 79, pp. 496 and 497

- `before-the-step` **(chosen)**: The one before the step. The lamps go off above the threshold.
- `after-the-step`: The one after the step.

In 2012: The same table, p. 499.

Status: No official answer known.

### How does an hour count whose lighting index lies between 0 and 1?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `hour-with-light-in-part` · Eq. 785, p. 485, with Eq. 54, p. 63, and the workbook to which p. 1409 refers

- `in-proportion` **(chosen)**: For that part among the hours with light allowed, and for the rest among those without.
- `a-whole-hour`: As a whole hour in which light is allowed.

In 2012: Eq. 858 (p. 490) prints 0 and 1 only.

Status: No official answer known. It informs only.

### What is the share if light is never allowed by day?

[Hours of the year in which daylight is enough in a group of rooms](../components/daylight-autonomy.yaml), `never-used-by-day` · Taux_occ_einat_sup, p. 485, which then divides 0 by 0

- `zero` **(chosen)**: 0.
- `none`: None. The formula divides 0 by 0.

Status: No official answer known.

## Unclear wording

### Do C1 = 0.9 and full access to daylight (Ratio_ecl_nat = 1) also hold in Th-B?

[Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `values-missing-from-Th-B` · §7.1.3.1, p. 481, against §7.1.3.6.2, p. 500

- `the-values-of-page-500` **(chosen)**: Yes. Page 500 completes the list for Th-B, and the two lists serve every calculation.
- `declared-share-divided`: The share of each room that daylight reaches is declared. Page 495 knows one kind of undivided control, Fr_Grad_ecl = 1, and treats every other value as divided, so the 0 that p. 481 gives to dwellings too. The two parts of a room then have their own C2. The group is one room here, so this takes one share for all of it. Pass 1 in Th-C and Th-D, where p. 500 holds.
- `declared-share-undivided`: The share is declared, and 0 means undivided, as Table 77 (p. 476) says. The darker part then sets C2 for the whole room (p. 495, Fr_Grad_ecl = 1). The same input, in the same way.

In 2012: Page 486 gives the power for Th-B and no other value for dwellings, and p. 501 gives C1 = 0.9 and the share 1. The gap is the same.

Status: Pages 473 and 500 settle it.

### What does an office without fixed lamps get, if nobody gives their efficiency?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `office-without-fixed-lamps` · Ecl_immo_projet, §7.1.3.2.3, p. 481

- `as-printed`: The formula divides 0 by 0, so there is no result.
- `no-light-from-no-lamps` **(chosen)**: No lamps give no light. People add lamps for all the light that the project asks for.
- `nothing-added`: Without an efficiency nothing is added, and the office has no light.

Status: Page 481 settles it: added lamps supply what the fixed ones do not.

### How much light does a meeting room in an office building need?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `meeting-room-in-an-office-building` · Table 78, use 3, p. 488

- `as-printed` **(chosen)**: 50 lux.
- `like-other-meeting-rooms`: 500 lux, as in the table of 2012.

In 2012: Table 75, p. 493, has 500 lux.

Status: Followed as printed. No official answer known on whether the number was meant.

### For which part of the time are the lamps in the rest room of a primary school on, with a switch only?

[Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `rest-room-of-a-primary-school` · Table 78, use 4, p. 488

- `as-printed` **(chosen)**: 0.60. With a switch and a clock it is 0.75.
- `like-other-rooms`: 0.80, as in the table of 2012.

In 2012: Table 75, p. 493, has 0.80.

Status: Followed as printed. No official answer known on whether the number was meant.

### Is the power 2.19 W for each m², or 2.19 times the reference area?

[Electricity for the light of halls and stairs in a block of flats](../components/light-of-common-parts.yaml), `power-per-square-metre` · Eq. 791, p. 503, which prints 2,19 W/m².SREF, against Table 80, p. 502

- `for-each-square-metre` **(chosen)**: 2.19 W for each m² of reference area. SREF belongs to the unit.
- `times-the-area`: 2.19 times SREF. Eq. 792 then multiplies by the area once more.

Status: Settled by Table 80 and Annexe II.
