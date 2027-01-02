# A faster Bbio, DH and Cep for many variants

The library takes about half a second for the Bbio of a house. `libthbce2020/fast` takes 6 to 8 ms for the same house. That is fast enough for a slider that answers at once, or for a hundred variants of a wall. It is a second calculation, written in Rust and compiled to WebAssembly. **It is experimental, and the library stays the reference.**

It has the Bbio of houses, flats and offices, in one or several zones and thermal groups. It has the Bbio of teaching, canteens, sports halls, restaurants, shops, libraries, crèches, changing rooms, hotels, care homes, health establishments, airports and industry too, and the DH, Cep and Cep,nr of all of these and of a house with the most common equipment, also in several thermal groups of one zone. The DH takes about 15 ms and the Cep about 25 ms, with the DH that it needs. Hours and explanations come from `simulate`.

## Use it

```js
import { closestToOfficialResults, compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from 'libthbce2020/fast'

const fast = await loadFast()
const house = exampleHouse('electric')
const climate = teachingClimate(siteOf(house))
const study = closestToOfficialResults(compile(house, climate))

const answer = fast.bbio(study)
if (answer.refused) {
  console.log(answer.refused, answer.reason)
  const report = await simulate(study, { indicators: ['bbio'] })
  console.log(report.bbio)
} else {
  console.log(answer.bbio, answer.heatingNeeds, answer.coolingNeeds, answer.lightingNeeds)
}
```

The library reads, checks and completes the study as always, which takes about 1 ms. Any compiled study will do: a house, a shell, a described shape, an import. `bbio` is in points and the three needs are in kWh/m², with the names of `report.bbio.detail.components`. The rules are those of the study: the published method, `closestToOfficialResults` or a profile of `withBbioProfile`.

A block of flats takes longer: about 8 ms for each thermal group.

`fast.bbioParts(declaration, climate)` gives the Bbio of a building of several uses, where the library has `simulateBbioParts`: `{ bbio, heatingNeeds, coolingNeeds, lightingNeeds, parts }`, with the same four for each part and its `id`. It gives no maximum. A refusal names the part.

`fast.dh(study)` gives `{ dh }` in °C·h, or a refusal, with the rules of the comfort profile of the study. It needs a climate with a year for Th-D and a study with its equipment.

`fast.cep(study)` gives `{ cep, cepNr, dh, bought }`, with the rules of the energy profile for the year and those of the comfort profile for the DH. `dh` is absent for cooled rooms whose DH is refused. Its climate needs both years. `cep` and `cepNr` are primary energy and `bought` is final energy, all in kWh/m² a year. With solar panels there is also `panels`: what they give, and what the house uses of it at once.

- **Keep one climate object** for all variants of a house. The first Bbio on a climate takes 30 to 50 ms, because it prepares the weather and the sun on each surface. The next ones use them again. The engine keeps 64 years of weather at most, one for the Bbio and the Cep of a climate and one for its DH, and takes some 5 MB for each. Beyond that the oldest leaves, and is prepared again when it comes back.
- **Use a worker** in a browser for many variants. A compiled study cannot be sent to a worker, so compile it there.
- **Show the reference in the end.** Calculate the variant that somebody chooses with `simulate`.

An error that is thrown, and is not a refusal, is a mistake in the fast calculation. Use the library for that study, and call `loadFast` again before the next one.

## What the Atelier uses it for

