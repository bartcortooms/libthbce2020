# Heat pump and solar water heaters

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

## Heat pump water heaters

- **AMB-184 · Heat pump water heater of a study file** (§§8.23.3.3.1, 8.23.3.6 and 8.26). `importRseeEnergy` reads the machine of a tank that heats only hot water, on outdoor or on extracted air. The text names the variables, but not how every field is to be read.
  - *Taux* 0 for the auxiliaries is kept as a written value. In Eq. 2251 (p. 1287) the measured performance already counts them, and their share is then zero. For another heat pump 0 stays refused.
  - `Tair_Lim`, the lowest temperature of the extracted air behind the machine, is taken as written, also when it is 0. The field has no code for "no limit", and 0 °C is a possible limit: water from the air would freeze below it. The other reading is that 0 means none. The machine could then take more heat in the hours in which the air limits it.
  - The ducts to the machine have the thermal resistance written with the air outlets. They cross the unheated space which the ventilation names, with its coefficient *b*, or run outdoors (*b* = 1) when it names none.
  - The file says nothing about the exchange between the condenser and the water. It takes the convention of AMB-063.
  - The heaters may be written once for all homes, or once for each home when they are equal. Their power is that of all of them divided by the homes.
- **AMB-243 · A water heater with a compressor of variable speed** (p. 751, §8.23.3.6.3, Eqs. 1280–1282, pp. 809 and 810, and §8.23.3.7.4.2, Eqs. 1305–1318, pp. 816 and 817). A heat pump that only heats water can be entered with `Fonc_compr` 1. It then follows the load down to `LRcontmin` and switches on and off below it, with 26 minutes for `Dfou0`, as Tableau 216 has for hot water. `compressorControl: 'VARIABLE'` asks for it, with `continuous` for the lowest load or its default.
  - *Why.* Page 751 has the choice for « ECS seule », and §8.23.3.7.4 holds for each mode. Only machines with two or three services make hot water without these rules (p. 809).
  - *Against it.* Eq. 2260 (p. 1288) supposes that a machine whose values come from IdCET switches on and off. A file with one measured point and `Fonc_compr` 1 does not follow that. It is calculated as it is written, and the note `WATER_COMPRESSOR` says so.
  - *How much it matters.* With the default values and no auxiliaries the COP does not change with the load. Only the loss of switching differs, which is at most 0.5 / 26 / 4 = 0.5 % of the full power of the compressor.
  - *Compact declarations* of a house still have on and off alone.
  - *Doubt: low.*
- **AMB-290 · A heat pump water heater that stays below 55 °C for a week** (§9.14.3.2.4 and Eq. 1959, p. 1162). When the top of the tank has not reached its set temperature for more than 168 hours in a row, the method gives an error message. It is meant for a tank whose size is absurd for the project.
  - *What is open.* The page gives the condition and the words of the message. It does not say whether the calculation also ends. « Message d’erreur » suggests it, since the page on hot water that comes too late speaks of an « alerte » (p. 1095). But no equation takes the result away, and nothing in the hour depends on the count.
  - *What we do.* The year is calculated to its end, and the result carries the message: `setpointAlert: true` with the water heater, in DH and in Cep, and a sentence in `diagnostics.messages` of the report, once for each such period. The first version of the library stopped here. The tank of a heat pump that also heats the rooms has the same sentence, because p. 1162 gives the message for nearly every tank.
  - *Why.* The [specification](../../spec/components/tank-totals.yaml), written from the text alone, has the message as a result beside the others and goes on. The condition can also follow from the clocks and sensors and not from the size: with an element at night only and a heat pump by day only, each with its own hysteresis, the top can stay between 48 and 55 °C for more than a week. Hot water then often comes late too, which `reportAlert` says. Such a tank deserves a warning, and the reader sees more with the figures beside it.
  - *Doubt: medium.* The other reading, that no result may be given, fits the word « erreur ». It would refuse the house and change no figure.
  - *Not changed.* Tanks with only an electric element, solar tanks and the shared tanks of a building still stop.
