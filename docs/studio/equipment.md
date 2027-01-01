# Heating, hot water and ventilation in the Atelier

Part of [Residential studio](../studio.md).

## Equipment

The parts come from the example houses of the library, so every value of a product is illustrative: `examples/studio/equip.ts` puts them together. The certified heat pump is the one of the opening house.

**Heating, hot water and shutters are chosen in two steps.** First the kind: a heat pump, a gas boiler, a wood stove or electric heaters. Then, in the box of the kind in use, what is asked about it: where a heat pump takes its heat and what it heats through, the fuel of a stove, the thermostat of heaters, whether the tank is in the garage, how the shutters are worked. A question with one possible answer is not asked.

- A kind takes the version closest to the present one that can be calculated, so its figures are there at once. Under its name it says which version they are of.
- Each answer has its three figures as well, or the reason why it cannot be calculated.
- In a described house an answer that nobody gave is assumed, and says so. "A heat pump, I do not know which" is a valid description: the range then runs over the heat pumps only. The file keeps which questions were answered.

[`kinds.ts`](../../examples/studio/kinds.ts) holds the kinds and their questions. For the calculation and in a file every version stays one value.

| Heating | Hot water | Ventilation, air conditioning |
| --- | --- | --- |
| Air-to-water heat pump, radiators | The same machine, a heat pump water heater or an electric tank | Any |
| The same pump, heated floor | The same machine, or a heat pump water heater | With the water heater, only ventilation at a fixed rate and no air conditioning |
| Heat pump on the ground, radiators or heated floor | The same machine | Any |
| The same, with the floor cooled by the ground in summer | The same machine | Any ventilation, no air conditioning and no ceiling fans |
| Air-to-air heat pump (split) | A heat pump water heater or an electric tank | Any |
| Air-to-air heat pump in the living room, electric heaters elsewhere | A heat pump water heater or an electric tank | Any |
| Gas boiler | The boiler, a heat pump water heater or an electric tank | Any |
| Pellet stove | A heat pump water heater or an electric tank | Any ventilation, no air conditioning |
| Log stove | An electric tank | Any ventilation, no air conditioning |
| Electric heaters, with a certified thermostat or without | A heat pump water heater, an electric tank, a solar water heater or a gas water heater | Any |

Solar panels go with all of them. One stove or one split heats 100 m² at most in the method, so a one-storey house of 120 m² is heated by neither. With electric heaters in the other rooms the split can be calculated there too. A split that only cools has no such limit. These are the limits of what the library calculates, not of what can be built. A choice outside them stays in the list, grey, with its reason. When a heating cannot keep the present hot water, its line says which one follows before it is chosen. The tests compile every combination in every house and compare the answer with these rules.

**Files and links of earlier versions** named one of sixteen packages. They open with the settings that make the same declaration, so the change to separate settings did not move their figures. Five of those packages used a heat pump with the default values of the method, or water that follows the outdoor temperature. These products are no longer offered. A house that has one keeps it, and it stands in the list as the choice in use.

On two storeys four kinds of heating are declared again, which the page says before the choice:

- the air-to-air heat pump has one indoor unit per floor, and so has the air conditioner
- the split of the living room is downstairs
- the stoves stand downstairs, with two bedrooms and the bathroom upstairs
- a heating floor is the ground slab alone, and so is a floor cooled by the ground, unless a described house has a heated floor or radiators upstairs too

**What heats upstairs?** The form asks this of a described house with an upper floor and a heated floor, under **Surface, pièces et altitude**: radiators, a heated floor or nothing. New descriptions assume radiators, marked as assumed, because that is usual. Descriptions from before this answer existed do not say when they began. They keep their results, in which the slab gives all the heat.

- **Radiators** have a circuit of their own, with water at 42.5 °C beside 35 °C for the slab ([AMB-635](../interpretations/emitters.md)). They serve the area of the upper floor. Their water and pipes are those of the example with radiators, in proportion to that area, with a pump as large as there. These are values of our own. The heat pump makes the warmer water, so in an invented house of 115 m² the Cep is 53.7, where it is 51.2 with the slab alone and 50.8 with two heated floors. “Le calcul” shows the water of both circuits.
- **A heated floor** shares the circuit of the slab, and each floor serves its own area ([AMB-630](../interpretations/emitters.md)). The part over the garage of a plan loses heat to it, with pipes as deep as in the slab. When the ground cools the floors, the pipes, the exchanger and the pump grow with the whole area ([AMB-631](../interpretations/heat-pumps.md)).
- **A floor that the ground cools** cannot have radiators beside it in the library. The form then offers the other two answers and says that the slab gives all the heat.

