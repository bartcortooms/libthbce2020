# Seven experiments with the same house

Start with `exampleHouse('electric')` and change one input. Each call returns a fresh, editable JSON document. The dimensions, thermal properties, site, controls, product ratings and starting conditions are invented for teaching. They carry no product certification, sizing recommendation or evidence of regulatory compliance.

## What does a better wall change?

The house measures 10 m by 8 m internally. One 2.5 m storey gives 90 m² of gross façade. The four window areas add up to 13 m², leaving 77 m² of opaque wall. Its heat transfer coefficient is 77 × 0.23 = **17.71 W/K**. At a fixed indoor–outdoor difference of 20 K, reducing the assembled wall U-value to 0.15 W/(m²·K) saves 77 × 0.08 × 20 = **123.2 W** through the wall.

Run both variants with the same climate. Compare the annual Bbio values, which also include the effects of cooling and lighting. The fixed-temperature calculation gives a useful scale for the change in heating demand. Annual totals depend on the hourly temperatures, gains, controls and heat stored in the building.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const original = exampleHouse('electric')
const insulated = exampleHouse('electric')
insulated.envelope.wall.uValue = 0.15
insulated.envelope.wall.source = 'Classroom experiment with extra wall insulation'

const climate = teachingClimate(siteOf(original))
for (const house of [original, insulated]) {
  const report = await simulate(compile(house, climate))
  if (report.bbio?.status === 'computed') {
    console.log(house.envelope.wall.uValue, report.bbio.value)
  } else {
    console.log(report.bbio)
  }
}
```

Save a variant with `JSON.stringify(insulated, null, 2)`. Keep its climate source separately. The [weather guide](climate.md) explains how to replace the two synthetic years with your own inputs. Prepare a new climate if you change the site.

## Choosing equipment

`exampleSystems` lists the accepted names. Each row keeps the same envelope and site. All use fixed single-flow extraction except `double-flow`. All use a separate electric cylinder except the two heat pump examples. Only `air-air` includes mechanical cooling.

| Name | Installation | Useful comparison |
| --- | --- | --- |
| `electric` | 5 kW wall panels and a 2.2 kW immersion heater | Baseline for changes to the shell or heating schedule |
| `electric-pv` | Electric baseline plus a grid-connected 3.2 kWp array | Compare the reduction in imports with total production. Surplus exported power receives no Cep credit. |
| `double-flow` | Electric baseline with balanced ventilation and heat recovery | Compare heat saved against the extra fan electricity and summer comfort without bypass. |
| `air-air` | One non-ducted reversible split, 4 kW heating and 3 kW cooling, with a separate heat pump water heater | Separate the effect of active cooling using the experiment below. |
| `air-water` | One 5 kW heat pump feeding radiators and an indirect cylinder | Compare with `gas` for the same radiator design. The hot water generator and heating controls also change. |
| `gas` | 10 kW condensing boiler for heating only | Compare fuel use, circulator electricity and the separate water heater. |
| `pellet` | 5 kW pellet stove, 1.6 kW of panels in bedrooms and WC, 600 W bathroom panel | Inspect the mix of wood and electricity with the same electric hot water as the baseline. |

Other factories return houses you can edit and pass to the same `compile` call. For a radiator comparison, [`exampleVariableFlow()`](variable-flow.md) changes the hydraulic controls of `air-water` and keeps the same heat pump. Try [one air unit with electric heaters](#an-air-unit-with-electric-heaters) with `exampleAirUnit()`, the [manually fired stove](logs.md) with `exampleLogs()`, and [instantaneous gas hot water](gas-water.md) with `exampleGasWater()` or `exampleCombi()`. [`exampleSolarWater()`](solar-water.md) puts a solar water heater in the electric house, and [`exampleExtractWater()`](extract-water.md) a heat pump water heater on the extracted air. [`exampleExtractHeatPump()`](extract-heat-pump.md) takes the heat for the radiators and the water from that air. [`exampleGroundSource()`](ground-heat-pump.md) takes the heat from the ground, and [`exampleGroundCooling()`](ground-heat-pump.md#cool-the-floor-with-the-ground) also cools its floor with it. For a water-heated floor, try [`exampleFloorCooling()`](floor-cooling.md), [`exampleFloorCet()`](floor-cet.md) or [`exampleFloorPv()`](floor-pv.md). All are separate factories, so their installation fields remain specific to the selected equipment.

### An air unit with electric heaters

One air-to-air heat pump stands in the living room, and electric heaters stand in the bedrooms and the bathroom. `exampleAirUnit()` declares the areas and the products:

```js
import { exampleAirUnit } from 'libthbce2020'

