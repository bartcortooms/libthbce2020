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
- **AMB-390 · Heat of hot water** (§8.21 to §8.24 and §9.24). What tanks and pipes lose in the rooms is in the DH of offices when `officeEquipment.hotWater` describes electric tanks or the tank of the machine that heats the rooms (AMB-417). Pipes outside the heated rooms and other hot water are not calculated for offices yet, so their heat is left out.
  - *Effect:* a little too low. In two offices the heat of electric tanks raises DH by 1 to 2 %. Where DH is only 1 or 2 °C·h it adds up to 0.6.
- **AMB-391 · Start of the year in Th-D.** The rooms start at 19 °C, the setpoint of heating (Eq. 837), with the humidity of the air outdoors. A declaration can give another start.
  - *Doubt:* none for the result. It is gone long before the first warm day, except from storage over the year, whose first temperature the text gives.
- **AMB-392 · Codes for the equipment of offices in a study file** (`importRseeOffice`). The published format does not explain its codes. We read them in the order of the tables: leaks of ducts (Tableau 59), excess of the flow (Tableau 58), control of the flow (Tableau 57), and presence and daylight for lamps (Tableaux 78 and 79). The efficiency of an exchanger has the order that p. 346 prints: 0 declared, 1 justified, 2 certified. The six numbers of extra ventilation are the two hours, the temperature that starts it, the one that stops it, the smallest difference and the lowest temperature outdoors. Ducts without an area get the default of Eq. 424 with the share in the heated volume of the file. The ducts outside it are in the open air.
  - *Why.* Files that write a value beside a code agree with this order.
  - *Doubt: medium for the exchanger. Effect: large without a bypass.* A declared efficiency counts for at most 0.5. In one study the DH doubles if the code 0 meant certified.
- **AMB-393 · Heating and the winter side of the air unit in a study file.** Heaters on the wall stand for what the file has when its energy is not calculated. A coil that warms the fresh air, a humidifier for winter and protection from frost are not counted. A file can name the kind of a humidifier (`Type_Humidification`) that the unit does not have: it counts only with `Is_ChaudHR` (Tableau 61 and §6.3.3.4.9.2, p. 381).
  - *Why.* DH is counted only in the adaptive comfort period, when heating is never authorised (§4.6.3 and §13.5).
  - *Effect.* With heaters that only warm the air, the DH of four offices changes by at most 1 °C·h.
- **AMB-394 · Windows of offices that open automatically.** (§5.13.3.1.3, Eqs. 246 and 247, p. 264). A file with six zeros for the settings of the control gets the default settings of the text. The windows then open and shut by the temperatures in Figure 62, day and night and in empty rooms, when it is at least 2 °C colder outdoors.
  - *Why.* Six zeros would shut or open the windows at 0 °C, and the field beside them says that the default counts. People can overrule the control, as Table 41 has it. A file with other settings gets no DH.
  - *Own readings.* The control opens over 1 °C, as by hand (AMB-217), and is shut at exactly the limit. Eq. 246 has no factor for noise and burglary on its part. In the Bbio every window counts as opened by hand (p. 262).
  - *Doubt: small. Effect:* large. In the one project with such windows DH is almost nothing. With windows that people open it would be about a hundred times as high.
- **AMB-395 · Extra ventilation of a system that only draws air out.** It keeps its usual flow.
  - *Why.* Only the balanced unit has extra ventilation in the library.
  - *Effect:* small in the one study with it, where that system has a twentieth of the air and nearly the same flow in both states.

## Cep of offices

- **AMB-396 · Hot water of offices** (§9.5 to §9.10, Tableaux 273 to 279, pp. 1045 to 1073, and Eq. 1952). The need is 1.25 L at 40 °C per m² and week, in the hours of the official scenarios workbook (sheet BUR). In an hour with a draw the pipes lose two plugs of warm water, and one if the hour before had a draw too. Several tanks that are the same share the area and the pipes, so one is calculated for its part and counted as many times. The m² are those that the project counts for hot water (`nu_gr_em_e` in a study file).
  - *Why.* Tableau 279 gives two plugs for offices and three for homes. Everything before the tank grows with the area, so equal parts give the same total.
  - *Own reading.* The air around the tanks has 23 °C, as for a generation that makes hot water only (p. 670), also in a file whose generation heats the rooms as well. With 20 °C four tanks of 50 L would lose about 8 W more.
  - *Doubt:* small.
