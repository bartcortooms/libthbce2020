# Offices

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

## Bbio of offices

- **AMB-360 · Shutters and blinds of offices without people** (§4.1.3.6.12, Eqs. 50 to 53, p. 62, and Figures 36, 39, 42, 45 and 47, pp. 197 to 206). The method has three states for the people who work a blind: there (1), out during the day (0) and away for the night (−1). An empty hour of an office is always −1.
  - *Why.* Eq. 51 gives −1 to every empty hour. Eq. 52 makes it 0 only for an absence between hours 7 and 22 of one day, with people before and after it. A home on a weekday has one. The timetable of offices has none: they are empty from the evening to the morning and at weekends.
  - *Effect.* On a sunny Sunday the blinds of an office are in their state of the night.
  - *Doubt:* small. The specification reads it in the same way, and [its office](../../spec/year/buildings/office-with-electric-radiators.json) has blinds and the same results.
- **AMB-361 · Air of offices in a study file** (§6.2.3.1.3, Eqs. 399, 402, 405 and 408 and Tableau 56-1, p. 334). The Bbio of offices has 4 m³/h per m² of useful area in occupied hours and 0.42 in the others, with at least 60 m³/h. A file has two fields for the flows of Bbio (`Qv_occ_BBIO`, `Qv_inocc_BBIO`). They are compared with these and not used.
  - *Why.* The text says « On utilise les débits conventionnels suivants » for every use that is not housing. Nothing in them comes from the project.
  - *Against it.* For homes the same field is the flow of the calculation (AMB-005). Some files of offices hold these very flows, and others hold smaller ones, with nothing outside the working hours.
  - *Evidence.* Two studies hold smaller flows, and the results in both have the ventilation loss of the text. With it, the [Bbio of `rset-aa`](../validation.md#offices-bbio-predicted-first) agrees within 1 %. We had expected the flows of the file.
  - *Doubt:* small. The note `OFFICE_AIRFLOW_DIFFERS` says when the fields differ.
- **AMB-362 · Parts of the floor in the lighting records** (§7.1.3.6, Eq. 787). Each room has its part of the group, and the powers of the rooms are added. In study files the parts do not always make 100 %. They are used as written: with less, the rest of the floor has no lamps. With up to 0.5 % more they pass as rounded, and above that the file is refused.
  - *The other reading* divides each part by their sum. The equation has no such step.
  - *Doubt:* small. A part that is missing is a gap in the study, and we do not fill it. The note `LIGHT_SHARES` gives the sum.
- **AMB-363 · Light of a meeting room** (§7.1.3.6.3, Tableau 78). The library uses 500 lux, from the editions before 2026, for permits of 2022 to 2025. The edition of 2026 prints 50 lux, and the [specification](../../spec/components/rooms-and-lamps-of-other-uses.yaml) follows it (`meeting-room-in-an-office-building`).
  - *Why.* Meeting rooms need as much light as offices in the older editions. The import refuses offices with a permit from 2026, because we do not know which of the two holds for them.
  - *Doubt: medium. Effect: large where there are many meeting rooms.* The need for light and the heat of the lamps both change. The note `MEETING_ROOM_LIGHT` stands in every import with such a room.

## DH of offices

- **AMB-385 · Heat of the installed lamps** (§7.1.3.2 and §7.1.3.6, Eqs. 782 and 786 to 788, pp. 481 to 495). The printed equation divides the power by 1000, which gives kWh, while the heat balance needs W. The division is left out. In each room the larger of the two counts: the lamps after their controls, or the control itself.
  - *Why.* The heat of the lamps in the Bbio has the same unit, and the specification reads it in the same way.
  - *Doubt:* small.
- **AMB-386 · Hours without air in a balanced unit** (§6.2.3 and §6.3, Eqs. 383 to 431, 443, 469 to 474 and 564). A unit with a clock has no flow at night. Its ducts then lose no air, its exchanger moves no heat, and its supply is at the temperature outdoors. The density of the supplied air is that of the hour before, and 1.2 kg/m³ in the first hour.
  - *Why.* The equations divide by the flow and do not say what happens without one.
  - *Protection from frost* is that of [AMB-168](README.md). It works in winter only: with another reading the DH of the invented office stays the same.
  - *Doubt:* small.
- **AMB-387 · Extra ventilation** (§6.12, Eqs. 758 to 779, pp. 461 to 469). The rooms ask for it above one temperature until they are below another. That call is remembered through hours in which the clock or the air outdoors keeps the fans off. While it runs, the air goes past the heat exchanger, also in a unit without a bypass, and no water evaporates.
  - *Why.* The two temperatures form a loop that keeps its state, and the text gives the condition of the hour apart from it. Without going past the exchanger, the stale air would warm the fresh air that has to cool.
  - *Doubt:* small to medium for a unit without a bypass.
- **AMB-388 · Water that evaporates in the stale air** (§6.3.3.4.2, Eqs. 476 to 485, pp. 363 and 375). The formula for saturated air takes the water in grams, and the search goes in steps of 0.1 g/kg with a straight line in the last one. The humidifier reaches 80 % (Tableau 61). Air that is already more humid than that passes unchanged.
  - *Why.* With kilograms the air would never be saturated.
  - *Doubt:* small. The specification has the same readings.
- **AMB-389 · Windows opened for fresh air** (§6.2.3.2.3 and §5.13, Eqs. 162, 256 and 413). In rooms without a system the declared flow is taken 1.7 times (Cfenb) in the hours of use. When people also open the windows against the heat, the larger of the two flows counts, not their sum.
  - *Why.* Eq. 256 takes the larger one.
  - *Doubt:* small.
- **AMB-390 · Heat of hot water** (§8.21 to §8.24 and §9.24). What tanks and pipes lose in the rooms is not in the DH of offices yet, because their hot water is not calculated.
  - *Effect:* a little too low. In four offices 100 W all year raises it by 1 to 10 %, the most where DH is small.
- **AMB-391 · Start of the year in Th-D.** The rooms start at 19 °C, the setpoint of heating (Eq. 837), with the humidity of the air outdoors. A declaration can give another start.
  - *Doubt:* none for the result. It is gone long before the first warm day, except from storage over the year, whose first temperature the text gives.
- **AMB-392 · Codes for the equipment of offices in a study file** (`importRseeOffice`). The published format does not explain its codes. We read them in the order of the tables: leaks of ducts (Tableau 59), excess of the flow (Tableau 58), control of the flow (Tableau 57), and presence and daylight for lamps (Tableaux 78 and 79). The efficiency of an exchanger has the order that p. 346 prints: 0 declared, 1 justified, 2 certified. The six numbers of extra ventilation are the two hours, the temperature that starts it, the one that stops it, the smallest difference and the lowest temperature outdoors. Ducts without an area get the default of Eq. 424 with the share in the heated volume of the file. The ducts outside it are in the open air.
  - *Why.* Files that write a value beside a code agree with this order.
  - *Doubt: medium for the exchanger. Effect: large without a bypass.* A declared efficiency counts for at most 0.5. In one study the DH doubles if the code 0 meant certified.
- **AMB-393 · Heating and the winter side of the air unit in a study file.** Heaters on the wall stand for what the file has. A coil that warms the fresh air, a humidifier for winter and protection from frost are not counted.
  - *Why.* DH is counted only in the adaptive comfort period, when heating is never authorised (§4.6.3 and §13.5).
  - *Effect.* With heaters that only warm the air, the DH of four offices changes by at most 1 °C·h.
- **AMB-394 · Windows of offices that open automatically.** (§5.13.3.1.3, Eqs. 246 and 247, p. 264). A file with six zeros for the settings of the control gets the default settings of the text. The windows then open and shut by the temperatures in Figure 62, day and night and in empty rooms, when it is at least 2 °C colder outdoors.
  - *Why.* Six zeros would shut or open the windows at 0 °C, and the field beside them says that the default counts. People can overrule the control, as Table 41 has it. A file with other settings gets no DH.
  - *Own readings.* The control opens over 1 °C, as by hand (AMB-217), and is shut at exactly the limit. Eq. 246 has no factor for noise and burglary on its part. In the Bbio every window counts as opened by hand (p. 262).
  - *Doubt: small. Effect:* large. In the one project with such windows DH is almost nothing. With windows that people open it would be about a hundred times as high.
- **AMB-395 · Extra ventilation of a system that only draws air out.** It keeps its usual flow.
  - *Why.* Only the balanced unit has extra ventilation in the library.
  - *Effect:* small in the one study with it, where that system has a twentieth of the air and nearly the same flow in both states.
