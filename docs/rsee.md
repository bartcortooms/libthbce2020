# Open a study exported by an RE2020 tool

French RE2020 software exports a study as an RSEE file (*récapitulatif standardisé d'étude énergétique et environnementale*), in XML. `importRsee` reads one single-family house from such a file and returns a [`BioclimaticDeclaration`](api.md) for the Th-B calculation, with a report of what it kept, approximated and left out. It also returns the results the tool wrote in the file, so that both can be shown side by side.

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

The report has four lists of notes, each with a stable `code`, an English `message` and a `count` when it concerns elements. `fileResults` holds the tool's own Bbio, Bbio_max, annual and monthly needs and loss coefficients. `rseeResults(xml)` reads them from a separate result file.

## What is kept

| Element | Treatment |
| --- | --- |
| Department | Kept. It gives the climate zone |
| Altitude | Approximated: the file holds a class. The declaration uses 100, 500 or 900 m |
| Habitable area, volume, daily inertia, Q4Pa-surf, hygiene airflow of Th-B, opening height, zone height | Kept |
| Walls, roofs, floors | Kept: area, orientation, tilt, U and both solar factors. A slab on ground keeps the equivalent U the tool computed |
| Surfaces and bridges to an unheated space | Kept, with the reduction factor b of the space and no sun |
| Bays | Kept: area, orientation, tilt, U, solar factors in winter and summer, light transmission, openable share, noise class |
| Shutters and roller blinds | Kept: closed U, solar factors, light transmission, air-passage class, motorisation |
| Automatically managed shutters and roller blinds | Kept when the controller settings are known: clock type, presence detector, illuminance and temperature limits. Otherwise approximated as manual motorised. See [Automatic shutters](#automatic-shutters) |
| Overhangs and side fins | Kept. An overhang takes the bay width from the fins of the same bay |
| Horizon masks | Approximated: the 36 heights are taken in file order as the sectors of Annexe III Figure 10 |
| Linear thermal bridges | Kept: length, ψ, solar factors, and orientation when given |
| Bays to an unheated space | Approximated as a loss surface U × A × b |
| Green roofs and walls, automatic window opening | Approximated: ordinary solar factor all year, opening by the occupants |
| Venetian blinds, a second protection, slat matrices | Dropped. The bay is carried without that protection |
| Deciduous and vertical distant masks | Dropped. The surface receives more sun |
| Sequential and annual inertia, lighting records | Dropped. This Th-B route does not use them |
| Generators, emitters, hot water, ventilation units, ducts, photovoltaics | Dropped |
| Bbio_max | Not recomputed: the engine input holds no permit date. The file's value is reported |
| Names, descriptions, parties, life-cycle data | Dropped |

Two values are not in the file and are reported as defaults: the coordinates, set to the weather station of the climate zone, and the starting state, with the thermal mass at 19 °C and indoor humidity at 6 g/kg. Pass `site` and `initial` to supply them. Coordinates only matter for a teaching climate, which computes its own sun.

## Automatic shutters

Annexe III §5.9 closes an automatically managed shutter from a matrix of closure ratios (Figure 44). The cell depends on occupancy, season, day or night, and on two comparisons: the illuminance on the bay against `Eclim_auto`, and the operative temperature of the previous hour against a high and a low limit. Tableau 33 gives these three settings no conventional value. They describe the installed controller.

The engine input has optional fields for them (`Eclim_Auto`, `Temp_Op_Limh_Auto`, `Temp_Op_Limb_Auto`, and `Vvent_Lim_Auto` for the wind limit of an exterior roller blind). The importer reads them, with the clock type (`Type_Horl`, and `M_Horl_Jour` for a clock with set hours) and the presence detector of the manual override (`Detec_Pres`). The 15 real houses examined below leave the settings out. The method then cannot be followed from the file alone, and the importer does not guess:

- Without settings, an automatic shutter is carried as a manual motorised one and reported under `AUTOMATIC_PROTECTION`. The Bbio is then an upper estimate.
- Pass the settings of the installed controller to compute it as automatic. They are reported under `AUTOMATIC_SETTINGS_SUPPLIED` and listed in the declaration's assumptions.

```js
const { declaration, report } = importRsee(xml, { building: house.position,
  automaticProtection: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 } })
```

Settings written in the file take precedence over supplied ones. A closure matrix written in the file (`M_Rprot1_Auto`) is not read: Figure 44 is used and the bay is reported under `AUTOMATIC_MATRIX`. An exterior roller blind also needs `vventlimAutoMs`. A shutter has no wind rule (§5.9.3.4.1.1).

Between its two temperature limits a controller keeps the column of the limit the temperature last crossed (§5.9.3.2.8, Figure 31). The calculation carries that branch from hour to hour, also when occupancy, season or daylight change the row of the matrix. A year which starts between the two limits and needs the branch before the temperature has left the band stops with an error, since the method gives no starting branch.

## In the Atelier

At the method level, choose **JSON personnalisé · Custom JSON** in the house list, then pick the XML file under **Ouvrir une étude RE2020 · Open an RE2020 study**. The file is read in the browser and is not uploaded. The page lists the buildings, imports the chosen house and shows the report. Once the run ends it shows the file's Bbio and needs next to the computed ones.

The Atelier's built-in weather is not the conventional year the tool used. The two columns can only be compared after loading the Th-BC file of the climate zone. The house view shows losses by element but no drawing, since the file holds no geometry. Lessons, levers and experiments that reshape a compact house do not apply to an imported one.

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
| | B | +5 to +9 % | −1 to +5 % | 0.6 to 1.1 | 2.3 to 3.3 |
| Automatic, settings supplied | A | −0.8 to −0.3 % | −2 % | 0.3 | 0.7 |
| | B | −5.1 to −1.3 % | −7 to −2 % | 0.6 to 1.1 | 1.0 to 1.3 |
| Same, clock type replaced by 0 | A | +2.5 to +3.1 % | +2 to +3 % | 0.3 | 0.6 to 0.7 |
| | B | −0.5 to +1.0 %, one +3.7 % | −1 to +1 %, one +4 % | 0.6 to 1.1 | 0.9 to 1.3 |

The supplied settings were 20 000 lux, 26 °C and 25 °C. They come from neither the method nor the files and are not a default of this library. They were found by a search, described below, and are given here so that the figures can be reproduced:

```sh
node benchmarks/rsee.js --automatic=20000,26,25 path/to/weather path/to/study.xml
node benchmarks/rsee.js --automatic=20000,26,25 --clock=0 path/to/weather path/to/study.xml
```

What these runs establish:

- **The cooling surplus of the default import is the manual approximation.** Without any shutter these houses need 4.0 to 6.5 kWh/m² of cooling, as manual shutters 1.8 to 3.3, as automatic ones 0.6 to 1.3, against 0.3 to 1.1 in the files. Automatic management closes an empty house by day in summer (75 or 100 %, Figure 44), which a manual shutter does not.
- **The remaining cooling surplus, 0.1 to 0.4 kWh/m², is not specific to shutters.** It has the size of the spring surplus measured on the engine cases above.
- **The settings can be recognised from a result the Bbio does not use.** Each file prints the number of occupied daylight hours with at least 300 lux of daylight indoors (Annexe III §7.1.3.5, Eq. 786). This library reproduces that count exactly on all 88 engine cases without shutters. On the 15 houses it is 7 to 58 hours off with manual shutters, 120 to 226 without shutters, and 0 to 22 with automatic ones at 20 000 lux and 26 °C. At 15 000 or 25 000 lux, or with the high limit at 25 or 27 °C, the mean gap is two to five times larger. A low limit of 24 or 25 °C gives the same count. Within that neighbourhood the computed Bbio moves by about 0.5 point at most.
- **The night closure is unexplained.** Figure 44 closes an automatic shutter fully on winter nights, and both files declare a twilight clock, which tells day from night. Computed that way, heating is 2 to 7 % below the files of dossier B, and its worst month is 0.34 to 0.42 kWh/m² off for nine of the ten houses. With no day and night distinction (clock type 0) the worst month of those nine houses is 0.05 to 0.12 kWh/m² off, as it is with no shutters at all. The results of dossier B thus show no sign of the night closure. Dossier A does not confirm this: its annual heating lies halfway between the two readings, and its months fit the twilight clock slightly better (worst month 0.11 to 0.14 kWh/m² off, against 0.12 to 0.17). Whether the exporting tool, the engine edition or this reading of the clock type is the cause has not been established. The importer keeps the clock type the file declares.

Lighting needs are equal in all variants. The loss coefficients rebuilt from the imported walls and bridges equal those printed in dossier A to two decimals, so the envelope is carried exactly.

Read the default Bbio of a house whose automatic shutters have no settings in the file as an upper estimate, some 5 to 13 % above the official figure.
