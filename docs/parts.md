# How do the home and office contribute to Bbio?

Use `simulateBbioParts` when each part has its own complete thermal balance. This classroom example places two independently balanced wings at one site. Their exterior assemblies match. Their use, reference areas and lighting differ. Both the building and [weather](climate.md) are invented.

```js
import { exampleBbioParts, simulateBbioParts, siteOf, teachingClimate } from 'libthbce2020'

const input = exampleBbioParts()
const climate = teachingClimate(siteOf(input.parts[0].declaration))
const report = await simulateBbioParts(input, climate)
console.table(report.parts.map(part => ({
  id: part.partId,
  basis: part.referenceSurface.basis,
  areaM2: part.referenceSurface.value,
  lightingKWh: part.annualEnergy.lighting / 1000,
  points: part.totalBbio,
  limit: part.rawMaxBbio
})))
console.log(report.totalBbio, report.rawMaxBbio)
console.table(report.needsOutputs.building.monthly.map(month => month.energyWh))
```

Try changing the office daylight declaration. In `input.parts[1].declaration.building.zones[0].groups[0].roomLighting.locals[0]`, set `daylightAccessRatio` to 0.5. Run the study again with the same climate. Compare office lighting, heating and cooling. How much does less daylight change the lighting heat released into the room? The dwelling should stay unchanged.

## Check the arithmetic

The home declares 76 m² of habitable area (SHAB). The office declares 80 m² of useful area (SU). Preserve each basis. For every month, sum actual heating, cooling and lighting Wh separately across the zones. Convert them to points using Annexe II §5.2.1, Eq. 126.

```text
monthly points = (2 × heatingWh + 2 × coolingWh + 5 × lightingWh) / (1000 × 156)
```

The sum of the unrounded months gives `totalBbio`. The two declared 2025 cases give limits of 74.76 and 114.2 points. The combined ceiling is (76 × 74.76 + 80 × 114.2) / 156, exactly 92611/975. `reportedMaxBbio` displays 95.0. `atOrBelowBbioLimit` compares the raw result to the exact ceiling, before display rounding (AMB-067). It addresses only this conditional Bbio comparison.

`needsOutputs` keeps annual and monthly results by group, zone and building. Its hierarchy records the AMB-079 engineering interpretation. Each part retains its threshold inputs, assumptions and coefficients. Match `diagnostics` by `partId`. Reports omit the hourly weather and simulation state.

## Offices alone