- **AMB-345 · An electric tank beside heat pump water heaters** (§8.18.3, Eqs. 1065–1071, §9.8, p. 1078, §9.14, Tableau 290, p. 1153, and Eqs. 1952 and 1960–1962). Some flats have a tank that an electric element alone heats, and others a heat pump water heater. Each sort heats the water of its own homes, as in AMB-193.
  - *What is the same.* The tank of type 0, its thermostat (Eqs. 1813 and 1814), its loss and its pipes. Only what heats the water differs. The element gives what is asked, up to its power, and uses as much electricity. It uses nothing at rest.
  - *In a declaration* the `generator` of a sort is then a `DIRECT_JOULE` with the service `ECS` and the power of the element of one tank. Such a tank has no backup.
  - *Check.* For one house over a year this agrees to 10⁻⁶ in DH and Cep with the library's older calculation of an electric tank, which is separate code.
  - *`condenserCorrection`* has to be there as for a machine, and has no effect on an element.
- **AMB-347 · Water heaters that serve both zones of a building, for Cep** (Eqs. 988, 1952, 1960 and 996–1004). The file counts the tanks of all flats in one generation, and the flats stand in two zones, or in several groups.
  - *What the text says.* Every tank of the generation gets the same part of all draws, and each zone pays by its demand.
  - *Reading.* Each zone has a part of the tanks by floor area, as for DH (AMB-231). Every tank gets the same draws when the parts of the zones in the draws are those in the floor area. The result is then that of the text. In an invented building with flats of one size it is the same to nine digits.
  - *Limit.* When the floor area behind the taps of a zone on that generation is more than 10 % away from its part of the floor area, the study is refused (`ZONES_SHARE_PLANT`). The same holds for the groups of flats of one zone (AMB-430). Below that, the tanks of one zone get up to 10 % more hot water than those of the other. The heat that they lose hardly depends on it.
  - *Doubt: small.* Before, such a study had a DH and no Cep.

## Water heater on extracted air

A [heat pump water heater that takes its heat from the extracted ventilation air](../extract-water.md). Page numbers are those of the PDF.

- **AMB-171 · The air that reaches the machine** (§8.26, Eq. 1407, p. 919, §6.5, Eqs. 647–654, p. 408, and Tables 180–182, pp. 784–785). The source is the air behind the fan of the extraction. It has the temperature and the density of the rooms at the end of the hour before, with the moisture of the air in the density. The leaks of the ducts bring in air of the space around them. The flow counts as positive, although Eq. 654 prints a minus sign.
  - *Ducts.* The resistance `R_rep` and the coefficient b have no default, so both are inputs.
  - *Humidity and frost.* The sheet has no humidity of the source, no heat of condensation and no defrosting. None is added.
  - *Doubt: small*, but medium for the moist density. It changes the flow by less than 1 %.
- **AMB-172 · Which ventilation can feed it** (§8.26, p. 919, and §6.5). Extraction with a fixed or an assessed humidity-controlled flow. Of several systems, one is named and gives only its own air. The flow is the mean of the week. No page says that the machine changes the flow, so the air balance of the house stays the same. *Refused:* balanced ventilation. The text names it as a source, but whether the machine gets the air before or after the exchanger decides how warm it is, and the text leaves room for both.
- **AMB-173 · The most heat that the air can give** (§8.26, Eqs. 1453–1455, p. 929, Eq. 1291, p. 813, and Eq. 1296, p. 814). The flow of the air and `Tair_lim`, the lowest temperature behind the machine, give the heat of the source. The electricity of full load comes on top. This limit comes first and the temperature limits of the machine after it. The lowest temperature of the air before the machine, `Theta_min_am`, is one of those.
  - *Edges.* A machine that gives no more heat than it uses electricity takes nothing from the air and is not limited: Eq. 1454 would divide by zero or change its sign. Without a flow, or with air at the limit, the heat is zero and only the power at rest is left.
  - *No limit declared.* −99 °C, as p. 1708 says for another sort of machine on extracted air.
  - *Exchanger.* The limit counts in the first estimate of the water temperature (AMB-063), and again at the temperature that follows from it.
  - *Doubt: small* for the equations, medium for the order in the exchanger.
