# How much heat does a manual log stove supply?

Start with the [electric house](houses.md). Its panels have 5 kW of combined capacity. In [the log stove example](../src/logs.ts), 4.4 kW serve the living space, bedrooms and WC. A separate 600 W wall panel serves the bathroom. A manually regulated stove in the living room supplements this electric heating. Both houses use the same 200 L electric cylinder, ventilation, envelope, site and teaching weather.

```js
import { compile, exampleHouse, exampleLogs, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleLogs()
const climate = teachingClimate(siteOf(house))
for (const design of [exampleHouse('electric'), house]) {
  const report = await simulate(compile(design, climate))
  if (report.finalEnergy?.status !== 'computed') throw new Error('Review final energy inputs')
  const { electricityKWh, woodKWh, annual } = report.finalEnergy.detail
  console.log(design.id, { electricityKWh, woodKWh })
  if (annual.manualLogHeating) console.table(annual.manualLogHeating)
}
```

| Annual result on the synthetic climate | Electric panels | Panels and manual logs |
| --- | ---: | ---: |
| Bbio, points | 109.29 | 109.29 |
| DH, °C·h | 1,743.04 | 1,743.04 |
| Electricity imported, kWh | 5,744.45 | 4,672.71 |
| Wood imported, kWh | 0 | 1,665.07 |
| Total imported final energy, kWh | 5,744.45 | 6,337.79 |
| Cep, kWh of primary energy per m² | 183.75 | 173.22 |
| Cep,nr, kWh of non-renewable primary energy per m² | 183.75 | 151.31 |

**Why do purchases rise while Cep falls?** The stove burns more fuel than the heat it supplies. The example buys about 1,072 kWh less electricity and adds 1,665 kWh of wood. The [primary energy calculation](energy.md) weights electricity by 2.3 and wood by 1 for Cep, with wood contributing zero to Cep,nr. The difference between the two indicators here is 1,665.07 / 76 ≈ 21.91 kWh/m². The two houses have the same conventional Th-B needs. Their DH values coincide in this run.

## Reproduce one hour by hand

Annexe III §8.2.4.2 requires principal heating with a manual stop and automatic room-temperature control when the wood stove is manually regulated. Section 8.2.4.2.1 assigns the stove half of part A's demand and one quarter of part B's. In this example, the open living space includes the kitchen and circulation. Openable doors make the bedrooms and WC connected to the stove space while keeping them outside part A.

| Rooms | Useful area | Stove share of the whole group's new demand | Electric share |
| --- | ---: | ---: | ---: |
| A, living space | 34 m² | 17/76 | 17/76 |
| B, three bedrooms and WC | 36 m² | 9/76 | 27/76 |
| Bathroom | 6 m² | 0 | 6/76 |

Suppose the group requests **1,900 Wh** during a heating hour and each generator starts with zero unmet demand. The stove receives 650 Wh, the main electric circuit 1,100 Wh and the bathroom 150 Wh. All three are within their individual capacities. The assumed 78% stove efficiency gives 650 / 0.78 = **833.33 Wh of wood**. Its auxiliary uses 18 × 650 / 4,500 = **2.60 Wh of electricity** in addition to the panels' 1,250 Wh. The stove has no extra heat output to add to the room balance.

Compare the `freshDemand`, `suppliedEnergy`, `openingRemainder` and `closingRemainder` fields of each circuit in the annual or monthly table. Each generator keeps its own unmet demand for the next hour. Reducing the stove rating can leave a stove shortfall even when spare panel capacity exists.

## Edit the assumptions

The stove ratings and their NF EN 13240 input labels are invented for teaching. They imply no tested product, official engine comparison or sizing advice. The [stove calculation](../src/method/core/generation/manual-log-stove.ts) follows Annexe III §8.22 and documents an engineering assumption in equation 1228. The printed loss term multiplies by a kW rating while labeling the result Wh. The model converts that rating to W once for the one-hour nominal loss. This choice has no official correction attached.

Try changing `house.installation.manualLogHeatingInstallation.generators.stove.efficiencyPercent` from 78 to 85. Update `performanceSource` too. Keep capacity, controls and room areas unchanged, then compare the wood energy per Wh supplied.

- Use one indoor non-accumulating, heating-only log stove. Keep actual electric panels throughout A and B, a wall radiant bathroom emitter and an ordinary slab without integrated heating. A and B together may cover at most 100 m². This example route requires all rooms to be accounted for within A, B and bathrooms.
- The [room model](../src/method/core/thermal-model/manual-log-heating-emission.ts) takes the complete room list, door and passage connections, heated level IDs and the rooms served by each electric circuit. Update the matching area and source on each circuit when editing a room.
- Use `COMMON_AB` for one principal circuit or `DISTINCT_AB` for separate A and B products. Match the generator and generation IDs in the emitters, generators and both `initial.manualLogHeating` records. Th-C and Th-D each require their own starting state at hour zero.
- For a two-storey rectangular house, supply `installation.levelBindings` with `groundLevelId`, `upperLevelId` and `source`. A [drawing](drawing.md) supplies its own level IDs and useful areas. State the actual connections between rooms across floors.
- The supported combination uses a separate electric storage tank. It permits photovoltaic production and the supported single-flow or double-flow ventilation choices. Cooling and ceiling fans are outside this combination.
