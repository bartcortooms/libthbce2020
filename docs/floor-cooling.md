# A heated floor and a separate split cooler

The [synthetic example](../src/floor-cooling.ts) has two machines. An air/water heat pump heats the ground slab and charges a 200 L cylinder. A cooling-only air/air split serves the same 76 m² dwelling. Water circulates in the slab for **heating only**.

## What changes when you add air conditioning?

Run two copies on the same teaching climate. The second keeps the heated floor, hot water and ventilation but removes the split from both the installation and the inventory.

```js
import { compile, exampleFloorCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const cooled = exampleFloorCooling()
const passive = exampleFloorCooling()
delete passive.installation.cooling
if (passive.scenario.kind === 'REFERENCE_EQUIPMENT') {
  passive.scenario.actualEquipment.cooling = 'NONE'
}

const weather = teachingClimate(siteOf(cooled))
for (const house of [cooled, passive]) {
  const report = await simulate(compile(house, weather), { indicators: ['dh', 'finalEnergy', 'cep'] })
  if (report.dh?.status === 'computed' && report.finalEnergy?.status === 'computed' && report.cep?.status === 'computed') {
    console.log({
      splitInstalled: report.dh.detail.coolingContext.actual.isCooled,
      degreeHours: report.dh.value,
      coolingKWh: report.finalEnergy.detail.annual.electricity.consumed.cooling / 1000,
      coolingAllowanceKWhPerM2: report.cep.detail.coolingForfait.finalKwhPerM2,
      cep: report.cep.value
    })
  }
}
```

Expect the same **DH**. Th-D disables installed cooling to study summer discomfort. In Th-C the split draws electricity when called and may consume standby power. For **Cep**, the cooled dwelling uses that electricity and has no conventional cooling allowance. The uncooled dwelling may receive an allowance depending on its DH. A change in the annual heating or hot-water total can come from changed room temperatures, window operation or controls.

## Two calculations to check

The floor has a 35 °C design supply and a 5 K drop, so its design mean water temperature is 32.5 °C. Its assumed thermal resistance from the emitting plane towards the room is 0.25 m²·K/W. Multiply this by the compiled `model.derived.slabUe` to get its back-loss fraction. For an hour with 1,000 Wh of useful heating, the emitter requests `1000 / (1 - 0.25 * model.derived.slabUe)` Wh before pipe losses.

The split has a declared **3 kW nominal** rating. Its assumed electrical input is 1,200 W at the 35 °C outdoor / 27 °C indoor pivot. With the chosen conventional performance data, the pivot EER is 0.8 × 2.7 = 2.16. This gives **2,592 W** of full-load cooling at those temperatures. The hourly model uses the performance matrix and part-load calculation. The nominal rating is a separate generator allocation input.

## Heated floors on both storeys

On two storeys, say where the heated floors are. `storeyPlacement: 'GROUND_SLAB_ONLY'` means that the ground slab gives all the heat, and `otherFloors` lists the floors upstairs. `servedAreaRatio` is the part of the floor area that such a floor heats. The slab heats the rest.

```js
import { compile, exampleAttic, exampleFloorCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const { installation, initial, scenario } = exampleFloorCooling()
const house = { ...exampleAttic(), installation, initial, scenario }
delete house.envelope.slab.physicalElection // the slab now holds pipes
delete installation.cooling
scenario.actualEquipment.cooling = 'NONE'
installation.floorEmitter.otherFloors = [{ servedAreaRatio: 0.5, backLoss: { boundary: 'HEATED_ADJACENT' } }]

const report = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['cep'] })
console.log(report.cep.value) // 106.7
```

A floor between heated rooms loses nothing behind it, so the heat pump has less to give. How much this matters depends on the insulation under the slab:

| Ue of the slab | Lost behind the slab | Cep, slab alone | Cep, both storeys | |
| --- | --- | --- | --- | --- |
| 0.24 W/(m²·K) | 6 % | 108.1 | 106.7 | −1.3 % |
| 0.51 | 13 % | 121.3 | 117.7 | −3.0 % |
| 1.00, hardly insulated | 25 % | 152.1 | 141.6 | −6.9 % |

DH and Bbio do not change. With a heat pump on the ground the Cep falls by 0.8, 2.1 and 5.5 %.