- **AMB-174 · Electricity when the air is the limit** (Eqs. 1291 and 1298–1301, pp. 813–816). The limited heat is the heat of full load, and the electricity of full load stays whole. So the COP falls, also at part load.
  - *The other reading.* The electricity falls with the heat, as in a smaller machine. The equations of 2012 let it fall too, in a slightly different way.
  - *Doubt: high.* The equations are clear, but probably not meant so. In the example the Cep is 150.7, and would be 150.5 with the other reading. With 10 °C instead of 2 °C as the lowest temperature it is 157.9, and would be 150.4.
- **AMB-175 · One fan** (§8.26.3.4.2, Eqs. 1442 and 1443, p. 926, and Eqs. 641–646, pp. 407 and 408). The fan of the ventilation moves the air of the machine too. Its electricity counts once, with the ventilation. `Pvent_gaine` is only what a machine adds to that, so it is zero for `NON_DUCTED`. If the machine makes the ventilation fan work harder, enter that power in `ventilation.fans`. A machine with fan power of its own is refused. *Doubt: small.*
- **AMB-176 · Values at the flow of the house** (pp. 1454–1455). The heat, the COP and the loss of the tank depend on the flow of the test. They are to be interpolated between the tests to the mean flow of the project. The library does not see the tests, so the values that are entered must be those already.
- **AMB-213 · Several water heaters on one ventilation unit** (§8.26, Eq. 1453, p. 929, Tables on pp. 914, 916 and 918, Eq. 654, p. 408, and Eq. 1407, p. 919). Each machine gets all the air of the unit that feeds it, as Eq. 1453 is printed. Two generators on one unit both get all of it.
  - *Why.* Eq. 1453 divides the air by `Rdim` and by nothing else. That is the « nombre de machines identiques dans le même mode » (p. 916), a number of one generator. No page divides the air over several generators. The [specification](../../spec/components/heat-pump-extract-air-limit.yaml) chose the same from the text alone (`air-for-several-uses`, `all-for-each`).
  - *The tanks.* `nb_assembl` (p. 1153) is a second number of equal machines. Eq. 1453 does not name it, so it does not divide the air either. The library calculates generators with one machine (`Rdim` = 1).
  - *Against it.* The same heat can be taken from the air more than once, which no real unit can give. This lowers Cep. The words « d'une machine » (p. 918) can also be read as a division over every machine on the unit.
  - *Which air.* That of one ventilation unit, the index `s` of Eqs. 654 and 1407. A unit that feeds no water heater does not count. We are fairly sure of this. A machine beside several units takes the flow, the ducts and the fan of its own unit (`ownUnit`), while the rooms have the mean of all (AMB-189).
  - *All its air.* The calculation has one mean home, and its ventilation is divided by the number of homes. `timesMeanHome` turns that back into the whole unit. For flats it is the number of all homes in the group, also when the unit serves only some of them, because its air was divided by all. In a row every house has a unit of its own. One record for the whole row then gives 1. With several records, the houses on each are counted by their outlets, or by their part of the air when the outlets are not written house by house.
  - *Other readings.* An equal part for each machine; a division by nominal power, which has a model in Eq. 1402 (p. 919), but that equation divides loads and auxiliaries, not air; the homes on each machine; or an order of priority.
  - *How much it matters.* We tried three readings on four invented flats with one unit, in the teaching climate. The table gives their Cep. DH does not move by more than 0.1 °C·h.

    | Machines, and lowest temperature of the air behind them | All the air for each | Equal parts | By nominal power |
    | --- | --- | --- | --- |
    | Four equal, 3 °C | 86.1 | 88.8 | 88.8 |
    | Four equal, 8 °C | 86.1 | 99.1 | 99.1 |
    | Three of equal power, 3 °C | 85.5 | 86.6 | 86.6 |
    | Three, one twice as strong as the others, 3 °C | 85.6 | 89.8 | 89.1 |
    | Three of equal power, 8 °C | 85.5 | 93.3 | 93.3 |
    | Three, one twice as strong as the others, 8 °C | 85.9 | 99.5 | 99.3 |

    Our reading gives the lowest Cep, by 1 to 14 %. The difference is large because the electricity stays whole when the air limits the heat (AMB-174).
  - *Changed before release.* While 0.11.0 was being prepared, the library gave each machine an equal part. That has no ground in the equation, so we went back to what is printed.
  - *A study file* gets the note `EXTRACTED_AIR_SHARED` when several machines stand on one unit.
  - *Doubt: high.*
