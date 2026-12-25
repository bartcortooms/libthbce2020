# How much electricity does the cylinder use?

The [teaching house](../src/floor-cet.ts) has two heat pumps. A heating-only air/water unit supplies a 35/30 °C floor. A separate outdoor-air heat pump charges a 200 L cylinder in the heated volume. The cylinder has **no immersion element**. The 450 W pivot input, permanent control and 3 K thermostat differential are synthetic equipment choices.

Compare it with the same house fitted with a 1.8 kW cylinder element. Removing PV from the [second example](floor-pv.md) keeps the comparison on the same electricity basis.

```js
import { compile, exampleFloorCet, exampleFloorPv, simulate, siteOf, teachingClimate } from 'libthbce2020'

const baseOnly = exampleFloorCet()
const withElement = exampleFloorPv()
delete withElement.photovoltaic
const climate = teachingClimate(siteOf(baseOnly))

for (const house of [baseOnly, withElement]) {
  const report = await simulate(compile(house, climate), { indicators: ['finalEnergy', 'cep'] })
  if (report.finalEnergy.status !== 'computed' || report.cep.status !== 'computed') {
    throw new Error('Expected the complete teaching year')
  }
  const { annual } = report.finalEnergy.detail
  const element = annual.integratedTankBackup
  console.table({
    heatPumpKWh: annual.thermodynamicWaterHeater.consumed / 1000,
    elementKWh: element === undefined ? 'absent' : element.consumed / 1000,
    hotWaterKWh: annual.electricity.consumed.ecs / 1000,
    cylinderHeatKWh: annual.tankCharge.suppliedCharge / 1000,
    cep: report.cep.value
  })
}
```

The synthetic year gives these electricity totals in kWh.

| Electricity use | Without element | With element |
| --- | ---: | ---: |
| Water heater heat pump | 1,072.12 | 1,043.98 |
| Immersion element | Absent | 52.28 |
| Total hot water | 1,072.12 | 1,096.26 |
| Space heating | 1,797.22 | 1,797.08 |
| All regulated imports | 3,198.33 | 3,222.33 |

Why does a **52.28 kWh** element change imports by only **24.00 kWh**? It replaces some of the heat supplied by the water heater's compressor, saving 28.14 kWh at that heat pump. Cylinder and pipe gains also feed back into the thermal calculation. In this example, space heating uses about 0.14 kWh less. The result depends on the equipment and weather.

In each period, add the heat pump's electrical consumption and any element consumption to recover the hot-water electricity total. The cylinder receives heat from the outdoor air as well as electrical work. You can check its heat balance independently in Wh using the fields of `tankCharge`.

```text
suppliedCharge = deliveredDraw + signedStandingLoss + capSink + storedEnergyChange
```

The compact declaration requires `installation.domesticHotWater.backup`. Set it to `'NONE'` only for equipment without an element. An installed element requires its full data, including its programming, control and nominal power. In the expanded declaration, the assembly and tank must agree on generator identity and backup. Declare `productionType` on the tank alone. The hot-water setpoint is fixed at 55 °C by Eq. 1948. An omitted backup or an extra setpoint field is an input error.

## What the sources establish

The following references are to Annexe III of the arrêté du 4 août 2021.

| Question | Reading used here |
| --- | --- |
| Which tank is installed? | §9.14.3.1.1 Table 292 lists type 0 « Base seule » and type 1 « Base et appoint intégré » and names the chauffe-eau thermodynamique among the systems modelled. Under §9.9.3.1 a single injection divides 200 L into four equal 50 L zones. |
| Does hot water interrupt heating? | §8.23.3.7 introduces priority « Dès lors qu'un générateur thermodynamique intègre plusieurs modes ». Here each unit serves one function. Charging the cylinder uses none of the floor heat pump's available time. |
| Why is there consumption between charges? | §8.23.3.6.1 and Eq. 1324 define the auxiliary power at zero load. The model includes that power in hot-water electricity during programmed hours. The `idleAuxiliary` field is already included in `auxiliary`. |
| Can a performance test tell us whether an element exists? | §9.22.1 models the cylinder, generator and exchanger separately. §9.22.1.1 excludes tests with backup operation from IdCET. The installation still needs an independent declaration of any fitted element. |

This route keeps fixed single-flow extraction, no cooling or ceiling fans and no space-heating backup. It retains the [existing water-heater model](../src/method/simulation/thermodynamic-water-heater-tank-hour.ts), including the conventional controller start, a 23 °C indoor cylinder ambient and the selected condenser conductance convention from the 2012 method (Eq. 1497). The integrated element, if present, acts after the base charge and standing loss is counted once. These examples use synthetic weather and have no official numerical validation.
