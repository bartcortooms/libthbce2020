# Follow the heat over a month

```js
import { exampleHouse, compile, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const plan = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(plan, { indicators: ['bbio'], heatBudget: true })
if (!report.heatBudget) throw new Error(JSON.stringify(report.bbio))

const { annual, months, lines } = report.heatBudget
console.table(months)
console.table(lines.filter(line => line.component === 'wall').map(line => ({
  wall: line.componentId,
  januaryKWh: line.monthlyKWh[0],
  julyKWh: line.monthlyKWh[6],
  method: line.attribution,
  equation: line.citation
})))
const net = annual.gainsKWh + annual.heatingKWh - annual.lossesKWh - annual.coolingKWh - annual.storageKWh
console.log(net, annual.residualKWh)
```

The budget accumulates the signed [Th-B ledger](bbio.md) while the year runs. It keeps twelve sums per origin and no individual hours. Use `hours: [12], ledger: true` alongside `heatBudget: true` to keep the detailed entries for one hour as well.

To add up other days than a month, give the day of each hour. You choose what a day is, because a civil day does not start at midnight UTC:

```js
const heatBudgetDays = Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24))
const daily = await simulate(plan, { indicators: ['bbio'], heatBudget: true, heatBudgetDays })
console.log(daily.heatBudget.lines[0].dailyKWh.slice(0, 7))
```

Days are added up apart from the months, so asking for them changes no other number.

## Close the balance

In the electric teaching case, the thermal nodes have about 8,911 kWh of produced gains and 2,193 kWh of conventional heating. Count 9,467 kWh of losses, 1,635 kWh removed by cooling and 1.81 kWh stored in the mass over the year. A negative storage term would mean that the mass ended cooler. The unrounded balance closes to within a millionth of a kWh. The small residual accumulates floating-point error across timesteps.

The 136 kWh of lighting electricity is a separate Bbio need. Its recovered heat is already included in internal gains. Adding lighting again would break conservation. These are conventional needs. The actual electric house has no air conditioner.

In the report, **positive losses leave the room**. Negative ventilation loss means incoming air supplies heat. The glazing credit reduces transmission loss. The studio shows the same entries with the sign of their contribution to the room, reversing loss, cooling and storage signs for the chart.

## Which elements matter?

Each line records the group or zone, citation and a breakdown by month. A `direct` line comes from that component. A `pro-rata` line uses the element's share of the heat-transfer coefficient. An `aggregate` line cannot be attributed further at that calculation step. For example, when a shutter changes the effective window conductance the solver can supply a group total. Never subdivide that total using static window proportions.

Window IDs may repeat. `bayIndex` connects an individual window line to the original window array and its [hourly observation](bays.md). Zero contributions can be absent. To compare the window category, sum the available individual and aggregate lines once per design. A change in the annual contribution of a wall includes changes to room temperature and control as well as any change in the wall itself.

The [tests](../tests/budget.test.js) independently sum hourly node flows, compare each month with the needs report and check both the single zone and three-flat examples.
