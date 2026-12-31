# How much gas goes to hot water?

A house with gas hot water can still use electricity for all its space heating. Compare two [synthetic installations](../src/gas-water.ts) in the same 76 m² house. Both use a 21 kW appliance in the heated volume, a 55 °C operating temperature for hot water and 6 m of indoor pipe with a 12 mm bore at 53 °C. Both supply the same taps without storage. The reports call domestic hot water `ecs` for *eau chaude sanitaire*.

| Declaration | Space heating | Hot water | Where to find the gas in `finalEnergy.detail.annual` |
| --- | --- | --- | --- |
| `exampleCombi()` | Water radiators, 24 W circulator | Same condensing boiler | `sharedGas.consumed.heating` and `sharedGas.consumed.ecs` |
| `exampleGasWater()` | 5 kW electric panels | Separate pilot-free type 104 heater | `standaloneGas.consumed.ecs` |

Use the **hot-water gas column** to compare the two water systems. Total imports also include the change of space heating. The [original gas house](houses.md) has a 10 kW heating-only boiler and a separate electric cylinder.

```js
import { compile, exampleCombi, exampleGasWater, simulate, siteOf, teachingClimate } from 'libthbce2020'

const houses = [exampleCombi(), exampleGasWater()]
const climate = teachingClimate(siteOf(houses[0]))
const rows = []
for (const house of houses) {
  const report = await simulate(compile(house, climate))
  if (report.finalEnergy.status !== 'computed' || report.cep.status !== 'computed') {
    throw new Error('Expected annual energy results for ' + house.id)
  }
  const { annual, electricityKWh, gasKWh } = report.finalEnergy.detail
  const gas = annual.sharedGas === undefined ? annual.standaloneGas : annual.sharedGas
  rows.push({
    house: house.id,
    waterHeatKWh: annual.services.ecs.suppliedEnergy / 1000,
    waterGasKWh: gas.consumed.ecs / 1000,
    waterElectricityKWh: annual.electricity.consumed.ecs / 1000,
    electricityKWh, gasKWh, cep: report.cep.value
  })
}
console.table(rows)
```

The synthetic year gives these results. Both houses score **109.66 Bbio points**. The identical envelope and conventional Th-B ventilation keep that comparison fixed.

| House | Hot-water gas (kWh) | Total gas (kWh) | Total electricity (kWh) | Final energy (kWh) | Cep and Cep,nr (kWhep/m²) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Combi | 1,503.07 | 5,383.23 | 520.54 | 5,903.77 | 96.49 |
| Electric panels and dedicated heater | 2,462.52 | 2,462.52 | 3,945.81 | 6,408.33 | 161.71 |

The combi burns about 3,877 kWh of gas for space heating. The dedicated heater uses about 959 kWh more gas for hot water, even though its house buys much less gas overall. The two houses have different emitters and heat gains, so this is a comparison of complete installations.

The annual service records use Wh. Divide by 1,000 once. Water heat measures what the generator supplied, including pipe losses. The water electricity column measures its auxiliaries. The radiator pump has its own `electricity.consumed.distributionAuxiliary` entry. The [energy guide](energy.md) explains how to follow a request across hours.

## What if both services call at once?

Under Annexe III §8.19.3.3–4, the [combi boiler](../src/method/core/generation/shared-natural-gas-condensing-boiler.ts) serves hot water first. If that uses a quarter of the hour, the radiators have three quarters of the hour at the capacity corrected for heating water temperature. The two services keep separate records of unserved heat. With the dedicated water heater the electric panels have their own capacity.

The combi uses a 6.3 kW intermediate point and the model's conventional efficiencies, standby loss and auxiliaries. The boiler standby convention matters. The [implementation](../src/method/core/generation/natural-gas-condensing-boiler.ts) uses the Th-BCE 2012 §10.18.3 Eq. 1188 fan-assisted expression, which differs from the printed 2020 Eq. 1074. For this 21 kW example it gives about 215 W at a 30 K difference. The model interpolates the auxiliary powers at standby, intermediate and nominal load. When both services can run in one hour, hot water counts its own running time at full load and heating the time that is left, so the boiler rests only once ([AMB-098](interpretations/boilers.md)).

## Why can a small draw cost so much gas?

The [dedicated heater](../src/method/core/generation/instantaneous-natural-gas-water-heater.ts) selects the §8.20 conventional efficiency of 84% on a lower heating value basis (PCI). Its conventional loss at 30 K is 1.5% of 21 kW, or 315 W. The generation ambient is 23 °C, independent of the electric heating schedule. The example explicitly extends this ambient choice to Th-D.

Suppose the heater supplies **1,050 Wh** in one hour. Its runtime fraction is 1,050 / 21,000 = 0.05. Using the model's reading of §8.20.3.5–8 gives the following accounts.

