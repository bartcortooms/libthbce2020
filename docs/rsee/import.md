# Import the envelope of a study, for Bbio

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## What the file holds

| Part | Content | Use here |
| --- | --- | --- |
| `Datas_Comp` | Project administration: parties, address, permit | Not read |
| `RSET/Entree_Projet` | The input tree of the official thermal engine | Read |
| `RSET/Sortie_Projet` | The results of that engine, by building, zone and group | Bbio, DH, Cep and Cep,nr with their ceilings, needs by month and loss coefficients are read |
| `RSEnv` | Life-cycle analysis | Not read |

An engine input alone (root `Projet`) and an engine result alone (root `Sortie_Projet`) are accepted too. One written for hourly results has extra fields, which are accepted at the values that change nothing ([AMB-445](../interpretations/results.md)). The file describes the building as an inventory: each wall, roof, floor, bay and thermal bridge has an area or length, an orientation, a tilt and its thermal values. It holds no plan, no positions and no dimensions other than areas. The Atelier therefore draws the surfaces of an imported house unfolded and does not guess its shape, the house cannot be reshaped, and a compact `Shell` cannot represent it.

Real study files usually hold several buildings and name people. They are private documents: keep them out of repositories and issue reports. The importer never copies a name, a description or an address. It numbers the elements in file order.

## Import a house

```js
import { compileBioclimatic, importRsee, inspectRsee, loadClimate, simulate, siteOf } from 'libthbce2020'

const { buildings } = inspectRsee(xml)
const house = buildings.find(building => building.importable)
const { declaration, report } = importRsee(xml, { building: house.position })
const climate = await loadClimate({ location: siteOf(declaration), thBC })
const result = await simulate(compileBioclimatic(declaration, climate))
console.log(report.fileResults?.bbio, result.bbio.value)
```

`inspectRsee` lists the buildings of a file with their use, zones, groups, dwellings and habitable area, and gives the reason when `importRsee` cannot import one. It reads the whole record of each building for that, and calculates nothing. `importRsee` throws an `RseeImportError` with a `code` in these cases:

