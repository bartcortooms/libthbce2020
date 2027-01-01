# How much of the hour can the heat pump use?

An air/water unit can spend part of a winter hour heating a cylinder before it supplies the radiators. The `airWater` trace follows space heating alone, from the water circuit to the compressor and the heat still needed after the pump runs.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('air-water')
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['finalEnergy'], hours: 'all' })
if (report.finalEnergy.status !== 'computed') throw new Error('Expected the complete teaching year')

const mixed = report.hours.energy.find(({ airWater: hp }) =>
  hp?.mode === 'SHARED' && hp.ecsRuntimeFraction > 0 && hp.suppliedWh > 0)
if (mixed) {
  const hp = mixed.airWater
  console.table({
    hour: mixed.hour, outdoorC: mixed.outdoorC, waterC: hp.operatingWaterC,
    minutesForHotWater: 60 * hp.ecsRuntimeFraction,
    minutesAvailableForHeating: 60 * hp.availableFraction,
    minutesRunningForHeating: 60 * hp.compressorRuntimeFraction,
    loadPercent: 100 * hp.loadingRatio,
    deliveredWh: hp.suppliedWh, electricityWh: hp.consumedWh, cop: hp.effectiveCop
  })
}
```

For comparison, [`exampleFloorCet()`](floor-cet.md) uses a heating-only machine. Its independent water heater takes none of the space-heating unit's hour. A system without an air/water **space-heating** pump omits `airWater`, even when the cylinder has a heat pump.

## Try one operating point

Use the heating product from the [radiator example](variable-flow.md). The machine has no information about the building in this calculation. Supply the numeric emitter type, outdoor temperature, operating water temperature, requested heat and time available. Include any heat carried over from the previous hour in the request.

```js
import { exampleHouse, prepareAirWaterHeating } from 'libthbce2020'

