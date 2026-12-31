# Which flat needs the most heat?

Three 60 m² flats share a single residential zone. They have the same east-facing glazing, exterior wall area, inertia class and conventional ventilation. The ground-floor flat owns the slab. The top flat owns the roof. Compare them with the middle flat.

```js
import { compileBioclimatic, exampleCollective, simulate, siteOf, teachingClimate } from 'libthbce2020'

const flats = exampleCollective()
const weather = teachingClimate(siteOf(flats))
const model = compileBioclimatic(flats, weather)
const result = await simulate(model, { hours: [0, 1], ledger: true })
if (result.bbio.status !== 'computed') throw new Error(JSON.stringify(result.bbio))

const { sharedZoneBbio, needsOutputs } = result.bbio.detail
console.table(sharedZoneBbio.annualByGroup)
console.table(needsOutputs.groups.map(group => ({
  flat: group.groupId,
  points: group.annual.totalBbio,
  januaryHeatingKWh: group.monthly[0].energyWh.heating / 1000
})))
console.table(result.hours.bbio[0].groups.map(group => ({
  flat: group.groupId,
  transmissionW: group.flows.transmissionLossW,
  ventilationW: group.flows.ventilationLossW,
  heatingW: group.heatingW
})))
```

The [synthetic year](climate.md) gives about 111.5 Bbio points for the whole block. Try reducing `flats.building.envelope.roofs[0].uValue` from 0.16 to 0.12 W/(m²·K), then compile and run again. Compare the changes in each flat. Use `groupId` to match observations because airflow can change the calculation order.

## Check the inputs by hand

- The standard collective occupancy convention assigns 90% of 180 m² to dwelling activity. That gives 54 m² per dwelling in the occupancy calculation (Annexe III, Eqs. 33–34). The declared habitable reference area stays 60 m² per group and 180 m² overall.
- Each three-room flat has a kitchen, one bathroom and a separate WC. The base flow is 45 + 30 + 15 = 90 m³/h. Kitchen boost raises it to 150 m³/h. Weighting 154 hours at base and 14 at peak gives 95 m³/h per flat. Check `result.bbio.detail.indicativeAirflow.groups` for the resulting supply and extraction rates (arrêté du 24 mars 1982, arts. 3–4 and FAQ RE2020-006).
- For [Bbio](bbio.md), sum energy in Wh across the three flats. Multiply heating and cooling by 2 and lighting by 5. Divide the weighted sum by 180,000 for the building score.

## Where the engineering assumptions enter

The example uses a fictitious Hall to mix air between the flats. It has no reference area or humidity history of its own. Each hour uses the current donor temperatures and preceding donor humidity ratios (AMB-078). The zone has one indoor pressure, at its floor, so the altitude of the site drives no air between the flats (AMB-170). The initial ratios of 4, 6 and 8 g/kg are explicit classroom assumptions (AMB-039). Inspect `sharedZoneBbio.finalHumidity` for the three end-of-year values in kg/kg.

The [editable declaration](../src/collective.ts) uses fixed glazing, no separate exterior air inlets and ideal junctions with no thermal bridges. It illustrates the Th-B balance. The geometry, products and starting states are invented. The result carries no official reference or compliance claim.

## Summer comfort and energy of equal flats

The example above has three zones of air and gives Bbio only. DH and Cep are possible for flats that are declared as **one zone and one group**, with the same equipment in each. Declare the building whole and the installation as that of one flat:

- `building.zones[0]` has `usage: 2` and the `dwellingInfo` with the number of flats. The group says whether air can cross the flats (`surventilationTraversant`), because Tableau 43 leaves that to the study.
- Each ventilation part has the usage `COLLECTIVE_HOUSING`, and each hot-water outlet the usage `2`.
- `installedUses.commonAreaLighting` is `HALLS_AND_STAIRS`. A house has `NONE`.

The library then calculates the mean flat ([AMB-180](interpretations/flats.md)). DH, Cep and every value per m² are those of the building. The energies in Wh are those of one flat, and `report.flats` says how many there are.

A flat is not a small house. These rules of the text differ:

| Subject | House | Flat |
| --- | --- | --- |
| Occupants and appliances (Eqs. 32–36) | The whole living area | 90 % of it. The rest is circulation |
| Hot water ([AMB-181](interpretations/flats.md)) | Adults by the formula for houses, 7 hours a day | Adults by the formula for flats, 8 hours a day |
| Light of halls and stairs ([AMB-182](interpretations/flats.md)) | None | About 1.15 kWh/m² a year |
| Pressure in the extraction ducts | 80 Pa | 160 Pa, so more air leaks |
| Windows and shutters that an occupant can reach (Figure 34) | 50 % | 70 %. Flats are aired better in summer |
| Air that crosses the home (Tableau 43) | Always | As declared |

With all of them set aside, a flat and a house of the same size give the same heating and, but for the heat of the water tank, the same DH. A [test](../tests/flats.test.js) checks this.

A building with lifts has `installedUses.occupantMobility: 'LIFTS'` and describes them in `installedUses.lifts`. Without a lift it is `NONE`. A lift goes in the Cep of the flats that it serves (§10.1, [AMB-202 and AMB-203](interpretations/flats.md)):

```js
installedUses.occupantMobility = 'LIFTS'
installedUses.lifts = {
  // The number of flats and their mean area are those of the dwellingInfo of the zone.
  zones: [{ id: zone.id, numberOfDwellings: 12, averageDwellingArea: 54 }],
  lifts: [{ id: 'lift', kind: 'GEARLESS', zones: [zone.id], loadKg: 630, speedMPerS: 1, travelM: 11.2, floors: 4, balance: 'DEFAULT', standby: 'DEFAULT' }]
}
```

The electricity has two parts. In motion it follows the trips, and so the number of people. Standing still a lift with the default standby takes about 250 W day and night, which is over 2,000 kWh a year. In a small building that is most of it. A lift shared with other zones of flats needs them in `zones` too. The report gives the part of one flat in `annual.lifts.liftsWh`, and the hours in `lifts.liftsWh`. Escalators, lifts in a house and lifts between two levels only are not calculated.

## Groups that share their air

Homes that differ in mass, sun or ventilation belong in several thermal groups. The groups of one zone share its air: what one draws in less than it extracts comes from the others. Give one study for each group, with the group as the only one of the zone, its own homes and the equipment of its mean home. `simulateGroups` runs their years together ([AMB-230](interpretations/zones.md)):

```js
import { compileDeclaration, exampleGroups, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'

const studies = exampleGroups(), weather = teachingClimate(siteOf(studies[0]))
const { groups } = await simulateGroups(studies.map(study => compileDeclaration(study, weather)), { hours: [5000] })
for (const { dh, hours } of groups) {
  if (dh.status !== 'computed') throw new Error(JSON.stringify(dh))
  console.log(Math.round(dh.value), hours.comfort[0].otherGroups)
}
```

The example has two attached houses. The first extracts 180 m³/h and the second, which is lighter and has more sun, 60. Alone they have 1685 and 3156 °C·h. Together the first takes in warm air of the second and has 1758. The second draws more air from outside and has 3039.

- **Cep is that of the zone.** Ask for it, because only DH is calculated without `indicators` ([AMB-233](interpretations/zones.md)):

  ```js
  const { cep } = await simulateGroups(studies.map(study => compileDeclaration(study, weather)), { indicators: ['dh', 'cep'] })
  ```

  In the example it is 216.8 kWh/m². Each group has its own part in its report: 207.5 and 226.0. Alone they would have 260.4 and 174.6. Together the first heats less air from outside, because it takes in air of the second, and the second heats more.
