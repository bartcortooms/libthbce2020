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
| Automatically managed shutters | Approximated as manual motorised. The file holds no controller thresholds |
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

Fifteen houses of two dossiers were imported. The comparison is with the results printed in each file. All shutters of these houses are automatically managed and are imported as manual motorised ones.

| Dossier | Engine | Houses | Bbio in file | Computed | Bbio Δ | Heating Δ | Cooling in file | Computed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A (H2b) | 2022.E3 | 5 | 51.7 to 57.6 | 58.2 to 62.8 | +9 to +13 % | +5 to +8 % | 0.3 | 1.8 to 2.0 |
| B (H2b) | 2025.E1 | 10 | 59.0 to 68.0 | 63.0 to 72.0 | +5 to +9 % | ±1 %, one +5 % | 0.6 to 1.1 | 2.3 to 3.3 |

Lighting needs are equal. The loss coefficients rebuilt from the imported walls and bridges equal those printed in dossier A to two decimals, so the envelope is carried exactly. The Bbio surplus is mostly cooling: 1.5 to 2.2 kWh/m² more, counted twice in Bbio. Removing the shutters of one house more than doubles its cooling need, while removing or rotating its horizon masks changes Bbio by 0.4 points at most. The approximation of automatic shutters is therefore the likely cause: an automatic shutter closes on a sunny day when no one is home, and a manual one does not. For dossier A the older engine edition may add to the heating gap.

Until automatic shutter management can be imported, read the Bbio of a house with automatic shutters as an upper estimate, some 5 to 13 % above the official figure.