const { rooms, electricHeaters } = exampleAirUnit().installation
rooms.floors // [{ level: 'GROUND', partAM2: 35, partBM2: 35, bathroomsM2: 6, outOfReachM2: 0 }]
rooms.partANeedAtBaseW // 1300, the heat need of part A at the exterior base temperature
Object.keys(electricHeaters) // ['partB', 'bathrooms']
```

| Rooms | What heats them |
| --- | --- |
| `partAM2`: the room of the unit, with what is open to it up to the first door | The unit alone |
| `partBM2`: the other rooms within its reach | The unit for 40, 45 or 55 %, by climate zone. The `partB` heaters give the rest |
| `bathroomsM2` | The `bathrooms` heaters alone |
| `outOfReachM2`: rooms beyond 100 m² of parts A and B, below the unit, or more than one storey above it | The `outOfReach` heaters alone |

A house of two storeys has one entry for `GROUND` and one for `UPPER`, and `unitLevel` says where the unit stands. The areas add up to the useful area of the house. Each part with rooms needs its heater.

The library calculates the power of the unit at the exterior base temperature. If that is less than 1.3 times `partANeedAtBaseW`, the unit counts for part A only, and the heaters of part B give all of its heat. The 4.5 kW unit of the example gives 2.0 kW at −6.5 °C.

These are the results on the teaching climate, with the same envelope and the same heat pump water heater:

| Heating | Electricity for heating, kWh a year | Cep |
| --- | ---: | ---: |
| 5 kW of electric panels alone | 3,509 | 157.9 |
| The air unit in the living room, panels elsewhere | 2,472 | 126.6 |
| The same air unit for every room | 1,839 | 107.4 |

`report.finalEnergy.detail.annual` keeps the electricity of the unit (`airToAirHeatPump`) apart from that of each heater (`electricHeaters`). A row of `hours.energy` has them as `airUnit` and `electricHeaters`. The [choices AMB-110 to AMB-115](interpretations/air-to-air.md) say how the text was read.

When every main room has its own indoor unit and only the bathrooms have electric heaters, declare the units instead of the parts. The machine may then cool too, with `heatPump.cooling`:

```js
installation.rooms = { floors: [{ level: 'GROUND', unitsM2: [35, 20, 15], bathroomsM2: 6 }], source: 'plan' }
installation.electricHeaters = { bathrooms }
```

Each unit heats its own area alone, at most 100 m², so the shares are those of the areas. The units provide all the cooling of the house. Several units, or a unit that cools, are refused when a room has a unit and a heater ([AMB-114](interpretations/air-to-air.md)).

### A split with a certificate

The split of `exampleHouse('air-air')` has the default COP and EER of the method. A product with a certificate counts in full (Annexe III §§8.23.3.3.2 and 8.23.3.5.2, Eq. 1238). Give the value and the power that the machine takes, at 7 °C outdoors and 20 °C indoors for heating and at 35 °C and 27 °C for cooling:

```js
const { heating, cooling } = house.installation.heatPump
heating.performance = {
  kind: 'MEASURED_CELLS',
  outdoorAirTemperaturesC: [7],
  indoorAirTemperaturesC: [20],
  cop: [[4.5]],
  absorbedPowerW: [[890]],
  performanceStatus: [['CERTIFIED']],
  nominalHeatingPowerAt7W: 4000
}
cooling.performance = {
  kind: 'MEASURED_CELLS',
  outdoorAirTemperaturesC: [35],
  indoorAirTemperaturesC: [27],
  eer: [[3.4]],
  absorbedPowerW: [[880]],
  performanceStatus: [['CERTIFIED']]
}
```

- `JUSTIFIED` is for the test of an accredited laboratory without a certificate. It counts for 0.9.
- `DECLARED_COP` and `DECLARED_EER` are for the word of the maker. They count for 0.8, and for 3.5 and 2.7 at most.
- More temperatures may follow in the order of tableaux 153 and 198, for example `outdoorAirTemperaturesC: [-7, 7]`. Rows are indoor air and columns outdoor air. The rest of the table follows from the pivot.
- Each mode has its own proof. A seasonal figure such as the SCOP is none of these.

### Isolate cooling

Remove the split's cooling service from both the technical declaration and the equipment inventory. Leave heating, water heating and ventilation unchanged.

```js
const reversible = exampleHouse('air-air')
const heatingOnly = exampleHouse('air-air')
delete heatingOnly.installation.heatPump.cooling
heatingOnly.installation.heatPump.source = 'Classroom split with 4 kW heating only'
heatingOnly.installation.source = 'Heating-only split with separate heat pump water heater'
if (heatingOnly.scenario.kind === 'REFERENCE_EQUIPMENT') {
  heatingOnly.scenario.actualEquipment.cooling = 'NONE'
}

