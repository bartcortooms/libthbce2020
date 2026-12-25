# How much heat does the house need?

For the [heated floor example](floor-cooling.md), follow the heat from the rooms back to the equipment. The three fields in `heatingNeed` are **thermal energy in Wh**. They describe the same hour, month or year at different points in the system.

| Field | What it measures |
| --- | --- |
| `usefulRoomWh` | Heat the rooms need after the effective heating season and controls are applied. The hourly `usefulHeatingWh` gives the same number. |
| `floorBackLossWh` | Additional heat lost through the back of an integrated floor. Zero for wall radiators and the supported emitters without back loss. |
| `emitterRequestWh` | Sum of the first two fields. This is the heating request at the emitters used for the Th-C heating need, before distribution losses. |

Suppose the rooms need **900 Wh** in one hour. If the floor loses 10% of the energy entering it, the emitter requests 900 / (1 − 0.10) = **1,000 Wh**. The back loss is 100 Wh. If the pipes lose another 40 Wh, the generator sees 1,040 Wh of fresh demand. With 60 Wh of unmet demand from the previous hour it receives a request for 1,100 Wh. Only **1,000 Wh** contributes to the heating need for this hour. The electricity or fuel consumed to heat the water is a separate calculation.

## Run the comparison

```js
import { compile, exampleFloorCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleFloorCooling()
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['finalEnergy'], hours: [0, 1, 2] })
if (report.finalEnergy?.status === 'computed') {
  const { heatingNeed } = report.finalEnergy.detail
  const bCh = need => need.emitterRequestWh / 1000 / house.geometry.shabM2
  console.log('Annual heating need in kWh/m²', bCh(heatingNeed))
  console.table(report.months.map(({ month, finalEnergy }) => ({
    month, ...finalEnergy.heatingNeed, kWhPerM2: bCh(finalEnergy.heatingNeed)
  })))
  console.table(report.hours.energy.map(({ hour, heatingNeed, services }) => ({
    hour, ...heatingNeed, generatorFreshWh: services.heating.freshWh,
    withCarryWh: services.heating.requestedWh, deliveredWh: services.heating.suppliedWh
  })))
}
```

Changing the hour selection affects only the rows returned. The full-year and monthly balances remain available through `report.finalEnergy.detail.annual.heatingNeed` and `report.finalEnergy.detail.monthly[i].heatingNeed`. When several generators serve the same group, the model counts the group's request once, before splitting it among the generators.

## Reading the method

The references below use the arrêté du 4 août 2021, Annexe III. The calculation uses the [existing hourly heat balance](../src/method/core/thermal-model/thc-heating-step.ts).

1. **Room and floor.** §§8.1.3.5–6 apply the effective heating authorisation. §8.1.3.1.5 Eq. 795 sets the floor loss fraction to `Ri × Ue` for the integrated ground slab. §8.1.3.7 Eq. 810 gives « les énergies requises … par l'émetteur » in Wh. With a single full-share heating emitter, divide useful heat by one minus the loss fraction. §8.1.3.9 Eq. 824 sums emitter demands for the group.
2. **Emitter and distribution.** §4.6.3.1.3 calls `Q_sys_ch` the need « au niveau de l'émission ». §8.8.3.2.3 Eq. 880 then adds pipe losses. §13.4.2 Table 337 and §13.4.3.1.2 Eq. 2498 sum heating needs « aux bornes des émetteurs du groupe ». The implementation reads §13's `Q_req,ch` for each emitter as the request called `Q_sys_ch` in §8. This interpretation follows the boundary and the matching sum in Eq. 824. The text changes symbols without printing a direct equality. Eq. 2499 separately identifies generation-entry needs, « pertes de distributions incluses », for the season calculation.
3. **Month and year.** §13.2.2 Table 332 lists the emitter-boundary input in Wh and the monthly output in kWh/m². §13.2.3.2 uses habitable area (SHAB) for housing. Eq. 2418 divides the monthly emitter sum by the reference area. Dividing by 1,000 converts Wh to kWh. Eqs. 2438 and 2470 weight the zone and building by reference area, leaving `O_B_Ch_mois` unchanged for this single-group house. Eqs. 2427, 2459 and 2490 sum unrounded months for `O_B_Ch_annuel`.

When checking the notation, the two description cells under « Sorties par émetteur » in §8.1.2 Table 81 reverse the heating and cooling labels. Eq. 810 assigns positive heating demand to `Q_sys_ch`. §§8.7.2 and 8.8.2 Tables 95 and 97 identify the same heating quantity at the inlet to the distribution calculation.

These installed-system Th-C diagnostics leave generator delivery and imports unchanged. Bbio uses a conventional emitter in Th-B. The teaching example has no official numerical validation.
