# What changes when a shutter closes?

Compare the south window of two identical [teaching houses](houses.md). One has bare sliding windows. The other has manual exterior roller shutters. Both use the same synthetic year.

```js
import { compile, exampleHouse, exampleShading, simulate, siteOf, teachingClimate } from 'libthbce2020'

const bare = exampleHouse('electric')
const weather = teachingClimate(siteOf(bare))
for (const house of [bare, exampleShading()]) {
  const model = compile(house, weather)
  const result = await simulate(model, { indicators: ['bbio'], hours: [0, 12, 4000] })
  if (result.bbio.status !== 'computed') throw new Error(JSON.stringify(result.bbio))
  console.table(result.hours.bbio.map(row => {
    const south = row.groups[0].bays.find(bay => bay.orientation === 'S')
    return {
      house: house.id, hour: row.hour, sunWm2: south.irradianceWm2,
      closure: south.shade?.rprot, shortwaveW: south.fs1W,
      transmissionWK: south.transmissionWK, openM2: south.opening?.actualM2
    }
  }))
}
```

At UTC index 12, the 6 m² south window receives about 459.4093 W/m². The shortwave transmission factor is 0.45 for the bare window and 0.02 with the shutter fully closed. The manual controller gives a 20% closure share. Check the transmitted shortwave power and the window conductance by hand (Annexe III, Eqs. 210, 214 and 219).

```text
bare Fs1     = 6 × 459.4093 × 0.45                      ≈ 1240.41 W
shaded Fs1   = 6 × 459.4093 × (0.8 × 0.45 + 0.2 × 0.02) ≈ 1003.35 W
shaded H     = 6 × (0.8 × 1.35 + 0.2 × 1.12)            = 7.824 W/K
```

At hour 0 the shutter still changes the conductance in darkness. Its 75% closure reduces the south window's conductance from 8.1 to 7.065 W/K. At hour 4000 compare all four closure shares to see the effect of orientation. Then [compare the annual impacts](shading.md) on heating, cooling, lighting and electricity.

## Read the Th-B observations

- `bayIndex` is the position in the expanded `building.envelope.windows` array. Use this index for exact matches within a declaration. Separate bays can share a `bayId`. `orientation` is a compass code or degrees clockwise from south.
- `irradianceWm2` and `illuminanceLux` are incident plane totals after masks and any buffer effects. Sum `fs1W + fs3W` across the group for the bay gains distributed to the air, surface and mass nodes. Sum `fs2W + ftvcW` for `flows.glazingReemissionW`. The latter includes signed cold-sky exchange. See the [hourly heat balance](bbio.md).
- `shade` appears when a movable protection is present. For manual shutters, `uApShare` equals `rprot`. Automatic control can use a different share for the protected U value (Eq. 211). `transmissionWK` excludes separately modelled roller boxes. An optional second protection affects light only through `rprot2ForLight`.
- `opening` appears on eligible openable bays. It includes the bay’s own noise class, Table 42 coefficient `cpr` and opening ratio `rouv`. The requested area is `rouv × maximumM2`. For this class 1 shutter the opening cap is `maximumM2 × (1 − 0.9 × rprot)`. `actualM2` is the smaller area (Table 40, Eqs. 238–240 and 248–250). A zero request records a closed hour. Fixed glazing omits the opening record.

## Follow the same window in Th-D

A shutter can reduce sun during the day and restrict fresh air at night. The summer calculation keeps both effects on the same `ComfortBayHour` record. Th-D requires unique bay IDs and reports the range of possible temperature-control states in place of Th-B's single `rouv`. Find the first hours in which the shutter limits the south window of the teaching house during a two-day hot spell.

```js
import { compile, exampleShading, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleShading()
const model = compile(house, teachingClimate(siteOf(house)))
const hours = Array.from({ length: 48 }, (_, index) => 4920 + index)
const report = await simulate(model, { indicators: ['dh'], hours })
if (report.dh.status !== 'computed') throw new Error(JSON.stringify(report.dh))
const south = report.hours.comfort.map(h => {
  const bay = h.bays.find(window => window.orientation === 'S')
  const { opening, shade } = bay
  return {
    hour: h.hour, previousMaxC: h.previousDayMaxOperativeC,
    lux: bay.illuminanceLux, closure: shade.rprot, transmittedW: bay.fs1W,
    requestedM2: opening.requestedLowerM2, capM2: opening.effectiveMaximumM2,
    actualM2: opening.actualM2, modExt: opening.modExt,
    outdoorC: h.outdoorC, operativeC: h.operativeC, dh: h.degreeHours
  }
})
console.table(south.filter(row => row.requestedM2 > row.capM2).slice(0, 4))
console.table(south.filter(row => row.hour === 4932))
```

At UTC index **4920**, the sun is down. The 6 m² south window slides open over 40% of its area, so the unobstructed maximum is 2.4 m². Its temperature control and occupancy request 1.2 m². With the shutter 70% closed and 10% air passage through the closed part, Eq. 239 gives a cap of 2.4 × (0.3 + 0.7 × 0.1) = **0.888 m²**. The smaller of request and cap becomes the actual opening. The group’s `openingFlowM3PerHour` uses all eligible openings together. A single bay area does not determine the airflow.

At **4932**, the same bay sees about 50,995 lux. It is 77.65% shaded, transmits 285.32 W of shortwave heat and admits no air. The 0.723 m² cap still leaves room to open. Inspect `opening.modExt` to see why the controller requests zero. Covering part of the window can affect both conductance and radiation even when the occupants keep it closed.

- The Th-D calculation uses the e-condition solar factors all year under Eq. 224. Th-B uses the c-condition factors. The two calculations also use different weather.
- `temperatureRatioLower` and `temperatureRatioUpper` describe the range of opening states still possible from the available history. `cpr` and `modExt` give noise and outdoor temperature moderation. The pre-cap area lies between `requestedLowerM2` and `requestedUpperM2`. When the two differ, the solver requires both endpoints to give the same physical opening or refuses that hour.
- A fixed bay has no `opening` object. An openable window that stays shut has `opening.actualM2 === 0`. A bare window has no `shade`. The solar and transmission readings already contribute to the group totals. Avoid adding them a second time.
- The [published profile and our hypotheses](comfort-comparison.md) use the same window controller. The previous day's maximum operative temperature may differ because the room experienced different gains and airflows. Read `previousDayMaxOperativeC` on the hour when a movable protection is present.
