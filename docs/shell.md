# Study an envelope before choosing equipment

A `Shell` describes a rectangular dwelling for Th-B. A `ShellDrawing` uses the same site, operating facts and initial conditions with a [dimensioned plan](drawing.md). Either form runs the heating, cooling and lighting calculation over the full 8,760-hour year. You can compare insulation, windows or solar protection without supplying a boiler, tank, heat pump or fan product.

## Try changing just one coefficient

```js
import { exampleShell, compile, simulate, siteOf, teachingClimate, compare,
  authorBioclimatic } from 'libthbce2020'

const shell = exampleShell()
const weather = teachingClimate(siteOf(shell))
const baseline = compile(shell, weather)
shell.envelope.wall.uValue = 0.15
const insulated = compile(shell, weather)
const a = await simulate(baseline, { heatBudget: true, hours: [0, 7] })
const b = await simulate(insulated)
const change = compare(a, b)
console.log(change.changes.bbio)
console.log(change.months[0].bbio)
console.log(authorBioclimatic(shell).building.envelope.floors[0])
```

With this invented climate, the 76 m² house starts at 109.66 points. Moving from 0.23 to 0.15 W/(m²·K) reduces Bbio by about 8.16 points. The compiled baseline keeps its original wall. The two reports describe conventional needs. To estimate regulated electricity or fuel imports, move to a [house with installed equipment](houses.md).

## What the smaller document still needs

- Supply the site including its department, climate zone, altitude, coordinates and time zone. `teachingClimate` is a synthetic experiment. To use your own weather supply a [Th-BC year](climate.md), with `bbioOnly: true` if it omits cold-water temperature.
- Give interior dimensions, an independent habitable area and the actual number of main rooms. The room count for the wet-room calculation comes from these declarations. A drawing takes its area and room declarations from `regulatorySurface`.
- Declare the mean pressure-height band from Annexe III Tableau 23. The interior height cannot establish this band. Also give wind exposure, leakage, noise and the opening span.
- Choose daily inertia. On two levels declare `levelBasis: 'WORST_LEVEL'` and supply the inertia for that level. Declare the cooling status of the zone in `isCooled`. This remains metadata for the conventional calculation.
- Supply wall, roof, bridge and window properties. For a drawing, use the actual faces and construction catalogues. The heated gable and an unheated attic have different [heat-loss boundaries](pitched.md).
- Give slab materials, including numerical soil conductivity, resistance excluding surface films and the full wall thickness. State `envelope.slab.physicalElection` with its source. The ordinary `ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB` uses downward surface films. `INTEGRATED_HEATING_CONTINUOUS_SLAB` uses upward films for heating integrated in the slab (Th-Bat §4.3.1.1.3.1, Table 62 and note). A floor circuit changes the construction even before choosing a generator.
- Over a ventilated crawl space, give `envelope.crawlSpace` in place of the slab, with a numerical soil conductivity. It has the [fields of an equipped house](houses.md#a-house-over-a-crawl-space) and needs no `physicalElection`. A drawing takes a slab only.
- Provide the initial mass temperature in °C, the humidity ratio in kg/kg and their source in `bbioInitial`. The air starts at its conventional setpoint. Provide every wet-room count including zeros, and their source in `wetRooms`.

### A hand calculation for the airflow

The example has four main rooms, one bathroom without a WC and one separate WC. Under Articles 3 and 4 of the 24 March 1982 ventilation order, reduced kitchen flow is 45 m³/h, the bathroom contributes 30 and the single WC contributes 30. Their sum of 105 exceeds the 90 m³/h dwelling minimum. In boost mode the kitchen reaches 120 m³/h and the dwelling reaches 180 m³/h.

FAQ RE2020-006 uses 14 hours of boost per week. The conventional mean is therefore (154 × 105 + 14 × 180) / 168 = **111.25 m³/h**. Add one other wet room to raise this to 126.25 m³/h. Inspect the result in `building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow`. A one-main-room dwelling with a bathroom and separate WC has an unresolved shared-outlet choice. Use an expanded declaration with independent evidence for that flow.

## Add a Bbio ceiling

Leave `bbioFiling` absent for the undated calculation. To ask for a maximum, declare the applicable filing and the explicitly established building facts. Using the teaching shell and weather from above, try this.

```js
import { distancesToMaxima } from 'libthbce2020'

shell.bbioFiling = {
  permitDepositDate: '2026-07-01',
  applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
  finishedAtticFloorAreaBelow1p8: 0,
  noiseBasis: 'CHAPTER_V_ESTABLISHED',
  ceilingHeight: {
    basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT',
    meters: 2.5,
    source: 'Teaching dwelling, uniform 2.5 m throughout the 76 m²'
  }
}
const dated = await simulate(compile(shell, weather))
console.log(distancesToMaxima(dated).bbio)
console.log(dated.limits.bbio.value.coefficients)
```

The measured SHAB, actual dwelling count, altitude, climate and BR belong to this building. A second surface or climate on the filing is refused. Under R.172-4, Chapters I.X–XI, II.I and III.I.1, the 76 m² house in H2b below 400 m gains 49 − 0.49 × 76 = 11.76 points from the mean surface. With zero attic term and 2.5 m uniform height, the ceiling is **63 + 11.76 = 74.76**. Filing in 2024 would change that surface term to 49 − 0.5 × 76 and the ceiling to 74 points. The calculated needs stay fixed.

- The Bbio-only surface tables cover filings from 1 January 2022. The [full energy study](editions.md) has its own date coverage. Include a sourced uniform or SREF-weighted habitable mean height from July 2026 and omit it for earlier dates. The ground-to-ridge height cannot substitute for the habitable mean.
- A single house requires the finished attic floor area below 1.8 m. A compact house without a heated gable must supply zero. A collective building omits this field.
- Establish `noiseBasis` for the building's uniform BR exposure where noise affects the ceiling. This applies in H2d and H3 for single dwellings and also H1c and H2c for collective housing.
- The expanded `BioclimaticDeclaration` also accepts `bbioFiling`. The [three-flat example](collective.md) has 180 m² SHAB, so the dwelling mean is 60 m². Its 2025 ceiling in H2b is 65 + (−6 + 0.1 × 60) + (19.5 − 0.015 × 180) = **81.8 points** (Chapter III.I.2). A [multi-use building](parts.md) declares the applicable rules separately by part.
- Use `distancesToMaxima(report).bbio.above` for a [comparison before display rounding](choices.md). A single Bbio ceiling does not establish a general compliance result.

## Use the same input in an application

`compile` and `tryCompile` accept both shell forms alongside equipped houses and drawings. `compileShell` restricts the TypeScript input to the two shell forms. `isShell` distinguishes those forms in a design editor. It only checks for the shell fields. Use `tryCompile` to validate.

`authorBioclimatic` expands a shell into plain component data without loading a weather file. Inspect its dimensions and sources or save it and pass it to `compileBioclimatic` later. After compilation use `bioclimaticDeclaration` to export the same data. The default simulation requests just Bbio. An explicitly requested installed-system measure reports missing installation data.

```sh
node bin/study.js --example shell --format input > shell.json
node bin/study.js --input shell.json --teaching --format expanded > components.json
node bin/study.js --input components.json --teaching --format monthly
node bin/study.js --input shell.json --teaching --hours 0,7 --heat-budget --format json > observations.json
```

Keep personal plans and local climate years in an ignored directory. The examples, [shortlist API](choices.md), and CLI process these locally.
