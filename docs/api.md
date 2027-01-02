# From a declaration to an annual study

The ES module entry point is `libthbce2020`. It accepts data, has no filesystem or network dependency, and can run inside a web worker. The [command-line front end](../bin/study.js) and [browser worker](../examples/studio-worker.ts) use the same public functions.

## A first calculation

This runs as an ES module. [Versions and releases](releases.md) says how to install the package. In a checkout, run `npm run build` first.

```js
import { compile, exampleHouse, siteOf, teachingClimate, simulate, explain } from 'libthbce2020'

const house = exampleHouse('electric')
const climate = teachingClimate(siteOf(house))
const model = compile(house, climate)
const report = await simulate(model, { hours: [0, 7, 4320], ledger: true })

if (report.bbio?.status === 'computed') {
  console.log(report.bbio.value, report.bbio.unit)
  console.log(explain(report, 'bbio').substitution)
  console.log(report.months[0].bbio.heatingKWh)
  console.log(report.hours.bbio[1].groups[0].flows)
} else {
  console.log(report.bbio)
}
```

The example has 76 m² of reference floor area. With the synthetic climate it produces approximately 109.66 Bbio points and 5,744 kWh/year of final energy imports. These figures are useful for checking the example. They are unsuited to estimating an actual household bill.

| Report key | What it measures | Unit |
| --- | --- | --- |
| `bbio` | Th-B heating, cooling and lighting needs with conventional equipment | points |
| `dh` | Th-D summer discomfort during eligible occupied hours | °C·h |
| `office` | Only for offices with declared equipment: their [final energy, Cep and Cep,nr](parts.md#energy-and-cep), in place of the next three | |
| `finalEnergy` | Physical Th-C regulated imports across electricity, natural gas and wood after local production allocation | kWh/year |
| `cep` | Primary energy with the applicable regulatory adjustments | kWhep/m²/year |
| `cepNr` | Non-renewable primary energy | kWhep/m²/year |

Compile a house once and choose the indicators and hours for each run. Input documents are editable plain data. A result can be computed, unsupported with named input paths, or an execution error. An omitted measure was not requested. Ceiling values are available separately when their inputs are established. A report gives the `version` of the library that made it.

## Choose a starting point

| Input | Prepare | Use |
| --- | --- | --- |
| `Shell` or `ShellDrawing` | `compile(shell, climate)` | [Compact or drawn Th-B study](shell.md) without a list of installed products |
| `House` | `compile(house, climate)` | A compact geometry, materials and one installed system |
| `Drawing` | `compile(drawing, climate)` | Physical levels, polygons, bays, adjacencies, junctions and products |
| `ShapedHouse` | `compileShape(house, climate)` | [A house described by its outline, levels, roof, neighbours and windows](any-shape.md), with the equipment of a compact house |
| `StudyDeclaration` | `compileDeclaration(data, climate)` | Full inventories with actual component owners, service bindings and separate starts |
| `BioclimaticDeclaration` | `compileBioclimatic(data, climate)` | Th-B alone, independent of installed equipment and filing date. Offices can declare `officeEquipment` for their [DH](parts.md#summer-comfort) and their [Cep](parts.md#energy-and-cep) too, and so can teaching |
| RSEE study file (XML) | `importRsee(xml)`, then `compileBioclimatic` | [The envelope of one house](rsee.md) from a study exported by an RE2020 tool |
| `BbioPartsDeclaration` | `simulateBbioParts(data, climate)` | [Independent parts of homes, offices, teaching, restaurants, shops, libraries, crèches, changing rooms, hotels, care homes, health establishments, airports, industry, school canteens and sports halls](parts.md) with one zone inventory and separate reference areas |
| RSEE study file with several uses in one building, such as a school with a canteen | `importRseeUses(xml)`, then `simulateBbioParts` and `simulateUses` | [The Bbio and the Cep of the building, and the DH of each use](rsee/import.md#several-uses-in-one-building) |
| The studies of each use of a building | `simulateUses([{ id: 'school', zones: [{ groups: [first] }] }, { id: 'canteen', zones: [{ groups: [second] }] }])` | [The DH of each use, and the Cep of the building](parts.md#dh-and-cep-of-several-uses), when each use has its own plants and ventilation |
| RSEE study file with homes and offices in one building | `importRseeParts(xml)`, then `simulateBbioParts` | [The Bbio of the building and the DH of each part](rsee/import.md#homes-and-offices-in-one-building) |
| Two studies of flats, one for each zone | `simulateZones([first, second])` | [One building in two zones](rsee/import.md#two-zones-of-flats), from `importRseeZones(xml)` or your own declarations |
| Several buildings of flats on one plant, or homes on one electric generation | `simulateBuildings([[first], [second]])` | [The Cep of each building](collective.md#for-several-buildings), from `importRseeBuildings(xml)` or your own declarations |
| A study for each thermal group of one zone | `simulateGroups([first, second])` | [The DH and Cep of homes that differ](collective.md#groups-that-share-their-air) and share the air of their zone, from `importRseeGroups(xml)` or your own declarations. Offices and higher education in several groups have [their DH and Cep](parts.md#offices-in-several-groups) in the same way, from `importRseeOfficeGroups(xml)` |
| A study for each thermal group, in two zones | `simulateZonesOfGroups([{ groups: [first] }, { groups: [second, third] }])` | [One building of flats](collective.md#for-several-groups-in-two-zones) of which one or both zones have several groups, from `importRseeGroups(xml)` or your own declarations |
| `Envelope` | `compileEnvelope(envelope)` | A separate conductance experiment |
| `AirWaterHeatingProduct` | `prepareAirWaterHeating(product)` | [Inspect a heat pump or replay the heating share of an hour](air-water-hour.md#try-one-operating-point) |
| `Network` | `prepare(network)` | Step one group or inspect an hour without an annual run |

A [teaching house](houses.md) or [drawing](drawing.md) supplies an explicit starting point for editing. All dimensions are in metres, areas in m², U-values in W/(m²·K), linear thermal bridge coefficients in W/(m·K), temperatures in °C and moisture ratios in kg/kg unless a field documents another unit. `climateZoneFor('18')` returns the zone in the metropolitan department table. Coordinates, altitude, time zone and material properties still belong to the author.

```js
import {
  exampleHouse, siteOf, teachingClimate, compile, declaration, compileDeclaration,
  bioclimaticDeclaration, compileBioclimatic, simulate, explainBalance
} from 'libthbce2020'

const input = exampleHouse('electric')
const climate = teachingClimate(siteOf(input))
const model = compile(input, climate)
console.log(model.id, model.derived, model.preflight)

const saved = JSON.stringify(declaration(model))
const copy = compileDeclaration(JSON.parse(saved), climate)
const shell = compileBioclimatic(bioclimaticDeclaration(copy), climate)
const result = await simulate(shell, { hours: [12], ledger: true })
if (result.bbio?.status === 'computed') {
  console.log(explainBalance(result.hours.bbio[0].groups[0]))
  console.table(result.hours.ledger)
}
```

The study captures the declaration. Later edits to `input`, a returned report or an exported declaration do not change the prepared study. Save the original house with its construction assumptions for design changes. Save an expanded declaration for direct inspection of the bound components and per-mode thermal starts. Recompile exported JSON with the same weather preparation. The compiled study itself carries a private runtime plan and cannot be cloned into a worker.

Change geometry, equipment or climate in the **input** and recompile. For example, an indirect storage tank outside the heated volume can use the first weather hour for its start. Reusing an expanded declaration under a different weather year can retain a start or a derived coefficient from the previous study.

Use `closestToOfficialResults(model)` for Bbio, DH and Cep with [the rules that official results seem to follow](official-results.md). Use `withComfortProfile(model, 'hypotheses:opaque-sun')` to prepare a separate [Th-D comparison](comfort-comparison.md) under our own hypotheses, which are not in the published method. Pass `'published'` to restore the usual method. Use `comfortProfileOf(report)` to read what was used, including for a Cep-only run. `studyDesigns` accepts a single `comfortProfile` for all installed designs. A bioclimatic model has no summer installation. `withBbioProfile(model, 'hypotheses:windows-all-year')` does [the same for Bbio](comfort-comparison.md#the-same-for-bbio), and `bbioProfileOf(report)` reads it. `withEnergyProfile` and `energyProfileOf` do [the same for Cep](comfort-comparison.md#the-same-for-cep).

## Calculate the inputs of your own building

An application that writes a `BioclimaticDeclaration` or `StudyDeclaration` itself can take these values from the method. Every function accepts and returns plain data, needs no weather, and refuses bad input with a `HouseInputError` whose paths start with the name in the last column.

| Function | Result | Reference | Path |
| --- | --- | --- | --- |
| `hygieneFlows(rooms)` | `base`, `peak` and `weighted` airflow of a dwelling in m³/h. Declare `weighted` as the `hygieneFlow` of a Bbio ventilation system | Arrêté du 24 mars 1982, articles 3–4, FAQ RE2020-006 | `rooms` |
| `slabOnGround(slab)` | Equivalent `uValue` of a slab and the soil under it, and `unroundedUValue` | Annexe IV §4.3.1.2.2.2.1, formulas 242–251 | `slab` |
| `crawlSpaceFloor(floor)` | Equivalent `uValue` of a floor, the ventilated crawl space below it and the ground, `unroundedUValue`, and its parts `floorUValue`, `groundUValue` and `exteriorUValue` | Annexe IV §4.3.1.2.3.2, formulas 253–257 | `crawlSpace` |
| `buriedWall(wall)` | A complete entry of `building.envelope.walls`, with its equivalent U and no sun | Annexe IV §4.3.1.2.2.2.4, formulas 32–33 | `buriedWall` |
| `dryAirDensity(temperatureC)` | Density in kg/m³, for the `previousSupplyDensityKgPerM3` start of a double flow | Annexe III §6.3 | `temperatureC` |
| `houseCeilings(facts)` | Bbio, Cep, Cep,nr and Ic énergie maxima of a single house | [Permit dates and limits](editions.md#ceilings-without-a-simulation) | `ceilings` |
| `flatCeilings(facts)` | The same maxima of a building of flats | [Ceilings of flats](editions.md#ceilings-of-flats) | `ceilings` |
| `higherEducationBbioCeiling(facts)` | The Bbio maximum of a building for higher education, also in `bbioCeilingOf` | [AMB-474](interpretations/teaching.md) | `ceilings` |
| `schoolBbioCeiling(facts)` | The Bbio maximum of a primary or secondary school, also in `bbioCeilingOf` | [AMB-479](interpretations/teaching.md) | `ceilings` |
| `bbioCeilingOf(facts)` | The Bbio maximum of offices, a school, a building for higher education, a library, a hotel, a crèche, a restaurant, a shop, changing rooms, a care home, a health establishment, an airport, industry, a sports hall or a school canteen, by `usage`. Offices, higher education, a library, a hotel, a crèche and a shop also give `category`, and offices, a school, a shop, a health establishment by day and industry `referenceArea`. What only the Cep needs may be there too: the `category` of a school and the `referenceArea` of a hotel of 3 to 5 stars at night | [AMB-678](interpretations/offices.md), [AMB-474 and AMB-479](interpretations/teaching.md), [AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674](interpretations/other-uses.md) | `ceilings` |
| `cepCeilingsOf(facts)` | The Cep and Cep,nr maxima of the same uses. A school also needs `category`, 1 or 2. Industry by day also gives `heatNetwork`, for a permit before 2028, and a hotel of 3 to 5 stars at night needs `referenceArea` | [AMB-678](interpretations/offices.md), [AMB-474 and AMB-479](interpretations/teaching.md), [AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674](interpretations/other-uses.md) | `ceilings` |
| `schoolCanteenBbioCeiling(facts)` | The Bbio maximum of a school canteen | [AMB-484](interpretations/teaching.md) | `ceilings` |
| `schoolCanteenCepCeilings(facts)` | The Cep and Cep,nr maxima of a school canteen | [AMB-646](interpretations/teaching.md) | `ceilings` |
| `sportsHallBbioCeiling(facts)` | The Bbio maximum of a municipal or school sports hall | [AMB-503](interpretations/sports-halls.md) | `ceilings` |
| `sportsHallCepCeilings(facts)` | The Cep and Cep,nr maxima of a sports hall | [AMB-643](interpretations/sports-halls.md) | `ceilings` |

`departmentClimateZones` is the table behind `climateZoneFor`: the zone of each of the 96 metropolitan departments, by code.

```js
import { buriedWall, hygieneFlows, slabOnGround } from 'libthbce2020'

const floor = {
  wallThickness: 0.35, effectiveFloorResistance: 3,
  surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }
}
const slab = slabOnGround({ ...floor, area: 100, perimeter: 40, soilConductivity: 2, insulation: { kind: 'CONTINUOUS' } })
const wall = buriedWall({
  id: 'garden', name: 'Wall against the garden', groupId: 'living', area: 10, orientation: 'N',
  soilConductivity: 2, depth: 1, floor,
  wall: { layerResistance: 3, surfaceConditions: { kind: 'CONVENTIONAL' } }
})
const { weighted } = hygieneFlows({
  numberOfMainRooms: 4, numberOfBathroomsWithWc: 0, numberOfBathroomsWithoutWc: 1, numberOfOtherWetRooms: 0, numberOfSeparateWcs: 1
})
console.log(slab.uValue, wall.uValue, weighted) // 0.22 0.27 111.25
```

- **Resistances exclude surface films.** `effectiveFloorResistance` includes the effect of the intermediate floor junctions, so do not declare those again as thermal bridges. `wallThickness` is that of the wall standing on the slab, not of the slab.
- **Rounding.** Annexe IV §4.3.1.2 expresses the final U with two significant figures. `uValue` is that value, which the compact houses also use. `unroundedUValue` serves to compare variants.
- **Slab.** The formulas are for a floor on the ground, not a basement floor. Use the whole floor, before any division into groups.
- **Crawl space.** `floor.uValue` has the interior surface resistance on both faces, 0.17 + 0.17 m²·K/W for a floor without heating (Table 62). Beams and posts below the floor go in its two lists and not among the thermal bridges. The result is a loss to outdoors with b = 1. In `building.envelope.floors` it has `type: 'UNHEATED_SPACE'` and `bFactor: 1`. A `House` takes the same values in [`envelope.crawlSpace`](houses.md#a-house-over-a-crawl-space).
- **Buried wall.** It must lie entirely against earth. Declare the exposed part of the same facade as a separate wall. `depth` runs from the outside ground down to the underside of the floor.
- **Airflow.** The order covers one to seven main rooms. One main room with a bathroom and a separate WC is refused, since the two may share an outlet.

## Request a calculation

`simulate(model, options)` returns a promise. Each run has its own temperatures, histories, service stocks and diagnostics. Annual calculation is CPU work. Use a worker to keep a browser UI responsive. For the Bbio of many variants, the experimental entry `libthbce2020/fast` is [50 to 100 times faster](fast.md) and refuses what it cannot calculate.

| Option | Effect |
| --- | --- |
| `indicators` | A nonempty unique array of `bbio`, `dh`, `finalEnergy`, `cep`, `cepNr`. The usual house run requests all five. A bioclimatic study requests only Bbio by default. |
| `hours` | Array of unique UTC indices from 0 through 8759 or `'all'`. Selected rows are returned chronologically. Omit for a small annual and monthly result. |
| `ledger` | When true, select explicit hours too. Requires `bbio` or `dh`. Returns signed, source-cited heat flows of each that is requested. All hours can produce hundreds of thousands of lines. |
| `heatBudget` | Accumulate a [monthly and annual Th-B budget](budget.md) by source, including element-level attributions where available. No recorded hours required. |
| `heatBudgetDays` | With `heatBudget`, the day (0 to 364) of each of the 8,760 UTC hours. Each line of the budget then has `dailyKWh`, 365 sums. The months and the year stay the same to the last bit. |
| `onProgress` | Synchronous callback with `{ mode, completed, total }` at the end of each UTC month. Mode is `bbio`, `dh` or `thc`. |
| `progressEvery` | `'month'`, the default, or `'day'`: `onProgress` is then called at the end of each UTC day. |
| `onIndicator` | Synchronous callback for a house. It gets `{ bbio, limits }`, then `{ dh, limits }`, each as soon as its year is complete. The value, unit and ceilings are those of the final report, whose `detail` is not there yet. `distancesToMaxima` takes it. Cep needs the last year and comes with the report. |

Selecting one hour controls **recording**. The simulation still runs the complete year including seasonal histories and startup. Index 0 is the first weather interval, index 8759 the last. Legal time drives schedules and can differ from UTC. Each interval lasts one hour. The same number of watts integrated over an interval gives watt-hours.

Cep and Cep,nr reuse the same Th-D and Th-C calculations. Requesting only Cep leaves the other annual keys absent. With hours requested, completed dependencies can still supply `hours.comfort` and `hours.energy`. No thermal year runs twice to obtain both primary measures.

## Follow one result

- A computed measure has `value`, `unit`, `detail`, `assumptionsUsed` and, for an installation, its service signature. `explain(report, 'cep')` returns the equation, displayed operands, notes and sources. It returns `undefined` for an unavailable result.
- `months` has 12 entries. Th-B loads are absolute kWh. DH is °C·h. Th-C totals are kWh before and after the hourly allocation of local generation. When DH is reported, `month.comfort` includes the [monthly counts, peak excess and longest overheating spell](comfort.md#find-a-spell-of-overheating) even without recorded hours. A missing measure has no monthly values.
- `hours.bbio` contains per-group powers, balances, controls and temperatures. Use [`replayBbio(group)`](replay.md) for all recorded groups, including isolated mass and signed exterior conductances. A replay verifies just the thermal step.
- Each group's `bays` gives the [window-level observations](bays.md) for that hour, including transmitted solar power, inward re-emission, movable shading and opening where applicable.
- `hours.comfort` exposes the [comfort threshold and operative temperatures](comfort.md) used for DH. Use [`bays`](bays.md#follow-the-same-window-in-th-d) on each selected hour to inspect solar gains, shutter closure and opening limits together. `explainComfort(row)` shows the contribution.
- `hours.comfortLedger` is present when `ledger` is true and `dh` is requested. It holds the [heat account of the Th-D hours](comfort.md#see-where-the-heat-of-an-hour-comes-from), and each line has `calculation: 'dh'`. `hours.ledger` holds the Th-B lines only.
- `hours.energy` exposes [equipment operation](energy.md). The optional [`storage`](storage.md) record describes four cylinder temperatures and the hourly heat balance. The `airWater` record gives the [radiator or floor circuit and the heat pump](air-water-hour.md) where applicable. `groundSource` gives the [ground and its pump](ground-heat-pump.md#follow-one-hour) of a ground-source heat pump, and `extractedAirSource` the [air](extract-heat-pump.md#what-happens-in-an-hour) of a heat pump on extracted air, in the API and in JSON. The first two records have columns in `--format hourly` CSV exports. Inapplicable cells are empty. The [heating need](heating-need.md) in `heatingNeed` separates room, floor loss and emitter demand in Wh at every time scale. The annual and monthly ledgers in `finalEnergy.detail.annual` and `finalEnergy.detail.monthly` keep Wh, indexed by carrier and use.
- `finalEnergy.detail.monthly[i].solarWaterHeater`, and the same in `annual`, has the [account of a solar water heater](solar-water.md#where-the-heat-goes): sun, element, pump, losses and the heat above the highest temperature of the tank.
- `hours.office` has the energy year of [offices](parts.md#energy-and-cep), whose `hours.energy` stays empty. Each hour has the electricity by use before solar panels cover a part (`uses`, `coveredShare`), the heat and the cold asked for and given, the hot water, the heat from a network and what the panels make, in Wh.
- `hours.energy[i].gasWaterHeater` and `hours.comfort[i].gasWaterHeater` expose the [fuel split and delayed heat](gas-water.md#follow-one-draw-into-the-room) for a dedicated gas water heater in the two years. Read these fields in the API or JSON report.
- `cep.detail.physicalFinal` and `cep.detail.regulatoryFinal` are normalized kWh/m²/year. Compare them to identify a flat-rate cooling addition. The carrier factors live in `detail.byCarrier`.
- `extractions` gives the flow, the duct area, the power and the yearly electricity of [each extraction system](ventilation.md#two-or-more-extraction-systems). It comes with DH or Cep, for a house with extract ventilation.
- `lifts.liftsWh` is the electricity of the lifts for one flat, [when the building has one](collective.md#summer-comfort-and-energy-of-equal-flats). It is the whole of `occupantMobility`.
- `commonParts.lightingWh` is the light of halls and stairs, [only in flats](collective.md#summer-comfort-and-energy-of-equal-flats). It is also in `lighting`.
- `supply` gives the same for [a fan that only blows air in](ventilation.md#air-that-is-only-blown-in). Such a house has no `extractions`.
- `climate` names the supplied years or the synthetic generator. `assumptions` includes the caller's source declarations and assumptions. `assumptionWarnings` identifies stale input paths, and an opening height that contradicts the windows of a shape or a drawing (AMB-238). [Diagnostics](runtime.md) are bounded observations of the computation.

## Compare two designs

```js
import { exampleHouse, teachingClimate, siteOf, compile, simulate, compare, distancesToMaxima } from 'libthbce2020'

const base = exampleHouse('electric')
const betterWall = structuredClone(base)
betterWall.id = 'wall-015'
betterWall.envelope.wall.uValue = 0.15
betterWall.envelope.wall.source = 'Insulation sensitivity study'

const climate = teachingClimate(siteOf(base))
const before = await simulate(compile(base, climate))
const after = await simulate(compile(betterWall, climate))
const change = compare(before, after)
console.table(change.changes)
console.log(change.months[0].bbio?.heatingKWh, change.notes)
console.log(distancesToMaxima(after))
```

A delta is the variant minus the reference. A zero reference yields a null percentage. Only measures computed on both sides have deltas. Of offices and other uses without beds, `finalEnergy`, `cep` and `cepNr` are those of `report.office`. A report of their Cep does not say its edition, so the notes do not either. The notes flag differences in declared weather provenance, site, area, calculation method or edition. Identical source IDs alone cannot prove two local CSV files are identical.

`distancesToMaxima` returns a signed `headroom` and an `above` flag. Bbio and DH compare the shortest decimal of the observation to the exact fraction for the ceiling. Cep and Cep,nr use raw numeric subtraction. Use `above` for the decision, since a rounded display can hide an excess. No global rating is inferred. Read the [edition guide](editions.md) before interpreting thresholds. [Study a shortlist](choices.md) with `studyDesigns` and use `checkLimits` to distinguish a complete comparison from missing values.

## Handle bad or incomplete inputs

A field that the declaration does not have is refused, with its path. This finds a misspelled optional field, which would otherwise change nothing without a word, and equipment that belongs to another installation. The names come from the TypeScript types. `compileDeclaration` does not check this yet.

Use `tryCompile(input, climate)` for a form. Its result has either `status: 'compiled'` and `model`, or `status: 'invalid'` and an array of issues with code, path and message. `compile` throws `HouseInputError` on these input issues. Unexpected programming errors propagate. Plain-data inputs exclude accessors, cycles, sparse arrays, explicit undefined values and non-finite numbers.

`model.preflight` checks the building, installation placement and weather availability. A ready mode can still fail when an engine resolves more specific input conditions. An unsupported installation can leave Th-B available. Use a bioclimatic declaration to study a building for which equipment has yet to be selected.

An indicator with `status: 'unsupported'` gives `reasons` and input paths. `execution_error` reports a calculation failure with name and message. Neither has a numeric value. The command line returns 2 if a requested result was unavailable and 1 if it could not prepare or run the request.
