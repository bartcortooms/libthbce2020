# What does a buffer tank in the heating circuit cost?

A buffer tank holds water of the heating between a heat pump and the radiators or the heated floor. It gives the machine enough water to run on for a while. The water also loses heat all year, and a tank that is warmer than the rooms need makes the heat pump work harder.

## The same house with and without

```js
import { compile, exampleGroundCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const bufferTank = {
  volume: 200, setpointC: 40,
  standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK', maximumTemperature: 368.15,
  controller: { baseSensorZone: 2, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
  source: 'where the values come from', basis: 'ACTUAL_DECLARATION'
}

for (const tank of [undefined, bufferTank]) {
  const house = exampleGroundCooling()
  if (tank) house.installation.bufferTank = tank
  const report = await simulate(compile(house, teachingClimate(siteOf(house))))
  const { electricity, bufferTank: year } = report.finalEnergy.detail.annual
  console.log({ dh: report.dh.value, cep: report.cep.value, heatingKWh: electricity.consumed.heating / 1000,
    lossKWh: year && year.standingLoss / 1000, hoursOwed: year?.hoursOwed })
}
```

This house has a floor with water at 35 °C on a ground-source heat pump. All values are invented.

| Tank | Kept at | Electricity for heating | Lost by the tank | Hours that end with heat owed | Cep | DH |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| None | | 872 kWh | | 0 | 65.4 | 200 |
| 200 L | 36 °C | 991 kWh | 386 kWh | 2,403 | 68.7 | 206 |
| 200 L | 40 °C | 1,056 kWh | 497 kWh | 432 | 70.6 | 208 |
| 200 L | 55 °C | 1,483 kWh | 918 kWh | 5 | 83.1 | 217 |
| 500 L | 40 °C | 1,094 kWh | 822 kWh | 2 | 71.9 | 214 |
| 500 L | 55 °C | 1,688 kWh | 1,522 kWh | 0 | 89.5 | 227 |

**The temperature matters more than the volume.** Between 40 and 55 °C the losses do not even double, but the machine makes all its heat for warmer water. The losses in winter are not all wasted, because 60 % of them warm the rooms. In summer they warm the rooms too, and DH rises. Bbio stays the same.

## A small, cool tank looks too good

In this method the circuit takes the content of the tank at most once an hour. What the tank cannot give is asked again later, and the rooms count as warm all the same. A real heat pump warms the tank again within the hour.

Some hours with heat owed are normal, because the tank gives it in one of the next hours. It goes wrong when they last for days.

With 100 L at 36 °C the tank of this example never catches up. At the end of the heating season 392 kWh are still owed. They wait for the next season, because outside it the method makes no heat for the rooms, and at the end of the year 762 kWh are owed. Its Cep of 64.9 is even below that of the house without a tank, and far too low. The results then carry a message, in `report.diagnostics.messages`, after more than 72 hours in a row. `longestOwed` has the most hours in a row with heat owed, counted from zero when the heating restarts, as the method does. The hours in summer in which the heat waits count too. Read it and `mostOwed` before you compare tanks, or take a larger or warmer one. (AMB-632)

## Declare it

`installation.bufferTank` works with the installations of a heat pump that makes heating and hot water, on outdoor air, on the ground or on extracted air, with radiators or a heated floor.

| Field | Meaning |
| --- | --- |
| `volume` | Litres |
| `setpointC` | The temperature in °C at which the heat pump keeps the water. Required. At least the temperature at which water leaves for the rooms on the coldest days |
| `maximumTemperature` | The highest temperature that the tank may have, in kelvin, as for the hot water tank |
| `standingLossStatus` | `CERTIFIED` or `JUSTIFIED` with `standingLossCoefficient` in W/K, or `SOURCE_DEFAULT_OTHER_TANK` for the default of Table 282 |
| `controller` | The zone of the thermostat, the hours in which it may heat, and its tolerance, as for the hot water tank |

The tank has no position. It stands where the heat pump and its hot water tank stand (p. 1156), so in the heated volume or outside it.

`hours.energy[n].bufferTank` shows each hour: the heat that was asked, `suppliedWh`, `deliveredWh`, `owedWh` and `lossWh`, the change of the heat in store, and the temperature at the top.

## What is left out

- **A tank of a heat pump that only heats the rooms,** a second heater of the rooms behind the tank, and a tank for several homes. The library refuses them.
- **The pump between the heat pump and the tank.** The method has no equation for its electricity.
- **Cooling through the tank.** A floor that the ground cools gets its cold past the tank. (AMB-633)

The readings are in [AMB-632 and AMB-633](interpretations/heat-pumps.md#a-buffer-tank-in-the-heating-circuit). The source is Annexe III of the arrêté du 4 août 2021, §9.9 and §9.14, in the text of 19 March 2026.
