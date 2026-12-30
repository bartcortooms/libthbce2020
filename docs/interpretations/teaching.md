# Teaching

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

Only the Bbio of use 7 is calculated: buildings for higher education and research, and teaching of an unusual kind (« enseignements atypiques »). It has no DH and no Cep yet.

## Bbio of teaching

- **AMB-471 · Timetables of teaching** (§4.1.3 and chapter 15). The people, setpoints, air, light and equipment of uses 4, 5 and 7 are data, [written](../../src/method/core/internal-gains/teaching-timetables.ts) by [a tool](../../tools/timetables.py) from the ministry's [workbook](../sources.md) with the numbers that it stores. No study has checked any of them yet. Primary and secondary schools (uses 4 and 5) are there as data only: the library and the import refuse them, and their kinds of rooms are missing.
  - *The same reading as offices.* The tool and the calculation on its data give the timetable of offices, which was written by hand, in every hour of the year.
  - *Two oddities in the sheets of schools*, kept as they are. In use 4 the heating has the setpoint of a long absence on Friday from 16 to 17 h, while people are there and the cooling is at its normal setpoint. In the third week of December both uses have the setpoints of a long absence, with air and light as in a week of lessons. Use 5 also has its people then, and use 4 has none.
  - *Doubt:* small for use 7. *Effect of the oddities:* small, and none on use 7.
- **AMB-472 · Rounded shares of rooms in offices.** The offices here have rooms of 0.605, 0.105, 0.256 and 0.035 of the floor, as the edition of 2021 prints them in chapter 15, which adds up to 1.001. The workbook has 0.6047, 0.1047, 0.2558 and 0.0348, and 0.11111 where the offices have 0.111. The offices keep their numbers.
  - *Effect:* 0.1 % less heat of people and 0.03 % less of equipment with those of the workbook. The Bbio of the invented office of the tests goes from 125.349 to 125.345.
- **AMB-473 · Kinds of rooms in a study file.** A lighting record has a number for the kind of room (`Locaux_Universite`), which the published format does not explain. We read 0 to 7 in the order of the rooms of chapter 15: office, circulation, classroom, library, lecture hall, computer room, meeting room and toilets. Any other number is refused.
  - *Why.* Tableau 78 has the same rooms in another order. In the one file that we have seen, the light that each record asks for (`Eiproj`) agrees with the order of chapter 15 for all five kinds in it: 500 lux in offices, 300 in classrooms and meeting rooms, 200 in toilets and 100 in circulation. With the order of Tableau 78, classrooms would have 500 lux and a lecture hall 100. In offices both orders are the same.
  - *Doubt:* small for these five, medium for the library, the lecture hall and the computer room. *Effect:* a few points of Bbio at most, through the light.
- **AMB-474 · Highest Bbio of higher education** (annex to article R. 172-4, II.I, III.I and III.I.7). `higherEducationBbioCeiling` gives 122 points with the terms for the place and, in category 3 of external constraints, for noise. The use came with décret 2026-16, so there is no maximum for a permit before 1 May 2026, and the import refuses such a file.
  - *Doubt:* none for the values.
- **AMB-475 · Shutters and blinds of teaching** (§5.9.3.3.1, Figures 34, 37, 40, 43, 45 and 47, pp. 195 to 206). By day they are those of offices. At night they differ: without people a Venetian blind closes to 90 %, and one that works by itself is overruled to 20 % (shutters), 15 or 10 % (roller blinds). Seven of ten bays are in rooms with people, against half in offices. As in offices, an hour without people is always one of the night (AMB-360): the timetable has no absence between two hours with people on one day.
  - *Doubt:* small.
