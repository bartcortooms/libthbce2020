# Which flat needs the most heat?

Three 60 m² flats share a single residential zone. They have the same east-facing glazing, exterior wall area, inertia class and conventional ventilation. The ground-floor flat owns the slab. The top flat owns the roof. Compare them with the middle flat.

```js
import { compileBioclimatic, exampleCollective, simulate, siteOf, teachingClimate } from 'libthbce2020'

const flats = exampleCollective()
const weather = teachingClimate(siteOf(flats))
const model = compileBioclimatic(flats, weather)
const result = await simulate(model, { hours: [0, 1], ledger: true })
if (result.bbio.status !== 'computed') throw new Error(JSON.stringify(result.bbio))

const { sharedZoneBbio, needsOutputs } = result.bbio.detail
console.table(sharedZoneBbio.annualByGroup)
console.table(needsOutputs.groups.map(group => ({
  flat: group.groupId,
  points: group.annual.totalBbio,
  januaryHeatingKWh: group.monthly[0].energyWh.heating / 1000
})))
console.table(result.hours.bbio[0].groups.map(group => ({
  flat: group.groupId,
  transmissionW: group.flows.transmissionLossW,
  ventilationW: group.flows.ventilationLossW,
  heatingW: group.heatingW
})))
```

The [synthetic year](climate.md) gives about 111.3 Bbio points for the whole block. Try reducing `flats.building.envelope.roofs[0].uValue` from 0.16 to 0.12 W/(m²·K), then compile and run again. Compare the changes in each flat. Use `groupId` to match observations because airflow can change the calculation order.

## Check the inputs by hand

- The standard collective occupancy convention assigns 90% of 180 m² to dwelling activity. That gives 54 m² per dwelling in the occupancy calculation (Annexe III, Eqs. 33–34). The declared habitable reference area stays 60 m² per group and 180 m² overall.
- Each three-room flat has a kitchen, one bathroom and a separate WC. The base flow is 45 + 30 + 15 = 90 m³/h. Kitchen boost raises it to 150 m³/h. Weighting 154 hours at base and 14 at peak gives 95 m³/h per flat. Check `result.bbio.detail.indicativeAirflow.groups` for the resulting supply and extraction rates (arrêté du 24 mars 1982, arts. 3–4 and FAQ RE2020-006).
- For [Bbio](bbio.md), sum energy in Wh across the three flats. Multiply heating and cooling by 2 and lighting by 5. Divide the weighted sum by 180,000 for the building score.

## Where the engineering assumptions enter

The example uses a fictitious Hall to mix air between the flats. It has no reference area or humidity history of its own. Each hour uses the current donor temperatures and preceding donor humidity ratios (AMB-078). The zone has one indoor pressure, at its floor, so the altitude of the site drives no air between the flats (AMB-170). The initial ratios of 4, 6 and 8 g/kg are explicit classroom assumptions (AMB-039). Inspect `sharedZoneBbio.finalHumidity` for the three end-of-year values in kg/kg.

The [editable declaration](../src/collective.ts) uses fixed glazing, no separate exterior air inlets and ideal junctions with no thermal bridges. It illustrates the Th-B balance. The geometry, products and starting states are invented. The result carries no official reference or compliance claim.
