# Open a study exported by an RE2020 tool

French RE2020 software exports a study as an RSEE file (*récapitulatif standardisé d'étude énergétique et environnementale*), in XML. `importRsee` reads one single-family house from such a file and returns a [`BioclimaticDeclaration`](api.md) for the Th-B calculation, with a report of what it kept, approximated and left out, and a statement of what a comparison with the file's results can show. It also returns the results the tool wrote in the file, so that both can be shown side by side.

The import covers the envelope only. Installed equipment is not imported, so the result is Bbio and the heating, cooling and lighting needs. Cep, Cep,nr and DH need the installation and cannot be computed from an imported study.

## What the file holds

| Part | Content | Use here |
| --- | --- | --- |
| `Datas_Comp` | Project administration: parties, address, permit | Not read |
| `RSET/Entree_Projet` | The input tree of the official thermal engine | Read |
| `RSET/Sortie_Projet` | The results of that engine, by building, zone and group | Bbio, needs by month and loss coefficients are read |
| `RSEnv` | Life-cycle analysis | Not read |

An engine input alone (root `Projet`) and an engine result alone (root `Sortie_Projet`) are accepted too. The file describes the building as an inventory: each wall, roof, floor, bay and thermal bridge has an area or length, an orientation, a tilt and its thermal values. It holds no plan, no positions and no dimensions other than areas. The imported house therefore cannot be drawn or reshaped, and a compact `Shell` cannot represent it.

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

`inspectRsee` lists the buildings of a file with their use, zones, groups, dwellings and habitable area, and gives the reason when one cannot be imported. `importRsee` throws an `RseeImportError` with a `code` in these cases:

| Code | Case |
| --- | --- |
| `NOT_A_STUDY`, `INVALID_FILE` | No engine input, broken XML, or a required value missing or out of range |
| `UNSUPPORTED_VERSION` | Not an RE2020 engine input, for example an RT2012 study |
| `CHOOSE_A_BUILDING` | Several buildings and no `building` option |
| `NOT_A_HOUSE` | Collective housing or another use |
| `SEVERAL_ZONES`, `SEVERAL_GROUPS`, `SEVERAL_DWELLINGS` | More than one zone, group or dwelling |
| `UNSUPPORTED_ELEMENT` | A solarised buffer space, an overseas department, a zone at 15 m or more, or an unknown surface type |

The report has four lists of notes (`mapped`, `approximated`, `dropped`, `defaults`), each with a stable `code`, an English `message`, a `count` when it concerns elements and an `effect` on the Th-B results. It also has `unrecognised`, `coverage` and `verdict`, described under [What the report guarantees](#what-the-report-guarantees). `fileResults` holds the tool's own Bbio, Bbio_max, annual and monthly needs and loss coefficients. `rseeResults(xml)` reads them from a separate result file.

## What is kept

| Element | Treatment |
| --- | --- |
| Department | Kept. It gives the climate zone |
| Altitude | Approximated: the file holds a class. The declaration uses 100, 500 or 900 m |
| Habitable area, volume, daily inertia, hygiene airflow of Th-B, opening height, zone height | Kept |
| Q4Pa-surf | Kept. A value measured by sampling is multiplied by 1.2, as §5.6.3.3.3 prescribes. A value marked as a default, or as measured before remaining works, is kept as entered and reported |
| Winter cross-ventilation flag | The method fixes a house as cross-ventilated (Tableau 22). A file which says otherwise is reported and carried as the method says |
| Walls, roofs, floors | Kept: area, orientation, tilt, U and both solar factors. A slab on ground keeps the equivalent U the tool computed |
| Surfaces and bridges to an unheated space | Kept, with the reduction factor b of the space and no sun |
| Bays | Kept: area, orientation, tilt, U, solar factors in winter and summer, light transmission, openable share, noise class. The flag for bays of rooms with passing occupancy is reported and not applied |
| Shutters and roller blinds | Kept: closed U, solar factors, light transmission, air-passage class, motorisation |
| Automatically managed shutters and roller blinds | Kept when the controller settings are known: clock type, presence detector, illuminance and temperature limits. Otherwise approximated as manual motorised. See [Automatic shutters](#automatic-shutters) |
| Overhangs and side fins | Kept. An overhang takes the bay width from the fins of the same bay |
| Horizon masks | Approximated: the 36 heights are taken in file order as the sectors of Annexe III Figure 10. A horizon of one height all round is exact |
| Linear thermal bridges | Kept: length, ψ, solar factors, and orientation when given |
| Bays to an unheated space | Approximated as a loss surface U × A × b |
| Green roofs and walls, automatic window opening | Approximated: ordinary solar factor all year, opening by the occupants |
| Venetian blinds, a second protection, slat matrices | Dropped. The bay is carried without that protection |
| Deciduous and vertical distant masks, overhangs and fins on a wall, roof or bridge | Dropped. The surface receives more sun |
| Masks on an element facing an unheated space or on a bridge without orientation | Dropped. The method gives such an element no sun (§5.18.3) |
| Air inlets, ceiling fans | Dropped, with an effect which is not established |
| Sequential and annual inertia | Dropped. Th-B does not use them (§5.21.3) |
| Lighting records | Dropped. The lighting need of a house comes from daylight and the conventional installation |
| Generators, emitters, hot water, ventilation units, ducts, photovoltaics | Dropped. Bbio uses the conventional ventilation and emitter of the method (§6.1.3, §8.1.3.1.1) |
| Bbio_max | Not recomputed. The file's value is reported |
| Names, descriptions, comments, dates, parties, life-cycle data | Dropped |

Two values are not in the file and are reported as defaults: the coordinates, set to the weather station of the climate zone, and the starting state, with the thermal mass at 19 °C and indoor humidity at 6 g/kg. Pass `site` and `initial` to supply them. Coordinates only matter for a teaching climate, which computes its own sun.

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
| `DECIDUOUS_MASK`, `FAR_VERTICAL_MASK`, `OPAQUE_NEAR_MASK`: masks left out | Heating lower, cooling higher |

Direction unknown: the order of horizon masks (`FAR_MASKS`), green surfaces, bays facing an unheated space, supplied controller settings, a closure matrix written in the file, automatic window opening, venetian blinds, a second or unknown protection, slat matrices, air inlets, ceiling fans, an airtightness marked as default or as measured before remaining works (`PERMEABILITY_FLAGS`), an opening ratio marked as a default (`OPENING_RATIO_DEFAULT`), bays of rooms with passing occupancy (`PASSING_ROOM_BAY`) and the starting state (`INITIAL_STATE`).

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

`complete` means that no approximated, dropped or unrecognised line can change a Th-B result. It does not mean that the two results are equal: [the comparison below](#agreement-with-the-official-engine) lists the differences between the two calculations that are known. The starting state is in `assumed` and does not make a file incomplete, since no file holds it. The verdict always assumes the conventional weather year. With any other weather the two results cannot be compared at all.

On the real files examined, nothing is unrecognised. Of about 190 engine cases, all but five are complete: four have air inlets and one opens its windows automatically. None of the 15 real houses is complete: all have automatic shutters without settings, air inlets and bays marked for rooms with passing occupancy.

## Automatic shutters

Annexe III §5.9 closes an automatically managed shutter from a matrix of closure ratios (Figure 44). The cell depends on occupancy, season, day or night, and on two comparisons: the illuminance on the bay against `Eclim_auto`, and the operative temperature of the previous hour against a high and a low limit. Tableau 33 gives these three settings no conventional value. They describe the installed controller.

The engine input has optional fields for them (`Eclim_Auto`, `Temp_Op_Limh_Auto`, `Temp_Op_Limb_Auto`, and `Vvent_Lim_Auto` for the wind limit of an exterior roller blind). The importer reads them, with the clock type (`Type_Horl`, and `M_Horl_Jour` for a clock with set hours) and the presence detector of the manual override (`Detec_Pres`). The 15 real houses examined below leave the settings out. The method then cannot be followed from the file alone, and the importer does not guess:

- Without settings, an automatic shutter is carried as a manual motorised one and reported under `AUTOMATIC_PROTECTION`. The Bbio is then an upper estimate, and the verdict says that heating and cooling are higher than in the file.
- Pass the settings of the installed controller to compute it as automatic. They are reported under `AUTOMATIC_SETTINGS_SUPPLIED` and listed in the declaration's assumptions. The verdict keeps them as a difference of unknown direction, since they are not the file's.

```js
const { declaration, report } = importRsee(xml, { building: house.position,
  automaticProtection: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 } })
```

Settings written in the file take precedence over supplied ones. A closure matrix written in the file (`M_Rprot1_Auto`) is not read: Figure 44 is used and the bay is reported under `AUTOMATIC_MATRIX`. An exterior roller blind also needs `vventlimAutoMs`. A shutter has no wind rule (§5.9.3.4.1.1).

Between its two temperature limits a controller keeps the column of the limit the temperature last crossed (§5.9.3.2.8, Figure 31). The calculation carries that branch from hour to hour, also when occupancy, season or daylight change the row of the matrix. A year which starts between the two limits and needs the branch before the temperature has left the band stops with an error, since the method gives no starting branch. This reading is recorded as AMB-083 in [choices-envelope.md](choices-envelope.md).

## In the Atelier

Choose the XML file under **Ouvrir · Open**, or drop it anywhere on the page. The file is read in the browser and is not uploaded. When it holds several importable houses the page asks which one to open. The headline gives the Bbio and the ceiling written in the study. Beside the picture, or under the headline on a phone, the file's Bbio and needs stand next to the computed ones, with a button to the report: **Ce qui a été lu dans l’étude · What was read from the study**.

Under that table the page gives the verdict as one statement. With the Atelier's built-in weather it says that the two columns are not to be compared yet, and why. With a file of the visitor it says, on the condition that this is the conventional year of the zone, either that a difference is a difference between the two calculations, or how many things are computed differently, and lists them with their direction. Each line of the report carries its effect, and unrecognised content is listed first.

When the house has automatic shutters and the file holds no controller settings, the page asks for the illuminance threshold and the two temperature limits and imports again with them. The fields start empty and nothing is applied until the visitor asks. The page offers 20 000 lux, 26 °C and 25 °C as a suggestion to accept: values found by matching a daylight figure printed in real files, which come from neither the method nor the files and are not a regulatory value. The verdict then lists the supplied settings in place of the manual approximation. An exterior roller blind stays approximated until its wind limit is given too.

The Bbio picture shows the flows of the imported house without a drawing, since the file holds no geometry. Its fabric cannot be set or ranked in the page. The questions over the picture are not offered for it.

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

## Agreement with the official engine

`benchmarks/rsee.js` imports study files, computes them with conventional weather files you hold locally and prints official and computed values. Neither the studies nor the weather are in this repository.

```sh
npm run build
node benchmarks/rsee.js path/to/weather path/to/study.xml path/to/case-directory
```

The figures below were obtained on 2026-12-21 with the conventional Th-BC years. Importer and defaults were not adjusted to them.

### Engine cases without automatic shutters

About 100 constructed single-family inputs with results from the official engine (2025.E1) were imported and computed. Bbio is within 1 % for most and within about 3 % for all. Five ordinary cases and two of those with the largest gaps:

| Case | Bbio official | computed | Δ | Heating kWh/m² | Δ | Cooling kWh/m² | Δ | Lighting kWh/m² | Δ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| H1a, 120 m² | 66.7 | 65.9 | −0.8 (−1.2 %) | 26.7 | −0.6 (−2.1 %) | 2.2 | +0.2 (+9 %) | 1.8 | 0.0 |
| H1c, 140 m² | 67.1 | 67.5 | +0.4 (+0.6 %) | 24.6 | −0.5 (−2.2 %) | 4.5 | +0.7 (+16 %) | 1.8 | 0.0 |
| H1b, 110 m² | 71.4 | 72.1 | +0.7 (+0.9 %) | 27.8 | +0.1 (+0.3 %) | 3.4 | +0.3 (+7 %) | 1.8 | 0.0 |
| H3, 100 m² | 58.4 | 57.4 | −1.0 (−1.6 %) | 12.5 | −0.1 (−0.7 %) | 12.4 | −0.4 (−3.5 %) | 1.7 | 0.0 |
| H1c, 64 m², manual shutters | 85.2 | 85.7 | +0.5 (+0.6 %) | 29.4 | −0.2 (−0.6 %) | 8.0 | +0.4 (+5 %) | 1.9 | 0.0 |
| H1c, 64 m², zone 10 m high | 117.7 | 114.1 | −3.6 (−3.0 %) | 29.5 | −2.7 (−9.1 %) | 24.5 | +0.9 (+3.7 %) | 1.9 | 0.0 |
| H1c, 64 m², roof pitched at 35° | 115.1 | 116.3 | +1.2 (+1.0 %) | 27.7 | +1.2 (+4.2 %) | 25.0 | −0.5 (−2.2 %) | 1.9 | 0.0 |

Monthly heating follows the official months within 0.2 kWh/m² in the first five cases. Monthly cooling is higher than official in May by 0.1 to 0.4 kWh/m² and lower in July and August by up to 0.3 kWh/m².

- The surplus of cooling in spring and its deficit in summer point to the conventional management of shutters or window opening at the change of season. The cause has not been isolated.
- A tall zone loses less heat here than in the official engine. This concerns the infiltration and stack calculation of this library, since the import carries the zone height as written.
- A pitched roof needs more heating here than in the official engine. Cases whose thermal bridges have no orientation differ by about 2 Bbio points, on the cooling side. Both concern the radiation these elements exchange in this library, not the import.

### Houses from two public tender dossiers

Fifteen houses of two dossiers were imported: A1 to A5 (engine 2022.E3) and B2 to B12 (engine 2025.E1), all in zone H2b. Every shutter of these houses is automatically managed, with a twilight clock and without presence detector, and neither file holds controller settings. The comparison is with the results printed in each file.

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
- **The remaining cooling surplus, 0.1 to 0.4 kWh/m², is not specific to shutters.** It has the size of the spring surplus measured on the engine cases above.
- **The settings can be recognised from a result the Bbio does not use.** Each file prints the number of occupied daylight hours with at least 300 lux of daylight indoors (Annexe III §7.1.3.5, Eq. 786). This library reproduces that count exactly on all 88 engine cases without shutters. On the 15 houses it is 7 to 58 hours off with manual shutters, 120 to 226 without shutters, and 0 to 22 with automatic ones at 20 000 lux and 26 °C. At 15 000 or 25 000 lux, or with the high limit at 25 or 27 °C, the mean gap is two to five times larger. A low limit of 24 or 25 °C gives the same count. Within that neighbourhood the computed Bbio moves by about 0.5 point at most.
- **The night closure of Figure 44 fits both dossiers.** Figure 44 closes an automatic shutter fully on winter nights, and both files declare a twilight clock, which tells day from night. Computed that way, heating is about 2 % below the files in both dossiers, the gap of the engine cases above, and its worst month is 0.10 to 0.17 kWh/m² off. With no day and night distinction (clock type 0) heating is 2 to 6 % above the files and the worst month 0.12 to 0.32 kWh/m² off.
- **Nine houses of dossier B declare an airtightness measured by sampling.** The method multiplies such a value by 1.2 (§5.6.3.3.3). Carried as entered, their heating is 6 to 7 % below the file, while the tenth house of the dossier, which is not sampled, is 2 % below like those of dossier A. With the multiplier all ten are 1.6 to 2.1 % below.
- **These houses also hold what the import leaves out.** All fifteen have air inlets and bays marked for rooms with passing occupancy, and several have a horizon mask or a bay facing an unheated space. The effect of each on these figures has not been measured.

Lighting needs are equal in all variants. The loss coefficients rebuilt from the imported walls and bridges equal those printed in dossier A to two decimals, so the envelope is carried exactly.

Read the default Bbio of a house whose automatic shutters have no settings in the file as an upper estimate, some 9 to 13 % above the official figure.