const product = exampleHouse('air-water').installation.hp.heating
const pump = prepareAirWaterHeating({
  ...product,
  limits: { selector: 'EITHER', minimumOutdoorAirC: -7, maximumDepartureWaterC: 45 }
})
console.table(pump.matrix.cop)
const point = {
  outdoorC: 7, operatingWaterC: 32.5,
  requestedWh: 4900, assignedFraction: 0.5, authorized: true
}
console.table([pump.step(point), pump.step({ ...point, assignedFraction: 1 })])
console.log(pump.step({ ...point, assignedFraction: 1, outdoorC: -7.01, operatingWaterC: 45 }))
```

The matrix has rows of mean water temperatures and columns of outdoor air temperatures. At the selected point the full-load COP is 2.8 and the input is 1,750 W. With half the hour left after hot water, the unit can supply **2,450 Wh** of heat. The compressor takes (1,750 − 35) × 0.5 = 857.5 Wh and the auxiliary takes 35 Wh, for 892.5 Wh total. Effective COP is about 2.75. With the whole hour it supplies 4,900 Wh for 1,750 Wh. Moving below −7 °C with the cutoff active leaves the full request unmet. The authorised unit still consumes 35 Wh and effective COP is null.

`assignedFraction` means time allocated to heating before checking authorisation and operating limits. Enter 1 for a heating-only machine. For a shared unit use the fraction left after hot water. Each call returns heating alone. When replaying `hours.energy`, pass `row.outdoorC` and the four fields `operatingWaterC`, `requestedWh`, `assignedFraction` and `authorized` in `row.airWater`. The point calculation has no state. The caller handles any unsupplied heat and backup.

## Follow the water

`flowControl` gives the installed group flow control. For `VARIABLE` flow, the required rate follows the emitter's heat request and design temperature drop. The effective rate also respects the declared minimum during operation. For example, 580.337 Wh delivered over an hour with a 5 K design drop requires 580.337 / (998 × 1.163 × 5) = 0.100 m³/h. With a minimum of 0.125 m³/h the actual drop is 4 K. Compare `requiredFlowM3PerHour`, `effectiveFlowM3PerHour` and `departureC - returnC`. The two constant-flow controls use the nominal rate when the circuit operates.

`networkMeanC` averages the departure and return temperatures. While no water flows it is 20 °C (Table 99, p. 592), and those two are the temperature of the rooms. The heat pump uses `operatingWaterC` for performance and for its operating limits. The `waterTemperatureSource` field explains how the generation controller chose it.

| Source | Selected temperature |
| --- | --- |
| `CONSTANT` | The declared constant operating temperature |
| `RELAUNCH_MAXIMUM` | Maximum distribution temperature during heating restart |
| `CARRY_PREDECESSOR` | Previous operating temperature when only an unmet request remains |
| `NETWORK_MEAN` | Current network mean for the other network-following hours |
| `BUFFER_TANK` | Halfway between the [buffer tank](buffer-tank.md) and the temperature at which it is kept |

With `limits.selector` set to `EITHER`, the pump cuts out when the outdoor air falls below the stated minimum or the operating water rises above the maximum. `BOTH` requires both conditions. Equality passes. `NONE` disables the thresholds. The library follows the algorithm's θaval comparison despite the name `maximumDepartureWaterC`. For example, a 42.5/37.5 °C circuit can pass a 40 °C limit when the controller selects its 40 °C mean.

## Follow the energy

Imagine one on/off unit with a full-load COP of 3 and an absorbed power of 1,500 W. Its full-load heat output is 4,500 W. If hot water takes 15 minutes, an authorised pump within limits has 45 minutes left. It can supply 3,375 Wh over the hour. A heating request of 2,025 Wh uses 60% of this capacity. Its compressor runs for **27 minutes** on heating, or 45% of the full hour.

| Reading | Meaning |
| --- | --- |
| `assignedFraction`, `availableFraction` | A heating-only unit is assigned 1. A shared unit gets 1 minus `ecsRuntimeFraction` when authorised and 0 otherwise. The available fraction is zero if heating is unauthorised or `outsideLimits` is true. |
| `fullLoadAbsorbedW`, `fullLoadSuppliedW`, `availableW` | Per-machine full-load electrical and thermal powers, then thermal power after time allocation and cutoff. Multiply by `identicalMachines` and one hour for group capacity in Wh. |
| `loadingRatio`, `compressorRuntimeFraction` | The load relative to available capacity and the share of the whole hour running on heating. A variable-speed unit can run continuously at reduced load and cycle below its minimum. |
| `requestedWh`, `suppliedWh`, `remainingWh` | Group heat request including distribution losses and prior carry, heat delivered by the pump, and its shortfall **before backup**. Only the final shortfall in `services.heating.remainingWh` carries over. |
| `consumedWh`, `effectiveCop` | Compressor, cycling and auxiliary electricity combined. The ratio of supplied heat to this total is null at zero supply, even if an auxiliary runs. |
| `sourceExchangeWh` | Signed upstream exchange, capped at zero. Heat drawn from the outdoor source is negative. |

All Wh values already cover the whole group. The heating electricity total also includes any counted heating backup. The circulation pump belongs to distribution auxiliaries. The [storage balance](storage.md) describes the cylinder separately.

## Sources and interpretation

The arrêté du 4 août 2021, Annexe III, gives the hydraulic rules in §8.7 Table 95 and Eqs. 855–857, the generation temperature in §8.17.3.5.10.1 and the request and carry in Eqs. 1014 and 1034. §8.23.3.3.1 Figure 117 and Tables 150–152 define the heating matrices. §§8.23.3.6–7 cover compressor control, emitter cycling class (Table 216), interpolation, shared capacity (Eq. 1293), per-machine requests (Eq. 1295), limits, part load (Eqs. 1298–1318), idle power and energy (Eqs. 1324–1332).

The trace reads the [shared dispatcher's](../src/method/core/generation/shared-air-water-heat-pump.ts) final heating result. The library's shared-hour interpretation weights positive-load compressor and cycling electricity by the heating time available after hot water. It preserves the auxiliary term and existing idle treatment. Applying another time factor to the reported Wh would count this adjustment twice. This convention is an engineering interpretation. Equipment and weather in the examples are synthetic.