| Term | Calculation | Wh |
| --- | --- | ---: |
| Full-hour standby at 55 °C | 315 / 0.84 × ((55 − 23) / 30)¹·²⁵ | 406.51 |
| Gas for the useful output | 1,050 / 0.84 | 1,250.00 |
| Gas for standby during the draw hour | 0.95 × 406.51 | 386.18 |
| Total gas in that hour | 1,250.00 + 386.18 | 1,636.18 |
| Electricity in that hour | 0.05 × 28 W + 0.95 × 1.5 W over one hour | 2.825 |
| Gas if the next hour is idle | 0.05 × 406.51 | 20.33 |

The isolated connection affects the idle calculation. A second consecutive idle hour uses zero gas and 1.5 Wh of electricity. The example explicitly enters the 28 W fan and 1.5 W standby electronics as classroom assumptions.

Try this check on the annual results. Read `annual.standaloneGasHotWater.activeHours` and `.supplied`. The dedicated heater supplies 1,226.93 kWh over 2,506 hours with draws. That is only 58.43 equivalent hours at full power. Multiplying the remaining 2,447.57 hours by the unrounded standby value gives **994.95 kWh** of gas during draw hours, about 40% of its annual gas use. A further 1,460.63 kWh supplies the useful output at 84% efficiency and 6.94 kWh covers idle hours.

## Follow one draw into the room

The library records the actual operation of a dedicated water heater in `gasWaterHeater`. The two years keep separate histories. `hours.energy` follows Th-BC weather and feeds the energy accounts. `hours.comfort` follows Th-D weather and keeps the heat that affects summer temperatures. A combi boiler has no dedicated water heater and omits this record.

```js
import { compile, exampleGasWater, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleGasWater()
const model = compile(house, teachingClimate(siteOf(house)))
const hours = Array.from({ length: 48 }, (_, index) => 168 + index)
const report = await simulate(model, { indicators: ['finalEnergy', 'dh'], hours })
if (report.dh.status !== 'computed' || report.finalEnergy.status !== 'computed') {
  throw new Error('Both years must complete')
}
for (const year of ['energy', 'comfort']) {
  const trace = report.hours[year]
  const lastDraw = trace.findIndex((row, i) =>
    row.gasWaterHeater.suppliedWh > 0 &&
    trace[i + 1]?.gasWaterHeater.suppliedWh === 0 &&
    trace[i + 2]?.gasWaterHeater.suppliedWh === 0)
  if (lastDraw < 0) throw new Error('Select a draw followed by two idle hours')
  console.log(year)
  console.table(trace.slice(lastDraw, lastDraw + 3).map(({ hour, gasWaterHeater: h }) => ({
    hour, suppliedWh: h.suppliedWh, firingWh: h.firingGasWh, standbyWh: h.standbyGasWh,
    releasedWh: h.componentAmbientWh,
    fromPreviousWh: h.injectedConvectiveWh + h.injectedRadiativeWh,
    forNextWh: h.nextConvectiveWh + h.nextRadiativeWh
  })))
}
```

At index **175** the energy run supplies 763.13 Wh. The gas meter records 908.49 Wh for firing and 391.73 Wh for standby. At **176** the taps are off, yet the heater still uses 14.77 Wh of gas and the room receives 116.14 Wh from the preceding hour. At **177** gas use reaches zero. The room still receives 7.55 Wh. The idle electronics release 1.5 Wh, of which 0.90 Wh reaches the room at **178**.

Follow three distinct accounts when interpreting those readings.

- `gasWh = firingGasWh + standbyGasWh` measures fuel on a lower heating value (PCI) basis. In Th-C it is already included in `gasWh.ecs`. The fan and electronics in `auxiliaryWh` are already included in `electricityWh.ecs`. Keep the two simulation years separate.
- Eq. 1144 gives `thermalLossWh = 1.11 × firingGasWh − suppliedWh + standbyGasWh` during a draw. The higher heating value (PCS) factor applies only to the firing term. The wall releases 30% of that loss when active. This example's idle category releases 75% of idle loss. In heated space the component adds its electrical heat to give `componentAmbientWh`.
- Under §11.1, 60% of the released heat reaches the room in the following hour. Half enters as convection and half as radiation. Compare `nextConvectiveWh` and `nextRadiativeWh` with `injectedConvectiveWh` and `injectedRadiativeWh` one hour later. The first hour receives the declared initial stock. Pipe heat follows its own path, visible in `hotWaterRecovery` in the comfort year.

**Interpretation limit.** The model converts the efficiency percentage to a fraction in the active fuel expression and retains the separately printed standby term for the unused part of each draw hour. This term can be substantial and has produced material discrepancies in comparisons with the official tool. The method also uses the detailed 20 °C minimum from §8.20.3.2.2 where Table 123 lists 30 °C. Either minimum is below the example's operating temperature. These readings are implementation choices. Use the exercise for [understanding the accounts](validation.md), without treating the result as a certified product rating or a forecast of bills.
