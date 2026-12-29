# How much hot water can the sun heat?

A solar water heater for one home (in French a *CESI*) has collectors on the roof, a pump and a tank. The pump carries the heat of the collectors to a coil low in the tank. An electric element higher in the tank heats what the sun left cold. The library calculates such a kit beside electric heaters, from the results of its test.

[`exampleSolarWater()`](../src/solar-water.ts) is the electric house of the [other guides](houses.md) with such a kit in place of its electric tank. The values of the kit are teaching values and belong to no product on sale.

```js
import { compile, exampleSolarWater, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleSolarWater()
const report = await simulate(compile(house, teachingClimate(siteOf(house))))
if (report.finalEnergy.status !== 'computed') throw new Error('Expected a complete year')
console.log(report.cep.value)
console.table(report.finalEnergy.detail.monthly.map(({ month, solarWaterHeater }) => ({ month, ...solarWaterHeater })))
```

In the synthetic year, with Bbio at 109.66 points for all three:

| Hot water | Electricity for hot water (kWh) | Cep and Cep,nr (kWhep/m²) | DH (°C·h) |
| --- | ---: | ---: | ---: |
| Electric tank of 200 L (`electric`) | 1,859.8 | 183.6 | 1,748 |
| The tank of the kit and its element, without collectors | 1,348.1 | 172.0 | 1,707 |
| The kit with 4 m² of collectors | 193.7 | 134.3 | 1,781 |

A part of the gain comes from the tank itself, which loses less heat than the electric tank with its default loss. The collectors take the rest. DH rises with them, because a tank at 80 °C in the heated volume warms the house in summer.

## Where the heat goes

Every month and the year have a `solarWaterHeater` record in `finalEnergy.detail`, in Wh. For the year of the example:

| Field | Meaning | kWh |
| --- | --- | ---: |
| `sunlightWh` | Sunlight on all the collectors, after shading | 6,347.8 |
| `sunHeatWh` | Heat of the loop into the tank, with half of the pump's | 2,000.0 |
| `backupHeatWh` | Heat of the element, which is also its electricity | 133.3 |
| `pumpWh` | Electricity of the pump | 60.4 |
| `drawnWh` | Heat taken out for the taps and their pipes | 1,226.9 |
| `tankLossWh` | Heat the tank lost to the air around it | 744.6 |
| `aboveMaximumWh` | Heat above the highest temperature of the tank | 163.4 |
| `storedChangeWh` | Heat in the tank at the end less that at the start | −1.6 |

```text
sunHeatWh + backupHeatWh = drawnWh + tankLossWh + aboveMaximumWh + storedChangeWh
```

The electricity for hot water, `electricity.consumed.ecs`, is `backupHeatWh + pumpWh`. `pumpHours` counts the hours in which the pump ran, `hoursStoppedAtMaximum` those in which it stood still because the tank was at its highest temperature, and `hoursElementShort` those in which the element was too small for what its thermostat asked.

**Heat above the maximum.** The method limits each layer of the tank to its highest temperature, and drops the heat that the pump brought beyond it. The library follows this and shows that heat. In the example it is 8 % of what the sun gave, from April to September. Larger collectors or a smaller tank give more of it. A real kit may stop its pump earlier.

The same balance exists for every hour in `hours.energy[i].storage`, with `kind: 'SOLAR'`. There `baseChargeWh` is the heat of the sun, `backupChargeWh` that of the element, and `solar` has the sunlight and the pump. The [cylinder guide](storage.md) explains the other fields.

## Declaring a kit

