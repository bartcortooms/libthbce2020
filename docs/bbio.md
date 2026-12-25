# Why did the house need heat in this hour?

Th-B measures heating, cooling and lighting needs under conventional controls. The house can have a cooling need even with no installed cooling system. With one, the machine [delivers more cold than this need](energy.md#why-is-more-cold-delivered-than-the-bbio-asks-for). The annual Bbio score expresses those needs in points. Use [Th-C](energy.md) for fuel and electricity consumption.

## Inspect two hours

This example runs the full year with invented [teaching weather](climate.md) and keeps only the first two hours. An envelope-only study from `compileBioclimatic` works with the same options.

```js
import { compile, exampleHouse, prepare, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['bbio'], hours: [0, 1], ledger: true })
if (report.bbio?.status !== 'computed') throw new Error(JSON.stringify(report.bbio))

const [first, second] = report.hours.bbio
const group = first.groups[0]
console.table([group.start, group.mean, group.end])
console.log(group.end.massC, second.groups[0].previousMassC)
console.table(report.hours.ledger.filter(line =>
  line.hour === first.hour && line.subjectId === group.groupId
))
```

`hour` indexes UTC weather from 0 to 8759. The conventional calendar converts it to `dayOfYear` and `hourOfDay` for occupation and setpoints. Hour 0 starts at 01:00 legal time. The declared initial mass supplies the first `previousMassC`. Each subsequent hour uses the preceding endpoint for that group.

## Follow the controller

1. **Free evolution.** The solver applies weather, ventilation and gains with zero emission. `freeOperativeC` describes the occupants' mean operative temperature and `freeSensedC` is the sensor reading. Both weight air and reconstructed mean radiant temperature equally in Th-B. The fictive `surfaceC` node enters the radiant reconstruction (Annexe III, Eqs. 369–371).
2. **Demand.** The [response matrix](response.md) gives `demandSlopeWK` in W/K for the whole group. Apply Eqs. 806–808 to the hourly targets. Both reported powers are nonnegative.

   ```text
   heatingBeforeSeasonW = demandSlopeWK × max(0, heatingSetpointC − freeSensedC)
   coolingBeforeSeasonW = demandSlopeWK × max(0, freeSensedC − coolingSetpointC)
   ```

3. **Season.** At 09:00 legal time the group controller updates authorizations using the calendar, occupied discomfort and recent needs before authorization (§4.6). If `heatingAuthorized` is false, `heatingW` is zero even when `heatingBeforeSeasonW` is positive. Cooling follows its own authorization.
4. **Actual step.** With heating or cooling engaged, compare `mean.operativeC` to the target. The `end` temperature can differ because the target applies to the hourly mean. In `flows`, positive storage charges the mass. Positive losses remove heat. `residualW` measures closure of the heat balance.

The ledger gives signed Wh with a source citation and attribution for each line. Each interval lasts one hour, so a group power in W contributes the same number of Wh. The ledger starts with produced gains and lists the glazing loss separately. The node inputs already include that deduction. Lighting heat is already included in internal gains.

## Replay the thermal step

```js
if (group.replay === 'kernel') {
  const replay = prepare(group.model).explain(
    { previousMassC: group.previousMassC }, group.inputs
  )
  console.log(replay.mean.airC, group.mean.airC, replay.flows.residualW)
}
```

The [three-node kernel](method.md) uses this hour's conductances and signed node powers, including emission. Expect small rounding differences between the two solvers. Groups marked `signed` have signed exterior conductances and `isolated` indicates an isolated mass. Use [`replayBbio(group)`](replay.md) to reconstruct all three cases. Replay covers one heat balance. Rerun the year to change weather, humidity, shading, ventilation or seasonal history.