One circuit feeds all floors, with one pump and water of one temperature. It may split towards a manifold on each storey: the flow of each branch is not asked, and the heat is shared by area ([AMB-630](interpretations/emitters.md)). A floor over a garage loses heat to it, and needs a [house with a shape](any-shape/rooms.md#heated-rooms-over-the-garage).

## A heated floor downstairs and radiators upstairs

Radiators need warmer water than a floor, so they have a circuit of their own. Declare the radiators beside the floor, with the part of the area that they heat, and their circuit beside that of the floor. `storeyPlacement` is then left out.

```js
import { compile, exampleAttic, exampleFloorCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const { installation, initial, scenario } = exampleFloorCooling()
const house = { ...exampleAttic(), installation, initial, scenario }
delete house.envelope.slab.physicalElection // the slab now holds pipes
delete installation.cooling
scenario.actualEquipment.cooling = 'NONE'
installation.floorEmitter.radiators = {
  servedAreaRatio: 0.5, spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
}
installation.hydraulic.radiators = {
  flowControl: 'CONSTANT_INTERMITTENT', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 },
  nominalEmitterDropK: 7, nominalFlowM3PerHour: 0.4, pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 20,
  network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 30, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: 'invented' }
}
// The warmer of the two at its design point: 45 °C less half the drop of 7 K.
installation.generationControl.distributionMaximumC = 41.5

const report = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['cep'] })
console.log(report.cep.value) // 113.1
```

The heat pump makes water for the radiators, and a valve mixes cooler water for the floor. So the floor no longer lets the heat pump work at a low temperature:

| Upstairs | Electricity for heating | Cep |
| --- | ---: | ---: |
| Heated floor too | 1,600 kWh | 106.7 |
| Nothing, the slab gives all the heat | 1,644 kWh | 108.1 |
| Radiators at 45 °C | 1,810 kWh | 113.1 |
| Radiators at 55 °C | 2,079 kWh | 121.2 |

DH and Bbio do not change. `hours.energy[n].airWater.circuits` has the heat, water, losses and pump of each of the two. It works with every heat pump that can feed a heated floor, and with a [buffer tank](buffer-tank.md). Cooling such a floor is refused. The reading is [AMB-635](interpretations/emitters.md).

## Scope and method

These are educational assumptions. The declaration requires an independent non-ducted split, full-area coverage, an integrated heating slab, a type-1 heating circuit and a uniform seasonal network connection choice. This combination excludes ceiling fans. A reversible floor sharing one machine across all three services requires its own cooling circuit, performance and changeover model. This example cannot represent that installation.

The source is the arrêté du 4 août 2021, Annexe III, except where indicated.

| Question | Source and implementation |
| --- | --- |
| Why separate circuits? | §8.7.1 associates each single-function emitter with its own distribution. The floor keeps its hydraulic heating circuit. The split uses a fictitious lossless cooling network under §8.7.3.3.1. |
| How is the slab treated? | Annexe IV, Table 62, note on integrated heating floors, specifies the upward surface resistance. Annexe III §8.1.3.1.5 Eq. 795 and §8.1.3.7 Eq. 810 account for back losses. |
| Can both emitters run? | §8.1.3.3.2 selects a single equivalent emitter at each step, with heating priority when both criteria hold. The multi-mode priority rules in §8.23.3.7 apply within one generator. The independent split uses none of the heat pump's cylinder charging time. |
| Does the tank enter cooling mode? | §8.4.3 Eqs. 839–841 assign cooling to the split. The heat pump's generation has no cooling authorisation. Under §8.17.3.5.8 the example's indoor tank ambient is 20 °C during heat-pump heating authorisation and 23 °C otherwise. |
| How is split power calculated? | §8.17.3.7.2 Eqs. 1017–1018 specify the nominal allocation input. §§8.23.3.5.2 and 8.23.3.3.1.2 give the air/air pivot and conventional correction. §8.23.3.7.2 Eq. 1290 gives the full-load cooling power. |
| Why do DH and Cep differ? | §13.5.3.1 disables the cooler in Th-D. §13.3.3 excludes the allowance when the group is already cooled. |

The [connected simulation](../src/method/simulation/residential-thc-shared-hour.ts) retains three engineering interpretations. Physical manual opening is suppressed during effective cooling authorisation. No separate latent load is modelled on the split without local fans. The Th-D heating season uses ungated generator-entry demand including hydraulic losses. These choices and the example results have no claim to official validation.