| Code | Case |
| --- | --- |
| `NOT_A_STUDY`, `INVALID_FILE` | No engine input, broken XML, or a required value missing or out of range, such as the number of dwellings. Or a wall, roof, floor or bay that names an unheated space which the building does not have |
| `UNSUPPORTED_VERSION` | Not an RE2020 engine input, for example an RT2012 study |
| `CHOOSE_A_BUILDING` | Several buildings and no `building` option |
| `NOT_A_HOUSE` | A use that is not calculated, or several uses in one building: [`importRseeParts`](#homes-and-offices-in-one-building) reads homes beside offices, and [`importRseeUses`](#several-uses-in-one-building) any others. For `importRseeSummer`, `importRseeEnergy`, `importRseeGroups` and `importRseeZones` also offices, which `importRseeOffice` reads |
| `SEVERAL_ZONES` | More than one zone, other than [two zones of flats](#two-zones-of-flats) |
| `UNSUPPORTED_ELEMENT` | A sunlit buffer space with outside blinds and no wind limit, with a wall tilted beyond 90° other than one that looks straight down, or beside a Venetian blind or a thermal bridge without orientation ([AMB-246](../interpretations/walls.md)), an overseas department, a zone with its middle more than 50 m above the ground that air can cross, or an unknown surface type |

**A row of houses** is often written as one zone with several dwellings, in one group or in several. It is imported as a whole: the results are those of all the homes together, and one home cannot be taken out of it. The number of homes stands in `report.building.dwellings`. It sets the occupancy, with their mean area (Annexe III Eq. 32).

**Flats** (usage 2) are imported when they are written as one zone. `report.building.usage` says so. Three things differ from a house:

- The occupancy uses its own formula, with 90 % of the area for the homes and the rest for circulation (Eqs. 33 to 36, [collective housing](../collective.md)).
- Whether air can cross the homes in winter is taken from `Zone/Is_Traversant`. The method fixes it for a house only (Tableau 22, p. 143).
- Whether the homes have windows on several sides is taken from `Groupe/Delta_trav_surv` (Tableau 43, p. 265).

A file without one of these two values is refused. Air can cross flats in winter only when it can also cross them in summer (p. 143). When the file says yes for winter and no for summer in every group of the zone, summer decides, and the note `WINTER_CROSSING_CONTRADICTED` says so ([AMB-285](../interpretations/zones.md)). The Bbio and DH closest to official results keep the yes of the file for winter (AMB-627). When only some groups say no, the file is refused. The other two imports take the same flats [for DH and Cep](dh-cep.md#import-what-summer-comfort-depends-on). [The Atelier](atelier.md#in-the-atelier) opens them too.

### Several groups in one zone

A group is a part of the building with its own temperatures. A zone can have several, for example one for each house of a row. `importRsee` reads each with its area, volume, inertia, airflow and surfaces (note `SEVERAL_GROUPS`). `needsOutputs.groups` of the result has the needs of each, by `groupId`.

- **The air is shared.** The zone has one indoor pressure, and air passes from group to group through a Hall ([collective housing](../collective.md#where-the-engineering-assumptions-enter)). The file may mark one group as that Hall (`Groupe/Is_Hall` 1). The import then uses it and says so in the note `HALL_GROUP`, because the text means a circulation space and the mark on homes may be a mistake ([AMB-215](../interpretations/zones.md)). Without a mark the Hall has no volume.
- **Occupants and airtightness are those of the zone.** The mean home is that of all groups together. When the groups have different values of Q4Pa-surf, for example because only some were measured by sampling, the zone takes their mean by the area of walls, roofs and bays (Eq. 2400, note `AIRTIGHTNESS_MEAN`, [AMB-242](../interpretations/openings.md)). A file with two groups marked as the Hall is refused.
- **Each group has its own DH.** `importRseeGroups` reads each with its equipment, as if it were a building of its own. `simulateGroups` then runs them together, because they share their air ([the guide](../collective.md#groups-that-share-their-air), [AMB-230](../interpretations/zones.md)). `importRseeSummer`, `importRseeEnergy` and `importRseeZones` give the envelope and the blocker `SEVERAL_GROUPS`.

```js
const { envelope, zones: [{ groups, options }] } = importRseeGroups(xml)
if (groups.every(group => group.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateGroups(groups.map(group => compileDeclaration(group.declaration, climate)), options)
  report.groups.map(group => group.dh.value) // one DH for each group
}
```

Each group has the notes and blockers of `importRseeSummer`. When one has a blocker, none has a DH. The number of homes of a group is that of its hot-water taps. A house with several records of taps counts once when the numbers then add up ([AMB-606](../interpretations/zones.md)). When they do not add up to the homes of the zone, all groups have the blocker `HOMES_OF_GROUPS`. Tanks of several groups are shared by floor area ([AMB-231](../interpretations/hot-water.md)), and the fan of a common extract unit by airflow. A machine among the heated rooms that serves another zone too is a blocker (`SHARED_GENERATION_ELSEWHERE`). With two zones, give the groups of one zone at a time to `simulateGroups`: two zones do not exchange air. `fileResults.groups` has the DH that the file prints for each group.

- **Cep is that of the zone.** `energy` has the same groups with their real heating and hot water, with the notes and blockers of `importRseeEnergy`. Give those declarations to `simulateGroups` and ask for Cep ([AMB-233](../interpretations/zones.md)):

```js
const { envelope, zones: [{ energy, options }] } = importRseeGroups(xml)
if (energy.every(group => group.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateGroups(energy.map(group => compileDeclaration(group.declaration, climate)), { ...options, indicators: ['dh', 'cep'] })
  report.cep.value // the zone
}
```

Each group may have its own heaters and water heaters. Electric heaters may also be common, and so may the gas boilers or heat pumps that `importRseeZones` reads for two zones, with their pipes and loop. Houses on heat pumps in one generation share them by what each asks. A water heater for each house, counted in one generation, stays that of each house ([AMB-234](../interpretations/shared-boilers.md)). A plant that serves some groups and not all, or another common plant, is a blocker (`ZONES_SHARE_PLANT`). So are solar panels on a row of houses (`ELECTRICITY_PRODUCTION`). DH stays in all these cases when `groups` has it.

A building of flats can have two zones with several groups in one or both. `zones` then has an entry for each zone, and `simulateZonesOfGroups` calculates them together ([AMB-430](../interpretations/zones.md)):

```js
const { zones } = importRseeGroups(xml)
if (zones.every(({ energy }) => energy.every(group => group.declaration))) {
  const climate = teachingClimate(siteOf(zones[0].energy[0].declaration))
  const report = await simulateZonesOfGroups(zones.map(({ energy, options }) => ({ groups: energy.map(group => compileDeclaration(group.declaration, climate)), ...options })), { indicators: ['dh', 'cep'] })
  report.cep.value // the building
}
```

### Two zones of flats

A building with flats that air crosses and flats that it does not is described as two zones. `importRsee` takes them. The declaration then has two `zones`, and Bbio adds the needs of both over the whole living area, because nothing in Th-B joins two zones ([AMB-197](../interpretations/zones.md)). `needsOutputs.zones` of the result has each zone apart. Each zone can have [several groups](#several-groups-in-one-zone). `bbio.sharedZoneBbio` is then a list with an entry for each such zone, and `bbio.initialHumidity` holds the groups of the other zone. `fileResults` has the Bbio and the ceiling of the whole building, and no loss coefficients, which the file prints for each zone.

Two zones that air crosses in the same way are one zone in the text. When they have the same height, they are read as [the groups of one zone](#several-groups-in-one-zone), with the note `ZONES_JOINED`. The results then differ a little from those of the file, which has two zones ([AMB-235](../interpretations/zones.md)). Otherwise they are refused. One study cannot hold two DH, so `importRseeSummer` and `importRseeEnergy` give no declaration for two zones, with the blocker `TWO_ZONES`. `importRseeZones` reads each zone with its equipment, as if it were a building of its own. Its result has the `envelope` of the building, and in `zones` what `importRseeEnergy` gives for one building: the study for DH in `summer.declaration`, the study with the real installation in `declaration`, and the notes and blockers of that zone. `simulateZones` calculates them together ([AMB-206](../interpretations/zones.md)):

```js
const { envelope, zones } = importRseeZones(xml, { building: 0 })
if (zones.every(zone => zone.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)))
  report.zones.map(zone => zone.dh.value) // one DH for each zone
  report.cep.value // the building
}
```

Three more codes can come up. Electric heaters of one generation may heat both zones (`ZONES_SHARE_HEATERS`). Gas boilers outside the heated volume with a tank may serve both as well, and so may wood boilers there, and heat pumps or a heat network with a tank, there or among the heated rooms ([AMB-223, AMB-228, AMB-252 and AMB-281](../interpretations/README.md)). Gas boilers behind such heat pumps may stand there too ([AMB-307](../interpretations/shared-heat-pumps.md)). Water heaters of both zones are divided by floor area when the taps on them are divided in the same way ([AMB-347](../interpretations/water-heaters.md)). Heat pumps that only heat the rooms may serve both ([AMB-350](../interpretations/shared-heat-pumps.md)). One record may hold the gas boilers of all homes of both ([AMB-370](../interpretations/boilers.md)). Another tank, boiler or heat pump of both zones blocks Cep (`ZONES_SHARE_PLANT`), and a boiler alone or another machine without a tank also DH when it stands in the heated volume (`ZONES_SHARE_GENERATION`). Shared tanks outside it, with a hot-water loop, leave DH to calculate. `fileResults.zones` has the DH that the file prints for each zone, with its `Index`. The [Atelier](atelier.md#in-the-atelier) shows both DH.

A file can print results that count no hot water although it describes taps. `fileResults.withoutHotWater` is then true, and the note `FILE_WITHOUT_HOT_WATER` says that our Cep cannot be compared with that one ([AMB-338](../interpretations/results.md)).

### Offices

A building of offices alone (usage 3) is imported when it is written as one zone. `importRsee` reads what its Bbio needs. With several groups the note `OFFICE_GROUPS_NOT_COMPARED` says that no such result was compared ([AMB-470](../interpretations/zones.md)), and `importRseeOffice` gives the blocker `OFFICE_GROUPS`. [Their DH and Cep](#offices-in-several-groups-schools-and-higher-education) have a function of its own. The Atelier shows [its figures beside those of the file](atelier.md#offices-in-the-atelier). What differs from homes:

- The reference area is the useful area (`Groupe/SU`).
- The light depends on the rooms in `Eclairage_Collection`: their kind, their part of the floor and their daylight. The lamps are conventional (Annexe III §7.1.3.1), so those of the project do not count.
- The air follows from the area. The note `OFFICE_AIRFLOW_DIFFERS` says when the file has other flows (AMB-361).
- Meeting rooms have 500 lux, and the note `MEETING_ROOM_LIGHT` says so. With a permit from 1 May 2026 they have the 50 lux that the text prints from then on. The note is then `MEETING_ROOM_50_LUX`, which says that this is probably a misprint ([AMB-363](../interpretations/offices.md)). The rules closest to official results keep 500 lux for every date.

`importRseeOffice` reads the same building with what its DH needs: the installed lamps, the ventilation, the hot water and the slow heat storage. Its `declaration` goes to `compileBioclimatic`, and `simulate` with `indicators: ['dh']` gives the DH. It has `mapped`, `approximated` and `blockers`, and without a `declaration` the blockers say why. Where electric heaters, air-to-air machines, a heat network, condensing gas boilers or wood boilers (`OFFICE_BOILER`, [AMB-650](../interpretations/offices.md)), one machine for a floor and the taps, or machines on outdoor air behind radiators, fan coils and floors ([AMB-676](../interpretations/offices.md)), with electric heaters behind them or without ([AMB-680](../interpretations/offices.md)), warm the offices, it also reads them, with the coils of the ventilation units, on that water or electric (`OFFICE_ELECTRIC_COIL`, [AMB-660](../interpretations/offices.md)) and their humidifier for winter (`OFFICE_HUMIDIFIER`, [AMB-661](../interpretations/offices.md)), the lifts, the solar panels, the car parks and the bicycle parks. `simulate` then gives `office.cep` too. With any other equipment whose energy is not calculated yet, the note `OFFICE_ENERGY_NOT_COUNTED` stands in the result and only the DH can be asked. `withoutCep` then names that equipment, one line for each: `OFFICE_HEATING`, `OFFICE_PREHEATING`, `OFFICE_WATER`, `OFFICE_COOLING`, `OFFICE_AIR_TREATMENT`, `OFFICE_UNIT_COILS`, `OFFICE_LIFTS`, `OFFICE_SOLAR_VALUES`, `OFFICE_CAR_PARK_VALUES` or `OFFICE_OTHER_PLANT`.

- Balanced units with a fixed flow are read, with fresh air alone (type 1) or with air from the rooms that they blow in again (type 2, `OFFICE_RECIRCULATION`, [AMB-587](../interpretations/offices.md)), and those that follow the need of the rooms (types 3 and 4, `OFFICE_UNIT_BY_NEED`, [AMB-595 and AMB-658](../interpretations/offices.md)), each with its clock, exchanger, bypass, extra ventilation and evaporation in the stale air. Coils of types 3 and 4 need water from machines on outdoor air and emitters inside the outlets (`Bouche_Conduit`) for the Cep. So are systems that only draw air out, airing by hand, and fixed or self-regulating air inlets (`OFFICE_AIR_INLETS`, [AMB-585](../interpretations/offices.md)). The ducts outside the heated rooms stand in the unheated space that the unit names (`Id_Et`), with its factor b, or outdoors when it names none. A space that the building does not have is a blocker (`VENTILATION_SPACE_MISSING`). Ceiling fans are read for the day (`OFFICE_FANS_NOT_COMPARED`, [AMB-659](../interpretations/fans.md)), and are a blocker in a cooled group or in rooms of 3 m or more on average (`OFFICE_CEILING_FANS`). Natural ventilation is a blocker. So is a sunlit unheated space (`OFFICE_SUNLIT_SPACE`), which only the Bbio has.
- Heating is represented where its energy is not calculated (AMB-393), cooling is switched off as the text asks, windows that open automatically follow the default settings of the text (AMB-394) or those of the file (AMB-584) and hot water from electric tanks in the rooms or from the machine that heats them gives them heat (AMB-396 and AMB-417). A file without hot water gets the small tanks that the text assumes (AMB-397). Electric heaters without a tank are read too (`OFFICE_WATER_HEATERS`, AMB-681). Other hot water is not counted (AMB-390).
- The highest DH allowed is there when the file has the date of the permit and the category of external constraint. With the date alone the note `NO_NOISE_CATEGORY` says that it is not known, and the date still decides the edition ([AMB-571](../interpretations/teaching.md)).
- The DH of five files was [compared](../validation.md#offices-dh-predicted-first).

### Teaching

A building for higher education, research or unusual kinds of teaching alone (usage 7) is imported in the same way for its Bbio, and [with its equipment](#offices-in-several-groups-schools-and-higher-education) for its DH and Cep. The permit has to be from 1 May 2026, when the regulation began to apply to this use. The note `TEACHING_ONE_STUDY` says that only [one study](../validation.md#a-building-for-higher-education-bbio-predicted-first) has been compared. The rooms are read as [AMB-473](../interpretations/teaching.md) says. `importRseeOffice` and the importers of homes refuse it. Primary schools (usage 4) and secondary schools (usage 5) are read likewise, also with their equipment, with a permit from 1 July 2022. Their note `SCHOOL_NOT_COMPARED` says that no result of a school has been compared, and that no file has confirmed the numbers of its rooms.

### Canteens, restaurants and sports halls

School canteens with one meal a day (usage 26) or three (27), restaurants (13 to 16), shops (17), libraries (6), crèches (12), changing rooms (18), hotels (8 to 11), care homes (19), health establishments (20 and 21), airports (22), industry (23 and 24), municipal and school sports halls (25) and private sports buildings (28) are read for their Bbio in the same way as schools. All are also read [with their equipment](#offices-in-several-groups-schools-and-higher-education) for their DH and Cep, with the note `CANTEEN_YEAR_NOT_COMPARED` ([AMB-642](../interpretations/teaching.md)), `RESTAURANT_YEAR_NOT_COMPARED` ([AMB-662](../interpretations/other-uses.md)), `USE_YEAR_NOT_COMPARED` ([AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674](../interpretations/other-uses.md)) or `SPORTS_HALL_YEAR_NOT_COMPARED` ([AMB-644](../interpretations/sports-halls.md)). The permit has to be from 1 May 2026. **We have seen no real file with these uses.** The import follows the published format and is tested with invented files. The notes `USE_NOT_COMPARED` (shops, libraries, crèches and changing rooms), `CANTEEN_NOT_COMPARED`, `RESTAURANT_NOT_COMPARED` and `SPORTS_HALL_NOT_COMPARED` say so.

- The rooms are read as [AMB-504](../interpretations/sports-halls.md) and [AMB-663, AMB-665, AMB-667, AMB-669 and AMB-671](../interpretations/other-uses.md) say. A number that the format does not have is refused, with the name of its field.
- Each window of a sports hall lights the hall or the other rooms. `Baie/Type_volume` and `Baie/Type_Baie` say which ([AMB-505](../interpretations/sports-halls.md)). A file without a usable value is refused. When no window lights the hall, the note `HALL_WITHOUT_DAYLIGHT` says so.

### Offices in several groups, schools, and higher education

`importRseeOfficeGroups` reads a building of offices (usage 3), a school (usages 4 and 5), a building for higher education (usage 7), a restaurant (usages 13 to 16), a shop (usage 17), a library (usage 6), a crèche (usage 12), changing rooms (usage 18), the day part of a hotel (usages 10 and 11) or of a health establishment (usage 21), an airport (usage 22), industry (usages 23 and 24), a school canteen (usages 26 and 27) or a sports hall (usages 25 and 28) with what the DH and the Cep of each group need. It takes one group or several:

```js
const { envelope, groups, options } = importRseeOfficeGroups(xml)
const studies = groups.map(({ declaration }) => compileBioclimatic(declaration, climate))
const { groups: [first] } = await simulateGroups(studies, options)
```

`envelope` is that of the whole building, for its Bbio. Each group has its own `declaration`, `mapped`, `approximated` and `blockers`. When one group has blockers, none has a DH, because they share their air. `options` names the group that the file marks as the hall, for `simulateGroups` ([AMB-470](../interpretations/zones.md)). One balanced ventilation unit can serve several groups ([AMB-486](../interpretations/zones.md)), and one group can have several units (`SEVERAL_UNITS`, [AMB-573](../interpretations/offices.md)). Each of them can have coils on water, with pipes of its own. There is no Cep with such a coil in a unit that serves several groups, unless it is electric. A system that only draws air out of several groups gives each of them a part of its fan (`SHARED_EXTRACTION`, [AMB-586](../interpretations/zones.md)). Electric heaters and tanks can serve several groups too (`SHARED_PLANT`, [AMB-492](../interpretations/zones.md)). One group can be cooled and another not ([AMB-495](../interpretations/zones.md)), for instance by the indoor units of a reversible machine beside electric heaters (`OFFICE_AIR_UNITS`, [AMB-494](../interpretations/offices.md)). When the parts of the floor in the file do not add up to 1, the note `ROOMS_WITHOUT_EMITTER` says so. For a Cep, `withoutCep` must be empty in every group. When it is not, the other groups have the note `NO_CEP_OF_GROUPS`. Hot water with something else than electric tanks is not counted. Canteens and sports halls are refused. The note `SCHOOL_YEAR_NOT_COMPARED` says that no DH or Cep of a school has been compared: we have seen no real file of one, so the reading is tested with invented files ([AMB-570](../interpretations/teaching.md)). The note `TEACHING_DH_ONE_STUDY` says that the DH of only [one building](../validation.md#a-building-for-higher-education-dh-predicted-first) for higher education has been compared. What contradicts itself in a file is named ([AMB-488](../interpretations/offices.md)).

### Homes and offices in one building

`importRseeParts` reads a building with homes and offices as two parts. It gives the Bbio of the building and the DH of each part. For the Cep of the building use [`importRseeUses`](#several-uses-in-one-building), which reads homes beside offices too ([AMB-460 to AMB-464](../interpretations/zones.md#homes-and-offices-in-one-building)):

```js
const { bbio, homes, offices, blockers } = importRseeParts(xml, { building: 0 })
const climate = teachingClimate(siteOf(bbio.parts[0].declaration))
const { totalBbio, parts } = await simulateBbioParts(bbio, climate)
for (const { groups, options } of homes.zones) {
  if (groups.every(group => group.declaration)) await simulateGroups(groups.map(group => compileDeclaration(group.declaration, climate)), options)
}
if (offices.groups.length && offices.groups.every(group => group.declaration)) await simulateGroups(offices.groups.map(group => compileBioclimatic(group.declaration, climate)), offices.options)
```

- The homes are one zone, or [two zones of flats](#two-zones-of-flats), and the offices one zone, with one group or [several](#offices-in-several-groups-schools-and-higher-education). With one, `offices.summer` is that group.
- When a boiler, a tank or a ventilation system serves both, or the file does not say what it serves, `blockers` says so. There is then no DH, and still a Bbio.
- A sunlit space that touches both is refused.
- `fileResults` has the results of the whole building in the file.
- [The Atelier](atelier.md#in-the-atelier) shows the homes and the offices one at a time, beside the Bbio of the building.

### Several uses in one building

`importRseeUses` reads a building with several uses, such as a school with its canteen and its sports hall: the Bbio of the building and of each part ([AMB-506](../interpretations/sports-halls.md)), the DH of each use and the Cep of the building ([AMB-647 to AMB-649](../interpretations/zones.md#several-uses-in-one-building)). The uses can be homes, offices, schools, higher education, restaurants, shops, libraries, crèches, changing rooms, hotels, care homes, health establishments, airports, industry, canteens and sports halls, with one zone each, or two zones of flats:

```js
const { bbio, uses, studies, withoutCep, fileResults } = importRseeUses(xml, { building: 0 })
const climate = teachingClimate(siteOf(bbio.parts[0].declaration))
const { totalBbio, parts } = await simulateBbioParts(bbio, climate)
console.log(fileResults?.bbio, totalBbio, uses.map(({ use }) => use)) // for example secondary-school, canteen, sports-hall
if (studies) {
  const compiled = own => (own.installation ? compileDeclaration : compileBioclimatic)(own, climate)
  const report = await simulateUses(studies.map(({ id, zones }) => ({ id, zones: zones.map(zone => ({ ...zone, groups: zone.groups.map(compiled) })) })))
  console.log(report.cep.value, report.uses.map(({ id, zones }) => [id, zones[0].groups[0].dh.value]))
} else console.log(withoutCep)
```

- `uses` has the envelope and the report of each part, as `importRsee` gives them. `homes` has the groups of the homes as `importRseeGroups` reads them, and `rooms` those of another use as `importRseeOfficeGroups` reads them.
- `blockers` of a use says what it shares with another use or building, or may share: a heat pump, a ventilation system, or boilers that are not calculated for several uses. It then has no DH, and the uses that do not depend on it keep theirs.
- `onCommonPlant` marks a use whose boilers, heat network or heat pumps also serve another. Its DH comes from `simulateUses` with all `studies`. Its own study is refused without the others: that of homes has `servesOtherUses`, and that of another use `sharedAs` ([AMB-462, AMB-677, AMB-683, AMB-690 and AMB-691](../interpretations/zones.md#homes-and-offices-in-one-building)).
- `withoutCep` says why the building has no Cep: a use whose equipment is not calculated, or a lift for several uses that lacks a value. `studies` is then absent. Homes beside offices or teaching lack their Cep, with `SOLAR_PANEL_VALUES`, when the inverter of the solar panels has a measured curve. Only the other uses read one. On a common plant the code is `SHARED_GENERATION`, and the DH goes too ([AMB-652](../interpretations/zones.md#several-uses-in-one-building)).
- `withoutPublishedCep` names a use without hot water. Only the calculation [closest to official results](../official-results.md) then has a Cep ([AMB-648](../interpretations/zones.md#several-uses-in-one-building)).
- The highest Bbio, Cep and Cep,nr of the building are not calculated. Those in the file are in `fileResults`.
- Several zones of one use beside other uses are refused, and so is a sunlit space that touches several uses.
- We have compared no study with several uses.

### Several buildings on one plant

Gas boilers, heat pumps or a substation may heat several buildings of a file. What they use in an hour depends on all of them, so `importRseeZones` refuses one building alone. `importRseeBuildings` reads the building with every other one on its plant, and `simulateBuildings` calculates them together. Each keeps its own Cep ([AMB-257](../interpretations/shared-boilers.md)):

```js
const { buildings } = importRseeBuildings(xml, { building: 0 })
const climate = teachingClimate(siteOf(buildings[0].envelope.declaration))
if (buildings.every(({ zones }) => zones.every(zone => zone.declaration))) {
  const report = await simulateBuildings(buildings.map(({ zones }) => zones.map(zone => compileDeclaration(zone.declaration, climate))))
  report.buildings.map(building => building.cep.value)
}
```

Homes can also share one generation of electric heaters that is always connected. The text then gives them one heating season, and they come together in the same way ([AMB-621](../interpretations/shared-boilers.md)). `importRseeZones` still reads each alone, with a season of its own, and says so with `SHARED_ELECTRIC_GENERATOR`.

A building that shares nothing comes back alone. [The Atelier](atelier.md#in-the-atelier) uses this for the Cep of the building on screen when its plant serves others too, but not for shared electric heaters.

The report has four lists of notes (`mapped`, `approximated`, `dropped`, `defaults`), each with a stable `code`, an English `message`, a `count` when it concerns elements and an `effect` on the Th-B results. It also has `unrecognised`, `coverage` and `verdict`, described under [What the report guarantees](#what-the-report-guarantees). `fileResults` holds the tool's own Bbio, DH, Cep and Cep,nr with their ceilings, annual and monthly needs and loss coefficients. `rseeResults(xml)` reads them from a separate result file.

DH, Cep and Cep,nr stand in other parts of the results than Bbio. They are taken only from the record with the `Index` of the same building, and one DH only when the building has one group, because it belongs to a group. The DH of several zones are in `fileResults.zones`. A figure that cannot be placed is absent. The names of these fields (`O_NbDegresHeures`, `O_Cep_annuel`, `O_Cep_nr_annuel` and their ceilings) follow a [public reader of these files](https://github.com/Alliages/lecteur_RSEE). We have not checked them against an official schema or a real study.

`ceilings` holds the ceilings of the building by our own calculation, whatever the file prints. `ceilings.facts` are the facts of the file for [`houseCeilings` or `flatCeilings`](../editions.md#ceilings-of-flats). `ceilings.maxima` has Bbio, Cep and Cep,nr with each coefficient. It is absent when a fact is in `ceilings.missing`, with the reason. Add that fact and call the function yourself. The declaration itself gets no ceiling, as the note `BBIO_CEILING` says. The report of one zone or group has no `ceilings`, because they belong to the building ([AMB-298 and AMB-299](../interpretations/results.md)).

```js
const { usage, facts, missing, maxima } = importRsee(xml).report.ceilings
if (!maxima) console.log(missing) // for example [{ fact: 'permitDepositDate', message: … }]
```

## What is kept

| Element | Treatment |
| --- | --- |
| Department | Kept. It gives the climate zone |
| Altitude | Approximated: the file holds a class. The declaration uses 100, 500 or 900 m |
| Habitable area, volume, daily inertia, hygiene airflow of Th-B, zone height | Kept |
| Opening height | Kept above 4 m in a house, and in flats where the file marks it as entered. Otherwise 1.5 m, as the method says. Above 15 m it counts as 15 m ([AMB-442](../interpretations/openings.md)). In a house the calculation closest to official results takes the height of the file ([AMB-238](../interpretations/openings.md)). |
| Height of the zone above the ground | Kept. With half the zone height it chooses the wind pressure of Tableau 23: up to 15 m, or from 15 to 50 m ([AMB-196](../interpretations/zones.md)) |
| Q4Pa-surf | Kept. A value measured by sampling is multiplied by 1.2, as §5.6.3.3.3 prescribes. Where the file asks for the default, it is that of Tableau 30 for the use ([AMB-572](../interpretations/openings.md)). A value measured before remaining works is kept as entered and reported |
| Winter cross-ventilation flag | The method fixes a house as cross-ventilated (Tableau 22). A file which says otherwise is reported and carried as the method says |
| Walls, roofs, floors | Kept: area, orientation, tilt, U and both solar factors. A slab on ground keeps the equivalent U the tool computed. One of 0 m² is left out, as a bay is ([AMB-441](../interpretations/walls.md)). In the other direction, `exportRsee` writes a floor over a crawl space the same way |
| Surfaces and bridges to an unheated space | Kept, with the reduction factor b of the space and no sun |
| A sunlit unheated space, such as a veranda | Kept, with its own temperature for each hour, and the walls, windows and bridges beside it with their sun through its glass. Without an airflow above 0 it has the default of the method. It may touch several groups or two zones ([AMB-246 and AMB-371](../interpretations/walls.md)) |
| Bays | Kept: area, orientation, tilt, U, solar factors in winter and summer, light transmission, openable share, noise class. An openable share marked as a default is that of Tableau 44 for the type of opening ([AMB-179](../interpretations/openings.md)). The flag for bays of rooms with passing occupancy is reported and not applied |
| Shutters and roller blinds | Kept: closed U, solar factors, light transmission, air-passage class, motorisation. The class of a window without protection (5) counts as the most open class of a protection ([AMB-600](../interpretations/openings.md)) |
| Automatically managed shutters and roller blinds | Kept when the controller settings are known: clock type, presence detector, illuminance and temperature limits. Otherwise approximated as manual motorised. See [Automatic shutters](dh-cep.md#automatic-shutters) |
| Overhangs and side fins of bays and walls | Kept. An overhang takes the width from the fins of the same bay or wall. On walls since version 0.28.0 ([AMB-721](../interpretations/windows.md)). On roofs and thermal bridges they are left out |
| Direction of a flat window | Kept, since version 0.24.0: `Alpha` of the file. It counts for the wind, closest to official results ([AMB-622](../interpretations/openings.md)), and for a horizon. |
| Horizon masks | Kept: the 36 heights are those of the 36 sectors of Annexe III Figure 10 ([AMB-191](../interpretations/windows.md)). For a flat window they count from its direction in the file, `Alpha` ([AMB-440](../interpretations/windows.md)). Trees keep their season of leaves (AMB-414) |
| Linear thermal bridges | Kept: length, ψ, solar factors, and orientation when given |
| Bays to an unheated space | Approximated as a loss surface U × A × b |
| Green roofs and walls, automatic window opening | Approximated: ordinary solar factor all year, opening by the occupants |
| Venetian blinds worked by hand | Kept: closed U, air-passage class, inside or outside, and the solar and light factors of the slats, at 45° for Bbio and Cep and closed for DH ([AMB-211](../interpretations/shutters.md)). Without usable tables, or in a window that is not vertical, the blind is dropped |
| Automatic Venetian blinds | Kept with the light and wind limits of their control, from the file or supplied, and with slats that follow the sun or stand at 45° ([AMB-212](../interpretations/shutters.md)). Limits that nobody gives are [assumed](dh-cep.md#automatic-shutters) |
| Tables of slats on other bays | Unused. Many files fill them for every bay. They describe nothing on a bay without such a blind (Tableau 35 and §5.10) |
| A screen against glare (`PM2`) | Kept beside a shutter or a blind: it changes the light alone ([AMB-640](../interpretations/shutters.md#screens-against-glare)). Without one the method has no limit of light for it, so it is dropped |
| Vertical distant masks, trees without a usable season of leaves, overhangs and fins on a wall, roof or bridge | Dropped. The surface receives more sun |
| Masks on an element facing an unheated space or on a bridge without orientation | Dropped. The method gives such an element no sun (§5.18.3) |
| Air inlets | Left out of Bbio, as for a described house ([AMB-165](../interpretations/openings.md)). They count in DH and Cep. The reading is ours: an engine which keeps them in Bbio finds a higher heating need |
| Ceiling fans | Dropped from Bbio, with an effect which is not established. [DH and Cep](dh-cep.md#import-what-summer-comfort-depends-on) have them |
| Sequential and annual inertia | Dropped. Th-B does not use them (§5.21.3) |
| Lighting records | Dropped. The lighting need of a house comes from daylight and the conventional installation |
| Generators, emitters, hot water, ventilation units, ducts, photovoltaics | Dropped. Bbio uses the conventional ventilation and emitter of the method (§6.1.3, §8.1.3.1.1) |
| Bbio_max | Not recomputed. The file's value is reported |
| Names, descriptions, comments, dates, parties, life-cycle data | Dropped |

Two values are not in the file and are reported as defaults: the coordinates, set to the weather station of the climate zone, and the starting state, with the thermal mass at 18 °C and indoor humidity at 6 g/kg. Pass `site` and `initial` to supply them. Coordinates only matter for a teaching climate, which computes its own sun.

## What the report guarantees

A study file holds several thousand values and the import uses a few hundred. The report accounts for all of them, so that a field the importer does not know cannot go unnoticed.

Every element of the engine input is reached through one accessor, which records what it hands out. After the import, the tree of the imported building and of the data shared by all buildings is walked, and each element falls in one of three classes:

| Class | Meaning | Where it shows |
| --- | --- | --- |
| Read | The import asked for it | `coverage.read` |
| Known and unused | Listed in the importer's inventory with the reason it is left out, or part of a record dropped as a whole | `coverage.unused`, and a note with the reason |
| Unrecognised | Neither | `coverage.unrecognised`, and one entry of `unrecognised` per name, with a count |

`unrecognised` also lists XML attributes, which no known engine input has, and values of enumerated fields that the importer does not know: `{ kind: 'value', name: 'Baie/Type_Baie=0', count: 5 }`. Only short codes are quoted, never free text. Where carrying on would be meaningless, for example an unknown surface type, the import refuses instead.

The count of what was read is recorded by the accessor, not kept by hand. A field added to a later edition of the engine input is therefore unrecognised until someone reads it or adds it to the inventory with a reason. The other buildings of the file, the results and the parts outside the engine input are not examined. The fields inside a record which is dropped as a whole, such as a generator or a bay facing an unheated space, are not examined one by one.

Some unused fields are accepted only at the value which changes nothing, such as a bay of an ordinary room or a group which is not a hall. Another value is reported as unrecognised.

### Effect of each line

Every note says what it can do to the Th-B results:

| `effect` | Meaning |
| --- | --- |
| `none` | Cannot change Bbio or the heating, cooling and lighting needs. The Th-B calculation does not use the value, or the import carries it exactly |
| `direction-known` | Changes them, and `direction` says which need is `higher` or `lower` here than in the file's engine |
| `direction-unknown` | Can change them, and the direction was not established from the method |

The class follows from what the method and this calculation consume. When that could not be settled the line is `direction-unknown`. Unrecognised content is always `direction-unknown`. The codes and their classes are one table in [`rsee-account.ts`](../../src/rsee-account.ts), and a code without a class does not compile.

| Direction known | Here, against the file's engine |
| --- | --- |
| `AUTOMATIC_PROTECTION`: automatic shutters carried as manual | Heating higher, cooling higher |
| `VENETIAN_SETTINGS`: automatic Venetian blinds whose clock or limits cannot be used, carried as worked by hand | Heating higher, cooling higher |
| `VENETIAN_BLIND`: automatic Venetian blinds left out, because their clock or limits cannot be used and the file has no slats at 45° | Cooling higher |
| `DECIDUOUS_MASK` (trees without a usable season of leaves, AMB-414), `FAR_VERTICAL_MASK`, `OPAQUE_NEAR_MASK` (overhangs and fins of roofs, floors and thermal bridges, or several of one kind on a wall): masks left out | Heating lower, cooling higher |

Direction unknown: planted walls and roofs without a season in the file, bays facing an unheated space, supplied controller settings, assumed limits of Venetian blinds (`VENETIAN_LIMITS_ASSUMED`), a closure matrix written in the file, automatic window opening, Venetian blinds whose slats cannot be read (`VENETIAN_SLATS`), a second or unknown protection, ceiling fans, an airtightness marked as measured before remaining works (`PERMEABILITY_FLAGS`), a mean of several values of airtightness in one zone (`AIRTIGHTNESS_MEAN`), a thermal bridge to an unheated space which the file does not have (`BRIDGE_SPACE_MISSING`), a sunlit space without a usable airflow (`SUNLIT_SPACE_AIR`) or with factors for blinds that it does not have (`SUNLIT_SPACE_BLINDS`), without a floor (`SUNLIT_SPACE_FLOOR`) or with a surface that looks down (`SUNLIT_SPACE_FACE_DOWN`, [AMB-605](../interpretations/walls.md)), an opening ratio marked as a default (`OPENING_RATIO_DEFAULT`), a tilt that is at most half a degree beyond its range (`TILT_ROUNDED`, [AMB-448](../interpretations/walls.md)), bays of rooms with passing occupancy (`PASSING_ROOM_BAY`) and the starting state (`INITIAL_STATE`).

### The verdict

`report.verdict` turns the lists into one statement about the comparison with the file's results:

```js
const { verdict } = report
verdict.complete      // true when nothing in the file is computed differently
verdict.differences   // the lines whose effect is not 'none', with their direction
verdict.assumed       // values the file does not hold and which can change a result
verdict.weather       // { climateZone, altitudeM } of the conventional year to compare with
verdict.message
```

- When `complete` is true: "Every input of this file which enters the Th-B calculation was read. With the conventional Th-BC year of zone H1c at 100 m, a difference from the file's results is a difference between the two calculations."
- Otherwise: "4 things in this file are not computed as the file's engine computes them, so a difference from its results is expected, also with the conventional Th-BC year of zone H1c at 100 m." `differences` lists them.

`complete` means that no approximated, dropped or unrecognised line can change a Th-B result. It does not mean that the two results are equal: [the comparison below](compare.md#comparing-with-the-results-in-a-file) lists the differences between the two calculations that are known. The starting state is in `assumed` and does not make a file incomplete, since no file holds it. The verdict always assumes the conventional weather year. With any other weather the two results cannot be compared at all.

On the real files examined, nothing is unrecognised. None of the 15 real houses is complete: all have automatic shutters without settings and bays marked for rooms with passing occupancy.
