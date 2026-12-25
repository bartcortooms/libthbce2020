# Where does rooftop solar power go?

The [synthetic 76 m² house](../src/floor-pv.ts) has a heating-only air/water heat pump feeding a 35/30 °C floor. A separate outdoor-air heat pump charges a 200 L cylinder with a 1.8 kW immersion element. Eight 400 W modules feed one grid-connected inverter. All product data, starting conditions and weather in this exercise are teaching assumptions.

## Compare the same house with and without PV

```js
import { compile, exampleFloorPv, simulate, siteOf, teachingClimate } from 'libthbce2020'

const { photovoltaic, ...house } = exampleFloorPv()
const climate = teachingClimate(siteOf(house))
for (const input of [house, { ...house, photovoltaic }]) {
  const report = await simulate(compile(input, climate), {
    indicators: ['finalEnergy', 'cep'], hours: 'all'
  })
  if (report.finalEnergy.status !== 'computed' || report.cep.status !== 'computed') {
    throw new Error('Expected the complete teaching year')
  }
  const { consumedKWh, importedKWh, productionKWh, exportedKWh,
    householdSelfConsumptionKWh, regulatedSelfConsumptionKWh } = report.finalEnergy.detail
  console.table({ consumedKWh, importedKWh, productionKWh, exportedKWh,
    householdSelfConsumptionKWh, regulatedSelfConsumptionKWh, cep: report.cep.value })
  const partial = report.hours.energy.find(({ photovoltaic: pv }) =>
    pv && pv.productionWh > 0 && pv.importedHouseholdWh > 0)
  if (partial) console.log(partial.hour, partial.photovoltaic, partial.electricityWh, partial.importedWh)
}
```

In the synthetic year the regulated uses consume **3,222.33 kWh** in both runs. The array produces about 2,888 kWh. About 1,850 kWh reaches the grid and 715 kWh supplies appliances. The remaining **322.76 kWh** supplies regulated uses, bringing their imports down to **2,899.57 kWh**. Bbio and DH stay unchanged. Cep and Cep,nr both fall from 107.42 to 97.65 kWh of primary energy per m² per year.

## Check one hour by hand

Suppose the regulated equipment consumes 300 Wh, appliances consume 200 Wh and the inverter supplies 100 Wh. All 100 Wh are used locally. The array covers 100 / 500 = 20% of each use. The regulated equipment imports 240 Wh and appliances import 160 Wh. Only the 60 Wh saved by regulated equipment reduces the annual energy indicator. With 700 Wh of production in that hour, both imports fall to zero and the excess 200 Wh is exported.

## Source and limits

The arrêté du 4 août 2021 gives the following calculation in Annexe III.

| Step | Source and consequence |
| --- | --- |
| Characterise the modules | §12.3.2 Table 327 and §12.3.3.1 distinguish installed power from the calculation input. The example uses declared power, so the method uses 0.8 × 400 W per module. Eq. 2524 sums the actual hourly inverter outputs. |
| Identify all electric uses | §13.4.3.3, Eqs. 2518–2519, adds the household demand from §4.7 Eq. 93. §13.4.3.5.1 explicitly includes « tous les postes de consommations électriques (usages mobiliers compris) ». This includes both heat pumps, the cylinder element and the circulation pump regardless of the emitter. |
| Allocate production | §13.4.3.5, Eqs. 2527, 2529 and 2535, caps local use at demand and applies the same fraction to each post. At zero demand, the [existing implementation](../src/method/simulation/photovoltaic-self-consumption.ts) assigns zero local use and exports all production. The zero allocation rate in that case is an engineering convention for the undefined ratio. |
| Count imports | §13.2.3.5, Eqs. 2469 and 2478, reports surplus and sums regulated imports, « poste hors mobilier ». Article 9 excludes exports from Cep and Cep,nr. The annual cooling allowance under §13.3.3.2 comes after the hourly balance. Annexe II §5.2.2 Table 11 gives 2.3 for electricity in both indicators. The reduction is 322.76 × 2.3 / 76 ≈ 9.77. |

This example keeps fixed single-flow ventilation, no installed cooling or ceiling fan, no space-heating backup and a type 1 cylinder with its own backup. The water-heater model retains its conventional condenser correction and evaluates the element after the base charge, with standing losses applied once. The result illustrates that model on synthetic inputs. It has no official numerical validation.
