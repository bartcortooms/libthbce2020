# Open a study exported by an RE2020 tool

French RE2020 software exports a study as an RSEE file (*récapitulatif standardisé d'étude énergétique et environnementale*), in XML. `importRsee` reads one building from such a file (a house, a row described together, flats or [offices](#offices)) and returns a [`BioclimaticDeclaration`](api.md) for the Th-B calculation, with a report of what it kept, approximated and left out, and a statement of what a comparison with the file's results can show. It also returns the results the tool wrote in the file, so that both can be shown side by side.

`importRsee` covers the envelope only, so its result is Bbio and the heating, cooling and lighting needs. [`importRseeSummer`](#import-what-summer-comfort-depends-on) adds what DH depends on, and [`importRseeEnergy`](#import-the-installation-for-cep) the installation of one kind of house, for its Cep and Cep,nr.

## What the file holds

| Part | Content | Use here |
| --- | --- | --- |
| `Datas_Comp` | Project administration: parties, address, permit | Not read |
| `RSET/Entree_Projet` | The input tree of the official thermal engine | Read |
| `RSET/Sortie_Projet` | The results of that engine, by building, zone and group | Bbio, DH, Cep and Cep,nr with their ceilings, needs by month and loss coefficients are read |
| `RSEnv` | Life-cycle analysis | Not read |

An engine input alone (root `Projet`) and an engine result alone (root `Sortie_Projet`) are accepted too. The file describes the building as an inventory: each wall, roof, floor, bay and thermal bridge has an area or length, an orientation, a tilt and its thermal values. It holds no plan, no positions and no dimensions other than areas. The Atelier therefore draws the surfaces of an imported house unfolded and does not guess its shape, the house cannot be reshaped, and a compact `Shell` cannot represent it.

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
| `NOT_A_HOUSE` | Another use than housing or offices, or offices beside homes in one building. For `importRseeSummer`, `importRseeEnergy`, `importRseeGroups` and `importRseeZones` also offices |
| `SEVERAL_ZONES` | More than one zone, other than [two zones of flats](#two-zones-of-flats) |
| `UNSUPPORTED_ELEMENT` | A sunlit buffer space with outside blinds and no wind limit, with a wall tilted beyond 90°, or beside a Venetian blind or a thermal bridge without orientation ([AMB-246](choices-envelope.md)), an overseas department, a zone with its middle more than 50 m above the ground that air can cross, or an unknown surface type |

**A row of houses** is often written as one zone with several dwellings, in one group or in several. It is imported as a whole: the results are those of all the homes together, and one home cannot be taken out of it. The number of homes stands in `report.building.dwellings`. It sets the occupancy, with their mean area (Annexe III Eq. 32).

**Flats** (usage 2) are imported when they are written as one zone. `report.building.usage` says so. Three things differ from a house:

- The occupancy uses its own formula, with 90 % of the area for the homes and the rest for circulation (Eqs. 33 to 36, [collective housing](collective.md)).
- Whether air can cross the homes in winter is taken from `Zone/Is_Traversant`. The method fixes it for a house only (Tableau 22, p. 143).
- Whether the homes have windows on several sides is taken from `Groupe/Delta_trav_surv` (Tableau 43, p. 265).

A file without one of these two values is refused. Air can cross flats in winter only when it can also cross them in summer (p. 143). When the file says yes for winter and no for summer in every group of the zone, summer decides, and the note `WINTER_CROSSING_CONTRADICTED` says so ([AMB-285](choices-envelope.md)). When only some groups say no, the file is refused. The other two imports take the same flats [for DH and Cep](#import-what-summer-comfort-depends-on). [The Atelier](#in-the-atelier) opens them too.

### Offices

A building of offices alone (usage 3) is imported when it is written as one zone with one group. Only its Bbio is calculated: its equipment is not read, so it has no DH and no Cep. The Atelier shows its Bbio beside that of the file, and says that the other two are not calculated. What differs from homes:

- The reference area is the useful area (`Groupe/SU`).
- The light depends on the rooms in `Eclairage_Collection`: their kind, their part of the floor and their daylight. The lamps are conventional (Annexe III §7.1.3.1), so those of the project do not count.
- The air follows from the area. The note `OFFICE_AIRFLOW_DIFFERS` says when the file has other flows (AMB-361).
- Meeting rooms have the light of the editions before 2026 (AMB-363). A permit from 2026 is refused with `UNSUPPORTED_ELEMENT`.

### Several groups in one zone

A group is a part of the building with its own temperatures. A zone can have several, for example one for each house of a row. `importRsee` reads each with its area, volume, inertia, airflow and surfaces (note `SEVERAL_GROUPS`). `needsOutputs.groups` of the result has the needs of each, by `groupId`.

- **The air is shared.** The zone has one indoor pressure, and air passes from group to group through a Hall ([collective housing](collective.md#where-the-engineering-assumptions-enter)). The file may mark one group as that Hall (`Groupe/Is_Hall` 1). The import then uses it and says so in the note `HALL_GROUP`, because the text means a circulation space and the mark on homes may be a mistake ([AMB-215](choices-envelope.md)). Without a mark the Hall has no volume.
- **Occupants and airtightness are those of the zone.** The mean home is that of all groups together. When the groups have different values of Q4Pa-surf, for example because only some were measured by sampling, the zone takes their mean by the area of walls, roofs and bays (Eq. 2400, note `AIRTIGHTNESS_MEAN`, [AMB-242](choices-envelope.md)). A file with two groups marked as the Hall is refused.
- **Each group has its own DH.** `importRseeGroups` reads each with its equipment, as if it were a building of its own. `simulateGroups` then runs them together, because they share their air ([the guide](collective.md#groups-that-share-their-air), [AMB-230](choices-equipment.md)). `importRseeSummer`, `importRseeEnergy` and `importRseeZones` give the envelope and the blocker `SEVERAL_GROUPS`.

```js
const { envelope, zones: [{ groups, options }] } = importRseeGroups(xml)
if (groups.every(group => group.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateGroups(groups.map(group => compileDeclaration(group.declaration, climate)), options)
  report.groups.map(group => group.dh.value) // one DH for each group
}
```

Each group has the notes and blockers of `importRseeSummer`. When one has a blocker, none has a DH. The number of homes of a group is that of its hot-water taps. When they do not add up to the homes of the zone, all groups have the blocker `HOMES_OF_GROUPS`. Tanks of several groups are shared by floor area ([AMB-231](choices-equipment.md)), and the fan of a common extract unit by airflow. A machine among the heated rooms that serves another zone too is a blocker (`SHARED_GENERATION_ELSEWHERE`). With two zones, give the groups of one zone at a time to `simulateGroups`: two zones do not exchange air. `fileResults.groups` has the DH that the file prints for each group.

- **Cep is that of the zone.** `energy` has the same groups with their real heating and hot water, with the notes and blockers of `importRseeEnergy`. Give those declarations to `simulateGroups` and ask for Cep ([AMB-233](choices-equipment.md)):

```js
const { envelope, zones: [{ energy, options }] } = importRseeGroups(xml)
if (energy.every(group => group.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateGroups(energy.map(group => compileDeclaration(group.declaration, climate)), { ...options, indicators: ['dh', 'cep'] })
  report.cep.value // the zone
}
```

Each group may have its own heaters and water heaters. Electric heaters may also be common, and so may the gas boilers or heat pumps that `importRseeZones` reads for two zones, with their pipes and loop. Houses on heat pumps in one generation share them by what each asks. A water heater for each house, counted in one generation, stays that of each house ([AMB-234](choices-equipment.md)). A plant that serves some groups and not all, or another common plant, is a blocker (`ZONES_SHARE_PLANT`). So are solar panels (`ELECTRICITY_PRODUCTION`) and a second zone in the building (`GROUPS_IN_TWO_ZONES`). DH stays in all these cases when `groups` has it.

### Two zones of flats

A building with flats that air crosses and flats that it does not is described as two zones. `importRsee` takes them. The declaration then has two `zones`, and Bbio adds the needs of both over the whole living area, because nothing in Th-B joins two zones ([AMB-197](choices-envelope.md)). `needsOutputs.zones` of the result has each zone apart. Each zone can have [several groups](#several-groups-in-one-zone). `bbio.sharedZoneBbio` is then a list with an entry for each such zone, and `bbio.initialHumidity` holds the groups of the other zone. `fileResults` has the Bbio and the ceiling of the whole building, and no loss coefficients, which the file prints for each zone.

Two zones that air crosses in the same way are one zone in the text. When they have the same height, they are read as [the groups of one zone](#several-groups-in-one-zone), with the note `ZONES_JOINED`. The results then differ a little from those of the file, which has two zones ([AMB-235](choices-envelope.md)). Otherwise they are refused. One study cannot hold two DH, so `importRseeSummer` and `importRseeEnergy` give no declaration for two zones, with the blocker `TWO_ZONES`. `importRseeZones` reads each zone with its equipment, as if it were a building of its own. Its result has the `envelope` of the building, and in `zones` what `importRseeEnergy` gives for one building: the study for DH in `summer.declaration`, the study with the real installation in `declaration`, and the notes and blockers of that zone. `simulateZones` calculates them together ([AMB-206](choices-envelope.md)):

```js
const { envelope, zones } = importRseeZones(xml, { building: 0 })
if (zones.every(zone => zone.declaration)) {
  const climate = teachingClimate(siteOf(envelope.declaration))
  const report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)))
  report.zones.map(zone => zone.dh.value) // one DH for each zone
  report.cep.value // the building
}
```

Three more codes can come up. Electric heaters of one generation may heat both zones (`ZONES_SHARE_HEATERS`). Gas boilers outside the heated volume with a tank may serve both as well, and so may wood boilers there, and heat pumps or a heat network with a tank, there or among the heated rooms ([AMB-223, AMB-228, AMB-252 and AMB-281](choices-equipment.md)). Gas boilers behind such heat pumps may stand there too ([AMB-307](choices-equipment.md)). Water heaters of both zones are divided by floor area when the taps on them are divided in the same way ([AMB-347](choices-equipment.md)). Heat pumps that only heat the rooms may serve both ([AMB-350](choices-equipment.md)). Another tank, boiler or heat pump of both zones blocks Cep (`ZONES_SHARE_PLANT`), and a boiler alone or another machine without a tank also DH when it stands in the heated volume (`ZONES_SHARE_GENERATION`). Shared tanks outside it, with a hot-water loop, leave DH to calculate. `fileResults.zones` has the DH that the file prints for each zone, with its `Index`. The [Atelier](#in-the-atelier) shows both DH.

A file can print results that count no hot water although it describes taps. `fileResults.withoutHotWater` is then true, and the note `FILE_WITHOUT_HOT_WATER` says that our Cep cannot be compared with that one ([AMB-338](choices-equipment.md)).

### Several buildings on one plant

Gas boilers, heat pumps or a substation may heat several buildings of a file. What they use in an hour depends on all of them, so `importRseeZones` refuses one building alone. `importRseeBuildings` reads the building with every other one on its plant, and `simulateBuildings` calculates them together. Each keeps its own Cep ([AMB-257](choices-equipment.md)):

```js
const { buildings } = importRseeBuildings(xml, { building: 0 })
const climate = teachingClimate(siteOf(buildings[0].envelope.declaration))
if (buildings.every(({ zones }) => zones.every(zone => zone.declaration))) {
  const report = await simulateBuildings(buildings.map(({ zones }) => zones.map(zone => compileDeclaration(zone.declaration, climate))))
  report.buildings.map(building => building.cep.value)
}
```

A building that shares nothing comes back alone. [The Atelier](#in-the-atelier) uses this for the Cep of the building on screen.

The report has four lists of notes (`mapped`, `approximated`, `dropped`, `defaults`), each with a stable `code`, an English `message`, a `count` when it concerns elements and an `effect` on the Th-B results. It also has `unrecognised`, `coverage` and `verdict`, described under [What the report guarantees](#what-the-report-guarantees). `fileResults` holds the tool's own Bbio, DH, Cep and Cep,nr with their ceilings, annual and monthly needs and loss coefficients. `rseeResults(xml)` reads them from a separate result file.

DH, Cep and Cep,nr stand in other parts of the results than Bbio. They are taken only from the record with the `Index` of the same building, and one DH only when the building has one group, because it belongs to a group. The DH of several zones are in `fileResults.zones`. A figure that cannot be placed is absent. The names of these fields (`O_NbDegresHeures`, `O_Cep_annuel`, `O_Cep_nr_annuel` and their ceilings) follow a [public reader of these files](https://github.com/Alliages/lecteur_RSEE). We have not checked them against an official schema or a real study.

`ceilings` holds the ceilings of the building by our own calculation, whatever the file prints. `ceilings.facts` are the facts of the file for [`houseCeilings` or `flatCeilings`](editions.md#ceilings-of-flats). `ceilings.maxima` has Bbio, Cep and Cep,nr with each coefficient. It is absent when a fact is in `ceilings.missing`, with the reason. Add that fact and call the function yourself. The declaration itself gets no ceiling, as the note `BBIO_CEILING` says. The report of one zone or group has no `ceilings`, because they belong to the building ([AMB-298 and AMB-299](choices-equipment.md)).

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
| Opening height | Kept above 4 m in a house, and in flats where the file marks it as entered. Otherwise 1.5 m, as the method says. In a house the calculation closest to official results takes the height of the file ([AMB-238](choices-envelope.md)). Above 15 m the file is refused, because the method has no such height (p. 257) |
| Height of the zone above the ground | Kept. With half the zone height it chooses the wind pressure of Tableau 23: up to 15 m, or from 15 to 50 m ([AMB-196](choices-envelope.md)) |
| Q4Pa-surf | Kept. A value measured by sampling is multiplied by 1.2, as §5.6.3.3.3 prescribes. A value marked as a default, or as measured before remaining works, is kept as entered and reported |
| Winter cross-ventilation flag | The method fixes a house as cross-ventilated (Tableau 22). A file which says otherwise is reported and carried as the method says |
| Walls, roofs, floors | Kept: area, orientation, tilt, U and both solar factors. A slab on ground keeps the equivalent U the tool computed. In the other direction, `exportRsee` writes a floor over a crawl space the same way |
| Surfaces and bridges to an unheated space | Kept, with the reduction factor b of the space and no sun |
| A sunlit unheated space, such as a veranda | Kept, with its own temperature for each hour, and the walls, windows and bridges beside it with their sun through its glass. Without an airflow above 0 it has the default of the method. Bbio takes a space beside any groups and zones, DH and Cep one that touches a single group ([AMB-246](choices-envelope.md)) |
| Bays | Kept: area, orientation, tilt, U, solar factors in winter and summer, light transmission, openable share, noise class. An openable share marked as a default is that of Tableau 44 for the type of opening ([AMB-179](choices-envelope.md)). The flag for bays of rooms with passing occupancy is reported and not applied |
| Shutters and roller blinds | Kept: closed U, solar factors, light transmission, air-passage class, motorisation |
| Automatically managed shutters and roller blinds | Kept when the controller settings are known: clock type, presence detector, illuminance and temperature limits. Otherwise approximated as manual motorised. See [Automatic shutters](#automatic-shutters) |
| Overhangs and side fins | Kept. An overhang takes the bay width from the fins of the same bay |
| Horizon masks | Kept: the 36 heights are those of the 36 sectors of Annexe III Figure 10 ([AMB-191](choices-envelope.md)) |
| Linear thermal bridges | Kept: length, ψ, solar factors, and orientation when given |
| Bays to an unheated space | Approximated as a loss surface U × A × b |
| Green roofs and walls, automatic window opening | Approximated: ordinary solar factor all year, opening by the occupants |
| Venetian blinds worked by hand | Kept: closed U, air-passage class, inside or outside, and the solar and light factors of the slats, at 45° for Bbio and Cep and closed for DH ([AMB-211](choices-envelope.md)). Without usable tables, or in a window that is not vertical, the blind is dropped |
| Automatic Venetian blinds | Kept with the light and wind limits of their control, from the file or supplied, and with slats that follow the sun or stand at 45° ([AMB-212](choices-envelope.md)). Limits that nobody gives are [assumed](#automatic-shutters) |
| Tables of slats on other bays | Unused. Many files fill them for every bay. They describe nothing on a bay without such a blind (Tableau 35 and §5.10) |
| A second protection | Dropped. The bay is carried without it |
| Deciduous and vertical distant masks, overhangs and fins on a wall, roof or bridge | Dropped. The surface receives more sun |
| Masks on an element facing an unheated space or on a bridge without orientation | Dropped. The method gives such an element no sun (§5.18.3) |
| Air inlets | Left out of Bbio, as for a described house ([AMB-165](choices-envelope.md)). They count in DH and Cep. The reading is ours: an engine which keeps them in Bbio finds a higher heating need |
| Ceiling fans | Dropped from Bbio, with an effect which is not established. [DH and Cep](#import-what-summer-comfort-depends-on) have them |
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

The class follows from what the method and this calculation consume. When that could not be settled the line is `direction-unknown`. Unrecognised content is always `direction-unknown`. The codes and their classes are one table in [`rsee-account.ts`](../src/rsee-account.ts), and a code without a class does not compile.

| Direction known | Here, against the file's engine |
| --- | --- |
| `AUTOMATIC_PROTECTION`: automatic shutters carried as manual | Heating higher, cooling higher |
| `VENETIAN_SETTINGS`: automatic Venetian blinds whose clock or limits cannot be used, carried as worked by hand | Heating higher, cooling higher |
| `VENETIAN_BLIND`: automatic Venetian blinds left out, because their clock or limits cannot be used and the file has no slats at 45° | Cooling higher |
| `DECIDUOUS_MASK`, `FAR_VERTICAL_MASK`, `OPAQUE_NEAR_MASK`: masks left out | Heating lower, cooling higher |

Direction unknown: green surfaces, bays facing an unheated space, supplied controller settings, assumed limits of Venetian blinds (`VENETIAN_LIMITS_ASSUMED`), a closure matrix written in the file, automatic window opening, Venetian blinds whose slats cannot be read (`VENETIAN_SLATS`), a second or unknown protection, ceiling fans, an airtightness marked as default or as measured before remaining works (`PERMEABILITY_FLAGS`), a mean of several values of airtightness in one zone (`AIRTIGHTNESS_MEAN`), a thermal bridge to an unheated space which the file does not have (`BRIDGE_SPACE_MISSING`), a sunlit space without a usable airflow (`SUNLIT_SPACE_AIR`) or with factors for blinds that it does not have (`SUNLIT_SPACE_BLINDS`), an opening ratio marked as a default (`OPENING_RATIO_DEFAULT`), bays of rooms with passing occupancy (`PASSING_ROOM_BAY`) and the starting state (`INITIAL_STATE`).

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

`complete` means that no approximated, dropped or unrecognised line can change a Th-B result. It does not mean that the two results are equal: [the comparison below](#comparing-with-the-results-in-a-file) lists the differences between the two calculations that are known. The starting state is in `assumed` and does not make a file incomplete, since no file holds it. The verdict always assumes the conventional weather year. With any other weather the two results cannot be compared at all.

On the real files examined, nothing is unrecognised. None of the 15 real houses is complete: all have automatic shutters without settings and bays marked for rooms with passing occupancy.

## Automatic shutters

Annexe III §5.9 closes an automatically managed shutter from a matrix of closure ratios (Figure 44). The cell depends on occupancy, season, day or night, and on two comparisons: the illuminance on the bay against `Eclim_auto`, and the operative temperature of the previous hour against a high and a low limit. Tableau 33 gives these three settings no conventional value. They describe the installed controller.

The engine input has optional fields for them (`Eclim_Auto`, `Temp_Op_Limh_Auto`, `Temp_Op_Limb_Auto`, and `Vvent_Lim_Auto` for the wind limit of an exterior roller blind). The importer reads them, with the clock type (`Type_Horl`, and `M_Horl_Jour` for a clock with set hours) and the presence detector of the manual override (`Detec_Pres`). The 15 real houses examined below leave the settings out. The method then cannot be followed from the file alone, and the importer does not guess:

- Without settings, an automatic shutter is carried as a manual motorised one and reported under `AUTOMATIC_PROTECTION`. The Bbio is then an upper estimate, and the verdict says that heating and cooling are higher than in the file.
- Pass the settings of the installed controller to compute it as automatic. They are reported under `AUTOMATIC_SETTINGS_SUPPLIED` and listed in the declaration's assumptions. The verdict keeps them as a difference of unknown direction, since they are not the file's.

```js
const { declaration, report } = importRsee(xml, { building: house.position,
  automaticProtection: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25, temperaturesAssumed: true } })
```

`temperaturesAssumed` says that the two temperatures are yours and not those of a real control. The published calculation uses them all the same. The one [closest to official results](official-results.md#the-differences) then takes 25 and 24 °C and switches in its own way ([AMB-267](choices-envelope.md)). Leave the mark out when you know the settings: both calculations then use yours.

Settings written in the file take precedence over supplied ones. A closure matrix written in the file (`M_Rprot1_Auto`) is not read: Figure 44 is used and the bay is reported under `AUTOMATIC_MATRIX`. An exterior roller blind also needs `vventlimAutoMs`. A shutter has no wind rule (§5.9.3.4.1.1).

**A Venetian blind** uses the light limit and, outside, the wind limit. Its control does not look at the temperature, and it has its own matrix (Figure 46, `M_Rprot1_Auto_SV` in a file). The method has no conventional value for these limits either. A limit that neither the file nor `automaticProtection` gives is assumed: 15,000 lux, and no wind that raises the blind. The report says so (`VENETIAN_LIMITS_ASSUMED`). These are our assumptions, from one study with four buildings ([AMB-212](choices-envelope.md)). When the file has a clock or a limit that cannot be used, the blind is carried as one worked by hand with slats at 45° (`VENETIAN_SETTINGS`). If the file has no slats at 45°, the blind is left out (`VENETIAN_BLIND`). Neither has a DH or a Cep.

Between its two temperature limits a controller keeps the column of the limit the temperature last crossed (§5.9.3.2.8, Figure 31). The calculation carries that branch from hour to hour, also when occupancy, season or daylight change the row of the matrix. In the first hour of the year the room counts as cool. These readings are AMB-083 and AMB-086 in [choices-envelope.md](choices-envelope.md).

## Import what summer comfort depends on

`importRseeSummer(xml, options)` takes the options of `importRsee` and reads the same house, row of houses or flats, with the equipment its DH depends on. It returns the `envelope` import, a `StudyDeclaration` for DH alone in `declaration`, and three lists of notes with stable codes: `mapped`, `approximated` and `blockers`. A house with a blocker has **no** `declaration`: no DH is better than the DH of another house.

```js
import { compileDeclaration, importRseeSummer, simulate } from 'libthbce2020'

const { declaration, blockers } = importRseeSummer(xml, { building: 0 })
if (declaration) {
  const result = await simulate(compileDeclaration(declaration, climate), { indicators: ['dh'] })
}
```

| Element | Treatment |
| --- | --- |
| Several homes described together | Calculated as their mean home when all have the same equipment, water heaters aside ([AMB-177](choices-equipment.md) for houses, [AMB-180](choices-equipment.md) for flats). DH, Cep and the use per m² are those of the building. Homes may differ in floor area, taps and hot-water pipes, which are averaged exactly ([AMB-187](choices-equipment.md)) |
| Mechanical extraction | Kept, with any number of units and outlets in a group of several homes. When they differ, every home has their mean, which gives the results of the building exactly ([AMB-189](choices-comfort.md)): airflows, overrun coefficient (Tableau 58), duct area and share of leakage, fan powers |
| Electric tanks | Kept: volume, loss, thermostat, hours and the highest temperature. A stronger machine stands for the element (`ELECTRIC_TANK_REPRESENTED`). They may stand beside heat-pump tanks. A default loss is that of a tank that lies when `Nature_Ballon` is 1 and of one that stands when it is 2, and a loss that the file writes beside it is not used (`ELECTRIC_TANK_DEFAULT`). Refused: a default loss with another number there, because the published format does not explain them ([AMB-236](choices-equipment.md) and [AMB-311](choices-equipment.md)). For Cep the element itself is read, with its power (`ELECTRIC_TANK`, [AMB-345](choices-equipment.md)) |
| Flats | The rules for flats apply: [what differs from a house](collective.md#summer-comfort-and-energy-of-equal-flats). Ducts left at the default have 0.05 m² for each m³/h of the peak flow (Eq. 424). One record of taps may serve all flats |
| Outlets without a technical assessment | Kept, with the printed coefficient of Tableau 58: 1.30 for code 0 and 1.15 for code 1 ([AMB-198](choices-comfort.md)). The file does not document these codes, so the note `OVERRUN_LINE` names the reading. Beside outlets with an assessment each outlet keeps its own coefficient |
| Hours at the high airflow | 14 h a week for a control by hand (code 0) and 7 h for a timer (code 1), in the order of Tableau 57 ([AMB-198](choices-comfort.md)). The note `PEAK_DURATION_CODE` names the reading. Hours in the record of the unit (`Dugd`) belong to hybrid ventilation and are not used. A file without a code has 14 h, with the note `PEAK_DURATION` |
| Leakage class of the ducts | Read in the order of Tableau 59: 0 to 3 for A, B, C and the default. The file does not document its codes |
| Air inlets | Fixed or self-regulating ([AMB-200](choices-comfort.md)). Kept: the modules are added together |
| Sequential and annual inertia | Kept. An exchange area of zero is accepted for a sequential or annual class that adds no capacity (Eqs. 316, 331 and 332, [AMB-336](choices-comfort.md)). An unknown code 2 for the annual inertia is accepted when it cannot matter ([AMB-209](choices-envelope.md)). The codes 3 and 4 are read beside the values of the Th-Bat classes light and medium, and refused otherwise ([AMB-284](choices-envelope.md)). A sequential class may come with another exchange area than the Th-Bat rules give it (Tableaux 89 and 110). The class then decides, and `SEQUENTIAL_AREA` says so ([AMB-099](choices-comfort.md)) |
| Type of bath or shower | Kept: showers only, a small bath, an ordinary or a large one, in the order of Tableau 275 ([AMB-313](choices-equipment.md)) |
| Several sorts of heat-pump tanks, or another number of equal tanks than homes | Kept: each sort with the taps and pipes on it (`WATER_HEATERS_OF_HOMES`). Equal tanks share the hot water of their homes equally (`TANKS_AND_HOMES`). The file must link every record of taps to its generation ([AMB-193](choices-equipment.md)) |
| Hot-water tank and pipes in the heated volume | Kept: volume, loss coefficient by its status (§9.9.3, Eqs. 1766 to 1768), pipe length, times the number of networks, and diameter. The file marks an entered length by 0 and the default by 1, the other way round from the text (AMB-194). The default is 6 m for 80 m² of useful area, or of living area in a file without one (Eq. 1729) |
| Hot-water pipes to the taps outside the heated volume | Left out of DH, because what they lose there warms no room (`WATER_PIPES_OUTSIDE`). Cep counts the loss behind heat pumps that heat the rooms and the water. For other equipment it is not calculated (`HOT_WATER_PIPES_OUTSIDE`), and neither is DH when a boiler in the home heats the water ([AMB-266](choices-equipment.md)) |
| Ceiling fans | Kept when they are worked by hand, for the day or for the night: their number, airflow, power and part of the floor area. The file does not document its codes, so `CEILING_FAN_CODES` names the reading ([AMB-229](choices-comfort.md#ceiling-fans)). For Cep, `FANS_BESIDE_HEATING` names fans beside a stove |
| Hot-water loop between shared tanks and the homes | Kept for DH: length, loss and pump (`HOT_WATER_LOOP`). A loss of zero is taken as written (`LOOP_WITHOUT_LOSS`). Tanks outside the heated volume warm no room, so any source may heat them (`TANKS_OUTSIDE`). A loop of several buildings is shared by floor area (`LOOP_OF_BUILDINGS`). Tanks inside need a heat pump, and serve one building, with one or two zones ([AMB-195](choices-equipment.md)) |
| Gas boiler for heating and hot water, without a tank | Kept when each home has the same one, condensing, in the heated volume: power, efficiencies, loss at rest and auxiliaries ([AMB-188](choices-equipment.md)). What it loses for hot water warms the home |
| Substation of a heat network for heating and hot water, without a tank | Kept for the whole building: it heats the water at the moment of use (`SUBSTATION_WITHOUT_TANK`) and warms no room. When the taps name a hot-water network that is not in the file, and nothing else can heat the water, they are led to it without pipes on the way (`HOT_WATER_NETWORK_MISSING`, [AMB-337](choices-equipment.md)) |
| Shutters | The one set of solar factors in the file is used for winter and summer conditions |
| **Heating** | **Represented** by one electric emitter, or beside a gas boiler or a substation without a tank by radiators at 40 °C without pipes. Heating is never authorised in the adaptive comfort period, and DH is only counted there |
| **Air conditioning** | **Represented** by a machine that never runs, because the method switches it off for DH (§13.5.3.1). Any kind is accepted here |
| **The heat pump which heats the water** | **Represented** by an outdoor-air one which holds the tank at 55 °C. DH depends on what the tank and pipes lose indoors |

The represented services are `OTHER` in `actualEquipment` and are listed under `deviations` of the scenario. The declaration has no Th-C part, so asking it for Cep gives no figure.

The blockers are: a building in two zones (`TWO_ZONES`), several groups in one zone (`SEVERAL_GROUPS`), a boiler alone or another machine without a tank that both zones share (`ZONES_SHARE_GENERATION`), automatic shutters without their settings (`AUTOMATIC_SETTINGS`), other protections (`PROTECTION`), `AUTOMATIC_OPENING`, other ceiling fans than those above (`CEILING_FANS`), a sunlit space that touches several groups or zones (`SUNLIT_SPACE_SHARED`), `UNRECOGNISED_CONTENT`, ventilation outside the table above (`VENTILATION_SYSTEM` for another kind, `VENTILATION_UNITS` for several units or outlets in one home, `VENTILATION_VALUES`, `OVERRUN_CODE`, `AIR_INLET_TYPE`), `INERTIA_VALUES`, and hot water which does not come from heat-pump tanks, each with its own taps, a loop with shared tanks, one gas condensing boiler for each home, or a substation that also heats the homes (`HOT_WATER_SYSTEM`, `HOT_WATER_VALUES`, `HOT_WATER_LOOP_VALUES`, `BOILER_VALUES`). What `importRsee` refuses is refused here too.

## Import the installation, for Cep

`importRseeEnergy(xml, options)` reads the same house once more, with its heating and hot water. It carries eleven kinds of installation. What stands in the homes is the same in each, but heat pump water heaters may differ (AMB-193):

- an air/water heat pump on outdoor air which heats radiators and the hot-water tank, alone or beside [one electric emitter](choices-equipment.md) in other rooms (AMB-089);
- heat pumps on outdoor air that heat floors or radiators and no tank, for each home or for a whole building in one or two zones, with water heaters of the homes and perhaps electric towel rails (AMB-350). They may also cool those floors (AMB-352);
- a gas condensing boiler in each home which heats radiators and the hot water without a tank (AMB-192);
- gas condensing boilers outside the heated volume that heat the radiators of a whole building and a tank for its hot water (AMB-223);
- wood boilers that do so, also outside the heated volume (AMB-281);
- heat pumps on outdoor air that heat the radiators of a whole building and a tank for its hot water: alone, with electric backups, or with gas condensing boilers behind them (AMB-228);
- electric heaters, also radiators that heat with computers (AMB-332), with heat pump water heaters on outdoor or [extracted air](extract-water.md) (AMB-184), or tanks with an electric element alone, also side by side in one building (AMB-345);
- a reversible air-to-air machine for heating and cooling, with units in every room or electric heaters in the bathrooms, and the same kinds of water heater (AMB-186). In flats the machines may serve the whole building (AMB-261), and the units may have ducts and fans of their own (AMB-262), with coils that follow the need (AMB-270). The units of a flat may hang on several machines, and one machine may serve two groups of a zone (AMB-271);
- an air-to-air machine that only heats in each home, with units in every room or electric heaters in the others, and the same kinds of water heater (AMB-278). The machine may heat the water of a tank too (AMB-291);
- one outdoor unit in each home that heats the air of the rooms and the tank, and can cool, with electric heaters that may share rooms with its indoor units (AMB-300 to AMB-306);
- a wood stove with a thermostat in one house, with electric heaters in the other rooms and the bathrooms, and a heat pump water heater (AMB-201).

Its `declaration` gives DH, final energy, Cep and Cep,nr. As above, a house with a blocker has no `declaration`, and so no Cep. Nothing is represented by another system.

The options are those of `importRsee`, and `permitDepositDate` for a file which holds no permit date. For a permit from May 2026 the U-values, thermal bridges and inertia are taken as they stand ([AMB-232](choices-envelope.md)). A file does not say which edition of the Th-Bat rules they follow, so the note `LATER_PERMIT` says that nobody checked it. `importRsee` gives this note, because it concerns Bbio and DH too.

| Element | Treatment |
| --- | --- |
| Heat pump | Kept: the measured points and their status, or the declared or default pivot (§8.23.3), operating limits, compressor and auxiliaries |
| Radiators and their circuit | Kept: share of the floor, variation, water law, flow, pump, pipes. In a row every home has its own, and they are equal but for the part of the floor. Each home can have its own electric heater too ([AMB-208](choices-equipment.md)). A pump of variable speed in a circuit of constant flow counts as one of constant speed, as the note above Eq. 862 says. Pipes outside the heated volume for which the file names no unheated space run outdoors (`OUTDOOR_PLANT`, [AMB-330](choices-equipment.md)). A class of variation in space that the text lists for blown air is used as entered (`RADIATOR_CLASS`, [AMB-331](choices-equipment.md)) |
| Gas boiler | Kept as for [DH](#import-what-summer-comfort-depends-on): powers, efficiencies, loss at rest and auxiliaries. It follows the temperature of its radiators. Refused: an electric emitter beside the radiators, a constant boiler temperature |
| Gas boilers for the whole building | Kept: their number, powers, efficiencies, loss at rest and auxiliaries, the tanks, the shared heating pipes and the hot-water loop. They must be equal, condense and stand outside the heated volume. Without a named space around them they stand outdoors (`OUTDOOR_PLANT`). Refused: boilers that do not condense or burn another fuel, boilers in the heated volume, a shared boiler without a tank, a second source for the tank ([AMB-223](choices-equipment.md)) |
| Wood boilers for the whole building | Kept: their number, powers, efficiencies, loss at rest and auxiliaries, and the way in which they get their wood. The rest of the plant is read as for gas boilers. A loss at rest with the status of a default is the one of the text, and the published Cep is then probably far too high (`WOOD_BOILER_DEFAULT_LOSS`, [AMB-339](choices-equipment.md)). Refused: default efficiencies unless the wood has code 1, which is pellets, boilers in the heated volume, one beside another generator ([AMB-281](choices-equipment.md)) |
| Substation of a heat network for the whole building | Kept: its number, power, kind of network and insulation class, the renewable part of the heat of the network, the tank, the shared heating pipes and the hot-water loop. It may stand among the heated rooms. Without a tank it heats the water at the moment of use, and then a hot-water loop is refused ([AMB-337](choices-equipment.md)). The file does not explain two of its codes (`HEAT_NETWORK_READING`). A substation that also serves another building needs [`importRseeBuildings`](#several-buildings-on-one-plant). Refused: one for heating or hot water alone, one beside another generator ([AMB-252](choices-equipment.md)) |
| Heat pumps for the whole building | Kept: their number, performance, limits, compressor and auxiliaries, the tanks, the shared heating pipes and the hot-water loop. An electric backup may heat the tank, the rooms or both. Gas condensing boilers may heat both. Electric towel rails may have a part of the floor area, on a generation of their own. When the file gives the boilers the same order as the heat pumps, the heat pumps come first (`HEATER_ORDER`). The boilers may warm the tank of the heat pumps or a second one behind it ([AMB-283](choices-equipment.md)). The plant may stand among the heated rooms ([AMB-307](choices-equipment.md)). Refused: an electric backup in a second tank, boilers before the heat pumps, a constant water temperature ([AMB-228](choices-equipment.md)) |
| Heat pumps that only heat water for the rooms | Kept: their number, performance, limits, compressor and auxiliaries, and the common heating pipes. Electric towel rails may have a part of the floor area ([AMB-348 to AMB-350](choices-equipment.md)) |
| Heated floors | Kept: variation in time, water law, flow, pump and pipes, behind such heat pumps. Refused: floors that lose heat through their back ([AMB-350](choices-equipment.md)) |
| Floors that the heat pump also cools | Kept: the table of the machine for cold water, its limits, compressor and auxiliaries, variation in time, water law, flow, pumps and pipes. Floors for a part of the area give all the cold, with the note `PART_COOLED`. Refused: a machine at a constant temperature, floors that cool in some homes only ([AMB-352](choices-equipment.md)) |
| Circuit of the radiators of all homes in one record | Divided by the number of homes ([AMB-192](choices-equipment.md) for a gas boiler, [AMB-199](choices-equipment.md) for a heat pump). So is the power of the electric emitters which all homes have beside the radiators of their heat pumps. Those can be of several kinds ([AMB-277](choices-equipment.md)). Several sets of radiators that differ in nothing but their size are read as one ([AMB-276](choices-equipment.md)) |
| Emitter class for the start-up of the heat pump | As entered: 2 for radiators, or 3, the default of a water circuit (Tableau 216, [AMB-178](choices-equipment.md)) |
| Electric emitter | Kept for one house, with its own generator. In a row it is refused. When the file attaches that generator to another building, the house gets one with the same power |
| Electric heaters without a heat pump for the heating | Kept: variation, power and presence detection room by room (AMB-183). Heaters of different kinds each count for their part of the floor, with a share of convection of their own when the file enters one ([AMB-279](choices-equipment.md)), or that of a radiant heater for typology 5 ([AMB-346](choices-equipment.md)). When all emitters together serve less than the whole floor, they still give all the heat, and the note `ROOMS_WITHOUT_EMITTER` says so ([AMB-258](choices-equipment.md)). This holds for radiators and indoor units too. Several generations are calculated as one ([AMB-205](choices-equipment.md)) |
| Radiators that heat with computers | Kept: number, full power, power of the computers and of the standby, and efficiency of the supply, alone or beside ordinary electric heaters (`RADIATORS_WITH_COMPUTERS`, [AMB-332 to AMB-335](choices-equipment.md)). Refused: a cascade, a cooled house, and an emitter other than a wall heater of class B3 |
| Wood stove | Kept: power, efficiency and fan, with the shares of page 533 for the stove and the electric heaters. A stove that is written with one level and with two counts as serving two. Refused: a stove regulated by hand, one that stores heat, more than 100 m² without the bathrooms ([AMB-201](choices-equipment.md)) |
| Air-to-air machine | Kept: the measured part of its two tables or the pivots, limits, compressor, auxiliaries, and the programme for cooling. In flats, several machines may serve the whole building. Refused: a cascade of several machines, machines shared by houses, a machine that only cools. A machine that only heats is kept when each home has its own ([AMB-278](choices-equipment.md)), also when it heats the water of the tank ([AMB-291](choices-equipment.md)) |
| Indoor units | Kept: variation in space and time, their part of the floor, the power and control of the fans of units with ducts, and presence detection for a machine that only heats. Refused: fans that people set by hand. Each gives all the heat of its rooms. Units that share a room with a heater are refused ([AMB-114](choices-equipment.md)) |
| Heat pump water heater | Kept: one measured point, or the declared or default pivot (§8.23.3), operating limits, auxiliaries and compressor, also one of variable speed ([AMB-243](choices-equipment.md)). A machine is refused with more measured points, with ducts of its own fan, or with the extracted air of a ventilation unit in the other zone |
| Extracted air for the water heater | Kept: resistance and place of the ducts, and the lowest temperature of the air behind the machine (AMB-184). A machine takes the air of the ventilation unit that the file names. That may be the unit of another zone or group of flats: the note `EXTRACTED_AIR_ELSEWHERE` says so ([AMB-286](choices-equipment.md)). When several stand on one unit, each gets all its air, as Eq. 1453 is printed. The same air can then give its heat more than once and Cep may be a little too favourable: the note `EXTRACTED_AIR_SHARED` says so ([AMB-213](choices-equipment.md#water-heater-on-extracted-air)) |
| Electric backup of the heating | Kept, after the heat pump |
| Tank | Kept: thermostat, hours of operation, electric element, losses. When the file gives the element a share of 0 of the tank, the tank has four equal layers ([AMB-275](choices-equipment.md)). The file marks a default loss by 0 and a certified one by 2, the other way round from the text (AMB-185) |
| Exchanger between heat pump and tank | Not in the file. It is 6 W/K per litre (AMB-060). On the synthetic house of the tests, half that value raises Cep by 0.5 % and double lowers it by 0.2 % |
| Exchange between the condenser of a water heater and its tank | Not in the file. It takes the convention of AMB-063 |
| Lowest departure temperature and outdoor limit of the water law | Not in the file. They are the defaults of Tableau 95 |
| Status of the auxiliary power | 0 is read as certified (AMB-090) |
| Lighting | That of the method for a dwelling, 1 W/m², whatever the file writes |
| Lifts | Kept: kind, load, speed, height, floors, balance and standby (§10.1, [AMB-202 to AMB-204](choices-equipment.md)). When the file says that the standby is not known, the numbers beside it are not used. Refused: a lift in a house or between two levels only |
| Solar panels on the building | Kept: number, kind of cells, power, temperature values, area, tilt and direction, and the efficiency and power of the inverter. Their electricity goes to all homes of the building, or of both zones (chapter 12, [AMB-224 and AMB-225](choices-equipment.md)). Refused: panels that the project shares out among its buildings, panels on a row of houses, obstacles around them, several sorts behind one inverter, and a measured efficiency curve |
| Car parks of the project | Kept: places, levels, use, power of the light, hours of presence detection, fans (§§10.3 and 10.4, AMB-091 and AMB-092). Hours of detection for a part of the day are named as assumed: files print less light than such hours give. The house carries the part of its floor area in that of all zones of the project |

The blockers are those of `importRseeSummer` and: `PERMIT_DATE`, `AIR_CONDITIONED` (cooling other than by such units), `HEATING_SYSTEM`, `HEATING_EMITTERS`, `HEATING_CIRCUIT`, `HEATING_PROGRAMME`, `WATER_TOO_COOL` (a boiler with water of one constant temperature, below the highest that the radiators need: Eq. 983, p. 665; a heat pump is calculated, with the note `WATER_BELOW_NEED`), `EMITTER_CLASS` (the class of emitters given to an air conditioner is not that of its emitters: Tableau 216, p. 809; on radiators the note `EMITTER_CLASS_CORRECTED` takes its place, [AMB-287](choices-equipment.md)), `HEAT_PUMP_VALUES`, `WATER_HEATER_VALUES`, `EXTRACTED_AIR_UNITS`, `SHARED_BOILER_VALUES`, `TANK_CONTROL`, `HOT_WATER_NETWORK`, `HOT_WATER_PIPES_OUTSIDE`, `ELECTRICITY_PRODUCTION` (panels of several buildings or of a row of houses), `SOLAR_PANEL_VALUES`, `SHARED_SERVICES`, `LIFT_VALUES`, `CAR_PARK_VALUES`, `PROJECT_AREAS` and `EQUIPMENT_VALUES`.

**What the project shares.** The method spreads the light and the fans of a car park over every zone of the project by floor area. The file must therefore give the use and the area of each zone, also of the buildings which are not imported. When one is missing, every house of the project gets the blocker `PROJECT_AREAS`. Escalators are not calculated: a building with one gets `SHARED_SERVICES`. No real study with a ventilated car park has been set beside the result, and the report says so for such a file.

## In the Atelier

**Ouvrir une étude RE2020 · Open an RE2020 study**, behind the arrow beside the houses, says which file to ask for, and offers an example study to who does not have one. The file can also be dropped anywhere on the page. It is read in the browser and is not uploaded. When it holds several importable houses the page asks which one to open. For a row of houses described together, it says how many homes there are and that every figure is that of the whole.

**A block of flats** opens the same way when the import takes it. Beside each figure the page says “Un bâtiment de N logements · A building of N flats”, and that the figure is not that of one flat. Bbio is calculated for the whole building, and so are the kWh of its picture. The temperatures of DH and the kWh of Cep are those of the average flat: the area of the building divided by the number of flats. Its Cep has a share of the light of halls and stairs, and of the car park and the lifts if the file has them. The page draws the lift with the fans and the pumps, and names it there. The ceilings are those of the file. Where the page explains the heating of Cep beside the need of Bbio, that need is brought to one flat. A building that is refused says why in plain words: it is no housing, it has other zones than the two above, its middle is more than 50 m above the ground, or the file does not say how many flats there are or whether air can cross them. The envelope of flats cannot be [written as an RSEE](#write-a-house-as-an-rsee), so the page does not offer it.

**A block of flats in [two zones](#two-zones-of-flats)** has one Bbio and one Cep, and two DH. The page calls the zones “Partie traversante · Cross-ventilated part” and “Partie non traversante · Part not cross-ventilated”.

- **DH** is given for each part, by the study and by us, with the ceiling of each. A switch over the picture chooses the part. The picture, the year, the hours, the calculation and the other assumption are those of that part. The page starts with the part that is closest to its own ceiling in the file. The tab always has the DH of that part, and names it. When only one part can be calculated, the page starts with that one, and says for the other what is missing.
- **Cep and Cep,nr** are those of the building, when both parts have what `simulateZones` needs. They stand beside those of the study. The picture of Cep adds up the homes of both parts, hour by hour, so its bands and the calculation are those of the whole building. One hour has only what it buys: a tank or a heater is that of one part.
- **Bbio** is calculated in parts. The kWh of its pictures are those of both and the temperatures their mean, by floor area. An hour has the equations of each zone, and no picture of the three temperatures.

**A building whose plant also serves [other buildings](#several-buildings-on-one-plant)** shows that building alone. Its Bbio and DH come first. Then the page calculates all buildings on the plant together for its Cep and Cep,nr, which takes a few times as long. It says beside the Cep that the plant serves the others too. The picture draws the plant once. What it takes, makes and loses for the other buildings has an outline and no colour, and is no part of this Cep. The ratio on the plant is that of all it makes. When one of the other buildings cannot be calculated, there is no Cep of ours, and the page says that this is the reason.

**A building with [several groups in one zone](#several-groups-in-one-zone)** opens in the same way, with a DH for each group. The page calls them “Groupe 1 · Group 1” and so on, in the order of the file, with the homes and the floor area of each. All groups are calculated together with `simulateGroups`, because they share their air. So when one cannot be calculated, none has a DH. With more than two groups the bars show the group that is chosen over the picture, and the title has the DH of all. Two zones with several groups in one of them have Bbio alone.

**[Offices](#offices)** have their Bbio beside that of the file, with the pictures of winter, summer and the year. The page says that we compared only four studies of offices, two of them with [differences we cannot explain](validation.md#offices-bbio-predicted-first). In the tabs of DH and Cep it says that we do not calculate them. A DH or a Cep that the file holds is shown as that of the study, but not a 0 without a ceiling. The page never gives a ceiling of ours, because we have none for offices. The building is drawn as a block, like flats, and the page says that its shape, its storeys and the places of its windows are assumed.

A saved file and a reloaded page keep the chosen part. A study that was opened with an earlier version of the page has its Bbio alone until its file is opened again.

**Ce qui a été lu dans l’étude · What was read from the study** comes next, over the page. It says for each of the three figures whether the page can calculate its own, or what is not supported, by the name of the machines that the file describes. Then it asks for what the visitor can supply, and lists what is assumed or calculated otherwise than in the study, each with its value and the figures it touches: four lines in sight, the others and the whole report of the import behind a click. A file with nothing to ask or to report goes straight to its figures. One can go on without an answer, and the same sheet opens again from the page of the study.

Two things are asked:

- **The settings of automatic shutters**, when the file holds none: the illuminance threshold, the two temperature limits and, for a roller blind outside, the wind limit. Without them the shutters count as worked by hand in Bbio, and there is no DH or Cep of ours. The fields hold 20 000 lux and the two temperatures of the chosen rules: 25 °C and 24 °C with those close to official results, 26 °C and 25 °C by the text. They say that these are assumed. None is a regulatory value, and none comes from the method or the file. The light and the second pair were found by matching a daylight figure printed in real files, the first pair by fitting to one study ([AMB-267](choices-envelope.md)). Temperatures that the visitor changes count with both sets of rules, and then switch as the text says. There is no value to assume for the wind. Automatic Venetian blinds are not asked for: they are calculated with [assumed limits](#automatic-shutters), 15 000 lux and no wind, which the visitor can change in the same fields.
- **The date of the permit**, when the file has none and a Cep comes of it. The field holds a date that is named as assumed. The rules of Cep are the same from January 2022 to April 2026.

The answers go for the other houses of the same file too, also the choice to go on without one. The step then opens by itself only for a house that has something else to ask, or a figure that cannot be calculated where those before it had one. A file that is opened anew starts without answers.

Nothing is applied until the visitor asks for it. From then on the picture says that it rests on settings that are assumed, or given on the page.

The page keeps two sources apart and names each of them:

- **The study.** The headline and the three tabs give the figures and ceilings printed in the file. They do not move with a setting of the page. A figure is under, level with or above its ceiling: the page draws no other conclusion. A figure that the file does not hold is said to be missing. When it holds none, the tab of Bbio gives our own, marked as such.
- **Our calculation of the same house.** In each tab it stands under the figure of the study, on the same scale. The ceiling is drawn on the bar of the study only. The pictures, the year under them and the calculation behind them are ours, the same as for a house of the Atelier. DH and Cep use the equipment that [the import](#import-the-installation-for-cep) could read. When it cannot be calculated, the tab keeps the figures of the study and says precisely what is missing, without a picture of anything else.

**Pourquoi deux Bbio ? · Why two Bbio figures?**, and the same for DH and Cep, gives the reasons for a difference: the weather year, what was read otherwise, and an independent calculation with [known differences](validation.md). Neither figure checks the other. With the Atelier's built-in weather the page says that they are not to be compared yet. With a file of the visitor it says, on the condition that this is the conventional year of the zone, either that a difference is a difference between the two calculations, or how many things are computed differently.

**Proche de l’officiel · Close to official** and **Selon le texte · By the text**, under the figures, choose [the rules of our own calculation](studio.md#two-calculations). The figures of the study stay the same. For Bbio, where the file leaves out the settings of automatic shutters, the figure close to official can be further from the study than the one by the text.

The file holds surfaces and no plan. **The heat picture** shows one side of the building, half on a winter evening and half on a summer day, with the heat that leaves on the left and the heat that comes in on the right. The side comes from the file:

- **From the file:** the area of the walls and windows of each side, the number and the area of the windows, the height of the zone, which roofs slope and how much, the number of homes, and whether it is a house or flats. A wall goes to the nearest of four sides, which follow the direction of most walls. The buttons under the picture show the other sides.
- **Derived:** the number of storeys, from the height of the zone and of its rooms. The width of a side is its area divided by the height.
- **Assumed:** the shape of a window and its place, and the form of the building. A window of more than 8 m² is drawn as several. Two zones stand side by side, or the higher one behind the other. The homes of a row are equally wide. A house whose file gives only a ceiling or a flat roof gets a dotted roof. The note under the picture says what is assumed.

The amounts are those of the whole building. The heat budget does not split the sun over the sides, so the picture does not either. Under the drawing two bars on one scale give the other half of each season: what replaces the heat that is lost in winter, and what takes the heat away in summer.

Beside the settings the same surfaces are drawn unfolded: roof, four walls with their windows, and floor, with every area to scale. A door or window to an unheated space counts as wall, as in the heat budget, and the table gives its area. That table gives areas and mean U-values next to those of the example house.

The example study is the pitched house of the library, written as an RSEE by the page itself, with an invented heat pump, tank and ventilation in the fields of that format. Its results are those of the Atelier, calculated from that same file when the page is built, so both figures are equal. The page says so. It is not a real study.

The fabric of a study cannot be set in the page, so there is no list of settings for it.

## Write a house as an RSEE

`exportRsee` writes the envelope of one single-family house as the thermal input of a study file. `importRsee` reads it back.

```js
import { bioclimaticDeclaration, compile, exampleHouse, exportRsee, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const { xml, report } = exportRsee(bioclimaticDeclaration(compile(house, teachingClimate(siteOf(house)))))
```

**It is not a regulatory filing**, and the file says so in its first lines. It holds `RSET/Entree_Projet` only, with the fields of engine input edition 2025.E1. Only this library is known to read it: no RE2020 tool and not the official engine has been tried. They may ask for the equipment or for fields which the Th-B calculation of a house does not use.

| In the declaration | In the file |
| --- | --- |
| Surfaces, bays, shutters, linear thermal bridges, masks, airtightness, inertia, hygiene airflow | Written with the values the calculation uses |
| Altitude | Its class: up to 400 m, up to 800 m, above |
| Colour of walls and roofs | The solar factors derived from it (Annexe IV Formulas 259–260) |
| Floor on the ground | Its equivalent U, facing down, without sun |
| Surface facing an unheated space | An unheated space with the same factor b |
| Equipment | Left out. Cep, Cep,nr and DH cannot be computed from the file |
| Results | Left out. In a study file they are those of the official engine |
| Coordinates, starting state, names, plan, address, permit date | Left out |

`report` lists these lines as `written`, `approximated` and `omitted`, each with a `code`, a `message` and an `effect`. A property the writer does not know, or a building which the format cannot say in this form, throws an `RseeExportError` with its `path`. Nothing is dropped in silence.

Tests open the exported file again and compare. With the same coordinates and starting state, at 100 m, Bbio is the same for the rectangular house, the heated gable, the unheated attic and the house with shutters. The L-shaped house shades its own walls: the file holds those masks, the importer does not read masks on walls and says so, and Bbio differs by about 0.01 point.

In the Atelier, open **Enregistrer · Save**, then **Données et formats techniques · Data and technical formats**, and save **L’enveloppe au format RSEE · The envelope in RSEE format**. The page then lists what the file holds in another form and what it leaves out.

## Comparing with the results in a file

`benchmarks/rsee.js` imports study files, computes them with conventional weather files you hold locally and prints the file's values beside the computed ones. Neither the studies nor the weather are in this repository, nor any figure of the official engine for a constructed case.

```sh
npm run build
node benchmarks/rsee.js path/to/weather path/to/study.xml path/to/case-directory
```

### What differs, in words

For ordinary houses without automatic shutters the two calculations are close. The importer and its defaults were not adjusted to that comparison. Four causes are isolated, and in each this library follows the printed text:

- **A tall heated zone** loses less air here, because the text gives housing no air transfer between storeys ([#64](https://github.com/bartcortooms/libthbce2020/issues/64)). [A comparison](comfort-comparison.md#the-same-for-bbio) shows how much.
- **A pitched roof** lets more air through here, because the roof pressure column does not follow the slope ([#65](https://github.com/bartcortooms/libthbce2020/issues/65)). It is infiltration, not radiation.
- **Thermal bridges without an orientation** receive less sun here, so cooling is lower ([#66](https://github.com/bartcortooms/libthbce2020/issues/66)).
- **Windows stay shut outside the cooling season**, so cooling is higher in spring ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).

In a house with openable windows Bbio can count more cooling in spring than the file. The text keeps the windows shut before the cooling season, so the house gets warm and that season starts earlier ([known differences](validation.md#known-differences-from-the-regulatory-engine)).

### Rows of houses

Two rows of houses, each written as one zone and one group, were compared with their files for Bbio, DH and Cep. The studies are not public, so this is in words.

- **Bbio, Cep and lighting are close.** Heating is slightly below the file in every winter month. Air transfer between storeys accounts for it: with it the winter months of the Bbio agree ([#64](https://github.com/bartcortooms/libthbce2020/issues/64)).
- **The cooling surplus of the Bbio sits in May and June**, in which the files need no cooling at all. It goes away when windows may also open outside the cooling season ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).
- **Air inlets do not count in these files.** In a rough trial that counts them in the Bbio, heating is far above the file. That supports [AMB-165](choices-envelope.md) and does not replace the reasons from the text.
- **DH depends strongly on how far the windows open.** These files mark the opening ratio as a default. With the number written beside that mark DH is clearly higher here, and with the value of Tableau 44 it is close ([#270](https://github.com/bartcortooms/libthbce2020/pull/270)). With our [hypotheses](comfort-comparison.md) for the sun on walls and thermal bridges added, it is lower than the files.
- **Hot water needs slightly more energy here.** The electric element in the tank does more of the work, and the heat pump less. Whether the hours of its programme are named after their start or their end has an effect of that size. The library takes the start, as p. 1112 says. One row fits the end and the other lies between, so this does not settle it.

### Houses from two public tender dossiers

Fifteen houses of two dossiers were imported: A1 to A5 (engine 2022.E3) and B2 to B12 (engine 2025.E1), all in zone H2b. Every shutter of these houses is automatically managed, with a twilight clock and without presence detector, and neither file holds controller settings. The comparison is with the results printed in each file, which are part of the public tender.

| Import | Houses | Bbio Δ | Heating Δ | Cooling in file | Computed |
| --- | --- | ---: | ---: | ---: | ---: |
| Default: manual motorised | A | +9 to +13 % | +5 to +8 % | 0.3 | 1.8 to 2.0 |
| | B | +9 to +11 % | +3 to +6 % | 0.6 to 1.1 | 2.3 to 3.3 |
| Automatic, settings supplied | A | −0.8 to −0.3 % | −2 % | 0.3 | 0.7 |
| | B | −1.3 to 0.0 % | −2 % | 0.6 to 1.1 | 1.0 to 1.3 |
| Same, clock type replaced by 0 | A | +2.6 to +3.2 % | +2 to +3 % | 0.3 | 0.6 to 0.7 |
| | B | +3.6 to +5.5 % | +4 to +6 % | 0.6 to 1.1 | 1.0 to 1.3 |

The supplied settings were 20 000 lux, 26 °C and 25 °C. They come from neither the method nor the files and are not a default of this library. They were found by a search, described below, and are given here so that the figures can be reproduced:

```sh
node benchmarks/rsee.js --automatic=20000,26,25 path/to/weather path/to/study.xml
node benchmarks/rsee.js --automatic=20000,26,25 --clock=0 path/to/weather path/to/study.xml
```

What these runs establish:

- **The cooling surplus of the default import is the manual approximation.** Without any shutter these houses need 4.0 to 6.5 kWh/m² of cooling, as manual shutters 1.8 to 3.3, as automatic ones 0.6 to 1.3, against 0.3 to 1.1 in the files. Automatic management closes an empty house by day in summer (75 or 100 %, Figure 44), which a manual shutter does not.
- **The remaining cooling surplus, 0.1 to 0.4 kWh/m², is not specific to shutters.** It has the character of the spring surplus described above ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).
- **The settings can be recognised from a result the Bbio does not use.** Each file prints the number of occupied daylight hours with at least 300 lux of daylight indoors (Annexe III §7.1.3.5, Eq. 785). On the 15 houses it is 7 to 58 hours off with manual shutters, 120 to 226 without shutters, and 0 to 22 with automatic ones at 20 000 lux and 26 °C. At 15 000 or 25 000 lux, or with the high limit at 25 or 27 °C, the mean gap is two to five times larger. A low limit of 24 or 25 °C gives the same count. Within that neighbourhood the computed Bbio moves by about 0.5 point at most.
- **The night closure of Figure 44 fits both dossiers.** Figure 44 closes an automatic shutter fully on winter nights, and both files declare a twilight clock, which tells day from night. Computed that way, heating is about 2 % below the files in both dossiers, and its worst month is 0.10 to 0.17 kWh/m² off. With no day and night distinction (clock type 0) heating is 2 to 6 % above the files and the worst month 0.12 to 0.32 kWh/m² off.
- **Nine houses of dossier B declare an airtightness measured by sampling.** The method multiplies such a value by 1.2 (§5.6.3.3.3). Carried as entered, their heating is 6 to 7 % below the file, while the tenth house of the dossier, which is not sampled, is 2 % below like those of dossier A. With the multiplier all ten are 1.6 to 2.1 % below.
- **These houses also hold what the import leaves out or reads in its own way.** All fifteen have air inlets and bays marked for rooms with passing occupancy, and several have a horizon mask or a bay facing an unheated space. The effect of each on these figures has not been measured.

Lighting needs are equal in all variants. The loss coefficients rebuilt from the imported walls and bridges equal those printed in dossier A to two decimals, so the envelope is carried exactly.

Read the default Bbio of a house whose automatic shutters have no settings in the file as an upper estimate, some 9 to 13 % above the figure in the file.