- What the groups can have together for their consumption: electric heaters, lifts, car parks, and one [boiler](#one-boiler-for-the-building) or [heat pump](#one-heat-pump-for-the-building) for all flats. Describe it in the same words in each study, with the flats of all groups as `homes`. Pipes and a loop for all of them say the same number. Another common plant and solar panels are refused for Cep.
- **A study of a group is not a building of its own.** Take the Bbio from a study of the whole envelope with all its groups.
- What the zone has once must be the same in each study: its id, height, permeability, setpoints, exposure to wind and permit date.
- `hall: { groupId }` names a group that is itself the hall. `houses: [1, 3]` says how many houses each study stands for, when it is a mean house. Flats give their number in their own study.
- Each group has its own DH and ceiling. There is no DH of the zone. The ceilings of Bbio and Cep are those of the building, so a group does not show them. [`flatCeilings`](editions.md#ceilings-of-flats) gives them.
- Sunlit spaces are not calculated here. Two zones do not exchange air: calculate the groups of one zone at a time.

## One boiler for the building

The boiler of the installation is that of one flat, unless it says otherwise. Give `homes`, and it is one machine for all of them. Declare the boiler, the pipes between it and the flats, and the loop for hot water as they stand in the building. The circuit in `hydraulic` stays that of one flat.

```js
const { installation, hotWater } = boiler // NATURAL_GAS_CONDENSING_COMBI_BOILER
installation.homes = 20
installation.generator.nominalPower = 80000
installation.generator.location = 'UNHEATED' // a boiler room outside the heated volume
installation.unheatedBufferFactor = 0.8

installation.hydraulic.intergroup = {
  kind: 'SHARED_PIPES', homes: 20,
  // Supply and return together, in metres: in the heated volume, and in the cellar.
  heatedLengthM: 150, heatedLinearUWattsPerMK: 0.2,
  unheatedLengthM: 40, unheatedLinearUWattsPerMK: 0.2,
  bufferThermalCoefficient: 0.8,
  pumpControl: 'CONSTANT_SPEED', pumpPowerW: 120
}
hotWater.declaration.primaryNetwork = {
  kind: 'LOOP', homes: 20, heatedLength: 120, outsideLength: 10,
  linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.8, pumpPowerW: 50
}
```

With water of 40 °C these heating pipes lose 0.2 × 150 × (40 − 20) = 600 W in the heated volume while all circuits run. That is 30 W for each flat, and the rooms get 60 % of it back. The pipes in the cellar warm nothing. Each hour and each period has `sharedHeatingPipes`, for one flat:

| Field | Meaning |
| --- | --- |
| `insideLossWh`, `outsideLossWh` | The heat that the pipes lose in the heated volume and outside it. The boiler gives both on top of the need of the flat. |
| `pumpWh` | The electricity of their pump, already in `distributionAuxiliary`. |

The loop reports itself in [`hotWaterLoop`](storage.md). [AMB-218](interpretations/shared-boilers.md) names the equations, and one doubt about how long the pipes stay warm. A boiler for more than one building is not calculated yet.

Two equal boilers have `count: 2` in `installation.generator`, with the powers of one of them. A boiler that does not condense has `kind: 'NATURAL_GAS_BOILER'` and `technology: 'NON_CONDENSING'` ([AMB-222](interpretations/shared-boilers.md)).

### With a tank for hot water

The boiler can warm a tank, and the flats draw from it. Leave out `ecsOperatingWaterC` and `ecsOperatingWaterSource`, because the exchanger in the tank now decides how warm the boiler works.

```js
delete installation.ecsOperatingWaterC
delete installation.ecsOperatingWaterSource
installation.tank = {
  tankId: 'tank',
  count: 2, // two equal tanks of 750 litres
  volume: 750,
  maximumTemperature: 363.15, // kelvin
  standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3, // W/K, each
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT' } }
}
```

In `scenario.equipment` and `actualEquipment` the hot water is then `GAS_BOILER_STORAGE`, and the heating of a boiler that does not condense is `GAS_BOILER`. The hours have the tank in [`storage`](storage.md), for one flat. It stands beside the boiler. In the heated volume its losses warm the flats in summer too. [AMB-221](interpretations/shared-boilers.md) gives the equations.

### For two zones

A building with flats that air crosses in winter and flats that it does not is [two zones](rsee/import.md#two-zones-of-flats), with a study for each. One boiler can serve both. Describe it in the same words in both studies, with the same `generationId`, and give the flats of both zones as `homes`. Do the same for pipes that both zones share. Pipes for one zone have its own number of flats.

```js
const report = await simulateZones([first, second])
```

A study of one zone alone then has no DH or Cep, because it does not say what the other zone asks of the boiler. [AMB-220](interpretations/shared-boilers.md) says how the zones share it.

A glazed hall or another sunlit unheated space can touch both zones too, or several groups of one zone. Each study then has the whole space in `solarizedBuffers`, with all groups in `linkedGroupIds` and only its own surfaces in `interfaceIds`. [AMB-371](interpretations/walls.md) says how they share its temperature.

Each zone changes the heat that the other needs, so their years run side by side, and in every hour each knows what the other asks.

### For several groups in two zones

When a zone has several groups, give the studies of each zone as [groups that share their air](#groups-that-share-their-air). `simulateZonesOfGroups` runs all of them side by side. A plant can serve every group of the building or every group of one zone, and `homes` counts the flats that it serves.

```js
const { zones, cep } = await simulateZonesOfGroups([{ groups: [first] }, { groups: [second, third] }], { indicators: ['dh', 'cep'] })
```

`zones` has for each zone what `simulateGroups` gives, with the DH of each group. `cep` is that of the building ([AMB-430](interpretations/zones.md)).

### For several buildings

One boiler can also serve several buildings. Give each building its own `id` and a study for each of its zones, one or two. Describe the boiler in the same words everywhere, with the same `generationId`, and give the flats of all buildings as `homes`. The number of flats behind pipes or a loop says whom they serve: all buildings, one building or one zone. The boiler stands outside the heated volume.

```js
const report = await simulateBuildings([[first], [north, south]])
report.buildings.map(building => building.cep.value)
```

Each building has its own Cep. In every hour each pays for the part of the heat that it asks for. The same holds for a [heat network](#on-a-heat-network) and for [one heat pump](#one-heat-pump-for-the-building). [AMB-256](interpretations/shared-boilers.md) gives the equations.

Houses or blocks of flats can also stand on one generation of electric heaters. Give these the same `generationId`, and `PERMANENT` as the connection in `seasonalNetworkConnections`. All are then heated for as long as one of them is in its season, and share nothing else ([AMB-621](interpretations/shared-boilers.md)).

### On wood boilers

Boilers that burn logs, pellets or wood chips can take the place of the gas boilers. The component is a `WOOD_BOILER`. It has the fields of the boiler component, and only its generator differs:

```js
component.kind = 'WOOD_BOILER'
const { generatorId, generationId, groupId } = component.installation.generator
component.installation.generator = {
  kind: 'WOOD_BOILER', service: 'HEATING_AND_ECS',
  fuel: 'PELLETS', loading: 'AUTOMATIC_FAN', // Both only decide the defaults
  count: 2, nominalPower: 40000, intermediatePower: 12000, // W, of one boiler
  nominalEfficiency: { status: 'CERTIFIED', valuePercentPCS: 86, source: '...' }, // On the higher heating value
  intermediateEfficiency: { status: 'CERTIFIED', valuePercentPCS: 87, source: '...' },
  standbyLoss: { status: 'MEASURED', value: 250, source: '...' }, // W, at rest with water 30 K above the air
  standbyAuxiliary: { status: 'SOURCE_DEFAULT', source: '...' },
  intermediateAuxiliary: { status: 'SOURCE_DEFAULT', source: '...' },
  nominalAuxiliary: { status: 'SOURCE_DEFAULT', source: '...' },
  wallLossCategory: 2, productId: 'boiler', location: 'UNHEATED',
  generatorId, generationId, groupId, source: '...', basis: 'REFERENCE_EQUIPMENT'
}
```

The boilers keep their water at 70 °C or more. Give the measured loss at rest where you can: the default of the text is large, and what it means is in doubt. With the default, the assumptions of the report say that the published Cep is probably far too high. The calculation [closest to official results](official-results.md) takes a smaller default.

In `scenario.equipment` and `actualEquipment` the heating is `WOOD_BOILER`, and the hot water `WOOD_BOILER_STORAGE` with a tank or `INSTANTANEOUS_WOOD_BOILER` without one. A kWh of wood counts as 1 in Cep and as 0 in Cep,nr. The hours have it in `woodWh`, and the year in `sharedWood`. [AMB-280](interpretations/shared-boilers.md) gives the equations.

### On a heat network

A building on a district heating network has a substation in the place of the boiler. The component is a `HEAT_NETWORK_SUBSTATION`. It has the fields of the boiler component, and only its generator differs:

```js
component.kind = 'HEAT_NETWORK_SUBSTATION'
const { generatorId, generationId, groupId } = component.installation.generator
component.installation.generator = {
  kind: 'HEAT_NETWORK_SUBSTATION', service: 'HEATING_AND_ECS',
  network: 'LOW_TEMPERATURE_WATER', // or HIGH_TEMPERATURE_WATER, LOW_PRESSURE_STEAM, HIGH_PRESSURE_STEAM
  insulationClass: 3, // on the side of the building
  count: 1, nominalPower: 80000, // W, of one substation
  renewableShare: 0.6, // of the heat of this network: it is published for each network
  location: 'UNHEATED', generatorId, generationId, groupId,
  source: 'plan', basis: 'ACTUAL_DECLARATION'
}
```

When another substation heats the hot water, add it to the generator. The fields above then describe the one for the rooms:

```js
component.installation.generator.hotWaterSubstation = {
  network: 'LOW_TEMPERATURE_WATER', insulationClass: 3, count: 1, nominalPower: 60000
}
```

Both stand in the same place, each has its own losses, and hot water takes no time from the rooms ([AMB-497](interpretations/shared-boilers.md#heat-networks)).

In `scenario.equipment` and `actualEquipment` the heating is `HEAT_NETWORK`, and the hot water `HEAT_NETWORK_STORAGE` with a tank or `INSTANTANEOUS_HEAT_NETWORK` without one.

A kWh from the network counts as 1 in Cep. In Cep,nr it counts as 1 − `renewableShare`, here 0.4. The hours have it in `networkHeatWh`, and the year in `networkHeat`, both with the losses of the substation. [AMB-251](interpretations/shared-boilers.md) gives the equations, and a doubt about the size of these losses.

## One heat pump for the building

A `SHARED_AIR_WATER_HEAT_PUMP` is that of one flat, unless `system.homes` says otherwise. Then the machines, their tanks and the electric backups are those of the building. The emitter and the circuit in `hydraulic` stay those of one flat.

```js
const { system, hydraulic, start } = heatPump // SHARED_AIR_WATER_HEAT_PUMP
system.homes = 20
system.heatPump.heating.identicalMachines = 2 // the powers are those of one machine
system.tanks = 3 // equal tanks. `system.storage` describes one of them
system.storage.volume = 1000
system.secondary.primaryNetwork = { kind: 'LOOP', homes: 20 /* as for the boiler */ }
hydraulic.intergroup = { kind: 'SHARED_PIPES', homes: 20 /* as for the boiler */ }
delete start.thc.connected.storage // the method gives the start of the tanks
```

The pipes and the loop have the same fields as [with a boiler](#one-boiler-for-the-building). In the hours, all energies are for one flat. The powers of the machine and the temperatures of the tank are those of the real machine and tank. [AMB-226](interpretations/shared-heat-pumps.md) names the equations and the limits: only machines on outdoor air that do not cool.

It can also serve [two zones](#for-two-zones), as a boiler does. Describe the heat pump, its tanks and its electric backup in the same words in both studies, with the flats of both zones as `system.homes`.

### A heat pump for the rooms alone

A `HEATING_ONLY_AIR_WATER_HEAT_PUMP` can heat the rooms of a whole building too, beside the water heaters of the homes. Its `installation.homes` is the number of homes, `generator.identicalMachines` that of the machines, and `hydraulic.intergroup` describes the pipes between them, as above. The emitter and the rest of `hydraulic` stay those of one flat. It can serve two zones in the same way. [AMB-348](interpretations/shared-heat-pumps.md) names the equations, and a doubt about the speed of the shared pump.

Electric towel rails in some rooms go in `installation.electricEmitter`, for a house too, with their part of the floor area and a generator of their own ([AMB-349](interpretations/emitters.md)).

The same machine can also cool the floors, in a house too. It is then a `REVERSIBLE_AIR_WATER_HEAT_PUMP`, with the cold side in `installation.cooling`: `machine`, `emitter`, `programming`, the `circuit` of one home and perhaps `commonPipes`. In two zones the machine and the common pipes are described in the same words ([AMB-351](interpretations/shared-heat-pumps.md)).

### Several measured points

Tests of a machine often give hot water at more than one temperature. The `ecs` part of a heat pump takes such points, also for one house:

```js
system.heatPump.ecs.performance = {
  kind: 'MEASURED_CELLS',
  airTemperaturesC: [2, 7], // columns, outdoor air
  downstreamWaterTemperaturesC: [35, 45], // rows, water
  cop: [[3, 4], [2.5, 3]],
  absorbedPowerW: [[1000, 1100], [1200, 1300]],
  performanceStatus: [['CERTIFIED', 'CERTIFIED'], ['CERTIFIED', 'JUSTIFIED']]
}
```

The method sets which temperatures come next (Annexe III, Tableau 177, p. 782): water at 45, 35, 25, 55, 15, 65 and 5 °C, and air at 7, 2, 20, −7 and 35 °C. Both lists are written from cold to warm. The other points follow from the measured ones (Eqs. 1256 and 1257, p. 783). These numbers are invented.

### With a gas boiler behind it

A gas boiler can give what the heat pump cannot, for the tank and for the rooms. The tank names it as its second heater, and `system.boilerBackup` describes it. This works for a house too.

```js
const { generationId, groupId } = system.heatPump
system.boilerBackup = {
  heatingPriority: { heatPump: 1, backup: 2 }, // the heat pump first
  // The fields of the boiler of a NATURAL_GAS_CONDENSING_COMBI_BOILER. `count` equal boilers have the powers of one.
  generator: { ...boiler, generatorId: 'boiler', generationId, groupId, count: 1, location: 'HEATED_VOLUME' }
}
Object.assign(system.storage, {
  kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP', productionType: 1,
  backup: {
    kind: 'TANK_BACKUP_BY_BOILER', generatorId: 'boiler', zone: 3, sensorZone: 4,
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0.2 },
    programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' },
    heatedFraction: { status: 'SOURCE_DEFAULT_HALF' }, source: 'plan', basis: 'ACTUAL_DECLARATION'
  }
})
```

Zone 1 is the bottom of the tank and zone 4 its top. This boiler warms the upper half. The hours have its gas in `gasWh`, and its heat for the tank in `storage.backupChargeWh`. The periods have `boilerBackup`, with its heat, losses and electricity, and `boilerBackupGas`. All are for one flat. [AMB-227](interpretations/shared-heat-pumps.md) names the equations, the doubts with their size, and what is refused.

The boiler can also have a tank of its own behind that of the heat pump. Hot water then leaves the second tank, and water from the first takes its place:

```js
Object.assign(system.storage, {
  kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK', productionType: 2,
  backup: {
    kind: 'SECOND_TANK_WITH_BOILER', generatorId: 'boiler', zone: 1, sensorZone: 4,
    volume: 1000, maximumTemperature: 363.15, // litres, K
    standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3, // W/K
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0.2 },
    programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, source: 'plan', basis: 'ACTUAL_DECLARATION'
  }
})
```

The hours have its water in `storage.secondTankTemperaturesC`. [AMB-282](interpretations/shared-heat-pumps.md) gives the equations.

## Solar panels

Panels on the roof serve the whole building. Describe them as they are, and give the number of flats as `homes`:

```js
study.installation.components.push({
  id: 'panels', kind: 'BUILDING_PHOTOVOLTAIC',
  installation: { ...panels, homes: 12 } // the fields of the whole roof, for 12 flats
})
study.installation.services.LOCAL_PRODUCTION = 'panels'
```

In each hour the electricity goes to all uses in the building, and what is left goes to the grid. Cep only counts what is still bought. The amounts in the report are those of one flat. For two zones, describe the same panels in both studies, with the flats of both as `homes`. [AMB-224](interpretations/solar-panels.md) gives the equations, and [the house with panels](floor-pv.md) follows an hour.