An office has usage 3, its number in Annexe III Tableau 4. Up to version 0.16.0 the library wrote 16, which is a restaurant there. A saved part with 16 and rooms is still read as an office. The rooms stood in `bureauxLighting` up to version 0.19.0, and that name is still read. A building of offices alone also works with `compileBioclimatic` and `simulate`, which give its needs and each hour, and `importRsee` reads one from a [study file](rsee/import.md#offices).

The calculation was checked against [an invented office](../spec/year/buildings/office-with-electric-radiators.json) of the specification, which was written from the text alone. With the same readings, heating, cooling, lighting and every month agree to eight decimals. With the readings of the library Bbio is 0.3 % higher.

A building for higher education or research has usage 7. It is declared in the same way, and its Bbio follows from the timetable, airflows and blinds of that use ([AMB-471 to AMB-475](interpretations/teaching.md)). Its `roomLighting` can also have the types `CLASSROOM`, `LECTURE_HALL`, `COMPUTER_ROOM` and `LIBRARY`. With `officeEquipment` it also has a [DH](#summer-comfort) and a [Cep](#energy-and-cep), and so have schools.

A primary school has usage 4 and a secondary school usage 5. Their Bbio works in the same way, but no study has checked it yet. The rooms of a primary school are `CLASSROOM`, `OFFICE`, `MEETING_ROOM`, `REST_ROOM`, `CIRCULATION` and `SANITARY`. A secondary school has no `REST_ROOM`, and also `COMPUTER_ROOM`, `MULTIPURPOSE_ROOM`, `LIBRARY` and `STAFF_ROOM` ([AMB-478 to AMB-480](interpretations/teaching.md)). The canteen of a school has usage 26 with one meal a day and 27 with three. Its rooms are `RESTAURANT`, `KITCHEN` and `SERVICE_ROOM` ([AMB-483](interpretations/teaching.md)). Teaching can also be a [part of a building](#declare-the-boundary) in `simulateBbioParts`.

### Sports halls

A municipal or school sports hall has usage 25. It has a Bbio, alone or as a part beside a school, and a DH, a Cep and a Cep,nr with its equipment, each with its maximum ([AMB-643](interpretations/sports-halls.md#dh-and-cep-of-sports-halls)). No study has checked any of them. Its rooms are `SPORTS_HALL`, `CIRCULATION`, `SANITARY` (toilets and changing rooms), `SHOWERS` and `SERVICE_ROOM` ([AMB-500](interpretations/sports-halls.md)).

The hall and the other rooms share no daylight. So every window of a sports hall says in `lights` which rooms it lights ([AMB-501](interpretations/sports-halls.md)):

| `lights` | The window |
| --- | --- |
| `LARGE_ROOM` | lights the hall: a window in a wall, or in the roof |
| `LARGE_ROOM_EVENLY` | lights the hall too, and is one of the roof windows that are spread evenly over it |
| `OTHER_ROOMS` | lights any other room, such as a changing room |

Roof windows are spread evenly if their centres are less than the height of the hall apart, and those at the edge less than half that height from it (Annexe III p. 230). The library cannot check this. It does check that these windows have an inclination below 60°, that no other roof window of the hall is `LARGE_ROOM`, and that the `daylightAccessRatio` of the hall is 1 ([AMB-502](interpretations/sports-halls.md)). Windows that open high up in the hall may need [`openingStackHeight`](interpretations/openings.md) with `TALL_ROOMS`.

### Restaurants

A restaurant has usage 13 when it is open all day (18 hours), 14 with one meal a day on five days a week, 15 with two meals on seven days and 16 with two meals on six days. Its rooms are `RESTAURANT`, `KITCHEN` and `SERVICE_ROOM`. It has a Bbio, and a DH, a Cep and a Cep,nr with its equipment, and it has to declare its hot water. A private sports building has usage 28 and is declared as a [sports hall](#sports-halls). Each has its own timetable, airflow and maxima ([AMB-662](interpretations/other-uses.md)). No study has checked any of them.

### Shops

A shop has usage 17. Its rooms are `LARGE_SALES_AREA` (more than 300 m²), `SALES_AREA`, `CIRCULATION` (with the reception), `SERVICE_ROOM`, `SANITARY` and `SHOWERS`. Beside a large sales area every window says in `lights` which rooms it lights, as in a sports hall. A shop has a Bbio, and a DH, a Cep and a Cep,nr with its equipment. Its maxima depend on the area of all shops in the building and on the category ([AMB-664](interpretations/other-uses.md)). No study has checked any of it.

### Libraries, crèches and changing rooms

A library has usage 6, a crèche 12 and changing rooms on their own 18 ([AMB-666](interpretations/other-uses.md)). No study has checked them.

| Use | Rooms |
| --- | --- |
| Library | `LIBRARY` (the reading rooms), `MULTIPURPOSE_ROOM`, `MEETING_ROOM`, `OFFICE`, `CIRCULATION`, `SERVICE_ROOM`, `SANITARY` |
| Crèche | `PLAYROOM`, `REST_ROOM`, `MEETING_ROOM`, `OFFICE`, `CIRCULATION`, `SANITARY` |
| Changing rooms | `SHOWERS`, `SANITARY` (with the changing rooms), `CIRCULATION` |

### Hotels, health establishments and airports

The day part of a hotel has usage 10 with up to two stars and 11 with three to five, and its night part 8 and 9. A care home has usage 19, the night part of a health establishment 20 and its day part 21, and an airport has 22 ([AMB-668, AMB-672 and AMB-674](interpretations/other-uses.md)). No study has checked them.

| Use | Rooms |
| --- | --- |
| Hotel at night | `BEDROOM`, `CIRCULATION`, `SANITARY`, `SERVICE_ROOM`. The method fixes the lamps of the bedrooms, so leave those out. Air does not cross this part in winter: `winterTraversant` is false |
| Hotel of 0 to 2 stars, by day | `BREAKFAST_ROOM`, `OFFICE`, `CIRCULATION`, `SANITARY` |
| Hotel of 3 to 5 stars, by day | the same, `MEETING_ROOM` (with the seminar rooms) and `BAR` |
| Care home | `BEDROOM`, `COMMON_ROOM`, `OFFICE`, `CIRCULATION`, `SANITARY`, `SERVICE_ROOM`. The lamps of the bedrooms and `winterTraversant` are as in a hotel at night |
| Health establishment at night | `BEDROOM`, `CARE_ROOM`, `WAITING_ROOM`, `PRODUCTION_AREA`, `OFFICE`, `CIRCULATION`, `SHOWERS`, `SANITARY`. Here the bedrooms do declare their lamps |
| Health establishment by day | `WAITING_ROOM` (with the consulting rooms), `PRODUCTION_AREA`, `MEETING_ROOM`, `OFFICE`, `CIRCULATION`, `SHOWERS`, `SANITARY` |
| Airport | `PASSENGER_AREA`, `SECURITY_CHECK`, `SHOP`, `OFFICE`, `CIRCULATION`, `SANITARY` (with the changing rooms) |

### Industry

A building for industry or crafts has usage 23 when it works in three shifts, day and night, and 24 when it works from 8 to 18 h ([AMB-670](interpretations/other-uses.md)). Its rooms are `PRODUCTION_HALL`, `OFFICE`, `CIRCULATION`, `SANITARY` (with the changing rooms), `SHOWERS` and `SERVICE_ROOM`. Beside a production hall every window says in `lights` which rooms it lights, as in a sports hall. No study has checked these uses.

### Summer comfort

An office with `officeEquipment` also has a DH, and so has a school or a building for higher education, with its own [numbers and maximum](interpretations/teaching.md#dh-of-teaching), and [a school canteen](interpretations/teaching.md#dh-and-cep-of-school-canteens), which has to declare its hot water. Ask for it with `indicators: ['dh']`. The declaration needs beside the Bbio:

- `lamps` in every room of `roomLighting`: the installed power and the controls (§7.1.3.2).
- `officeEquipment.ventilation`: a balanced unit or none, more of them in `otherUnits` ([AMB-573](interpretations/offices.md)), each with coils for the fresh air in `preheating` and `frostProtection`, on water or with `heatedBy: 'ELECTRICITY'` ([AMB-660](interpretations/offices.md)), with a `humidifier` for winter ([AMB-661](interpretations/offices.md)), with fresh air alone or with `recirculation` ([AMB-587](interpretations/offices.md), also with `follows` and `coils` for a unit that heats or cools the rooms by their need, [AMB-595 and AMB-658](interpretations/offices.md)), with `exchanger.frostLimitC` where the project has its own limit for frost ([AMB-168](interpretations/ventilation.md#air-that-is-only-blown-in)), systems that only draw air out, airing by hand (§6.2.3, §6.3 and §6.12), and air inlets in `airInlets` ([AMB-585](interpretations/offices.md)).
- `officeEquipment.ceilingFans`, if there are any: for each type the number of fans, the area and height of their rooms, the airflow and power of one fan and what proves them, who sets the speed, and `period: 'NIGHT'` for those of a room where people are at night ([AMB-659](interpretations/fans.md)). They count in the DH, and in the Cep of a group without cooling.
- `officeEquipment.heatingEmitter`, `slowInertia`, `floorAboveGround` and `windExposure`.
- `dhFiling`, with the date of the permit and the category of external constraint, for the highest DH allowed: 1150 °C·h in category 1, 2400 with cooling in zones H2d and H3, 2600 in category 2 and none in category 3 (annex to article R. 172-4, chapter III, IV 3). With the date alone there is no highest DH, and the date still decides the edition of the text ([AMB-571](interpretations/teaching.md)).

Only hours with people count, against the limit of category 1 at every hour: homes have a lower one at night (§13.5, Eqs. 2543 to 2551). An office with cooling is calculated as if it had none (§13.5.3.1). A study has one zone with one group. [Several groups](#offices-in-several-groups) have a study each. `officeEquipment.automaticWindows` lists the windows that a control opens: by their id for the default settings of the text (AMB-394), or as `{ id, heatingSeason, betweenSeasons, coolingSeason }` with settings of their own ([AMB-584](interpretations/offices.md#dh-of-offices)). `officeEquipment.hotWater` describes electric tanks in the rooms, the tank of a machine that also heats them, or `NONE_IN_THE_PROJECT` for the small ones that the text then assumes (AMB-396 and AMB-397). Their heat warms the rooms. Without the field it is not counted (AMB-390). Most rules [closest to official results](official-results.md) were found in homes, so they are refused here. `officeEquipment.comfortProfile: 'closest'` takes the one that offices support too, for the sun on walls and roofs.

The same invented office of the specification has a DH too. With the readings of the specification every hour of the year agrees, and the sum to six decimals: 420.314 °C·h. With those of the library, and without the heat of its hot water, it differs by 2 %. [The choices](interpretations/offices.md#dh-of-offices) are AMB-385 to AMB-395. Five files of four real projects were [compared](validation.md#offices-dh-predicted-first).

### Offices in several groups

`simulateGroups` gives the DH and the Cep of several groups for offices (use 3), schools (uses 4 and 5), higher education (use 7), restaurants (uses 13 to 16), shops (use 17), libraries (use 6), crèches (use 12), changing rooms (use 18), hotels (uses 8 to 11), care homes (use 19), health establishments (uses 20 and 21), airports (use 22), industry (uses 23 and 24), school canteens (uses 26 and 27) and sports halls (uses 25 and 28).

Offices with a sunny and a shaded side, or with different ventilation, can be several groups of one zone. They share its air.

- **Bbio** is that of the whole zone: one declaration with all groups and `bbio.sharedZoneBbio` ([AMB-470](interpretations/zones.md)). A group of circulation can be the hall through which the air passes: `hall: 'REAL'` with its `hallGroupId`, and the option `hall` of `simulateGroups`.
- **DH** is that of each group. Declare a study for each, with the group as the only one of the zone and its own surfaces, rooms and `officeEquipment`. `simulateGroups` runs them together, as it does for [homes](collective.md#groups-that-share-their-air) ([AMB-481](interpretations/zones.md)):

```js
const { groups } = await simulateGroups([sunny, shaded].map(offices => compileBioclimatic(offices, climate)))
groups.map(({ dh, limits }) => [dh.value, limits.dh])
```

What the zone has once must be the same in each study: its id, `infiltrationGeometry`, use, permeability, floor height, exposure to wind and permit. Groups on one ventilation unit each declare it with the same `sharedAs`, the same machine and the fans of the whole unit, and with their own outlets and ducts ([AMB-486](interpretations/zones.md)). One group can be cooled and another not ([AMB-495](interpretations/zones.md)).

Ask for `cep`, `cepNr` or `finalEnergy` to get the consumption too ([AMB-490](interpretations/zones.md)). Each group has its own in `office` of its report, and `cep`, `cepNr` and `finalEnergy` of the whole are those of the zone. Electric heaters and electric tanks can serve several groups. Each group then declares them with the same `sharedAs`, with the power or the tanks of the whole and its own taps and pipes ([AMB-492](interpretations/zones.md)). All groups name the same lifts and solar panels, and the same car parks ([AMB-493](interpretations/zones.md)). A shared unit whose air a coil warms or cools is refused for now.

### Energy and Cep

An office or a building for teaching (uses 3, 4, 5 and 7) with electric heaters, air-to-air machines that heat or also cool, a heat network, gas or wood boilers, one machine for a floor and the taps, or machines behind several circuits of water also has a final energy, a Cep and a Cep,nr. They need two more parts:

- `officeEquipment.heating`: `{ kind: 'ELECTRIC', nominalPowerW, restart }`. `restart` says what starts the heating again before people come back: `FIXED_CLOCK`, `CLOCK_WITH_ROOM_CONTROL` or `OPTIMIZER` (Tableau 92). Or `{ kind: 'AIR_TO_AIR', machine, fans, restart }` for machines on outdoor air that only heat. `machine` has their number, performance, compressor, limits and power at rest, as in a home. `fans` has the power of the fans of the indoor units, if it is not in that of the machine. `heatingEmitter` then describes the units, with `convectionCategory: 'AIR_HEATING'` (AMB-411). Or `{ kind: 'HEAT_NETWORK', substation, radiators, sharedPipes, airUnit, restart }`. `radiators` and `airUnit` are circuits of water, each with its flow, temperatures and pump. `airUnit` belongs to a coil that warms the supplied air, which `ventilation.unit.preheating` describes: give both or neither (AMB-412). With a coil in several units, `otherAirUnits` lists the circuit of each other one, in the order of `unit` and `otherUnits` (AMB-573). Or `{ kind: 'BOILER', boiler, radiators, sharedPipes, airUnit, bufferFactor, restart }` with the same circuits, `otherAirUnits` too. `boiler` has the fields of a `NATURAL_GAS_CONDENSING_BOILER` or a `WOOD_BOILER` of homes, without the names of its owner (AMB-650). Or `{ kind: 'AIR_TO_WATER', machine, location, floor, cooling, restart }` for one machine on outdoor air that warms the water of a floor and of a tank (AMB-415). `cooling` lets it cool that floor. The zone then has `isCooled: true`, and `heatingEmitter` is `{ kind: 'HEATED_FLOOR', … }`. Or `{ kind: 'AIR_TO_WATER_CIRCUITS', machine, cooling, emitters, commonPipes, airUnit, restart }` for machines behind several circuits (AMB-422 to AMB-425). `emitters` lists fan coils, heated floors, radiators and electric heaters, each with its part of the floor and its own circuit, and `heatingEmitter` must be absent. `{ kind: 'RADIATORS', servedAreaRatio, circuit, commonPipes, … }` has the other fields of a `heatingEmitter` for radiators, as behind a boiler (AMB-676). With `machine.hotWater` the machines also warm the tank for the taps, and `hotWater` has the kind `TANK_OF_THE_MACHINE`. `backup: { nominalPowerW }` are electric heaters behind machines that only heat: they give the water what the machines cannot (AMB-680). `location` says where the machines stand: `UNHEATED`, which an omitted value means, or `HEATED_VOLUME`. `constantWaterC` gives their water one temperature all year. `airUnit` has the circuits of the coils in the ventilation unit: `warm` goes with `ventilation.unit.preheating` or `frostProtection`, and `cold` with `precooling`. `otherAirUnits` has the same for each other unit with a coil. A `ventilation.unit` whose `recirculation.follows` the need of the rooms has `recirculation.coils` instead. An emitter `{ kind: 'SUPPLIED_AIR', ceilingBand, heating, cooling }` then gives the part of the floor that it heats and cools with its air (AMB-658). Or `{ kind: 'REVERSIBLE_AIR_TO_AIR', machine, cooling, units, heaters, restart }` for machines that warm and cool the air of the rooms (AMB-494). `units` lists the sets of indoor units, each with its part of the floor and its fans, and `heaters` the electric heaters of the other rooms. `heatingEmitter` must be absent here too, and `isCooled` is `true`.
- `officeEquipment.hotWater`, as above. `{ kind: 'ELECTRIC_WITHOUT_TANK', nominalPowerW, pipes, taps }` are electric heaters that warm the water at the moment of use (AMB-681). With `AIR_TO_WATER` it is the tank of that machine, `{ kind: 'TANK_OF_THE_MACHINE', … }` (AMB-417). With `BOILER` it may be `{ kind: 'FROM_THE_BOILER', boilerWaterC, pipes, taps }` without a tank, or `{ kind: 'TANK_OF_THE_BOILER', count, … }` with equal tanks beside the boilers. The detail of the final energy then has `fuel`, with the gas or the wood for both uses.

`officeEquipment.photovoltaic` adds [solar panels](interpretations/offices.md#cep-of-offices) on the building (AMB-413). `uses` then has what is still bought, and `photovoltaic` in the detail what the panels made and covered. `officeEquipment.carParks` adds the light and the fans of car parks and bicycle parks, by the share of the floor area (§§10.3 and 10.4). `officeEquipment.lifts` adds the lifts of the building (§10.1, AMB-421).

```js
const report = await simulate(study, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })
const { cep, finalEnergy } = report.office
console.log(cep.value, cep.detail.finalKWhPerM2, cep.detail.coolingLumpSum, finalEnergy.detail.monthly)
```

The results stand in `report.office`, also for teaching, because these buildings have other parts than homes. What differs in teaching is in [AMB-489](interpretations/teaching.md#cep-of-teaching). For higher education [one study](validation.md#a-building-for-higher-education-cep-predicted-first) has checked its Cep, and for schools none. `report.cep` and the others are those of homes, and say so. Appliances are counted apart, outside Cep. The heat of a network is no electricity: it stands in `networkHeatKWh` of the final energy and in `networkHeatKWhPerM2` of the Cep. Other cooling, other heat pumps and boilers are refused for now. `officeEquipment.energyProfile` takes `'closest'` for the rules [closest to official results](official-results.md), and `comfortProfile` does so for the DH ([AMB-531](interpretations/offices.md#dh-of-offices)). `closestToOfficialResults` sets both. The lump sum for cooling takes the DH that `comfortProfile` gives.

The invented office of the specification has 66.396 kWhep/m² with the readings of the specification, the same to three decimals. [The choices](interpretations/offices.md#cep-of-offices) are AMB-396 to AMB-399, AMB-410 to AMB-419, AMB-421 to AMB-425 and AMB-494.

## DH and Cep of several uses

`simulateUses` gives the DH of each use of a building, and the Cep and Cep,nr of the building. Each use is declared as a building of its own, with its own ventilation ([AMB-647](interpretations/zones.md#several-uses-in-one-building)):

```js
const report = await simulateUses([
  { id: 'school', zones: [{ groups: [school] }] },
  { id: 'canteen', zones: [{ groups: [canteen] }] }
])
console.log(report.cep.value, report.areaM2, report.uses.map(({ id, zones, cep }) => [id, zones[0].groups[0].dh.value, cep.value]))
```

- `groups` has a study for each group of a zone, as `simulateGroups` takes them, with `hall` and `houses` where they apply. Flats can have two zones. Homes, offices, teaching, restaurants, shops, libraries, crèches, changing rooms, hotels, care homes, health establishments, airports, industry, canteens and sports halls can stand beside each other, each use once.
- DH has no value for the building. Each group is held against the maximum of its own use, in `limits.dh` of its report.
- `cep` of a use is what it adds for each m² of its own. Only the building has a Cep to compare with a maximum.
- `maxima: { cep, cepNr }` of every use gives `report.maxima`, their mean by floor area. `houseCeilings`, `flatCeilings`, `schoolCanteenCepCeilings`, `sportsHallCepCeilings` and `cepCeilingsOf`, for offices, schools, higher education, restaurants, private sports, shops, libraries, crèches, changing rooms, hotels, care homes, health establishments, airports, industry too, calculate them.
- Without `indicators`, DH and both Cep are calculated.
- **Lifts and solar panels** may serve several uses. Every use then declares them in the same words, with all zones that the lifts serve: `{ id, numberOfDwellings, averageDwellingArea }` for flats and `{ id, usage, areaM2 }` for another use ([AMB-652](interpretations/zones.md#several-uses-in-one-building)).
- **Boilers, a heat network or heat pumps** may serve several uses too. Homes name them by the `generationId` of their generator, with `servesOtherUses: true` in the same `installation`. Each other use describes the same machine in `officeEquipment.heating`, with that name in `sharedAs`, and with `connection`: `'PERMANENT'` or `'ISOLATABLE'`, as in the homes. Heat pumps on outdoor air may do the same, for radiators, floors, fan coils and tanks, and may also cool (AMB-683) or have electric heaters behind them, which every use then names (`heatingBackup` in homes and `backup` in other uses, AMB-690), or gas boilers that also warm the tank (`boilerBackup` in homes, and `backup: { boiler }` with `boiler` in `hotWater` in other uses, AMB-691), or a buffer tank for the heating (`bufferTank` in both, AMB-692): homes then say `servesOtherUses: true` beside `homes`, and the other uses have them as `AIR_TO_WATER_CIRCUITS`, with `count` in `hotWater` for several equal tanks (AMB-677). The uses then have a DH and a Cep only together: every other function refuses such a study, except for its Bbio ([AMB-462](interpretations/zones.md#homes-and-offices-in-one-building)).
- **The date of the permit** may differ between uses, for a part that changed use by a later permit. Each use follows its own, but those on one lift must all be from before 1 May 2026 or all from that day on ([AMB-647](interpretations/zones.md#several-uses-in-one-building)).
- **Refused:** a heat pump or ventilation system for several uses. So is the published Cep when a use has no hot water, because §9.24 does not say what then holds ([AMB-648](interpretations/zones.md#several-uses-in-one-building)).
- No study with several uses has been compared with any of this.

## Without a maximum, or closest to official results

Leave `regulatoryInput` out of every part to calculate the Bbio without a maximum. The report then has no `rawMaxBbio`, `reportedMaxBbio` or `atOrBelowBbioLimit`. [`importRseeParts`](rsee/import.md#homes-and-offices-in-one-building) and [`importRseeUses`](rsee/import.md#several-uses-in-one-building) give such a declaration from a study file. With `bbio.comparisonProfile: 'closest'` in every part, the Bbio follows the rules [closest to official results](official-results.md). `comparison` in the report then says so.

## Declare the boundary

- List every source zone once in `zoneIds`. Give each part a complete `BioclimaticDeclaration` with its own building, zone, group identifiers, envelope and [starts](bbio.md). Scope each reference surface to its part ID. Supply one Th-BC climate matching every building location.
- Use at most one part of housing, and one of each other use: offices (use 3), a primary school (4), a secondary school (5), higher education (7), a restaurant of each kind (13 to 16), a shop (17), a library (6), a crèche (12), changing rooms (18), the day part of a hotel of each kind (10 and 11), the day part of a health establishment (21), an airport (22), industry of each kind (23 and 24), a sports hall (25), a private sports building (28) and a school canteen with one meal a day (26) or three (27). A part has one zone, or [two zones of flats](interpretations/zones.md#two-zones-of-flats). Keep all groups of a residential zone together. A shared Hall requires explicit `sharedZoneBbio`, for homes and for offices. Splitting a source zone, sharing a buffer across parts and automatically reclassifying a minority use (AMB-029) are unsupported.
- An office may declare a start for the humidity too, and has 6 g/kg without one. Housing requires its own humidity starts, explicit applicability, permit and applicable modulation inputs. A part without homes requires, for each group, local lighting areas and daylight access.
- Confirm that each use is in scope on the actual filing date. A part that changed use by a later permit has the date of that one, and every part follows its own ([AMB-460](interpretations/zones.md#homes-and-offices-in-one-building)).
- What `regulatoryInput` of a part needs for its maximum:

  | Use | Fields | Maximum |
  | --- | --- | --- |
  | Offices | `constraintCategory`, with `permitDepositDate`, or `permitYear` up to 2025 | from 1 July 2022 |
  | Schools (4 and 5) | `permitDepositDate` | from 1 July 2022 ([AMB-479](interpretations/teaching.md)) |
  | Higher education (7) | `permitDepositDate` and `constraintCategory` | from 1 May 2026 ([AMB-474](interpretations/teaching.md)) |
  | School canteens (26 and 27) | `permitDepositDate` | from 1 May 2026 ([AMB-484](interpretations/teaching.md)) |
  | Restaurants (13 to 16) and private sports buildings (28) | `permitDepositDate` | from 1 May 2026 ([AMB-662](interpretations/other-uses.md)) |
  | Shops (17), libraries (6) and crèches (12) | `permitDepositDate` and `constraintCategory` | from 1 May 2026 ([AMB-664 and AMB-666](interpretations/other-uses.md)) |
  | Changing rooms (18) | `permitDepositDate` | from 1 May 2026 ([AMB-666](interpretations/other-uses.md)) |
  | Hotels (8 to 11) | `permitDepositDate` and `constraintCategory` | from 1 May 2026 ([AMB-668 and AMB-672](interpretations/other-uses.md)) |
  | Care homes (19), health establishments (20 and 21), airports (22) and industry (23 and 24) | `permitDepositDate` | from 1 May 2026 ([AMB-668, AMB-670 and AMB-674](interpretations/other-uses.md)) |
  | Sports halls (25) | `permitDepositDate` | from 1 May 2026 ([AMB-503](interpretations/sports-halls.md)) |

- The date also decides the light of the meeting rooms of offices: 500 lux before 1 May 2026, and 50 lux from that day, which is probably a misprint ([AMB-363](interpretations/offices.md)). The rules closest to official results keep 500 lux. The report then says so among the `assumptions` of the part. A declaration without a date can name the edition itself, with `edition` in `roomLighting`.
- No study has checked [schools and their canteens](interpretations/teaching.md) (AMB-471, AMB-483) [sports halls](interpretations/sports-halls.md) (AMB-500) or [the uses that came in 2026](interpretations/other-uses.md) (AMB-662, AMB-664, AMB-666 and AMB-668), nor several uses in one building. A home beside an office has not been compared with an official result. Offices alone have, [with two misses](validation.md#offices-bbio-predicted-first). This study covers Th-B only.
