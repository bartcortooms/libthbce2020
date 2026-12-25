# Where did the heat in the cylinder go?

Hot water can be drawn while a heater is off. A heater can also recharge the cylinder after the taps close. Request energy hours to follow both events. Each `storage` entry covers one hour of Th-C. Its quantities are heat in Wh. Read `electricityWh.ecs` separately for the electricity consumed.

```js
import { compile, exampleFloorPv, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleFloorPv()
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['finalEnergy'], hours: 'all' })
if (report.finalEnergy.status !== 'computed') throw new Error('Expected the complete teaching year')

const rows = report.hours.energy
const charging = rows.find(row => row.storage && row.storage.backupChargeWh > 0)
if (charging) console.log(charging.hour, charging.storage, charging.electricityWh.ecs)

const january = rows.filter(row => row.month === 1)
const chargeWh = january.reduce((sum, row) => sum + row.storage.suppliedChargeWh, 0)
console.log(chargeWh, report.finalEnergy.detail.monthly[0].tankCharge.suppliedCharge)
```

In this [synthetic example](floor-cet.md) an outdoor-air heat pump and an integrated immersion element charge one 200 L cylinder. You can also try `exampleHouse('electric')` for direct electric storage or `exampleHouse('air-water')` for a cylinder sharing its heat pump with space heating. Select individual hours with `hours: [0, 1, 2]` to keep a shorter trace. Month and year totals always use the full run.

## Check one hour by hand

The four `zoneTemperaturesC` run from bottom to top at the end of the hour. Suppose four 50 L zones start at 50 °C and finish at 49, 50, 51 and 54 °C. With water capacity 1.163 Wh/(L·K), the energy change is 50 × 1.163 × (−1 + 0 + 1 + 4) = **232.6 Wh**. A draw of 100 Wh, 12 Wh of standing loss and no temperature cap would require **344.6 Wh** of heat input.

```text
storedEnergyChangeWh − suppliedChargeWh + deliveredDrawWh
  + signedStandingLossWh + capSinkWh = conservationResidualWh
```

Expect a residual close to zero apart from rounding. A negative standing loss means heat entered from the surroundings. The cap term records heat removed at the cylinder's maximum temperature. If the integrated element heats a fraction other than half of the tank, use each zone's actual volume in the temperature calculation.

## Reading the trace

| Hourly fields | Interpretation |
| --- | --- |
| `kind` | `DIRECT_JOULE`, `SOLAR`, `THERMODYNAMIC_WATER_HEATER` or `SHARED_HEAT_PUMP`. Instantaneous systems omit `storage`. |
| `baseControlActive`, `backupControlActive` | Programme and thermostat decisions. An active controller can still request zero heat. |
| `controllerRequestWh`, `unservedChargeWh` | Combined generator requests and charging shortfalls for that hour. A backup can cover a shortfall at the main source even when the sum of shortfalls is positive. Only heat actually injected enters the cylinder balance. Only unserved draws carry into the next draw request. |
| `baseChargeWh`, `backupChargeWh`, `suppliedChargeWh` | Heat injected by each source and their total. Add the sources once. A direct electric cylinder's main element is its base. Backup fields appear only for an integrated cylinder backup, including hours when it supplies zero. |
| `deliveredDrawWh` | The same withdrawal shown under `services.ecs.suppliedWh`. This can include a previously unmet draw. |
| `solar` | Only with a [solar water heater](solar-water.md), whose base charge is the heat of the sun: `sunlightWh` on the collectors, `pumpWh`, and `stoppedAtMaximum` in an hour in which the full tank kept the pump off. |
| `ambientC` | The temperature used to compute standing losses. It can differ from the room and outdoor temperatures. |

Compare sums against `finalEnergy.detail.monthly[i].tankCharge` and `finalEnergy.detail.annual.tankCharge`. The period fields drop the `Wh` suffix, with `unservedChargeWh` named `unservedChargeDiagnostic`. For an installed backup compare its injected heat with `integratedTankBackup.supplied` in the same period. Temperatures and controller states describe individual hours.

## Method and scope

The arrêté du 4 août 2021, Annexe III, §9.9.3.1 and Table 282 give the zone volumes and water properties. §9.9.3.2.1 gives the 50 °C initial water and Eqs. 1771–1772 give the signed losses. §§9.9.3.2.2–6 describe withdrawal, mixing, the temperature limit (Eq. 1780), injection and final temperatures (Eq. 1791). §9.10.3.1.1 covers unmet draws and §9.10.3.2 covers control and charge requests.

The trace copies the [direct electric](../src/method/core/thermal-model/dh-joule-storage.ts) or [heat pump](../src/method/core/thermal-model/dh-indirect-hp-storage.ts) tank's completed balance. The residual is a numerical check. The model retains its existing start and controller interpretations, including evaluating an integrated element after base charging and applying standing losses once. The examples use synthetic equipment and weather.
