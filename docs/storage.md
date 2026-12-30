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
| `kind` | `DIRECT_JOULE`, `SOLAR`, `THERMODYNAMIC_WATER_HEATER`, `SHARED_HEAT_PUMP` or `SHARED_GAS_BOILER`. Instantaneous systems omit `storage`. |
| `baseControlActive`, `backupControlActive` | Programme and thermostat decisions. An active controller can still request zero heat. |
| `controllerRequestWh`, `unservedChargeWh` | Combined generator requests and charging shortfalls for that hour. A backup can cover a shortfall at the main source even when the sum of shortfalls is positive. Only heat actually injected enters the cylinder balance. Only unserved draws carry into the next draw request. |
| `baseChargeWh`, `backupChargeWh`, `suppliedChargeWh` | Heat injected by each source and their total. Add the sources once. A direct electric cylinder's main element is its base. Backup fields appear only for an integrated cylinder backup, including hours when it supplies zero. |
| `deliveredDrawWh` | The same withdrawal shown under `services.ecs.suppliedWh`. This can include a previously unmet draw. |
| `solar` | Only with a [solar water heater](solar-water.md), whose base charge is the heat of the sun: `sunlightWh` on the collectors, `pumpWh`, and `stoppedAtMaximum` in an hour in which the full tank kept the pump off. |
| `extractedAir` | Only with a [water heater on extracted air](extract-water.md): the temperature and the flow of the air that the machine gets, and whether they limit the heat. With several machines these are means over them, because each gets all the air of its unit (AMB-213). |
| `heaters` | Only with [several water heaters in one group](interpretations/hot-water.md), or another number of tanks than homes (AMB-193): each sort with `tanksPerHome`, its volume, heat, electricity and temperatures. The other fields are then the sums, and the temperatures the means weighted by the litres of the tanks. |
| `ambientC` | The temperature used to compute standing losses. It can differ from the room and outdoor temperatures. |

Compare sums against `finalEnergy.detail.monthly[i].tankCharge` and `finalEnergy.detail.annual.tankCharge`. The period fields drop the `Wh` suffix, with `unservedChargeWh` named `unservedChargeDiagnostic`. For an installed backup compare its injected heat with `integratedTankBackup.supplied` in the same period. Temperatures and controller states describe individual hours.

## A hot water loop

In a building where homes share tanks, a pump can keep the hot water going round between the tanks and the homes. In an expanded declaration, `secondary.primaryNetwork` of a `THERMODYNAMIC_WATER_HEATER` says so. Give the whole loop, and the number of homes that it is divided by:

```js
const primaryNetwork = {
  kind: 'LOOP',
  homes: 20,
  // Metres, the way out and back together.
  heatedLength: 120,
  outsideLength: 10,
  linearLossWPerMK: 0.2,
  // b of the space around the part outside. 1 is outdoors.
  bufferThermalCoefficient: 0.8,
  pumpPowerW: 50
}
```

`tanksPerHome` of the water heater says how many tanks stand there: 2/20 for two tanks. The water leaves at 53 °C and returns at 48 °C, so this loop loses 0.2 × 120 × (50.5 − 20) = 732 W inside, in every hour. The rooms get 60 % of that back. Each hour and each period then has `hotWaterLoop`, for one home:

When one generation serves several groups, `tank.position.lossShare` says how much of the loss counts for the rooms of this group: the part of the group in the floor area, times all tanks, divided by its own. Leave it out for a home by itself ([AMB-367](interpretations/water-heaters.md)).

| Field | Meaning |
| --- | --- |
| `insideLossWh`, `outsideLossWh` | The heat lost in the heated rooms and outside them. Both are already in the loss of the pipes (`ecsPipeLossWh`). |
| `pumpWh` | The electricity of the pump, already in `distributionAuxiliary`. |

A gas boiler that [heats a whole building](collective.md#one-boiler-for-the-building) can have the same loop, with or without a tank, in `hotWater.declaration.primaryNetwork`. So can a [heat pump for the whole building](collective.md#one-heat-pump-for-the-building), in `system.secondary.primaryNetwork`.

The method does not say how much water goes round. [AMB-195](interpretations/hot-water.md) says what the library takes and what it does not calculate.

## A tank outside the heated rooms

A separate electric tank and a separate heat pump water heater can stand outside the heated volume. Say where in `location`, and give the length of the hot water pipe that runs outside the rooms, in metres:

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const outside = exampleHouse('electric')
Object.assign(outside.installation.domesticHotWater, {
  // Or 'OUTDOORS', or 'HEATED_VOLUME' as in the examples.
  location: { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.9, source: 'Garage, Annexe IV §1.5.2' }
})
outside.installation.domesticHotWater.secondary.outsidePipe = { length: 2 }
const outsideReport = await simulate(compile(outside, teachingClimate(siteOf(outside))), { hours: [0] })
console.log(outsideReport.hours.energy[0].storage.ambientC, outsideReport.hours.energy[0].outdoorC)
```

`bufferThermalCoefficient` is the coefficient b of the space: 0 is as warm as indoors, 1 as cold as outdoors. A house [described by its shape](any-shape/rooms.md#the-hot-water-tank-in-the-garage) can say `GARAGE` and gets b from its garage.

- **The air around the tank** is b × outdoor + (1 − b) × 23 °C, every hour. (AMB-116)
- **The heat it loses** does not reach the rooms, in Th-C or in Th-D. It does not warm the garage either, because the method has no such term.
- **The pipe outside** has no default length, so `NONE` is refused for a tank outside. `{ length: 0 }` says that the tank stands against the heated rooms. The heat that this pipe loses is added to what the tank must give. (AMB-117)
- **Cold air blown into the garage** by a heat pump that takes outdoor air is not calculated: b stays the same. A heat pump that takes its air from the garage is refused. (AMB-118)
- **Air ducts** are not calculated. A water heater in a garage often draws its outdoor air through a duct. It must be declared `NON_DUCTED`, which leaves out the extra electricity of its fan. The report says so. (AMB-119)

## Method and scope

The arrêté du 4 août 2021, Annexe III, §9.9.3.1 and Table 281 give the zone volumes and water properties. §9.9.3.2.1 gives the 50 °C initial water and Eqs. 1770–1771 give the signed losses. §§9.9.3.2.2–6 describe withdrawal, mixing, the temperature limit (Eq. 1779), injection and final temperatures (Eq. 1790). §9.10.3.1.1 covers unmet draws and §9.10.3.2 covers control and charge requests.

The trace copies the [direct electric](../src/method/core/thermal-model/dh-joule-storage.ts) or [heat pump](../src/method/core/thermal-model/dh-indirect-hp-storage.ts) tank's completed balance. The residual is a numerical check. The model retains its existing start and controller interpretations, including evaluating an integrated element after base charging and applying standing losses once. The examples use synthetic equipment and weather.