The [Atelier](studio/changes.md#try-a-change) shows its figures beside the choices of a setting, in the list, in the range of what is not decided, and **while a slider is in the hand**. The house itself always ends with the figures of the library.

Under a slider the page shows the figure of the library for the house on screen, plus the step that the fast calculation finds from that house to the one under the hand. We measured how far that is from the library, for 218 values of all sliders in three example houses, with the rules of `closest`:

| | Half within | Nine of ten within | Largest |
| --- | ---: | ---: | ---: |
| Bbio | 0.01 points | 0.03 | 0.36 |
| DH | 0.02 °C·h | 0.9 | 5.4 |
| Cep and Cep,nr | 0.0002 kWh/m² | 0.01 | 0.06 |

The DH sometimes goes back by 3 to 14 °C·h between two neighbouring values. The library does the same at each of the 26 places where we saw it, to within 0.1. So a DH that moves under the hand shows what the method does. Where it was more than 3 °C·h from the house, the library agreed on the direction in all 136 cases.

A figure for one house takes 40 to 50 ms in the worker of a browser on a laptop. The fast calculation is the smaller part of that: the library also reads and checks the house, which takes about 17 ms for the house of the opening. No single part of that stands apart from what a slider changes, so nothing is kept between two values.

## Where the file is

`loadFast()` takes `thbce.wasm` beside its own module. This works in Node.js from 22.3, in a browser without a bundler, and with a bundler that knows `new URL('./file', import.meta.url)`, such as Vite. Otherwise give the address or the bytes yourself. The package has the file as `libthbce2020/fast.wasm`:

```js
import address from 'libthbce2020/fast.wasm?url' // the form of Vite
const fast = await loadFast(address)
```

The file has 1200 kB, or 450 kB with gzip. The main entry of the library neither loads it nor grows by it. A page with a content security policy has to allow `'wasm-unsafe-eval'`.

## What it refuses

It refuses a study before it calculates anything, except for `STOPPED`, with a code that stays the same between versions. It never leaves something out in silence: a field of a declaration that nobody told it about is refused too. Nor does it answer where the library does not. For that it lets the library begin the year and calculate its first hour, which takes about 1 ms for the Bbio and 6 to 10 ms for the DH and the Cep.

| Code | Why |
| --- | --- |
| `NOT_PREPARED` | The library has not prepared the indicator. `study.preflight.bbio`, `.dh` or `.cep` says why |
| `NO_WEATHER` | The climate has no typical year (Th-BC), or none for the DH (Th-D), or no cold water for the Cep |
| `RULE` | The profile has a rule that this calculation does not know, or that it has for other buildings only. |
| `SEVERAL_ZONES` | DH and Cep: the building has more than one zone or thermal group. The groups of one zone go to `dhGroups` and `cepGroups`, one study for each, and two zones of homes to `dhZones` and `cepZones`. Several buildings go to `dhBuildings` and `cepBuildings` |
| `NOT_A_HOUSE` | The use is none that this calculation has for the indicator. `where` has the number of the use |
| `SHARED_AIR` | The groups of a zone share their air in a way that it does not know |
| `SOLARIZED_BUFFER` | A window behind a veranda or another sunlit unheated space has a box for its shutter, or a bridge there has no radiation in detail |
| `BUFFER_WINDOW` | A window stands towards an unheated space with its own heat balance |
| `POINT_BRIDGE` | There are point thermal bridges |
| `VENETIAN_BLIND` | A window with a Venetian blind is not vertical, or its slats or its control are not declared |
| `SECOND_PROTECTION` | A window has a second protection, against glare, without a shutter or blind as the first. The library refuses it too |
| `NEAR_MASKS` | The fins and overhangs of one surface are made for different sizes of it |
| `SITE_WIND` | The building says that its site is sheltered from the wind or exposed to it. The method knows only the ordinary site (p. 145 of Annexe III), and the library refuses another too |
| `NO_LEAK` | The envelope lets no air through at all |
| `SUN_WITHOUT_LOSS` | Walls, roofs, floors and bridges together let no heat through, but the sun warms them |
| `LOSS` | Walls, roofs, floors and bridges lose more heat than the rooms can give them |
| `GLASS` | The windows are larger than all inner surfaces of the rooms |
| `START` | The first hour is not a fixed state |
| `SETPOINT` | The setpoints are not those of the conventional Bbio. The library refuses them too |
| `SHUTTER` | A shutter has a control that it does not know |
| `VENTILATION` | DH and Cep: the ventilation is not in the list below |
| `EQUIPMENT` | DH and Cep: the heating, the hot water or another use has equipment outside the list below |
| `COOLING` | Cep: the machine that cools the rooms is not in the list below |
| `FANS` | DH and Cep: ceiling fans of several homes, or described in another way than the library does |
| `OPENING` | DH and Cep: the windows open in a way that it does not know |
| `UNKNOWN_FIELD` | The study has a field that it was never told about |
| `INCOMPLETE` | A number that it needs is missing |
| `LIBRARY` | The library itself does not calculate this study, and `reason` has its words. `study.preflight` cannot tell, because the library finds it at the start of the year: a machine that contradicts another, or a state before the first hour that is not possible |
| `STOPPED` | The calculation stops on a value of this house, and `reason` says on which. The library mostly stops there too: a temperature of the rooms outside the range from -50 to 100 °C, or windows that lose more heat with open shutters than the rooms can give them |

Boxes of roller shutters count in all three, by their area and U-value: `building.envelope.vrBoxes` of a full declaration, in a window or behind the lintel.

A described house (`compileShape`) may have overhangs, fins, a pergola, a garage and soil against its walls (`shape.earth`).

A veranda counts in all three, with its blinds and with walls that open. So do Venetian blinds, worked by hand or by a control, with slats that are fixed or follow the sun.

For the DH and the Cep it knows this equipment:

- **Heating:** electric heaters, an air-to-air heat pump, an air-to-water heat pump on radiators or a heated floor, with its tank or beside another heater for the water, a heat pump on the ground (water in probes or refrigerant in pipes) with its tank, and a gas boiler on radiators. Several equal heat pumps count as one with their power together. Behind an air-to-water heat pump there may be an electric heater for the rooms. A stove for pellets or for logs may heat the day rooms and part of the bedrooms, with electric heaters for the rest. So may air-to-air heat pumps. Electric heaters may warm some rooms, such as bathrooms, beside the radiators or the heated floor of a heat pump (AMB-089, AMB-277, AMB-349). Radiators may heat with computers (AMB-332 to AMB-335). A heat pump on the air that the ventilation draws out may heat the rooms and the tank of each home, with an electric heater behind it. In a house of one home it may mix that air with outdoor air. Homes of one group may have such heat pumps of two sorts (AMB-431), or gas boilers of several sizes beside electric heaters and electric tanks (AMB-372).
- **Cooling:** one air conditioner on outdoor air, or several equal ones, that serve all rooms through units without ducts. They can be the air-to-air heat pumps that also heat, or machines of their own beside any other heating. The DH is calculated without it, as the method asks. A home may have several of these machines, also of different kinds, with ducts and with fans of their own that count apart, and with coils that follow the need (AMB-261, AMB-262, AMB-270). Or a heated floor that the water from the ground cools through an exchanger, which counts for the DH too. Or a heated floor that its heat pump on outdoor air also cools, in one home or for all homes of a building, with pipes in common or not (AMB-351). The rule `STANDBY_OF_COOLING_MODE` for that machine is refused (`RULE`) if it has another power at rest while it cools.
- **Ceiling fans:** one type, or several types in rooms for the day and for the night, each with any of the three controls. In a house with cooling they count for the DH only, as the method asks.
- **Hot water:** the tank of that air-to-water heat pump, an electric tank, an electric heater without a tank, a heat pump water heater on outdoor air or on the air that the ventilation throws out, with a compressor that goes on and off or has a variable speed, a gas water heater without a tank, a solar water heater that was tested as a whole, with an electric element, also behind a hill or trees, or the gas boiler of the rooms without a tank. The tank of a heat pump may have an electric element that warms its upper half or another part of it. Homes of one group may have water heaters of several kinds, on outdoor air or on that of the ventilation, or with an element alone, and more or fewer tanks than homes (AMB-193, AMB-213). The tanks of several groups may serve the homes of all, and then share their losses by floor area (AMB-367). The air-to-air heat pump that heats the rooms may also heat the tank of its home, and cool or not (AMB-291, AMB-300). In the DH an element alone among heat pumps is refused with the rule `TANK_ROOM_20C` (`RULE`).
- **Ventilation:** extraction with fixed flows or with the flows of an assessment (humidity-controlled), through inlets with a fixed or a self-regulating flow, and balanced ventilation with a heat exchanger, also with electric coils against frost and behind the exchanger.
- **Solar panels** on the house, for the Cep.
- **A car park that several houses share,** for the Cep: its light and its fans. The light may react to people until midnight.

Floors cooled in another way than by the ground or by the heat pump that heats them, solar collectors behind a wall at a distance (`verticalPlanes`), and heat pumps of several homes that mix extracted and outdoor air are refused.

**A buffer tank for the heating** may stand behind the heat pump of one house that also makes the hot water, on outdoor air, the ground or extracted air (AMB-632). **Radiators on a circuit of their own** may stand beside a heated floor in one house (AMB-635), with that tank or without. The tank behind a heat pump of several uses (AMB-692) is calculated too.

A tank that stays below 55 °C for more than a week gives a result with `coldTank`, as the library gives a message (AMB-290). `extremeWaterHours` counts the hours in which the water in the pipes was warmer than 100 °C or colder than -50 (AMB-419). The library goes on in the same way, without a count.

### Flats

**Several groups of homes in one zone:** `fast.dhGroups(studies)` and `fast.cepGroups(studies)` take one study for each group, as `simulateGroups` does, with `{ hall: { groupId } }` where a group is the hall. The library calculates the mean home of each group. The engine needs whole groups here, because the air of the zone is shared out by their size. So the rooms and the flows are multiplied by the number of homes again, and each home has its own equipment. The lifts and the solar panels are those of all groups together. Air-to-air machines may serve several groups (AMB-271). In eight invented zones the DH is within 4e-7 °C·h. The Cep is within 3e-10 kWh/m², or within 5e-5 where the library moves as much by itself.

**Two zones of homes:** `fast.dhZones(zones)` and `fast.cepZones(zones)` take for each zone its study, as `simulateZones` does, or `{ groups, hall }`, as `simulateZonesOfGroups`. The zones can have equipment of their own, or share a boiler, a heat pump, a heat network, electric heaters, lifts and solar panels. The engine gives the Cep of the building only, and not that of each zone.

- **Electric heaters for several groups or zones that are always connected** are one generation in the engine. It heats all of them for as long as one is in its season, as the library does (Annexe III, Eqs. 839 and 840). It has the power of all together, where the library gives each group its part of it (AMB-233). That differs only in an hour in which one part is not enough.
- **A sunlit unheated space that touches both zones,** or several groups of one, takes the heat of all of them.

The DH and the Cep of flats are those of the mean home, as in the library: one zone with one group, with the equipment of one home. The Cep has the lifts of one zone, the car parks and the light of halls and stairs. Solar panels that serve several homes, also beside their lift, are calculated with all those homes in the engine.

**A boiler, a heat network or a heat pump for several homes**, of one group or of several, is one generation of the building with its pipes and its hot water loop. The engine then has all homes, and not their mean. It takes condensing gas boilers, wood boilers or the substations of a heat network, with a tank or without, or a heat pump on outdoor air with a tank. Behind the heat pump there may be an electric heater for the rooms or a gas boiler, which also warms the upper half or another part of the tank, or a second tank. Equal boilers and equal tanks divide the work, so the engine gets them as one large one. Hot water may have a substation of its own, with heat pumps on extracted air before it and an exchanger beside the tank (AMB-498, AMB-499, AMB-645). If such a tank lacks heat for the hot water for more than 12 hours on end, both calculations stop (`STOPPED`), as p. 1140 asks. With the rule `TANK_ROOM_20C` the engine also has 20 °C around that tank, and the library keeps the 23 °C of a generation for hot water alone. So closest to official results the Cep differs by 0.02 kWh/m² in one study, and by the text it does not. The text does not name this tank. The file of that study cannot tell either: 20 or 23 °C moves the heat that the tank takes in a year by 0.05 %, and our heat is 0.3 % above the file with both. The plant may stand in the heated volume, and then 60 % of what it loses warms the rooms, in the DH too. A cold floor or cold water beside the plant are refused. In 26 invented buildings the DH is within 1e-11 °C·h and the Cep within 6e-8 kWh/m², or within 4e-4 with a tank of a boiler or substation in the heated volume: the engine has heat from the tank before the first hour, and the library has not. Where the declaration gives each group a common branch of its own (`NO_PHYSICAL_BRANCH`), the engine still mixes their water by its flow (Eqs. 903 to 907, p. 597), and the library takes the warmest network. A study file makes one branch for all, and then both mix (AMB-623). In five flats of a study the Cep differs by 0.03. The library moves as much by itself there when one wall changes by a part in 10¹² (AMB-217).

**Several equal machines:** boilers count as one heater with the numbers of one of them, so their default losses are right in `closest` too (AMB-339). A heat pump tells how many machines warm each tank, which the rule `HOT_WATER_TIME_PER_MACHINE` needs. With tanks that boilers warm among the rooms, the Cep is up to 0.0003 kWh/m² lower than that of the library: about 42 Wh a year for each tank, for one tank and for three. It is no rounding, and we have not found the cause.

**Several uses in one building:** `fast.dhUses(uses)` and `fast.cepUses(uses)` take what `simulateUses` takes. The engine calculates each use by itself, or together where they are on one plant, and the bridge adds them up by floor area: `{ cep, cepNr, areaM2, uses }`, with the same for each use and the DH of its groups. Given maxima are not read. A refusal names the use. Lifts and solar panels may serve several uses (AMB-652). The engine calculates each use without them and gives the electricity of every hour. The bridge then adds the lifts, with the function of the library itself, and divides the panels by what all uses take in the hour. So this part of the lifts is no second calculation. In an invented building with homes, offices and a canteen the Cep is within 2e-5 kWh/m² of the library by the text, which comes from the open windows of the homes, and within 1e-9 closest to official results. Refused is a mean house with `houses` (`EQUIPMENT`).

**Several uses on one boiler, heat network or heat pump** (AMB-462 and AMB-677) are one building for the engine, with a zone for each use, or two for homes. What the plant loses among the rooms warms them, so their DH is calculated together too. Each zone has its own rules, and the plant has those of homes. In 30 invented buildings with homes, offices, a school and a canteen, each with both sets of rules, the DH is within 4e-6 °C·h. The Cep of each use and of the building is within 1e-9 kWh/m², or 1e-4 with a tank among the rooms, as for homes alone. In 21 invented buildings on one heat pump, for the rooms alone or with one or two tanks, the DH is within 1e-7 °C·h and the Cep of each use within 0.00002 kWh/m², but for two. Three flats with water heaters of their own are 0.0014 apart by the text, as they are without the school. Three flats, a school and a care home are 0.03 apart: the heating restarts for three days at the end of May in one of the two calculations. That is the drift of the open windows [below](#how-close-it-is): one part in 10¹⁰ in a wall of the flats moves the library itself by the same 0.03. Fan coils, heated floors and electric heaters of uses other than homes are in it too, and the Cep is as close. With gas boilers behind the heat pump (AMB-691) the Cep is within 1e-8 kWh/m² when the tank stands outside the rooms. Among the rooms it was 0.00003 apart in one building and 0.05 in another, where one part in 10¹⁰ in the volume of the flats moves the library by the same 0.05. The heat pump may also cool one or more of the uses (AMB-683). In 15 invented buildings with a cooled school, cooled homes or both, closest to official results, the DH is within 2e-8 °C·h and the Cep of each use within 1e-5 kWh/m². By the text the DH is as close. The Cep is within 0.002 there, except where the homes are cooled and their networks can be closed off. Then it is up to 2 apart, by the same drift of the open windows: those flats differ by 1.5 without a school, and the library itself moves by as much when a wall changes by one part in 10¹⁰. A second heater may stand beside a heat pump that also cools, and uses without homes may have gas boilers or a buffer tank for heating (AMB-692). In 12 more invented buildings the DH is then within 1e-8 °C·h and the Cep within 1e-6 kWh/m². With a buffer tank behind homes and a school the Cep is within 0.0001 kWh/m² closest to official results, and 0.05 apart by the text. On networks that are always connected, a use with only a ventilation unit for its heat or its cold follows the season of the others (Eqs. 839 and 840, p. 554). That Cep is within 1e-8 closest to official results, and up to 0.8 apart by the text. Both are the same drift: one part in 10¹⁰ in a wall of the flats moves the library by 0.05 and by 0.8 there. Refused for now: without homes, our rules for gas boilers that stand among the rooms, because in the DH the library takes them there and not for homes.

**Several buildings on one plant, or on electric heaters that are always connected:** `fast.dhBuildings(buildings)` and `fast.cepBuildings(buildings)` take for each building the study of its zone or of its two zones, as `simulateBuildings` does. Each building has its own DH, Cep, car parks, lifts and solar panels. Pipes may serve all buildings, one of them or one zone: each study declares the whole of those that it hangs on, and nothing feeds other pipes. Homes without common pipes meet only in the plant, which then works at the temperature of the warmest (AMB-623). The heat that common heating pipes give to the rooms goes by the floor that they serve (Eq. 890, AMB-220). With electric heaters beside a common heat pump on 10 % of the floor of one building and 30 % of the other, the Cep differs by 0.004 kWh/m² by the text, by which the library itself moves too, and by 0.0009 closest to official results. On common electric heaters the Cep of two invented houses differs by 0.0025. In nine invented cases with a plant the DH is within 1e-9 °C·h and the Cep within 5e-4 kWh/m². The library gives the rooms heat of a hot water loop from before the first hour (AMB-195), and the engine does not. When two zones are in spring close to the day on which the heating restarts, one of the two may restart and the other not, and then the Cep differs by up to 1 (AMB-217). Where a plant is too weak for months, that heat stays owed and only shows in the hour in which the plant has caught up: in one case 90 Wh of electricity in November.

### Offices, teaching, canteens and sports halls

For the DH of offices, teaching, canteens, sports halls and the other uses that it has without homes (6, 12 to 18 and 28) it knows, in one group or in several:

- **Lamps** with their controls by presence and daylight, and lamps on the desks.
- **Windows** that people open, or a control with the settings of the text or with its own for each season.
- **Ventilation:** one or several balanced units, with or without an exchanger and a bypass, with a coil against frost, and with stronger ventilation against heat. Water may evaporate in their stale air. In the DH they may also have a coil that warms the fresh air. A unit can blow air of the rooms in again (type 2), and also follow the need of the rooms (types 3 and 4). Systems that only extract. Rooms that are aired by hand.
- **Hot water:** electric tanks, the tank of a machine that also heats the rooms, electric heaters without a tank, or the heaters that the text assumes in a project without any, in the uses for which it does.
- **Heating** through one kind of electric heater, indoor unit, radiator or heated floor, or through the emitters that air-to-air machines and machines on water describe themselves. With a heat network or a machine that warms water the pipes count, and nothing else of what makes the heat does.

The Cep knows the same ventilation, lamps and hot water, and besides:

- **Heating** by electric heaters or by equal air-to-air machines with one indoor unit or several, which may also cool. The fans of these units may be declared by their power, for some units and not for others, and with the air that they move, so that their coils follow the need for cold (AMB-270). One machine may have both kinds.
- **Machines on outdoor air whose water** warms, and may cool, fan coils, and warms floors and radiators, each on a circuit of its own, with electric heaters beside them. Each circuit may have pipes that lie outside the rooms or are shared. The machines may also warm the fresh air of one or several ventilation units, against frost or to a set temperature, and cool it in the Cep, through pipes and a pump for each unit (AMB-573). Or the air of that unit heats the rooms, and cools them in the Cep, by its temperature or its flow (types 3 and 4, AMB-658), alone or beside the fan coils, floors and electric heaters. The machines may also warm a tank for the taps, stand among the rooms, and have water of one temperature all year (AMB-676). In 21 invented offices, schools and care homes with such a tank, with each of the two sets of rules, the Cep is within 1e-10 kWh/m² and the DH within 3e-8 °C·h.
- **One machine on outdoor air for a floor and a tank,** which may cool the floor (AMB-415). After a weekend the floor can need water above 100 °C for an hour, and the calculation goes on, as in the library (AMB-419).
- **A heat network** that warms radiators through pipes and pumps, and the coils that warm the fresh air of one or several ventilation units. In 22 invented offices and schools the Cep is within 1e-8 kWh/m².
- **Coils on water in two ventilation units** of a group (AMB-573), from a heat network, boilers or machines. In 30 invented offices and schools, with each of the two sets of rules, the Cep is within 1e-10 kWh/m² and the DH within 1e-8 °C·h.
- **Electric coils in a ventilation unit** (AMB-660), also in one for several groups. In 30 invented offices and schools, with each of the two sets of rules, the Cep is within 1e-8 kWh/m² and the DH within 1e-8 °C·h. A unit may have one electric coil and one on water, either way round: in 30 more, the Cep is within 1e-10 kWh/m² and the DH within 1e-7 °C·h.
- **Humidifiers for winter in a ventilation unit** (AMB-661), with steam or with water that evaporates, also in one for several groups. In 30 invented offices and schools, with each of the two sets of rules, the Cep is within 1e-7 kWh/m² and the DH within 1e-8 °C·h.
- **Ceiling fans** ([AMB-659](interpretations/fans.md)), in the DH too. In a cooled group they count for the DH only.
- **Condensing gas boilers or wood boilers** for the same radiators and coils, and for the hot water with a tank or without, by the text and closest to official results. In one of 45 invented buildings, by the text, the Cep is 0.000002 kWh/m² higher than that of the library, and single hours are up to 0.15 % apart: a wood boiler in the heated volume with declared efficiencies, which also warms the air of a ventilation unit. That is rounding, which its open windows make larger: the library moves as much by itself when one U-value changes by one part in 10¹⁰, and with a tenth of the opening the two agree to 1e-11.
- **Lifts and car parks** of the project, and solar panels.
- **Electric heaters behind machines that warm water** (AMB-680), also where these warm a tank or serve several uses (AMB-690), gas boilers in their place behind heat pumps of homes and other uses (AMB-691), and **electric heaters without a tank** for the hot water (AMB-681), both in the DH too. In 24 invented offices, schools and care homes, with each of the two sets of rules, the Cep is within 1e-9 kWh/m² and the DH within 1e-8 °C·h.
- **Ventilation units and extractions with several sets of ducts** in one group (AMB-420), in the DH too. In 40 invented offices, schools and care homes, and in 15 zones of several groups, with each of the two sets of rules, the Cep is within 1e-9 kWh/m² and the DH within 1e-8 °C·h. One case can differ, and did not in these: an hour without any air in a unit for several groups. The mean temperature there, of which the text says nothing (AMB-386), counts each group once in the library and each of its sets of ducts once here.

Machines that only cool are refused.

**Several groups of one zone** of offices or teaching: `fast.dhGroups(studies)` and `fast.cepGroups(studies)` take them as `simulateGroups` does, with one of them as the hall or without, and all seven uses with rooms (3, 4, 5, 7, 25, 26 and 27) go the same way. Each group has the ventilation, the heaters or machines and the tanks of its own, and some may be cooled and others not. Several groups can also have one ventilation unit together, one set of electric heaters, also beside a machine that heats and cools one of them, or one or more equal electric tanks (`sharedAs`, AMB-486 and AMB-492). They can also have the tanks that the text assumes for a zone without hot water. A group in the middle of the building, without a wall outside, is taken too, if air leaks into another. Lifts, car parks and solar panels are those of the zone. A common ventilation unit with a coil on water is refused (`VENTILATION`). In 47 invented zones of two to four groups, with both sets of rules, each DH is within 1e-9 °C·h. The Cep of the 44 that it does not refuse is within 1e-11 kWh/m². In 60 other zones, each with something in common, the DH is within 3e-8 °C·h, and in one zone within 3e-5, where the library moves as much by itself when a wall gets larger by one part in 10¹². The Cep of the 56 that it does not refuse is within 1e-7 kWh/m².

## How close it is

The two are compared in two ways.

1. **Hour by hour, from the same temperatures.** Each hour of the fast calculation starts from the temperatures that the library had. Then the figures of the year agree to 1e-9 and each hour to 1e-7 of its size. This shows that both have the same rules.
2. **Each by itself.** Most houses still agree to 1e-8. In others the two drift apart: the windows follow the temperature of the hour before, and a tiny difference grows from hour to hour in spring ([AMB-217](interpretations/openings.md)). The library is just as sensitive to a change that small.

For the DH and the Cep each hour also starts from the moisture of the air. We compared random houses, each with the published rules and with those of `closest`:

| | Houses | Largest difference by itself | Half of them below | From the state of the library |
| --- | ---: | ---: | ---: | --- |
| Bbio | 300 | 0.019 points | 2e-11 | 5e-12 |
| DH | 270 | 2.3 °C·h | 1e-9 | 1e-8 °C·h |
| Cep | 275 | 0.021 kWh/m² | 2e-11 | The part that depends on the DH takes over its difference. In every other respect the hours agree |

The library itself refused the other random houses. In 330 earlier ones the Bbio differed by at most 0.044 points, and in 42 earlier ones the Cep by 0.2 kWh/m².

In 400 other houses, with the rules of `closest`, the Bbio differed by at most 0.097 points. The 40 that differed most agree to 1e-9 from the temperatures of the library. The tests allow 0.1. In two later houses it was 0.31 and 0.44 points, and there too each hour agreed to 1e-8 from the temperatures of the library. In 89 more, all of which it calculates, the largest differences were 0.003 points of Bbio, 7.9 °C·h and 0.10 kWh/m². Half of them differ by less than 0.001 °C·h and 0.0002 kWh/m². From the temperatures of the library their DH agrees to 1e-9. In the house with 7.9 °C·h, a change of one part in a hundred billion makes the DH of the library itself jump between 357 and 366 °C·h, and in the one with 0.10 kWh/m² a change of a few millionths in the size of one window does the same to its Cep.

The rules of version 0.25.0 for the density of the air and the start of heating were written in the engine from a description in words, by someone who had not seen those of the library. In 60 random houses for the Bbio, 38 for the DH and 62 for the Cep, with the rules of `closest`, each hour agrees to 1e-7 from the state of the library. In eleven of them the days that stay in the sum of cold decide when the heating starts in autumn. In 25 invented buildings with flats or a house beside offices, teaching, a canteen or sports, each part agrees to 0.001 points of Bbio by itself.

In 19 invented homes, blocks of flats, offices and care homes whose second heater warms from 1 to 99 % of the tank, the DH is within 1e-7 °C·h of the library by itself, but for one of 0.13. The Cep is within 0.001 kWh/m², but for one block that is 0.04 apart, or 0.08 with the rule `windows-heating-season`: there one part in 10¹² in a wall moves the library itself by as much. In two invented offices whose fixed lamps need 0 W/m² for a lux, the DH and the Cep agree to 1e-8.

Offices and teaching have these rules too since that version, and the mass of supplied air has one of its own.

In 35 invented homes where one air-to-air machine warms the rooms and the tank, and cools or stands beside another that cools, the Cep agrees to 1e-9 from the state of the library with both sets of rules, and to 0.002 kWh/m² by itself.

In 50 invented homes with Venetian blinds of every kind the Cep agrees to 1e-9 and the DH to 1e-8 °C·h from the state of the library, and in 54 the Bbio to 1e-11. By itself the DH of one is 0.6 °C·h apart. In offices and schools with such blinds, 12 for the Cep and 20 for the DH, each result agrees to 1e-8 by itself. In two offices of a real study the two differ by 0.02 °C·h and 0.0002 kWh/m².

**Flats, several groups and several zones** have only the second comparison, each by itself. In 54 random buildings of one to six groups the Bbio differs by at most 0.015 points, and in nine of ten by less than 0.001. In 66 homes and blocks of flats from real studies it is at most 0.04 points by the text and 0.07 with the rules of `closest`. One cause is known and not corrected yet: **the sun exactly on the edge of an obstacle.** Both count that as shade, but the fast calculation rounds some angles the other way and has sun. Weather files and studies give angles in hundredths of a degree, so it happens. In one block of flats it made about 0.01 points. It can happen in a house too, and in the DH and the Cep.

**The DH of flats, offices and teaching** has the second comparison too. In 16 invented offices and schools with other ventilation, lamps and hot water it differs by less than 0.0001 °C·h, with both sets of rules. In 17 random blocks of flats the largest difference is 0.25 °C·h, and 16 of them differ by less than 0.0001. In the homes and offices of real studies that it does not refuse the largest is 1.4 %, in a block of flats and in a house. A change of one part in ten billion in the U-value of the walls moves the DH of that block by 2 % in this calculation itself.

**The Cep of flats, offices and teaching** has the second comparison too. In 64 invented offices and schools and 18 random blocks of flats, with both sets of rules, the result agrees to 1e-9 and each hour to 1e-7 of its size. The same holds for 20 more offices and schools with indoor units, water circuits or air of the rooms that is blown in again. From real studies there are seven blocks of flats, and 13 houses that share a car park. Some agree as well. In the others the two drift apart in spring, as in other houses: by 0.07 kWh/m² in one block and in one house, and by at most 0.02 in the rest.

**Why the air can be more than 1 K apart and the rules still the same.** In an invented block of flats, the one of the [test of heat pumps before a substation](../tests/heat-pump-before-substation.test.js) with an ordinary tank, the air of the two Cep differs by 2e-12 K in the first hour of the year and by up to 3.5 K in single hours from May on. The Cep differs by 0.0001 kWh/m². That is rounding, which the windows make larger:

- *Where it grows.* In the hours in which people open the windows, in spring. A room that is a little warmer opens them a little further, and is then cooler an hour later by two or three times as much. With a tenth of the opening the two agree to 1e-9 K in every hour of the year.
- *The library does it too.* With one wall that loses one part in 10¹² more, its own air moves by up to 1.8 K and its Cep by 0.0004. With one part in 10⁹, the library differs from itself by about a hundred times what it differs from the fast calculation. That ratio stays the same within 2 % from 22 to 28 April, while both grow more than a hundred thousand times. A rule that one of them lacks would change it.
- *A small house shows the same:* the electric example with one of its four walls and without thermal bridges. By itself its air drifts 1.7 K apart. When each hour starts from the library, every hour agrees to 1e-10 of its size.
- *So do sports halls with large windows, in the DH.* In three of 18 invented buildings without homes the two differ by up to 2.3 °C·h, of 1,600 to 2,900. When the U-value of one window changes by one part in 10⁹, the library itself moves by up to 2.7 °C·h. An office in the same test moves by less than 0.000001.
- *And large shops and private sports buildings.* In 18 invented buildings of the uses 6, 12 to 18 and 28, with both sets of rules, the Bbio agrees to 1e-9. So do the Cep and, in nine of them, the DH, but for shops and private sports buildings: there the DH differs by up to 3.2 °C·h, of 2,600, and the Cep by up to 0.02. Air crosses both, as it does sports halls.
- *And hotels, care homes, health establishments, airports and industry.* In 20 invented buildings of the uses 8 to 11 and 19 to 24, with both sets of rules, the Bbio agrees to 1e-9, but for industry in three shifts, where it differs by up to 0.0003. In one building of each use the Cep agrees to 1e-9 and the DH to 1e-8 °C·h, but for airports and industry in three shifts: there the DH differs by up to 1.5 °C·h, of 2,600, and the Cep by up to 0.02. Their windows open far and air crosses them.

**How sure a Bbio is.** With the rules of `closest` the Bbio of some houses can jump by about 4 points on a rounding difference, in the library as well. In such a house the two calculations can differ by as much, and neither is surer than the other. It was 11 houses in 896, most of them in zone H3 without shutters. [Where official results differ](official-results.md#bbio) says why. Among the houses compared above there was none.

**How sure a DH is.** [When a tiny change moves a result](small-changes.md) explains this and the other causes. In some houses the DH of the library itself moves by several °C·h when a wall changes by one part in a hundred billion. It is no error of either calculation: in the method the windows follow the temperature of the hour before, and a difference that small can grow to about 1 °C between April and June ([AMB-217](interpretations/openings.md)). The fast calculation then moves as far, not always at the same change, and neither is surer than that there. We changed all U-values by up to one part in 200 million, 24 times for each of the 115 choices of the two houses with which the Atelier opens. With the rules of `closest` the DH moved by more than 3 °C·h in 24 of them, and by 12.9 at most: the example with inertia class 5 gives 173 to 186. With the published rules it did in 42, and by 22 at most. It is not only the heavy houses: with the published rules the example with class 2 moves by 9.6. These are of the fast calculation. For the example, with class 4 and with class 5, the library moves over the same range.

[tests/fast.test.js](../tests/fast.test.js) does both for the example houses and one random house in each climate zone, with both sets of rules, and for each rule of `closest` alone. [collective.test.js](../tests/collective.test.js) and [zones.test.js](../tests/zones.test.js) compare the Bbio of flats, with the years that they calculate anyway. [fast-dh.test.js](../tests/fast-dh.test.js) and [fast-cep.test.js](../tests/fast-cep.test.js) do it for the DH and the Cep, and [fast-parts.test.js](../tests/fast-parts.test.js) for parts that only some houses have. For more houses:

```sh
npm run fast:compare -- 0 330   # the first number and how many; about ten minutes
npm run fast:compare-buildings -- 0 40 # flats, and houses of several groups; about five minutes
npm run fast:compare-buildings -- rooms 0 7 # the Bbio of the other uses
npm run fast:compare-dh -- 0 60 # the DH, with equipment at random; about four minutes
npm run fast:compare-dh-buildings -- rooms 0 16 # the DH of offices and teaching; `flats 0 20` for flats
npm run fast:compare-cep -- 0 45 # the Cep, the same; about five minutes
npm run fast:compare-cep -- 0 45 buffer # the same with a buffer tank; `"pumps circuits"` for radiators beside a heated floor. Also for the DH
npm run fast:compare-office-groups -- 0 20 # the DH and Cep of offices and teaching in several groups; `0 20 shared` for groups with common equipment
npm run fast:compare-plants # the DH and Cep of homes on one boiler, heat pump or heat network, in and outside the heated volume
npm run fast:compare-several-buildings # the DH and Cep of several buildings on one plant; `"" closest` for the other rules
npm run fast:compare-uses # the Bbio, DH and Cep of several uses on one boiler or heat network; `wood` for some, `"" closest` for the other rules
npm run fast:compare-cep-buildings -- rooms 0 20 # the Cep of offices and teaching; `flats 0 20` for flats
npm run fast:speed              # sixty variants of three houses
```

## When the calculation of the library changes

The library changes first, with its own tests and reasons. Then the fast tests say what is left to do. They compare the two directly, so a change in only one of them fails.

| What you changed | What fails | Where to change it |
| --- | --- | --- |
| A formula of an hour | A house `agrees with the library`: the message has the first hour and quantity that differ | The file of `fast/engine/src` for that component: `room.rs`, `air.rs`, `openings.rs`, `shutters.rs`, `seasons.rs`, `lighting.rs`. Each names its components of the [specification](../spec/README.md) and pages |
| A value that the library prepares for the year (areas, U-values, solar factors) | Mostly nothing: the bridge calls the same function | `src/fast-inputs.ts`, if that function moved or has a new name |
| A new field in a declaration | `UNKNOWN_FIELD` for a house that uses it | `fast/bridge/layout.js`: add it to `fields` if it does not count for the Bbio. Otherwise hand it over there and read it in `fast/engine/src/flat.rs`, and raise `VERSION` in both |
| A rule in the register of [official results](official-results.md) | `knows every rule of the register` | `fast/bridge/rules.js`: `supported`, `supportedDh` or `supportedCep`, with a field of the same id in `fast/engine/src/rules.rs`, or `unsupported` with a reason |
| Equipment: a tank with its thermostats, a heat pump, a boiler or gas water heater, the pipes, a ventilation unit | A house `agrees with the library` for the DH or the Cep | `tank.rs`, `heat_pump.rs`, `boiler.rs`, `gas_water.rs`, `pipes.rs`, `ventilation.rs` or `balanced.rs`. A value of the product comes from the library, through `fast/bridge/plant.js` |
| A timetable or setpoint | Every house | `fast/engine/src/timetables.json` |

If a change is too much work for now, refuse the houses that it touches with a code. Do not loosen a tolerance.

After a change in `fast/engine`, run `npm run fast`. It needs the version of Rust in [rust-toolchain.toml](../fast/engine/rust-toolchain.toml), with its target `wasm32-unknown-unknown`, and writes `fast/thbce.wasm` and `fast/thbce.json`. Commit both. The second file has a hash of the sources, so a test fails when somebody forgets this. The workflow also builds the file again and compares every byte. Nobody needs Rust to use the package or to change the rest of the library.

The engine has tests of its own (`cargo test --release` in `fast/engine`). They compare it with the test cases and the invented years of the specification.

For one part there is more than tests: [a proof](../fast/proof/README.md) that the hourly heat balance and the need for heat and cold follow the specification.

## Its parts

| Path | What it holds |
| --- | --- |
| `fast/index.js`, `fast/index.d.ts` | The public entry |
| `fast/bridge/` | From a prepared study to a list of numbers, or a refusal |
| `fast/engine/` | The calculation in Rust, without dependencies |
| `src/fast-inputs.ts` | The functions of the library that the bridge uses. They are not public |
| `tools/fast.js` | Builds and checks the file |