for (const house of [reversible, heatingOnly]) {
  const report = await simulate(compile(house, climate))
  console.log(report.bbio, report.dh, report.finalEnergy)
}
```

Th-D assesses discomfort with cooling disabled. Expect the same DH and Bbio in this pair. Look for actual cooling electricity under final energy in Th-C. A comparison of Cep must also consider the conventional cooling allowance for the uncooled case.

### Two more controlled experiments

- On a new `electric` house, set `installation.heatingProgramming.kind` to `'FIXED_CLOCK'`. Compare the annual energy for a fixed clock with the baseline clock and room control. This changes how the system anticipates occupancy. The conventional setpoints are still part of the method.
- On a new `electric-pv` house, change `photovoltaic.azimuthDeg` from 0° south to 90° west. Keep the 20° tilt and 8 modules. Update the source for the new orientation. Consider when the electricity will be used as well as how much is produced.

## Reading the input

The [source declarations](../src/houses.ts) give each choice and its attribution. A `SOURCE_DEFAULT` selection asks the method for a particular conventional value. A field such as the PV installation's `ACTUAL_DECLARATION` means the equipment is assumed present in this fictional case. Replace the numbers, statuses and attribution together for a real project.

| Subject | Assumptions in the examples |
| --- | --- |
| Site and limits | H2b, department 18, altitude 120 m, average wind exposure, BR1 and mean pressure height below 15 m. The 10 September 2026 permit date, ordinary new house scope, category 1 and uniform ceiling height are explicit assumptions for calculating maxima. |
| Floor and envelope | The 80 m² interior rectangle includes 4 m² occupied by partitions. SHAB is 76 m². An insulated slab on soil has no embedded heating. The light flat roof has U = 0.16 W/(m²·K). Perimeter and corner bridges add 11.6 W/K. Air permeability at 4 Pa is 0.5 m³/(h·m²). |
| Windows | Sliding units with U = 1.35 W/(m²·K), 40% maximum opening, no shutters or external masks. South has 6 m², east and west 2.5 m² each, north 2 m². The same window type supplies both seasonal solar factors and light transmission. |
| Ventilation | Four main rooms, one bathroom and one separate WC. Fixed extraction of 90 m³/h, fan powers of 18 W and 42 W, 14 hours per week at peak power. The balanced variant adds 90 m³/h supply, a second fan and an exchanger with 75% declared efficiency. Its idealized ducts have no exposed surface. Bbio uses conventional hygiene flows based on the room inventory. |
| Domestic hot water | Every cylinder holds 200 L in the heated volume. The `maximumTemperature` field uses **kelvin**. The assumed maximum of 363.15 K is 90 °C. The separate `distributionTemperature` field uses **°C** and is set to 53. The secondary pipe is 6 m long with 12 mm internal diameter. The taps use the economic mixing category. |
| Initial conditions | Bbio starts with 18 °C mass temperature and 0.006 kg of water per kg of dry air. Th-C starts with 19 °C in the air, 18 °C in the mass and the same humidity ([AMB-034](interpretations/heat-balance.md#initial-conditions-and-seasonal-controls)). Windows start closed. Th-D gets separate numerical starting guesses at 15 °C and 25 °C. The double-flow variant also declares previous supply densities. The six selectors after year end allow heating control to look ahead. |

### A house over a crawl space

A house stands on a slab (`envelope.slab`) or over a crawl space that outside air ventilates through openings, a « vide sanitaire » (`envelope.crawlSpace`). It declares exactly one of them. All example houses have a slab.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
delete house.envelope.slab
house.geometry.floorAboveGroundM = 0.6
house.envelope.crawlSpace = {
  floor: { uValue: 0.17, intermediateLinearBridges: [], intermediatePointBridges: [] },
  wallThickness: 0.35, soilConductivity: 2, groundInsulationResistance: 0,
  aboveGroundHeight: 0.6, aboveGroundWallUValue: 2.5, depth: 0.2,
  ventilationOpeningArea: 0.08, wind: { kind: 'CONVENTIONAL_NO_MEASUREMENT' }, windProtection: 'AVERAGE',
  source: 'Floor and vents of the plan'
}
const { bbio, dh, cep, cepNr } = await simulate(compile(house, teachingClimate(siteOf(house))))
```

