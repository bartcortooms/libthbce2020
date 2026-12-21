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

The same four fields appear under `services.ecs` for domestic hot water (*eau chaude sanitaire*). The [water demand calculation](../src/method/core/thermal-model/dh-ecs-demand.ts) gives `ecsWaterWh` for mixed water at 40 °C under Annexe III Eq. 1694. The trace separates `ecsPipeLossWh`. With a cylinder, the service ledger measures the draw. Charging can consume electricity in a different hour.

## Where did the electricity go?

Read `electricityWh` for consumption and `importedWh` for grid purchases by use. Both include heating, cooling, hot water, lighting, ventilation auxiliaries, distribution auxiliaries and occupant mobility. Without solar production, grid purchases equal consumption. A gas or wood installation also reports `gasWh` or `woodWh` for the uses it serves. An electric pump can still run when the boiler burns gas.

Try a sunny hour in `electric-pv`. The [hourly allocation](../src/method/simulation/photovoltaic-self-consumption.ts) in Annexe III Eqs. 2520, 2528, 2530 and 2536 includes household appliances when sharing production. They stay outside the regulated electricity totals.

| Generated | Regulated load | Appliances | Self-consumed | Regulated imports | Appliance imports | Export |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 250 Wh | 400 Wh | 100 Wh | 250 Wh | 200 Wh | 50 Wh | 0 Wh |
| 700 Wh | 400 Wh | 100 Wh | 500 Wh | 0 Wh | 0 Wh | 200 Wh |

In the first example, the array covers half the 500 Wh combined load. Every regulated use draws half its energy from the grid. In the second, the 200 Wh surplus leaves the building. Annual grid purchases sum these hourly imports. A midday surplus cannot cancel a later night-time purchase.

Compare the same hour in the `electric` and `electric-pv` houses. The array should change grid purchases while leaving the room demand and consumption unchanged. To study primary energy per square metre, use the annual Cep result, which also accounts for energy carriers and any conventional cooling allowance.