- **AMB-286 · A water heater on the air of other flats, in a study file** (§16.7.3, p. 1478, and Eq. 1453). The user of a program chooses the ventilation unit by its number (`Id_SF_Extraction`, p. 1478). The text does not say that the unit has to stand in the same zone or group. Some files name the unit of another zone, or have two zones that take each other's air.
  - *Reading.* The machine gets the air, the ducts and the fan of the unit that the file names, if exactly one unit in the building has that number. The note `EXTRACTED_AIR_ELSEWHERE` says so. A number that no unit has is refused (`WATER_HEATER_VALUES`), and so is such a unit in a row of houses.
  - *Temperature.* The air is as warm as in the homes with the water heaters, and not as in those that it comes from. Each zone or group is calculated by itself, and both are heated to the same temperature.
  - *Doubt.* The number may be a mistake in the study. The other reading, each machine on the unit of its own homes, changes only the air flow and the ducts.
  - *One generation for several groups of flats.* When it holds one tank with one machine for each flat on its taps, each group gets those of its own flats, as houses do (AMB-234). The groups may stand in two zones. The note `WATER_HEATERS_BY_HOMES` says so. What the tanks lose is shared by floor area (AMB-367). Another number of tanks is divided by floor area (AMB-347).
- **AMB-367 · What the tanks in the homes of several groups lose** (§8.17.3.3, Eqs. 988 and 989, p. 666, and §11.1.3.2, Eq. 2362, p. 1339). A study file can count one tank for each home in one generation that serves several groups. All that these tanks lose is shared among the groups by floor area.
  - *What the text says.* The losses of a generation go to the groups that it serves in its building, « au prorata de leurs surfaces ». That is calculated once, and for every generation. No sentence makes an exception for heaters that stand in the homes. A generation is the heaters that supply energy together (p. 653), and whoever describes the building decides which belong to one. The text itself does so with a tank in each flat: §16.17 describes them as one generation for hot water in the heated volume (p. 1695).
  - *When a tank stays with its group.* When every group has a generation of its own, or in the shared installations with a tank or backup in each home of p. 1338, whose losses are « localisées » (Eq. 2359).
  - *In the library* each group keeps the tanks of its own homes, with their own draws (AMB-234, AMB-286, AMB-379). The heat that they give the rooms is multiplied by `lossShare`: the part of the group in the floor area, times all tanks, divided by its own. All groups together then receive what all tanks lose. A group of small homes receives less than its own tanks lose, and a group of large ones more.
  - *An approximation.* In the text every tank gets the same part of all draws, so all lose the same. Here they lose nearly the same, because each is kept near its set temperature. The electricity for hot water stays that of the own homes.
  - *Before version 0.19.0* each group received what its own tanks lose, in Cep and in the DH beside it. DH alone already had the part by floor area (AMB-231).
  - *Doubt: low.* The equation has one meaning. That heaters in separate homes supply energy together is the choice of the file.

## Solar water heater

The [kit for one home](../solar-water.md) with an electric element in its tank. Page numbers are those of the PDF.