| Field | What to declare |
| --- | --- |
| `floor.uValue` | U of the floor alone in W/(m²·K), with the interior surface resistance on both faces: 0.17 + 0.17 m²·K/W, or 0.10 + 0.10 with heating pipes in the floor ([AMB-297](interpretations/walls.md)) |
| `floor.intermediateLinearBridges`, `floor.intermediatePointBridges` | Beams and inner walls below the floor (`coefficient` in W/(m·K), `length` in m), and posts in W/K. Empty lists if there are none |
| `aboveGroundHeight`, `aboveGroundWallUValue` | Mean height of the top of the floor above the ground outside, and the U of the walls of the crawl space over that height. The height is also `geometry.floorAboveGroundM` |
| `depth`, `buriedWall` | Mean depth of the ground of the crawl space below the ground outside. From more than 0.5 m, also its walls in the ground |
| `groundInsulationResistance` | Insulation on the ground of the crawl space, 0 without any |
| `ventilationOpeningArea`, `windProtection` | Total area of the openings in m², and the place: `SHELTERED` in a town centre, `AVERAGE` in a suburb, `EXPOSED` in the country (Table 64) |
| `wind` | A measured mean speed at 10 m, or `CONVENTIONAL_NO_MEASUREMENT` for the 4 m/s of the text |
| `soilConductivity` | In W/(m·K). As for a slab, a permit from May 2026 may state that nothing is known of the soil, and then the text gives 2 |

Only the wind and an unknown soil have a value in the text. Everything else has to be declared, and nothing is filled in. The area and the perimeter come from the geometry, so the crawl space lies under the whole ground floor ([AMB-296](interpretations/walls.md)).

The floor then counts as one surface to outdoors with b = 1 and an equivalent U that holds the crawl space and the ground (Annexe IV §§1.4.3 and 4.3.1.2.3.2). It gets neither sun nor sky. Some things stay with the caller: the edge of the floor is a line of `envelope.bridges`, and `inertia` has to be that of a house with this floor. The airtightness does not change, because Annexe III does not count the ground floor in the area of the envelope that leaks. On the example houses with a floor of U = 0.17 W/(m²·K), Bbio is 0.9 point higher than on a slab with the same insulation. Cep rises by 1.4 with electric heaters and 0.7 with a heat pump, and DH falls by 3 °C·h.

A crawl space with mechanical ventilation, a cellar and a crawl space under a part of the house are not described. Much insulation on the ground of the crawl space is refused, because the text has no formula for it ([AMB-295](interpretations/walls.md)).

### Equipment assumptions worth checking

- The heat pumps use conventional performance tables with explicit electrical input powers at the reference conditions. Both use on/off compressors, no temperature cutouts and no backup. The separate water heater uses the generic condenser correction. The shared machine uses an assumed 1.6 kW/K charging coil.
- Both radiator systems use a 37.5 °C return and a 5 K design drop, giving a 40 °C design mean. A 24 W circulator serves 32 m of pipe in the heated space and 2 m in an unheated casing. The pump follows the network temperature. The boiler uses a constant water temperature. Boiler efficiencies, standby losses and auxiliaries use the model's conventional branches. Check the [boiler implementation](../src/method/core/generation/natural-gas-condensing-boiler.ts) for its interpretation of the ambiguous standby loss equation.
- The pellet house assigns 35 m² to an open living room with kitchen and circulation. Three 11 m² bedrooms, a 2 m² WC and a 6 m² bathroom open onto this space. The stove's assumed 84% efficiency and 32 W process auxiliary are fictional test inputs. The room inventory determines the heat shares. Keep its useful areas and the electric emitter lists consistent when editing.
- The array assumes eight modules rated at a guaranteed 400 W each with free air behind the modules. The model uses conventional temperature parameters and no inverter efficiency data. The open horizon and mounting angle belong to the array.

For `gas` and `pellet`, the house identifier also appears inside the heating equipment and its initial states. Keep these identifiers aligned. Store your own variant name outside the house if you only need a comparison label.
