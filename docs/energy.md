# Following a Th-C hour

Start with the same [example house](houses.md) and climate throughout an experiment. An `EnergyHour` is a snapshot from the physical Th-C calculation. It describes one hour in Wh. The first hour has index 0 and the last has index 8759. Calendar months run from 1 through 12.

After building the library, run this ES module to inspect the first three hours of the year.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['finalEnergy'], hours: [0, 1, 2] })
if (report.hours?.energy) {
  console.table(report.hours.energy.map(row => ({
    hour: row.hour,
    outdoorC: row.outdoorC,
    roomC: row.end.airC,
    idealWh: row.usefulHeatingWh,
    ...row.services.heating,
    electricityWh: row.electricityWh.heating
  })))
} else {
  console.log(report.finalEnergy)
}
```

Selecting three hours still runs the entire year. Try hours 743 and 744 to see the transition from January to February.

## Why can a warm room have an unmet heating request?

The [thermal step](../src/method/core/thermal-model/thc-heating-step.ts) solves for the **ideal** heat needed by the room. When heating is authorised, this is `usefulHeatingWh`. The emitters, distribution system and generators then determine what the installation requests and delivers. A shortfall appears in the service ledger. The temperature trace still describes the thermal solve with ideal emission, so use the ledger to find undersized equipment.

- `outdoorC` comes from the same weather hour as the solve. The `end` temperatures are in °C at the end of the hour. The `surfaceC` value is the network's fictive resolution node θs. The `operativeC` value includes the emitter drift correction. Humidity is kg of water per kg of dry air.
- `heatingTargetC` and `coolingTargetC` are the corrected control targets. Authorisation permits operation. The room can already be warm enough without a call for heating. An uncooled group has `coolingAuthorized: null` and omits the cooling target and service. A cooled group reports cooling energy as a positive magnitude.

Consider a heating system that needs 275 Wh in the room. With losses, the fresh request at the installation is 300 Wh. A previous hour had 50 Wh left unserved. The installation can now supply 320 Wh.

| Field under `services.heating` | Wh | Interpretation |
| --- | ---: | --- |
| `freshWh` | 300 | New demand |
| `requestedWh` | 350 | 300 + 50 carried over |
| `suppliedWh` | 320 | Heat supplied to the service |
| `remainingWh` | 30 | Unserved request at the close of the hour |

For a month, sum fresh demand and supplied energy separately. Read the closing shortfall from the **last** hour. Summing requests or remainders would count the same outstanding demand more than once.

The same four fields appear under `services.ecs` for domestic hot water (*eau chaude sanitaire*). The [water demand calculation](../src/method/core/thermal-model/dh-ecs-demand.ts) gives `ecsWaterWh` for mixed water at 40 °C under Annexe III Eq. 1693. The trace separates `ecsPipeLossWh`. With a cylinder, the service ledger measures the draw. Charging can consume electricity in a different hour.

## Why is more cold delivered than the Bbio asks for?

For the example house with a split unit (`exampleHouse('air-air')`), the cold that the machine delivers over a year is two to three times the cooling need of the [Bbio](bbio.md). Both figures describe the same house, weather, people and 26 °C setpoint. The regulation calculates them under different conditions. The Bbio judges the building with a conventional emitter and ventilation. Th-C judges it with the equipment that is installed.

The table starts from the Bbio need and replaces one condition after the other by that of Th-C. Night is 22:00 to 07:00 legal time. Figures are in kWh of cold a year, and the pages are those of Annexe III unless stated otherwise.

| Condition that changes | H2b, year | H2b, night | H3, year | H3, night | Prescribed on |
| --- | ---: | ---: | ---: | ---: | --- |
| Cooling need in the Bbio | 695 | 3 | 2,345 | 48 | |
| Windows stay shut in the cooling season. In the Bbio they open when that helps | +1,014 | +21 | +1,550 | +62 | p. 255, pp. 262–263, Annexe II p. 21 |
| The machine aims at 24.2 °C, because 1.8 °C is taken off for uneven and imprecise control. The Bbio takes off nothing | +479 | +24 | +752 | +89 | p. 513, p. 518 (Table 87), p. 521 (Eq. 800) |
| The hot-water tank and pipes warm the rooms | +185 | +13 | +270 | +41 | pp. 1333–1339, Annexe II p. 93 |
| 95 % of the cold goes to the air, not 50 % | −68 | +106 | −93 | +248 | p. 513, p. 517 (Table 86) |
| The machine starts again before people return | +24 | −18 | +53 | −44 | p. 559 (Table 93), p. 561 |
| Ventilation as installed, without the conventional heat recovery | −192 | −24 | −138 | −26 | p. 324, pp. 331–341 |
| Rules for the seasons, and heating before summer | +3 | +6 | −5 | +6 | p. 80, pp. 90–93, pp. 552–555 |
| **Cold asked of the machine** | **2,141** | **131** | **4,735** | **424** | |
| The 3 kW machine catches up later | 0 | +181 | 0 | +783 | p. 673 (Eq. 1015), pp. 681–682 |
| **Cold delivered** | **2,141** | **312** | **4,735** | **1,207** | |

With every condition of the table set to its Bbio value, the Th-C calculation gives the Bbio need again. Sun, internal gains, walls, thermal bridges and occupancy therefore add nothing to the difference. Rounded steps may miss a total by 1.

The order of the steps matters, since the conditions act on each other. Over all possible orders, shutting the windows adds between 557 and 1,163 kWh in H2b and between 846 and 1,760 in H3. The lower target adds between 466 and 915, and between 748 and 1,464. They are the two largest causes on average in both zones. These ranges are from version 0.10.0, whose windows opened 1 °C earlier ([AMB-217](interpretations/openings.md)). That moved the first two rows of the table by about 20 kWh, and no other.

**Why at night?** The rooms are calculated as if the machine could always give enough cold (p. 523). A demand above its real power is carried to the next hours. On a hot day a 3 kW machine is still catching up after 22:00. This changes when the cold is delivered, not how much over the year. Most of the night demand itself falls before midnight, when the walls are still warm and the windows stay shut.

The 1.8 °C is the default for a product without a certified value. A certified product can have a smaller correction (p. 517) and then needs less cold. The weather is that of the open typical years in [examples/weather](../examples/weather) for Tours (H2b) and Marignane (H3), not the conventional weather of the regulation. Another house or climate gives other figures.

## Where did the electricity go?

Read `electricityWh` for consumption and `importedWh` for grid purchases by use. Both include heating, cooling, hot water, lighting, ventilation auxiliaries, distribution auxiliaries and occupant mobility. Without solar production, grid purchases equal consumption. A gas or wood installation also reports `gasWh` or `woodWh`, and a heat network `networkHeatWh`, for the uses it serves. An electric pump can still run when the boiler burns gas.

Try a sunny hour in `electric-pv`. The [hourly allocation](../src/method/simulation/photovoltaic-self-consumption.ts) in Annexe III Eqs. 2519, 2527, 2529 and 2535 includes household appliances when sharing production. They stay outside the regulated electricity totals.

| Generated | Regulated load | Appliances | Self-consumed | Regulated imports | Appliance imports | Export |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 250 Wh | 400 Wh | 100 Wh | 250 Wh | 200 Wh | 50 Wh | 0 Wh |
| 700 Wh | 400 Wh | 100 Wh | 500 Wh | 0 Wh | 0 Wh | 200 Wh |

In the first example, the array covers half the 500 Wh combined load. Every regulated use draws half its energy from the grid. In the second, the 200 Wh surplus leaves the building. Annual grid purchases sum these hourly imports. A midday surplus cannot cancel a later night-time purchase.

Compare the same hour in the `electric` and `electric-pv` houses. The array should change grid purchases while leaving the room demand and consumption unchanged. To study primary energy per square metre, use the annual Cep result, which also accounts for energy carriers and any conventional cooling allowance.