- **AMB-120 · From the test to the loop** (§9.23, pp. 1290–1293, Eqs. 2263–2273 and Table 308).
  - **Efficiency.** η0 = AC* / (0.8 A) can pass 1 with values that do not belong together. Table 308 has 1 as its maximum, so the library refuses them.
  - **Loss.** a1 = UC* · η0 is followed as printed. All collectors then lose 1.25 · UC* · AC*, although page 1292 gives UC* for each m² of the equivalent area AC*, which would be 0.8 times as much. With that smaller loss the Cep of the example would be 132.8 instead of 134.3.
  - **Angle of the sun.** Page 1293 lists the factor Kθ among the results and prints no value. The test already contains its effect, so it is 1.
  - **Status.** The tool is for certified kits, so the loss of the tank is not raised by 10 %.
- **AMB-121 · Conventional values of a kit** (Table 292, pp. 1165–1166). « Les autres paramètres » have their conventional values: an exchanger of 100 W/K and a flow of 58 W/K for each m² of collector, half of the power of the pump as heat for the liquid, and a control on the difference in temperature. The pump starts from 2 K (Eq. 2273), and not from the 1 K of other loops for homes (Eq. 1968).
- **AMB-122 · An hour of the pump** (§9.15, pp. 1168–1170, Eqs. 1965–1972). The pump runs for the whole hour or not at all, and all its electricity counts for hot water. Half of its power warms the liquid and is part of the heat of the sun in the report. A kit that runs always warms the tank: with 2 K over the collectors and no loss of pipes, Eq. 1969 leaves at least 116 Wh for each m².
- **AMB-123 · The highest temperature of the tank** (Eq. 1779, p. 1095, and pp. 1186 and 1208). The pump stands still in an hour in which the water along the exchanger is at the highest temperature of the tank. §9.15 does not say this, but the other parts of the method do. Below it the loop gives its heat for the whole hour, and Eq. 1779 then cuts each layer at the maximum. The heat that is cut goes nowhere in the method. The library shows it in every hour, month and year.
- **AMB-124 · Unequal layers** (pp. 1091–1097 and 1157, Eq. 1950). The upper two layers share the part f_aux of the volume and the lower two the rest. Water is drawn in at most 2 / min(f_aux, 1 − f_aux) passes, rounded down as printed, and no pass draws more than the smallest layer holds. What a tap does not get in an hour is asked again in the next. The temperature along the exchanger weighs the layers by the part of its height in each.
- **AMB-125 · Where the element and its sensor sit** (Table 281, p. 1087, and p. 1091). f_aux is defined with the backup in layer 3, and is the share of layers 3 and 4. So the element and its sensor are in layer 3, and the declaration does not ask for them.
- **AMB-126 · When the element runs** (§9.10.3.2, pp. 1109–1110). It needs its programme and Eq. 1813: a draw in this hour, a sensor below 55 °C less the hysteresis, or a sensor below 55 °C that is warming up. The sensor is read at the start of the hour, before the sun. Eq. 1814 is for a tank with a base only and is not applied.
- **AMB-127 · Losses once** (Eq. 1770, p. 1092, Eq. 1815, p. 1110, and pp. 1159–1161). The losses of the hour leave the tank in the step of the sun. The element then asks for what is missing below 55 °C and does not add the losses again, as in AMB-065.
- **AMB-128 · Air around the tank** (p. 670). A generation in the heated volume for hot water only stands in air of 23 °C, in Th-C and in Th-D, as in AMB-062. The losses warm the house one hour later, as for an electric tank. A kit has no loss of pipes to the house (Eq. 2270).
- **AMB-129 · Sunlight on the collectors** (§3.2 and §9.15). The collectors get the direct sun, the sky and the light from the ground (albedo 0.2) on their own plane. Only the direct sun is lost behind distant obstacles, as for solar panels. Near obstacles have no field. Without collectors there is no loop, no pump and no Eq. 1966, and the tank with its element remains.
