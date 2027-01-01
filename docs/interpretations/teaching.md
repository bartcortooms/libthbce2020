# Teaching

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio is calculated for primary schools (4), secondary schools (5), buildings for higher education, research and teaching of an unusual kind (7, « enseignements atypiques »), and school canteens with one meal a day (26) or three (27). They also have a DH ([below](#dh-of-teaching)) and a Cep ([below](#cep-of-teaching)), canteens with [numbers of their own](#dh-and-cep-of-school-canteens). **No study has checked schools and canteens.** The Bbio and the DH of [one building](../validation.md#a-building-for-higher-education-dh-predicted-first) of use 7 have been compared, and [its Cep](../validation.md#a-building-for-higher-education-cep-predicted-first) agrees with the file. `importRsee` opens study files of uses 4, 5 and 7. A canteen is declared.

## Bbio of teaching

- **AMB-471 · Timetables of teaching** (§4.1.3 and chapter 15). The people, setpoints, air, light and equipment of uses 4, 5 and 7 are data, [written](../../src/method/core/internal-gains/teaching-timetables.ts) by [a tool](../../tools/timetables.py) from the ministry's [workbook](../sources.md) with the numbers that it stores. The Bbio of [one study](../validation.md#a-building-for-higher-education-bbio-predicted-first) of use 7 has been compared. No study has checked primary and secondary schools (uses 4 and 5). Their holidays, summer and rooms are tested with values derived by hand from the table of §2.1.1.3 and the sheets.
  - *The same reading as offices.* The tool and the calculation on its data give the timetable of offices, which was written by hand, in every hour of the year.
  - *Two oddities in the sheets of schools*, kept as they are. In use 4 the heating has the setpoint of a long absence on Friday from 16 to 17 h, while people are there and the cooling is at its normal setpoint. In the third week of December both uses have the setpoints of a long absence, with air and light as in a week of lessons. Use 5 also has its people then, and use 4 has none.
  - *Editions.* Chapter 15 of the 2021 edition printed these tables in full. Those of schools that we could read there have the numbers of the workbook, to within 0.002. So the data serve permits before 2026 too.
  - *Doubt:* small for use 7, medium for schools until a study has checked them. *Effect of the oddities:* small, and none on use 7.
- **AMB-472 · Rounded shares of rooms in offices.** The offices here have rooms of 0.605, 0.105, 0.256 and 0.035 of the floor, as the edition of 2021 prints them in chapter 15, which adds up to 1.001. The workbook has 0.6047, 0.1047, 0.2558 and 0.0348, and 0.11111 where the offices have 0.111. The offices keep their numbers.
  - *Effect:* 0.1 % less heat of people and 0.03 % less of equipment with those of the workbook. The Bbio of the invented office of the tests goes from 125.349 to 125.345.
- **AMB-473 · Kinds of rooms in a study file.** A lighting record has a number for the kind of room (`Locaux_Universite`), which the published format does not explain. We read 0 to 7 in the order of the rooms of chapter 15: office, circulation, classroom, library, lecture hall, computer room, meeting room and toilets. Any other number is refused.
  - *Why.* Tableau 78 has the same rooms in another order. This was chosen from the inputs of the one file that we have seen, before its results were read. The light that each record asks for (`Eiproj`) agrees with the order of chapter 15 for all five kinds in it: 500 lux in offices, 300 in classrooms and meeting rooms, 200 in toilets and 100 in circulation. With the order of Tableau 78, classrooms would have 500 lux and a lecture hall 100. In offices both orders are the same.
  - *What the format adds.* It lists the numbers that exist for each use. There are as many as chapter 15 has rooms, in offices (4) and in all three uses of teaching. For use 7 there is a number 8 too, for the last room there, the service room. Tableau 78 has no light for it in this use, so it is refused.
  - *Schools.* No file has shown their numbers. In secondary schools (`Locaux_Secondaire_Jour`) the format has 0 to 8, by the same reading: office, circulation, classroom, meeting room, documentation centre, staff room, computer room, conference room and toilets. In primary schools (`Locaux_Enseignement_Primaire`) it has 0, 1, 2, 3, 5 and 6. The six rooms in order would be office, circulation, classroom, meeting room, rest room (5) and toilets (6). The light in the first file has to confirm it.
  - *Doubt:* small for these five, medium for the library, the lecture hall and the computer room. The light of that study then agrees within 2 %, which fits this order but does not prove it. *Effect:* a few points of Bbio at most, through the light.
- **AMB-474 · Highest Bbio, Cep and Cep,nr of higher education** (annex to article R. 172-4, II.I, III.I and III.I.7). `higherEducationBbioCeiling` gives 122 points with the terms for the place and, in category 3 of external constraints, for noise. The use came with décret 2026-16, so there is no maximum for a permit before 1 May 2026, and the import refuses such a file.
  - *Cep and Cep,nr* (II.II and III.II.7). `cepCeilingsOf` gives 112 and 102 kWh/m² with one term for the place. The area changes nothing. The category has a row of zeros for 1 and 2, and for 3 it has 0.05 in H2d and H3 and 0 elsewhere.
  - *Doubt:* none for the values.
- **AMB-475 · Shutters and blinds of teaching** (§5.9.3.3.1, Figures 34, 37, 40, 43, 45 and 47, pp. 195 to 206). By day they are those of offices. At night they differ: without people a Venetian blind closes to 90 %, and one that works by itself is overruled to 20 % (shutters), 15 or 10 % (roller blinds). Seven of ten bays are in rooms with people, against half in offices. As in offices, an hour without people is always one of the night (AMB-360): the timetable has no absence between two hours with people on one day.
  - *Doubt:* small.
- **AMB-477 · Light in passage rooms and toilets with hardly any daylight** (§7.1.3.6, Eqs. 787 and 788, pp. 486 to 497, and Tableau 78, p. 488). Their lamps burn in full while the building has people, as in offices. In the one study of teaching this agrees with the file. In three studies of offices our light by the text is about 20 % too high, and those rooms seemed to be the reason at first ([comparison](../validation.md#a-fifth-office-and-light-where-daylight-hardly-reaches)).
  - *What the text has.* Toilets are the same in both uses: 200 lux, and C1 = 0.65 with the control that the Bbio fixes. Circulation has 100 lux in both, but C1 is 0.55 in teaching and 0.75 in offices. The rule for daylight, the hours of light (those with people) and the absence of people in these rooms (chapter 15) do not differ.
  - *What that leaves open.* The other C1 for circulation makes its light 27 % lower in teaching, as printed. It cannot explain `rset-n`, whose rooms without daylight are toilets. The halls of `rset-am` have full daylight, so it says nothing about dark halls.
  - *Doubt: medium* for offices, small for teaching. *Effect:* about 20 % of the light in those three studies. The cause was probably another one. The rooms that daylight does reach got too little of it here ([AMB-510](offices.md#bbio-of-offices)).
- **AMB-478 · Rooms of schools and their light** (Tableau 78, p. 488). The rooms of uses 4 and 5 have the light and the C1 of their own rows, for a switch with a clock, which the Bbio fixes. `REST_ROOM` is « Salle de repos », `STAFF_ROOM` « Salle des professeurs », `LIBRARY` « Centre de documentation » and `MULTIPURPOSE_ROOM` « Salle de conférence / Salle polyvalente ». A room that the table does not give a use is refused there.
  - *Misprint.* The edition of 2026 gives a rest room in a primary school C1 = 0.60 with a switch alone, below the 0.75 with a clock. The edition of 2021 has 0.80. The Bbio does not use this cell, but the DH does (AMB-485).
  - *Doubt:* none for the Bbio.
- **AMB-479 · Highest Bbio, Cep and Cep,nr of schools** (annex to article R. 172-4, II.I, III.I and III.I.4). `schoolBbioCeiling` gives 68 points with the terms for the place and for a small area, for permits from 1 July 2022. The values are the same in the four editions of the annex since 2022. Noise and the category of external constraints change nothing.
  - *Area.* The terms take the useful area of all parts of the building with that use, up to 1000 m².
  - *Cep and Cep,nr* (II.II and III.II.4). `cepCeilingsOf` gives 72 kWh/m² for the Cep of both schools, and for the Cep,nr 65 in a primary and 63 in a secondary school. To the term for the place it adds (12.5 − 0.025 S) / Cep,nr_maxmoyen up to 500 m², also for the Cep, and 0.05 in category 2. The table has no category 3, as that of the DH (AMB-485), so we refuse a school in it here.
  - *Doubt:* none for the values. All 285 zones of schools in the national database have the same three maxima ([comparison](../validation.md#the-legal-limits-against-the-national-database)).
- **AMB-480 · Schools in July and August** (§2.1.1.3 and chapter 15). The table of §2.1.1.3 (p. 23) says « occupé à 50 % ». The sheets put the half in the people and equipment of the rooms. The zone itself counts as occupied, so it has the full air, light and setpoints of a week of lessons. We follow the sheets.
  - *Why.* Eq. 49 knows only a zone with or without people, and the sheets are the detail of that table.
  - *Doubt:* small. *Effect:* on the needs of schools in those two months.
  - *31 December.* The conventional year has 52 weeks, which is 364 days. Day 365 comes after them, so the factors for holidays do not reach it. It counts as a normal day of school after an empty week, and we keep it so. In two invented schools the highest hour of heating of the year falls in the heating up for that day. It is 0.6 % above the next highest in a primary school and 3.5 % above it in a secondary school. That last day takes 4 to 5 % of the heating of the year.
- **AMB-483 · School canteens** (§4.1.3, chapter 15, Tableau 56-1, Tableau 78 and Figures 34, 37-1, 40-1 and 43-1). Uses 26 and 27 have timetables from the same [workbook](../sources.md) as teaching (AMB-471), the rows of their own in each table and the blinds of the family of restaurants. A canteen is a zone of its own, so beside a school it is another [part of the building](../parts.md#declare-the-boundary).
  - *Rooms.* `RESTAURANT` is « Salle restaurant », `KITCHEN` « Cuisine » and `SERVICE_ROOM` « Local service ». The first two have C1 = 1, so no control lowers their light.
  - *What the sheets leave out.* The kitchen has no people, and nothing gives heat or water there. The heat of cooking is not in the Bbio.
  - *Holidays.* The canteen is closed all of July and August, when a school counts as half full (AMB-480). In the first week of November and the third of December the canteen has people while a primary school has none. We keep both as they are.
  - *Three meals a day.* Air, light and setpoints run one hour ahead of the people, so in the last hour of each period people sit without light and with the least air. The printed table of chapter 15 says the same. From 15 to 16 h nobody is there, and blinds then have the state of an absence during the day (Eq. 52).
  - *Doubt:* small for what is printed, medium for the whole until a study has checked it.
- **AMB-484 · Highest Bbio of school canteens** (annex to article R. 172-4, II.I, III.I, III.I.26 and III.I.27). `schoolCanteenBbioCeiling` gives 76 points with one meal a day and 116 with three, with the term for the place. Area, noise and the category of external constraints change nothing. These uses are in the annex from 1 May 2026 on and not in the one before, so there is no maximum for an earlier permit.
  - *Doubt:* none for the values.

## DH of teaching

- **AMB-485 · DH of teaching** (§13.5, §4.1.3 and chapter 15, §7.1.3, §9.6.3.3 and §9.24). Uses 4, 5 and 7 have the DH of [offices](offices.md#dh-of-offices), with installed equipment declared in the same `officeEquipment`. The rules are the same and the numbers are those of their own use. The DH of [one study](../validation.md#a-building-for-higher-education-dh-predicted-first) of use 7 has been compared, and none of a school.
  - *What is their own:* the hours with people, air and light, the heat and water of people and equipment, the lamps (C1 of Tableau 78 for each way to switch them), the way people work blinds and windows, and the hot water.
  - *Several groups.* `simulateGroups` takes offices, schools, higher education and canteens (uses 3, 4, 5, 7, 26 and 27), also with one ventilation unit for all (AMB-486).
  - *Hot water.* The workbook gives 0.2 L of water at 40 °C per m² and week in all three uses, against 1.25 in offices. No part of it is for showers (Table 274). An hour with a draw loses two cold plugs in primary schools and three in secondary schools and use 7 (Table 279). A project without hot water gets the electric heaters of §9.24, as in offices.
  - *Oddities of the workbook,* kept as they are. In use 7 the shares of the hours add up to 0.9972 of a week, not 1. Its hot water counts 1.2 times from November to March, except in the fourth week of March, and half in July and August.
  - *Lamps on desks* count only in offices of an office building (§7.1.3.2.3, p. 481). In a school the installed power is that of the project.
  - *Rest rooms of primary schools.* The factor for a switch alone is 0.60 as printed in 2026, although it is 0.75 with a clock. The edition of 2021 had 0.80 (AMB-478), which holds for permits before 1 May 2026 (AMB-491).
  - *Closest rules* are those of offices, in the DH and the Cep (AMB-531). The physics is the same, and the DH of the one study comes closer with them. For schools nothing supports or contradicts them.
  - *Doubt: medium* for use 7, where ours is 9 and 16 % above the one study by the text, and 6 and 9 % with the closest rules, and more for schools, whose numbers no study has checked.
- **AMB-487 · Highest DH of teaching** (annex to article R. 172-4, chapter III, IV 4 and 7). In °C·h:

  | Use | Category 1 | Category 1, air-conditioned, in H2d or H3 | Category 2 | Permits from |
  | --- | ---: | ---: | ---: | --- |
  | Schools (4 and 5) | 900 | 1800 | 2200 | 1 July 2022 |
  | Higher education (7) | 900 | 2200 | 2400 | 1 May 2026 |

  - *Category 3.* The annex says « pas de seuil » for use 7. Its table for schools has no column for this category, so we give no maximum there either.
  - *Doubt:* none for the values, small for schools in category 3.

## Cep of teaching

- **AMB-489 · Cep of teaching** (§4.1.3, §8.5, §10.1, Eqs. 2280, 2281, 2294 and 2295, Tableau 310, pp. 1300 to 1306, §13.3.3, Eq. 2493 and Tableau 335, pp. 1383 and 1384, and §9.24). Uses 4, 5 and 7 have the energy and the Cep of [offices](offices.md#cep-of-offices), with the same `officeEquipment` and the numbers of their own use.
  - *Heating and cooling* follow the setpoints of the workbook: 19 and 26 °C with people, 16 and 30 °C in a short absence, 7 and 30 °C in a long one. In primary schools the cooling goes on for an hour longer than the heating on Fridays, so each restarts by its own timetable.
  - *Lifts.* One person makes 804 trips a year in primary schools, 1206 in secondary schools and 1608 in higher education. The hours follow the timetable of movement of the workbook. The people are the most at one moment. The hours that count as night are those of every building that is not for homes.
  - *Lump sum for cooling.* 0.016 kWh of primary energy per m² for each °C·h above 350 in primary schools, and 0.009 in the other two. Page 1383 also prints a shorter table without a number, which is struck out. It gave secondary schools 0.016. We take Tableau 335 for permits from 1 May 2026, and the shorter table before (AMB-491).
  - *Highest DH for that sum* without a `dhFiling`: 900 °C·h, that of category 1 (AMB-487), as offices take theirs (AMB-399).
  - *Doubt: small* for use 7, where the Cep of [the one study](../validation.md#a-building-for-higher-education-cep-predicted-first) agrees within 1 %, and *medium* for schools, which no study has checked.
- **AMB-491 · Schools, and lifts, with a permit from before 1 May 2026** (Tableau 78, p. 488, Tableau 310, p. 1300, and §13.3.3, p. 1383). The order of 19 March 2026 changed some numbers of uses 4 and 5, which the regulation has covered since 1 July 2022. The date in `dhFiling` says which edition holds. Without a date it is that of 2026. The order also changed the trips in the lifts of offices and flats, and there the date of the permit decides too. For flats that is `permitDepositDate`.

  | | Before 1 May 2026 | From that day on |
  | --- | ---: | ---: |
  | Lump sum for cooling in secondary schools, kWh of primary energy per m² and °C·h | 0.016 | 0.009 |
  | Trips in a lift for each person in a year, primary schools | 800 | 804 |
  | The same, secondary schools | 1200 | 1206 |
  | The same, offices | 1700 | 1731.9 |
  | The same, flats | 1600 | 1582.4 |
  | C1 of a switch alone in a rest room of a primary school | 0.80 | 0.60 |

  - *Where the old numbers come from.* The struck-out table of p. 1383, and the edition of August 2021. The consolidated text marks the new ones as changes of 2026. We have not seen the editions of 2022 and 2023 themselves.
  - *The day.* It is that of the other changes of this order (AMB-363). Annexe III itself gives no day, and Légifrance does not let a program read the article of the order.
  - *What is the same in both:* the other lamps of schools, the light that each room needs, the 0.2 L of hot water per m² and week, the cold plugs, the part for showers, the hours of a lift that count as night, and the lump sum of primary schools. So are the timetables of the zone in chapter 15 of 2021 and in the workbook: movement, people, heating, cooling, air, light and hot water, apart from rounding.
  - *Lifts of offices and flats.* The new numbers held for every permit until this rule. With the old ones a lift makes 1.8 % fewer trips in offices and 1.1 % more in flats. Its electricity changes by less, because a lift that waits uses power too.
  - *Effect:* for a secondary school with much summer discomfort, up to 0.007 × 550 = 3.9 kWh of primary energy per m² in the Cep, before the factor for the place. The others change little.
  - *Doubt:* small for the numbers, medium for the day until somebody reads that article.

- **AMB-570 · Equipment of a school in a study file** (`importRseeOfficeGroups`; §4.1.3, Tableau 78, §13.5). The equipment of a file with use 4 or 5 is read by the same codes as that of offices (AMB-392 and AMB-410), in one group or several. The use decides everything else: the timetable, the C1 of its lamps, the hot water, the highest DH and the lump sum.
  - *Why.* The format has one description of ventilation, heating, hot water and lamps for every use. Only the kind of room in a lighting record has a field for each use (AMB-473). Lamps on desks are for offices alone, as in higher education.
  - *Several groups.* The equations by which groups share their air, a unit, heaters or a tank name no use (AMB-481, AMB-486 and AMB-492). A school cut into two alike groups has the DH and the Cep of the whole.
  - *Doubt: medium.* No file of a school has been seen, so neither the codes nor a result has been checked. The note `SCHOOL_YEAR_NOT_COMPARED` says so.
- **AMB-571 · A date without a category of external constraint** (annex to article R. 172-4, chapter III.IV). `dhFiling` can have the date of the permit alone. The date still decides the edition (AMB-363 and AMB-491), and there is no highest DH, because the annex gives one for each category. The importers write the date alone when `Categorie_CE` is missing, and say so (`NO_NOISE_CATEGORY`). Before this the date was dropped too, and the lifts of such offices made the trips of 2026 whatever its date.
  - *Lump sum for cooling.* It stops at the highest DH of category 1, as without a filing (AMB-399).
  - *Doubt:* small.

## DH and Cep of school canteens

- **AMB-646 · DH and Cep of school canteens** (§13.5, §13.3.3, §4.1.3 and chapter 15, §5.9.3.6, §7.1.3, §9.5, §9.6, §9.24 and §10.1; annex to article R. 172-4, II.II, III.II.26 and 27, and III.IV). Uses 26 and 27 have the DH and the Cep of [offices](offices.md#dh-of-offices), as teaching has (AMB-485 and AMB-489), with the same `officeEquipment` and the numbers of their own use. **No study of a canteen has been compared with any of this.**

  | | One meal (26) | Three meals (27) | Where |
  | --- | ---: | ---: | --- |
  | Highest DH in category 1, °C·h | 40 | 260 | III.IV |
  | The same when air-conditioned in H2d or H3, and in category 2 | 170 | 650 | III.IV |
  | Cep and Cep,nr before the term for the place, kWh of primary energy per m² | 251 and 119 | 329 and 153 | II.II |
  | Hot water at 40 °C, litres per m² and week | 4.5 | 9.8 | Tableau 277, p. 1054 |
  | Cold plugs in an hour with a draw | 2 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 402 | 1206 | Tableau 310, p. 1301 |
  | Cooling allowance, kWh of primary energy per m² and °C·h | 0.009 | 0.009 | Tableau 335, pp. 1383 and 1384 |

  - *Maxima.* They hold for permits from 1 May 2026. The edition from that day and the one from 1 July 2026 have the same values, and the new term for the height of the ceiling is 0 for these uses. In category 3 there is no highest DH. `schoolCanteenCepCeilings` gives the two of the energy, in which only the place counts.
  - *Cooling allowance.* It counts the DH from 350 °C·h up to the highest one allowed. In category 1 that is below 350, so there is no allowance, however warm the canteen gets: Eq. 2493 (p. 1383) never lets the allowance fall below 0.
  - *A project without hot water.* §9.24.2 (p. 1294) lists the uses that then get small electric heaters, and it names no canteen. So we refuse it: a Cep without hot water would leave out a large part. No part of the water is for showers (Tableau 274, p. 1047).
  - *Lamps.* C1 is 1 in the dining room and the kitchen, so no switch or detector lowers their light. In the service rooms it is 0.06, 0.05, 0.04 and 0.02 (Tableau 78, p. 490).
  - *Shutters and blinds after a hot day* have the column of restaurants in Tableau 34 (p. 218): at least 70 % closed by day with a motor and 60 % without, and at most 70 % at night, for roller blinds too.
  - *Kitchen.* The method counts neither the electricity nor the heat of cooking (AMB-483).
  - *Closest rules* are those of offices and teaching (AMB-531), now also the two of the Bbio that came with version 0.25.0 (AMB-625 and AMB-626). The physics is the same. Nothing supports or contradicts them in a canteen. In four invented canteens they raise the closest Bbio by 0.15 to 0.33 %.
  - *Checked.* The calculation in Rust was written from the specification alone. Its DH in nine invented canteens and its Cep in twelve are those of the library within 1e-9, published and closest.
  - *Doubt: medium.* The numbers are printed, and no result has confirmed them.
- **AMB-642 · Equipment of a school canteen in a study file** (`importRseeOfficeGroups`). It is read as that of a school (AMB-570): the format has one description of equipment for every use. A file without hot water has a DH and no Cep (AMB-646).
  - *Doubt: medium.* We have seen no file of a canteen, so neither the codes nor a result has been checked. The note `CANTEEN_YEAR_NOT_COMPARED` says so.