```js
domesticHotWater: {
  kind: 'SOLAR_STORAGE',
  kit: {
    collectorAreaM2: 4,            // A
    equivalentAreaM2: 2.4,         // AC*
    equivalentLossWPerM2K: 4.5,    // UC*
    pumpPowerW: 30,                // Pnp
    tankVolumeLitres: 300,         // Vtot
    tankLossWPerK: 1.9,            // US
    backupShare: 0.4,              // f_aux
    source: 'test report of the kit', basis: 'ACTUAL_DECLARATION'
  },
  collectors: {
    tiltDeg: 40, azimuthDeg: 0,    // 0 south, 90 west, 180 north, 270 east
    farMasks: { kind: 'NO_FAR_MASK', source: 'open southern horizon' },
    source: 'roof plan'
  },
  tank: { maximumTemperatureC: 90, exchangerHeightShare: 0.4, source: 'product sheet', basis: 'ACTUAL_DECLARATION' },
  generator: { nominalPowerW: 1800, source: 'product sheet' },
  controller: { programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
  secondary: { /* the pipes to the taps, as for an electric tank */ }
}
```

- **`kit`** has the values that the test of the whole product gives (NF EN 12976-2 with ISO 9459-5). The comments give their names in Annexe III. They belong together: do not mix the values of two reports. Ask the manufacturer for what the leaflet does not have. The storage capacity CS of the report is not used by the method.
- **`collectors`** are placed as [solar panels](floor-pv.md) are. `farMasks` declares distant obstacles in the same way.
- **`tank`** has two values that the test does not give. `maximumTemperatureC` is the highest temperature that the control of the product allows, from 55 to 100 °C. `exchangerHeightShare` is the height of the top of the coil above the bottom of the tank, divided by the height of the tank.
- **`generator`** is the electric element in the tank. It heats the share `backupShare` at the top to 55 °C.
- **`controller.programming`** says when the element may run: always, at night or by day.

The library asks for every one of these values and fills in none of them. The method has no default for them.

## What is not offered

- **A kit without a pump** (thermosiphon). Page 1290 limits the values of the test to forced circulation. No other page says how to calculate a loop without a pump.
- **Collectors, tank and pump bought separately.** The method can calculate them, from the values of each part and the pipes between them (§9.15). The library has no declaration for them yet.
- **A boiler or a heat pump as backup**, and a second tank or a heater after the tank. They are other assemblies (Table 291) with other rules for their control. A tank without any backup is not offered either.
- **A kit beside another heating than electric heaters.** The calculation does not depend on it, but it has not been joined to the other installations and tested there.
- **Solar heat for the rooms, and systems for several homes.** Both have other rules.

These choices are refused with a message, or have no field in the declaration.

## How it is calculated

The kit becomes a loop and a tank (§9.23, pp. 1292–1293). With `A` the area, η0 = AC* / (0.8 A) and a1 = UC* · η0. The exchanger, the flow and the share of the pump that warms the liquid are the conventional values of Table 292.

Take 4 m² with AC* = 2.4 m², UC* = 4 W/(m²·K) and a pump of 40 W, 600 W/m² of sunlight, 10 °C outdoors and 30 °C in the lower part of the tank. Then η0 is 0.75, a1 is 3 and the exchanger 400 W/K. The mean temperature of the loop follows from 12 (θm − 10) + 400 (θm − 30) = 1,800 + 20, so θm = 33.83 °C, and the tank gets 400 × 3.83 = **1,534 Wh**. The liquid warms by 6.6 K in the collectors. That is more than the 2 K at which the pump of a kit starts, so it runs for the whole hour.

Each hour has this order (pp. 1159–1161): hot water leaves the tank, the sun heats the lowest of four layers, warmer water rises, and the element then heats the upper two layers if its programme and its thermostat allow it. The [loop](../src/method/core/generation/solar-loop.ts), the [tank](../src/method/core/thermal-model/solar-tank.ts) and the [hour](../src/method/simulation/solar-tank-hour.ts) are separate files. The interpretations are [AMB-120 to AMB-129](interpretations/water-heaters.md#solar-water-heater).

The implementation-neutral [specification](../spec) has a building with such a tank, whose loop is described part by part. The tests repeat three of its hours and its whole year.
