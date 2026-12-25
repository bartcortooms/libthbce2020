# What changes when the water flow follows the heating load?

A radiator needs a given amount of heat. A small volume of water can deliver it with a large temperature drop. A larger volume can deliver it with a smaller drop. The flow also changes how much electricity the circulator uses. The [heat pump](air-water-hour.md) responds to the temperature it sees at the generation side.

## Compare two controls

```js
import {
  compile, exampleHouse, exampleVariableFlow, simulate, siteOf, teachingClimate
} from 'libthbce2020'

const baseline = exampleHouse('air-water')
const variable = exampleVariableFlow()
const climate = teachingClimate(siteOf(baseline))
for (const house of [baseline, variable]) {
  const report = await simulate(compile(house, climate), { hours: [0] })
  for (const key of ['bbio', 'dh', 'finalEnergy', 'cep']) {
    if (report[key].status !== 'computed') throw new Error(JSON.stringify(report[key]))
  }
  const { airWater: pump, heatingNeed } = report.hours.energy[0]
  console.table({
    control: pump.flowControl,
    electricityKWh: report.finalEnergy.detail.electricityKWh,
    cep: report.cep.value, bbio: report.bbio.value, dh: report.dh.value,
    emitterWh: heatingNeed.emitterRequestWh,
    flowM3PerHour: pump.effectiveFlowM3PerHour,
    departureC: pump.departureC, returnC: pump.returnC,
    operatingWaterC: pump.operatingWaterC,
    assignedHeatingMinutes: 60 * pump.assignedFraction, heatingWh: pump.suppliedWh,
    effectiveCop: pump.effectiveCop
  })
}
```

This comparison changes three controls together. Both examples use the same synthetic house, machine, emitter, design point of 42.5/37.5 °C and 24 W circulator.

| Control | `exampleHouse('air-water')` | `exampleVariableFlow()` |
| --- | --- | --- |
| Water flow | Intermittent, 0.8 m³/h when running | Follows demand, explicit minimum of 0 m³/h |
| Circulator | Constant speed | Variable speed at constant differential pressure |
| Water temperature | Fixed return at 37.5 °C | Departure varies with outdoor temperature |

With the invented weather, annual electricity falls from about 3,614 to 3,367 kWh. Cep falls from 119.26 to 111.79 kWhep/m². To isolate one change, copy the baseline and replace only `installation.hydraulic.temperatureControl` with that of the variable example. Compile again using the same climate. Compare the operating temperatures, heating electricity and distribution auxiliaries separately. A difference for this example is no forecast for another house.

## Reconstruct the first interval

In the variable example the emitters request 4,223.4 Wh in hour 0. With water density 998 kg/m³, specific heat 1.163 Wh/(kg·K) and a 5 K drop, the required flow is 4,223.4 / (998 × 1.163 × 5 × 1 h) = **0.728 m³/h**. The declared minimum is zero. The effective flow therefore equals the required flow.

The outdoor control uses the department and altitude to resolve a base temperature of −6.5 °C. The two Table 95 elections give a 15 °C outdoor limit and 20 °C minimum departure. At −0.89 °C outdoors the active part of the curve gives 42.5 + (20 − 42.5) × (−0.89 + 6.5) / (15 + 6.5) ≈ 36.63 °C. Subtract the drop for a 31.63 °C return. The network mean of 34.13 °C sets the heating performance point in this interval.

After distribution losses the heat pump is asked for 4,313.5 Wh. Hot water takes 44.7 minutes. In its remaining 15.3 minutes the machine supplies 771.0 Wh for 430.6 Wh of electricity. The full-load COP at this point is 1.91. The effective COP for heating is 1.79. Follow the [shared hour](air-water-hour.md) to see how auxiliary electricity enters this calculation.

## Try a minimum flow

Consider a separate one-hour circuit at 40 °C departure, 4 K design drop, 1 m³/h nominal flow and a 24 W variable-speed circulator at constant differential pressure. A 580.337 Wh request gives a required flow of 0.125 m³/h.

| Minimum flow | Effective flow | Drop | Return | Circulator |
| ---: | ---: | ---: | ---: | ---: |
| 0 m³/h | 0.125 m³/h | 4 K | 36 °C | 6 Wh |
| 0.5 m³/h | 0.5 m³/h | 1 K | 39 °C | 15.12 Wh |

The first circulator term is 24 × (0.125 / 1)^(2/3) × 1 h. A minimum applies only while the circuit operates. When the request is zero, both circuits stop. Set `installation.hydraulic.residualFlowM3PerHour` explicitly when declaring variable flow, even for zero.

The arrêté du 4 août 2021, Annexe III §8.7 Table 95, describes the minimum as « Débit résiduel minimal du réseau du groupe dans le cas d'une régulation à débit variable ». Eqs. 854–858 cover operation, required and effective flow, and shutdown. Eq. 861 covers the outdoor temperature law, including its indoor floors. Eq. 862 gives the constant-pressure circulator law. Eq. 900 uses the mean design temperature. The [worked checks](../tests/variable-flow.test.js) exercise both minimum flows and an entire year.