- **AMB-397 · Offices without hot water** (§9.24, p. 1294). The text assumes tanks of 15 L with an electric element, a hysteresis of 5 K and economical mixer taps with showers: one up to 750 m², and above it one for every slice of 750 m² that begins on a storey. They stand in the heated rooms. We add what the sheet leaves open: an element of 2 kW, and pipes of the default length with 12 mm inside, at 53 °C.
  - *Why.* A tank of 15 L stands beside the tap. The power has no effect as long as it warms the tank in an hour. The length and the temperature are the defaults of p. 1071.
  - *Against it.* The file of [`rset-aa`](../validation.md#an-office-cep-predicted-first) has no hot water and counts no electricity for it, although the sheet applies: the building is new and an office. The tank adds 5 % to its Cep. One study is too little for a rule. No other study of such a use here is without hot water.
  - *Doubt: medium for the pipes. Effect:* small. Without them the hot water of 200 m² takes about a fifth less electricity. A slice that is not whole counts, as the [specification](../../spec/components/default-hot-water-of-a-building.yaml) reads it.
- **AMB-398 · The year of the energy of offices** (§8.5, Tableau 92, Eqs. 843 and 844, and §5.21). It is the year of a home with the timetable of offices: 19 °C in the hours of work, 16 °C in an absence of less than 48 hours and 7 °C in a longer one. The heating starts again before people come back, by the kind of clock that the project declares. After the last hour of the year the timetable goes on with the first.
  - *Why.* The sheets of the season, the restart and the heaters are the same for every use. In the invented office of the specification, with its readings, the heat, the water and the light agree to within one part in a million.
  - *Own reading.* The windows and blinds follow the season of the rooms, and the air unit follows that of the heating, which comes a day later. This is as in homes (AMB-077, AMB-206).
  - *Doubt:* small. With the readings of the library in place of those of the specification, that office uses less than 0.1 % more or less energy.
- **AMB-399 · Lump sum for cooling in offices** (§13.3.3, Eq. 2493, Tableaux 334 and 335, pp. 1379 to 1384). An office without cooling gets 0.009 kWh of primary energy per m² for each °C·h above 350, up to the highest DH that the regulation allows. That is the maximum for `dhFiling`, and 1150 °C·h without one. In category 3 there is no maximum, so the sum keeps growing.
  - *Why.* The sheet names the high threshold and gives no number. It says that a building above it does not comply (p. 1379), which describes the maximum DH. The guide of the ministries says the same.
  - *Other reading.* One 1250 °C·h for every use, as the library takes for homes. It fits the largest sum that Tableau 334 names. It would add 0.9 kWh of primary energy per m² at the most.
  - *Doubt: medium. Effect:* none for an office below 1150 °C·h.
- **AMB-410 · Heaters of offices in a study file** (`importRseeOffice`; §8.1.3, Tableaux 82, 85 and 87, and §8.5, Tableau 92). Electric heaters are read as those of homes: the class of the emitter gives how the temperature differs in the room, and status 2 of the regulation gives the default of the text. The field with a number of its own beside the class (`Delta_Temp_vs_ch`) is not used. A file with anything else whose energy is not calculated has a DH and no Cep.
  - *Why.* The table gives one value for each class, and in homes the results agree with it.
  - *Evidence.* One study of an office has class B3, which is 0.2 K, with 1.8 K in that field. That is the default of the regulation, in the wrong place. Its heating is within 2.4 % of the [file](../validation.md#an-office-cep-predicted-first), and would be about a fifth higher if the field counted.
  - *Doubt:* small.
- **AMB-411 · Machines that warm the air of offices** (§8.23.3, Eqs. 1283 to 1336, and §8.1.3.8, Eqs. 811 to 816, pp. 524 to 527). Air-to-air machines that never cool heat all rooms. The machine is that of a home (AMB-278), and several of the same share the heat equally (Eq. 1295). The fans of the indoor units are those of AMB-262: high speed in a restart, middle speed above 20 Wh/m² in the hour, low speed below, and stopped without a need. They count as ventilation, and all their electricity warms the air of the next hour.
  - *Why.* The sheets are the same for every use.
  - *Fans with a power of their own* count beside the power of the machine. The test of a unit without ducts counts them in the power of the machine (§8.26.1). A file that enters both is taken at its word.
  - *How the cold coil is controlled* and the air that passes it only matter for cooling. A file may leave them out here.
  - *Doubt:* small for the machine, medium for fans that a file may count twice. *Effect:* in one office such fans take 0.75 kWh/m² a year, 2 % of its Cep.
- **AMB-412 · Offices on a heat network** (§§8.5 to 8.12 and 8.28, Eqs. 521 to 525, 778, 953, 980, 1010 and 1467 to 1483). A substation heats the radiators and, if there is one, the coil that warms the air of the ventilation unit. It makes no hot water. The substation, the radiators and the pipes are those of homes (AMB-223 and AMB-251).
  - *The coil* stands behind the supply fan. It works in the heating season when it is colder outdoors than its limit, and not during extra ventilation. It has a circuit of its own with a pump, whose electricity becomes heat for a half, and 60 % of that warms the rooms. Pipes to it that lose heat are not calculated.
  - *The temperature of the substation* is the highest design temperature of its circuits. For the radiators that is the mean of the water that leaves and comes back (Eq. 900, p. 597), and for the coil the water that leaves (Eq. 953), as printed. *Other reading:* the same for both. It only changes the losses of the substation.
  - *The heat counts whole in Cep*, and in Cep,nr without its renewable part (Tableau 333).
  - *Rooms without a radiator.* One kind of emitter gives all the heat, also when it serves a part of the floor (Eqs. 797 and 798, AMB-258).
  - *Doubt:* small, and medium for the long shared pipes, whose heat goes into the rooms of the next hour whether they need it or not.
- **AMB-413 · Solar panels of offices** (§13.4.3, all uses together in Eq. 2519, their shares in Eqs. 2527 to 2535, and §12.4.3, p. 1354). The panels cover in each hour the same share of every use of electricity, that of the computers and other appliances too. What they cover of the appliances is not in Cep. The lump sum for cooling comes from DH and not from an hour, so the panels do not lower it.
  - *A measured curve of the inverter in a study file.* The text asks for the efficiency at 5, 10, 25, 50, 75 and 100 % of the nominal power. A file has a row of numbers and does not name the loads. Six numbers are read in that order. Seven are read with 20 % between 10 and 25 %. Any other row is refused. Homes still refuse every curve (AMB-225).
  - *Doubt:* medium for seven numbers. *Effect:* in one office, with 30 % in place of 20 %, the panels make 0.1 % less and Cep stays the same to 0.1 %.
- **AMB-415 · One machine for the heating, cooling and hot water of offices** (§8.23.3.7, Eqs. 1293 and 1294, pp. 813 to 819, and p. 670). A machine on outdoor air warms the water of a floor and a tank, and cools the floor in summer. It is the machine of a home with the timetable of offices. In each hour the tank comes first, then cold, then heat, and each has the time that the others leave (AMB-300 to AMB-306). A machine that is asked for cold gives no heat in that hour.
  - *Why.* The sheets are the same for every use. In an invented office of our own, calculated apart with the formulas of the [specification](../../spec/README.md), the seasons and the hours of cooling are the same, and cold, hot water, light, fans and pumps agree to within one part in a million. The electricity for heat does too, with the two readings below.
  - *Power at rest.* It counts for the whole hour in which nothing is asked, and otherwise for the part that is left (AMB-167, AMB-318). *Effect:* under 0.1 %.
  - *An hour in which the heating starts again.* The specification leaves out the only heater of a cascade in that hour, as p. 670 can be read, and its heat is asked again later. The library lets it run (AMB-081). *Effect:* in the invented office the heat takes 4.5 % less electricity with the other reading.
  - *Air around a machine in the heated rooms.* 20 °C in the season of heating, 26 °C in that of cooling and 23 °C in both or neither (p. 670). Elsewhere it is the outdoor air, or that of the space around it.
  - *Refused.* Several machines, another heater beside it, and pipes that the floor shares with others.
  - *Doubt:* small, and medium for the hour in which the heating starts again.
- **AMB-416 · A floor that heats and cools offices** (§8.1.3 and §8.2.3, Tableaux 82 to 88, and Eq. 795). It gives half of its heat to the air and takes a fifth of its cold from it (Tableaux 85 and 86). What it loses at its back is a share of what it gives, and does not reach the rooms. An office that is cooled in this way has the energy of its cooling in Cep and no lump sum (p. 1383).
  - *Why.* The tables fix the shares by the kind of emitter. A study file can hold others (`Pem_conv_ch`, `Pem_conv_fr`), which are left over from another kind, so they are not used.
  - *Doubt:* small. *Effect:* in one office Cep would be 0.3 % higher with the other share for heat, and 1 % lower with that for cold.
- **AMB-417 · The tank of that machine** (§9.9, §9.10 and §9.14, pp. 1085 to 1161). The machine warms it through an exchanger with the size of AMB-060, and an electric element may add what is missing. The element and its sensor stand in the layers that the file names. A machine that warms the tank only at night (code 1) and an element that works only by day (code 2) are taken at their word (Eqs. 1811, 1812 and 1818): the element then replaces what the tank loses by day.
  - *Own reading.* Outside the heated rooms the tank stands in the same air as the machine, and its losses warm no room.
  - *Doubt:* small for the text, medium for hours that a file may have as a default. *Effect:* in one office the hot water takes two and a half times as much electricity as with an element that works only at night.
- **AMB-418 · Cooling cells of a study file that contradict its choice of temperatures** (§8.23.3.5.1, Tableaux 195 to 197, pp. 757 to 762 and 794). A file says for which temperatures it has values, and then gives them. One file has values for two cells, and names a choice of six. We use the cells that have values, if they form another choice of Tableau 195, and the others follow by the default ratios. If they form none, there is no Cep.
  - *Why.* A cell of zero is no value. The two cells are exactly one of the choices, so nothing is guessed.
  - *Other reading.* The program that wrote the file may take a default for the whole table. *Effect:* cooling takes 20 % more electricity from the value at the pivot alone, if that is certified, and 50 % more if it is only declared.
- **AMB-419 · Water above 100 °C in a restart** (§8.7.3.3.2.3 and Eqs. 857 and 861, pp. 574 to 577). A circuit with a constant flow gives all the heat that is asked of it by a larger drop in temperature. When the rooms warm up again after a weekend, the formula can ask for water of more than 100 °C. The year of offices goes on with that number.
  - *Why.* The text takes the power of the emitters as infinite, whatever the temperature of the water (p. 576). The machine works at the highest temperature of its design in such an hour, so only the small losses of the pipes follow from it.
  - *Homes* still stop with an error.