A slab with heating pipes takes another surface resistance in the method. Its rounded U-value can move by 0.01, and Bbio with it: 80.6 to 81.5 points in the L-shaped house, nothing in the rectangle.

**Enveloppe seule · Shell only** uses `exampleShell()`: Th-B applies conventional controls without a ventilation product, a heating system or a permit date. See [a Bbio filing](../shell.md#add-a-bbio-ceiling).

**The solar water heater** is the [example of the library](../solar-water.md): 4 m² of collectors facing south at 40°, a 300 L tank and an electric element of 1.8 kW. Its values are teaching values, which the page says under the choice, and nothing shades the collectors. The library calculates it with electric heaters only. In the picture of the energy its heat comes from the sun and not from the air, and the electricity of its pump has a band of its own. **Le calcul · The calculation** shows where the heat of the tank comes from and where it goes.

**In the garage.** A house with a garage on its plan can have its electric tank or its heat pump water heater there ([AMB-116 to AMB-119](../interpretations/hot-water.md)). Where the tank is, is asked only in such a house. The tank has the coefficient b of the garage around it, and the rooms get none of its heat. The method has no default for the pipe in the garage: the page assumes 3 m, a value of our own, and shows it. In the box of the choice of the heat pump the page says that the cold air it blows into the garage is left out. “Le calcul” adds the fan of a duct, which is not counted either. A tank in the garage heats at any time: in the coldest places a night was too short for it.

**A buffer tank on the heating?** The form asks this of a described house whose heat pump also makes the hot water, under **Surface, pièces et altitude** ([AMB-632](../interpretations/heat-pumps.md#a-buffer-tank-in-the-heating-circuit)). The assumed answer is no, so descriptions from before the question keep their results. With yes, the form asks the volume and the temperature too. It assumes 200 L, and 40 °C with heated floors only or 50 °C with radiators: values of our own, marked as assumed. It takes no temperature below that of the water that leaves for the rooms.

Outside the heated rooms the hot water tank goes with it, because the method puts both where the heat pump stands. The space around them has the coefficient b of 0.5 that the examples have for the pipes that leave the rooms, also in a house with a garage. The hot water pipe from there to the rooms is not counted.

The picture of the energy has a band for what the tank loses. “Le calcul” shows what the tank gets, gives and loses. When a tank leaves heat waiting for more than 72 hours in a row, the Cep is [too low](../buffer-tank.md#a-small-cool-tank-looks-too-good). The page then says so under the sum of the Cep and beside the volume in the form, and does not count that Cep as good: it puts the house under no ceiling of the Cep, names no setting or variant as better for it, and gives no cause for the change. A Cep above its ceiling stays above it. All this comes from a calculated year, so it is not said before that year is there. In an invented house of 115 m² with a heated floor, 200 L at 40 °C was late in some 900 hours and gave all but 3 kWh of the year. With 50 L some 600 of 3,500 kWh were never made, and the Cep was lower than without a tank. The page does not ask the question beside a water heater of its own, because the library does not calculate that yet.

### A heat pump on the ground

**Pompe à chaleur, source : sol · Heat pump, heat source: the ground** is a heat pump with the ground as its source of heat. It heats the radiators or the floor, and the page then asks whether the ground also cools that floor in summer. The [machine, the probe and the ground](../ground-heat-pump.md) are those of the examples of the library: a COP of 4.5, one probe of 100 m and ground of 10 to 12 °C. The page says that they are assumed, and that the difference with a heat pump on the air depends on them. In a described house the visitor can [give their own](#your-probe-and-your-heat-pump). A described house has the same tank losses with both, so its DH does not move with the source of the heat.

In the picture of the energy the heat is **pris au sol · taken from the ground**, in a colour of its own. “Le calcul” gives the electricity of the pump of the ground, which is already in heating and hot water, and the coldest water. Where the house has no buffer tank it also says that none is counted.

**A probe or a horizontal collector?** The page does not ask, because the method does not tell them apart: it takes two temperatures of the ground, a length and a resistance, and has no default for them. In the example of the library, ground of 5 to 17 °C in place of 10 to 12 °C raises Cep from 78.5 to 80.2. It matters far more for a floor that the ground cools: DH goes from 200 to 1,196 °C·h. Values for a collector would be invented too. So “Le calcul” shows these figures as those of the library's example, and a test calculates them again.

**The floor cooled in summer** ([AMB-138 to AMB-140](../interpretations/heat-pumps.md#a-heat-pump-on-the-ground)) is no air conditioning for the method, and the page never calls it that. The box of the choice says that the effect depends on the ground and the probe, which are assumed, and that condensation is not calculated. When a comparison shows a Cep that falls by the summer allowance, it says that too: this is no electricity saved. If the house also buys less than before, because its heating changed, it says that the allowance is a part of the fall. The picture of DH says how much heat left through the floor. The pipes, the exchanger and the pump of the example are for 76 m², and follow the area of the slab.

#### Your probe and your heat pump

In a described house with such a heat pump, **Votre sonde et votre pompe · Your probe and your heat pump** is folded under the choice of the heating. Nobody has to open it: each value is marked as assumed until it is given, **Je ne sais plus · I am not sure** or an emptied field assumes it again, and each one that is asked counts in the number of assumed values of the house. The example is known in full, so it does not ask. The values are answers of the description, so they are saved with the house and go into links, and a variant can have its own. The rules are in [`ground-values.ts`](../../examples/studio/ground-values.ts).

They stand in the order of what they do to the figures. We measured that in two houses, of 105 and 190 m², by the rules close to official:

| Value | What it does | Assumed |
| --- | --- | --- |
| COP at 0/35 °C | From 3.8 to 5.2, Cep falls by 4.3 in the smaller house and by 3.5 in the larger one, about a tenth of it. DH does not move | 4.5 |
| Ground at the end of summer | With a cooled floor and a limit of 16 °C, DH goes from 56 to 230 °C·h in the smaller house between ground of 10 to 12 °C and of 14 to 16 °C. Without a cooled floor Cep falls by 0.6 from 10 to 16 °C | 12 °C, or 2 °C more than the winter that was given |
| Water sent into the floor in summer | DH from 56 to 134 °C·h in the smaller house from 18 to 22 °C | 18 °C |
| Limit of the water from the probe | Nothing with cold ground, and up to 160 °C·h less DH for a limit 1.5 °C higher, with ground of 16 °C | 2 °C below the water sent into the floor |
| Length of the probes | With the limit: in the larger house, ground of 14 °C and a limit of 16 °C, DH is 121 °C·h with 100 m, 93 with 150 m and 46 with 200 m. Cep falls by 0.2 to 0.3 from 100 to 300 m | 100 m |
| Ground at the end of winter | Cep −1 from 8 to 12 °C | 10 °C, or 2 °C less than the summer that was given |

This is the order with a cooled floor. Without one, the winter comes before the summer, and the water and the limit are not asked. The limit is asked only where the water from the probe can come near it: the ground of the summer plus the heat of the floor times the resistance of the probe, divided by its length (Annexe III, Eq. 1410). With heated floors on both storeys, both are cooled and both count. For that heat the page takes 55 W for each m² of cooled floor, 85 W without shutters, and 4 W more for each degree of the water below 18 °C. These are our own values, above the most that our trials gave: 54 W with the slab alone and 49 W with both storeys, 81 and 65 W without shutters.

- **The COP goes to heating alone.** Table 144 of Annexe III, with the standards of the tests, has NF EN 14511-2 for heating and NF EN 16147 for hot water, so a COP at 0/35 °C is one for heating. All four COPs of the example's table move in proportion, which is an assumption of our own, and the machine gives the same heat with less or more electricity. For hot water it keeps its COP of 3. The value counts as certified, as that of the example does.
- **What the two temperatures are.** The method asks for the lowest and the highest temperature of the year where the pipes touch the natural ground, without a depth (§8.26). It works out itself how much colder the liquid gets while the machine runs. So a sensor read while the compressor runs would count that cold twice. The page says when to read it: the compressor stopped for hours, the liquid moving and the floor not being cooled. Below 7 °C in winter, or with more than 4 °C between the two, it says that these look like values of a running machine or of pipes near the surface. Both limits are ours, and the values are taken all the same.
- **A report of the drilling** often gives one mean temperature. One click takes it for the whole year. The text allows equal values for a collector of constant temperature, and we assume that this holds for a deep probe.
- **The cooling may look too good.** The ground beside a probe warms up over a summer of cooling. The method has only its yearly curve, and the page says so.
- **What does not go together** is refused with a sentence: ground that is colder at the end of summer than at the end of winter, or a limit that is not below the water sent into the floor.

### The data sheet of your heat pump

In a described house with a heat pump on outdoor air, **La fiche technique de votre pompe · The data sheet of your heat pump** is folded under the choice of the heating. It works like [the part about a probe](#your-probe-and-your-heat-pump): each value is assumed until it is given, can be assumed again, and counts in the number of assumed values. The example is known in full and does not ask. Without an answer the machine is the one of before, so older descriptions keep their figures. The rules are in [`machine-values.ts`](../../examples/studio/machine-values.ts).

| Value | What it does to the Cep, closest to official results | Assumed |
| --- | --- | --- |
| Air to water: heating COP, air 7 °C, water 35 °C | 54.4 at 4.0, 51.0 at 4.5, 47.5 at 5.2 | 4.5 |
| Air to water: COP of hot water, air 7 °C. Asked where the machine heats the tank | 53.3 at 2.6, 51.0 at 3.0, 48.6 at 3.6 | 3.0, the [median](#the-hot-water-of-a-described-house) |
| Air to water: nominal heating power at 7/35 °C | 49.7 at 4 kW, 51.0 at 5.5 kW, 55.1 at 11 kW | 5.5 kW |
| Air to water: whether its COPs are certified | 51.0 with a certificate, 60.5 without | Certified |
| Split: heating COP, 7 °C outside, 20 °C inside | Without a certificate 67.5 at 3.0, 57.5 at 4.0 and 54.7 at 4.5. Without a COP 62.4 | The default of the method |
| Split: whether that COP is certified. Asked once there is a COP | With a certificate 60.8 at 3.0, 52.5 at 4.0 and 49.7 at 4.5 | Not certified |
| Split: nominal heating power at 7/20 °C | 59.4 at 2.5 kW, 62.4 at 4 kW, 66.1 at 7 kW | 4 kW, or 4.5 kW in the living room |

The first four rows are a house of 115 m² on two storeys, the last three one of 89 m² on one level, in zone H2b and with nothing else said. Bbio and DH do not move.

- **The COP of a test, and no average of a season.** The method asks for the COP at one point and works out the other temperatures (Annexe III §8.23.3.3, Figures 117 and 118). It is 7/35 °C for radiators too. People often have the SCOP or the ETAS (ηs, in %) instead. Those are averages over a season, and the page says that they do not go there.
- **Hot water has a COP of its own**, from the test of a day of taps (NF EN 16147, Table 144). The calculation wants the COP at another point. The tank, its losses and the heat of the machine stay those of the assumed one, and then that COP moves in proportion to the one of the test. A check runs the test of sheet 9.22 again and finds the given COP.
- **A certificate decides how much of a COP counts** (Annexe III, pp. 756, 757 and 763, Eq. 1238). A COP that an accredited body certified counts in full. One that only the maker declares counts for 80 %, and for 3.5 at most in heating or 2.7 for hot water. Without any COP a split gets 80 % of 3.5, which is 2.8. So a certified COP of 3 does more than a declared one of 3.5. [Eurovent Certita Certification](https://tools.cofrac.fr/annexes/sect5/5-0517.pdf) is such a body, accredited by the Cofrac. A certificate may give the SCOP alone, and that is another value.
- **The assumed answer differs by machine.** The machines on water that the page assumes are certified products, and one answer holds for both their COPs. The split that it assumes has the default of the method, so a COP of a split is taken as declared until a certificate is given.
- **A COP that an accredited laboratory tested, without a certificate,** counts for 90 %. The library takes it. The page does not ask this third case, as for [an exchanger](#the-certificate-of-your-heat-recovery).
- **For cooling** the page keeps the default EER of the method, 2.16, and says so. The library takes a certified EER.
- **One unit in the living room** can lose by a better COP alone. Without a certificate the method counts its heat as the reduced COP times the electricity it takes, so a unit of 4.5 kW with a COP of 4.5 gives 3.5 kW. That may be too little to [help the other rooms](#one-unit-in-the-living-room). In our house of two storeys the Cep then goes from 80.6 to 84.7. With a certificate it goes to 72.4.
- **A machine that is too small looks good.** The method carries the heat that is missing to the next hours, and drops it after a while. The Cep falls, although the house is not warm. From 1 % of heat that never comes the page says it under the choice, also for the assumed 5.5 kW: a house of 210 m² above 800 m in H1b misses 5 % with that machine. The limit of 1 % is ours.

### The certificate of your heat recovery

**Without a certificate half of the heat counts.** The exchanger of the page is announced at 75 %. The method takes 80 % of what a maker declares, and 50 % at most (Annexe III, Eq. 398), so every exchanger announced at 62.5 % or more counts the same. Nobody expects that, so it stands in the words of **double flux · heat recovery** in every house, and in the box of that choice, where its effect on the Cep is seen.

In a described house **Le certificat de votre échangeur · The certificate of your exchanger** is folded under the choice. It asks whether an accredited body certified the exchanger, by the test of NF EN 13141-7. With yes it asks the percentage, which then counts in full (Eq. 396). Without an answer there is no certificate, as before. In the house of two storeys above, with an air to water heat pump, the Cep closest to official results is 58.5 without a certificate. It is 53.4 with one of 75 %, 51.6 with 85 % and 50.6 with 90 %. DH moves by 15 °C·h at most.

- **A test without a certificate** counts for 90 % when an accredited laboratory made it (Eq. 397). The page does not ask this third case.
- The fans, the airflow and the missing bypass stay those of the example. The rules are in [`exchanger.ts`](../../examples/studio/exchanger.ts).

### A fan of its own in a bathroom

In a renovated house a duct cannot always reach every bathroom, and one of them then has [its own fan](../ventilation.md#two-or-more-extraction-systems). The page does not ask for it. We tried the question with the values of the library's guide and the same normal flow for the house: Cep moved by 0.03 at most and DH by 0.1 °C·h, so no figure on the page changed. A question without an effect takes attention and gives nothing back.

A declaration with several fans opens like any other. “Le calcul” of Cep has a table for every house that takes air out: the air of each fan and its electricity. It names the rooms of each fan where the declaration says them.

### Air that is only blown in

[Supply ventilation](../ventilation.md#air-that-is-only-blown-in) is no choice on the page. The method gives no flow for it: the caller takes that from the study of the installer. A choice would need a flow of our own, and the difference with extraction would then come from that number and not from the system. The preheater that many of these machines have cannot be calculated either. A declaration with such a system opens like any other. “Le calcul” of Cep says that the air is blown in and leaves through outlets in the outside walls and through leaks, and gives the air and the electricity. No picture of the page draws air inlets, so none has to change.

### One unit in the living room

**Pompe à chaleur air/air dans le séjour · Air-to-air heat pump in the living room** is one 4.5 kW unit with the default values of the method, and electric heaters in the other rooms ([AMB-110 to AMB-115](../interpretations/air-to-air.md)). It goes with every house, also above 100 m². The calculation needs four values that depend on the house. The page works them out in `examples/studio/air-living.ts`, marks them as assumed, and lets a visitor correct them in a described house, under **Surface, pièces et altitude · Area, rooms and altitude**:

| Value | Assumed |
| --- | --- |
| Living room | The same as [around a stove](#the-living-room-around-a-stove) |
| Bathrooms | 6 m² each |
| Rooms with their heaters alone | None up to 100 m². Beyond that, whole rooms from the last one, until the living room and the others the unit helps have 100 m² at most |
| Power the living room needs in the cold | Its share, by area, of what the house loses between 19 °C and the exterior base temperature of the method |

The heat loss counts walls, windows, roof, floor and junctions as they are declared, the air of the ventilation, and a third of the leaks measured at 4 Pa. That third is a rough value of our own. For the example of the library this gives 1,320 W, where the library has 1,300 W. The page does not know which walls the living room has, so a living room with many windows needs more than its share.

When the unit gives less than 1.3 times that need, the method counts it for the living room only. The electricity for heating then jumps. The page gives both powers in the box of the choice, with what follows for the other rooms. The factor and the need at which the result jumps stand in “Le calcul”, with the account of the heating. In the example house that happens in the cold zones H1a, H1b and H1c.

### The living room around a stove

**Quelle surface fait le séjour, cuisine ouverte comprise ? · How large is the living room, with an open kitchen?** is asked with a stove, because the method lets it heat the room where it stands by itself (Annexe III §8.2.4). Nobody can guess it from the area of the house, so what is assumed says so.

| Habitable area | Assumed living room |
| --- | ---: |
| Under 70 m² | 30 m² |
| 70 to 89 m² | 35 m² |
| 90 to 129 m² | 40 m² |
| 130 to 199 m² | 50 m² |
| 200 m² and more | 58 m² |

These are the medians of 1,178 projects in [Surface maison neuve 2026](https://simulateur-prix-construction-maison.fr/tendances/taille-maison-neuve-2026-surface-sejour-garage/), read on 24 December 2026. They are worth this much: a commercial site, plans of private projects and not built houses, not a random sample. The site does not say whether an open kitchen is counted. We found nothing better for houses: a [study by IDHEAL](https://idheal.fr/media/pages/etudes-actions/nos-logements-des-lieux-a-menager/92d5e4f260-1634809494/nos-logements-des-lieux-a-menager.pdf) of 2021 measured flats only.

The other rooms fill what is left of each floor in fixed proportions, values of our own: 11 m² for a bedroom, 6 m² for a bathroom, 2 m² for a WC. An answer is refused when it leaves them less than 7, 3 and 1 m², or when the stove would heat no more than the panels do.

### The hot water of a described house

The form asks what heats the water. The machine is a usual one, and [`own-water.ts`](../../examples/studio/own-water.ts) holds its values. The example houses keep their own.

| Machine | Published value | What the calculation uses |
| --- | --- | --- |
| Heat pump of the heating | Test: 95 minutes to heat, 36 W to stay warm, COP 3.0, water at 52.8 °C. Medians of some 520 test files | Pivot COP 3.31, 1,180 W, losses 2.80 W/K, all certified |
| Heat pump water heater | Test: 421 minutes, 26.3 W, COP 2.96, water at 53.3 °C. Medians of some 70 test files | Pivot COP 3.10, 341 W, losses 1.94 W/K, all certified |
| Heat pump water heater on extracted air | Pivot COP 4.49, 4.81 and 5.33 at 49, 100 and 223 m³/h, 120 to 140 W, losses 2.17 to 2.33 W/K. **One model** | The values at the air flow of the house, as justified: the method takes 90 % of the COP |
| Electric tank | 1.73 kWh a day at 65 °C in a room of 20 °C: the median of ten tanks, **few models** | Losses 1.60 W/K, certified |
| Pipes | 6 m for each 80 m² | Annexe III, Eq. 1729 ([AMB-068](../interpretations/hot-water.md)) |

**From a test to the calculation.** A test of NF EN 16147 gives the COP of a day of taps. The method wants the COP, the power and the losses at one point, and its sheet 9.22 (pp. 1269 to 1289) finds the three that give the test back. [`water-test.ts`](../../examples/studio/water-test.ts) runs that test, and a check compares it with the same machine calculated from the components in `spec/`. The title of the sheet speaks of water heaters only. Its Table 304 also lists the air-to-water pump that heats rooms and water, so the page uses it for both. For the water heater the sheet has no exact solution at 421 minutes. The values are the solution for 420.

**The machine is a usual certified product, not the visitor's own.** The value keeps the status of the values it is the median of. For a machine without a certificate the method takes 80 % of the COP that the maker declares, and 2.7 at most (Eq. 1238), so its Cep is higher than here.

**Why they count as certified.** The method wants a certificate from an independent body that is accredited to NF EN ISO/CEI 17065, by Cofrac or by another signatory of the European multilateral agreement (Annexe III, pp. 756 and 1091). Sheet 9.22 (p. 1287) asks it for four results: the time to heat, the power to stay warm, the COP and the temperature of the water.

- **Pumps.** Bodies that give the Keymark must prove that accreditation ([CEN-CENELEC Internal Regulations, Part 4](https://www.dincertco.de/media/dincertco/dokumente_1/certification_schemes/geschaeftsordnung_cen_cenelec_teil_4_en.pdf), 9.4.2). The scheme tests to EN 16147 and corrects a declared time, power, temperature or efficiency that is further from the test than a tolerance ([Annex A](https://www.dincertco.de/media/dincertco/dokumente_1/certification_schemes/w%C3%A4rmepumpen_heat-pump_keymark_annex-a.pdf), A.4.3.1 to A.4.3.5). It checks the efficiency η and does not name the COP, from which η follows. The method takes such values without a reduction, for the COP (Eqs. 1238 and 2252) and for the losses (Eq. 1766).
- **Electric tanks.** All the tanks of the study carry NF Électricité Performance. Its licences print this loss ([an example](https://res.cloudinary.com/sonepar-fr/raw/upload/s--VeWpJnmB--/v1/documents/16/chauffeo-vm-certificat-nf-atlantic.pdf)), measured by NF EN 60379, the standard that Table 282 names. The body, LCIE, is [accredited](https://tools.cofrac.fr/annexes/sect5/5-0014.pdf) to 17065 for this mark, NF 089.

**This status was corrected after a first measurement had been seen.** The first version counted the pumps as declared and added 10 % to every loss. [What changed and what the first measurement gave](../any-shape/accuracy.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) stands beside the results.

**When the tank heats is open until it is given.** The pictures show a tank that heats at any time. The range and the headline also count the house with its tank heated only at night, and only in the afternoon, at both ends of the other open settings. Bbio needs none of this, since it knows no hot water. The precision under the figures was measured with the hours given, and the page says so while they are not.

**A water heater on the air that leaves the house** is a second answer to where the heat pump water heater takes its heat. It is offered beside ventilation that extracts, and refused beside heat recovery, where the text does not say which air it gets ([AMB-172](../interpretations/water-heaters.md#water-heater-on-extracted-air)). [`extract-water.ts`](../../examples/studio/extract-water.ts) holds its values.

- **They come from one product**, the Aldes T.Flow Hygro+ for houses ([data sheet](https://assets.aldes.fr/assets/productRefDocs/fr/FR-France-Aldes-B200-FAN-T-Flow-Hygro-MP-11023198.pdf), p. 3). Its maker prints the COP, the power and the losses that the method asks for, at three air flows. We found no other maker that does, so this is no median, and the page says so.
- **The flow.** The values are taken between those tests ([AMB-176](../interpretations/water-heaters.md#water-heater-on-extracted-air)), at 1.3 times the declared flow plus 18 m³/h of leaks for a fixed rate, which is what the library finds. For a system that follows humidity it is the least flow of the rules for these rooms, within a quarter of what the library finds. That moves the COP by some 2 %.
- **The status.** The sheet names the test standard and no certificate for these values, so they count as justified and not as certified. The other machines count as certified. With a certificate the COP would be 11 % higher.
- **The fan.** This machine draws the air itself and needs a stronger fan. Beside ventilation that follows humidity the sheet gives 17.8 to 26.8 W, taken here by the number of main rooms, where the page otherwise counts 7 W for 90 m³/h. For a fixed rate it gives nothing, and the fan stays that of the house.
- **No lowest temperature of the air behind it** is given. The tests were done with as little air as these houses have, so what the air can give is in their results.
- The example houses of the library keep [the machine of its guide](../extract-water.md), whose values are illustrative.

The picture of the energy shows the heat from this air apart from that of the outside air, and “Le calcul” of Cep says how much it is.

**What is assumed because the sources do not say it.** The test files give no volume of the tank: 200 L is the form's own, and files with 200 in their name have nearly the same medians. They do not say either whether the electronics were counted in the test, so the standby share is the default of the method, 2 %. There is no backup element.

**What the sources are worth.** The tests are those of the Heat Pump Keymark, in the [copy of the hplib project](https://github.com/FZJ-IEK3-VSA/hplib) of April 2023. They count products and not sales. The electric tanks come from a [study by Enertech](https://www.enertech.fr/wp-content/uploads/2024/05/180720_Enertech_CdM_ChauffeEau_Joule.pdf) of 2018 (pp. 36 and 37). No study of a real house was used to choose.

The equipment of the example is fitted into the rooms. A humidity-controlled system is offered where the evaluation in the library has a [layout](../ventilation.md) for these rooms, which is 50 of the 78 sets that the questions can give. The others are grey, with the reason. A split heats 100 m² a floor at most, and a stove 100 m² in all. In a larger house a pellet stove stays possible: whole bedrooms, from the last one, are left to their electric panels until the rest has 100 m², bathrooms not counted ([AMB-096](../interpretations/boilers.md)). The page says how many. It refuses the stove where it would heat no more than the panels do. The library has no such part for a log stove, which is refused above 100 m². When an answer rules out the present equipment, the page takes other equipment and says why.

The page says that the result is an estimate and not certified, and that an older house is judged by the rules for new ones, which is not its DPE. The answers are kept as data in `examples/studio/own.ts`, apart from the form. They become a `HouseShape` of the library, which an import could write as well.
