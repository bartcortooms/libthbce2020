# Which assumption changed the summer result?

A Th-D run has two independent choices. The **weather** supplies the outdoor year. The **comfort profile** selects the calculation made with that year. To isolate one choice, keep the other fixed. The default profile follows the published method and documented interpretations. The other three are experiments based on displayed results from version 2025.E1.0.0 of the RE2020 engine. None establishes full numerical agreement or certifies a design.

## Run a pair

```js
import {
  compile, exampleHouse, siteOf, teachingClimate, simulate,
  withComfortProfile, comfortProfileOf, compare
} from 'libthbce2020'

const house = exampleHouse('double-flow')
const study = compile(house, teachingClimate(siteOf(house)))
const options = { indicators: ['dh'], hours: [4811, 4812] }
const before = await simulate(study, options)
const after = await simulate(withComfortProfile(study, '2025.E1.0.0'), options)
console.table([before, after].map(report => {
  if (report.dh.status !== 'computed') throw new Error(JSON.stringify(report.dh))
  const noon = report.hours.comfort[1]
  return {
    profile: comfortProfileOf(report),
    degreeHours: report.dh.value,
    supplyKgPerS: noon.supplyKgPerS,
    opaqueW: noon.solar.opaqueSolarW,
    bridgeW: noon.solar.bridgeSolarW,
    occupied: noon.occupied,
    operativeC: noon.operativeC,
    limitC: noon.correctedComfortC
  }
}))
console.log(compare(before, after).changes.dh)
```

The example uses invented weather. Repeat with [local CSVs](climate.md) for a study at your site. The same compiled inputs and weather serve both runs. Temperatures, pressures, controls and water storage evolve independently from startup. A change to morning gains can affect an evening threshold crossing.

```sh
node bin/study.js --example double-flow --only dh
node bin/study.js --example double-flow --only dh --comfort-profile 2025.E1.0.0
node bin/study.js --example air-air --only dh --comfort-profile 2025.E1.0.0 --hours 0,1,4811,4812 --format hourly
```

## Read the profiles in order

Each row adds the change in the last column to the preceding row. Keep the same profile across designs in a [shortlist](choices.md).

| Profile | Th-D calculation |
| --- | --- |
| `published` | Select the summer opaque factor during adaptive comfort and use the published ventilation and bridge rules. |
| `2025.E1.0.0:opaque` | Use the winter factor Sf-c on ordinary opaque surfaces all year (DIV-008). |
| `2025.E1.0.0:solar` | Also apply Sf-c and horizontal irradiance to the entire length of each simplified linear bridge (DIV-004). |
| `2025.E1.0.0` | Also change the mechanical air mass conversions and the ambient used by a dedicated outdoor-air heat-pump water heater. |

**Opaque surfaces.** Annexe III §5.17.3.3, Eqs. 289–292, selects Sf-e inside the adaptive period. The comparison keeps the published validation, solar exposure and cold-sky calculation. Vegetated surfaces are outside the evidence for all three comparisons.

**Bridges.** Under §5.18 the simplified geometry has four vertical cardinal quarters. The comparison uses the full length times Sf-c times horizontal irradiance. Horizontal incidence gives no ground-reflected term. The simplified cold-sky term stays zero. Detailed bridges keep their declared orientations, masks and seasonal factors. The controlled simplified-bridge cases have equal factors, so they cannot distinguish the two seasonal choices on their own.

**Air.** The published pressure solve uses humidity-dependent densities under §5.6, Eqs. 131–133 and 154–157. In the full comparison, fixed double flow uses the signed group mass flows already calculated under §6.3, Eqs. 429 and 451, with dry air referenced to 20 °C and the previous supply and room states. Fixed single-flow extraction uses only the temperature factor of Eq. 132, referenced to 19 °C. For an extracted volume rate Q in m³/h, the signed rate in kg/s is `−Q × 1.2 × 292 / (273 + Tprevious) / 3600`. The model still solves the pressure balance. Leakage, weather, the heat capacity of moist air, window opening and the moisture balance remain active. The full comparison requires a fixed ventilation system.

**Hot water.** For a dedicated outdoor-air heat-pump water heater, the usual Th-D calculation carries the 23 °C indoor hot-water-only convention from §8.17.3.5.8 (AMB-062). The comparison uses 20 °C at startup and for the tank loss calculation in Eq. 1771. The 20 °C laboratory condition in §9.22.3.2.2 supplies no rule for annual operation. This choice is an observed equivalent, with limited evidence.

## Keep the evidence attached

- `withComfortProfile(study, profile)` returns a new study. Pass `'published'` to restore the usual calculation. The exported `declaration(study).installation.house.dh` carries a comparison in `comfortProfile`. The field is absent for the published method.
- Read `report.dh.detail.calculationBasis` for the scope. A comparison carries `wholeResultParity: false`. Use `comfortProfileOf(report)` to read the profile even if only Cep or Cep,nr was requested. It returns `undefined` when no computed measure contains a DH year.
- The choice can change the cooling addition in Cep and Cep,nr through DH. Th-B, the Th-C final-energy calculation and the [hour-counting rules](comfort.md) remain the same.
- The [known differences](validation.md#summer-comfort) vary widely with the house. Resist choosing a profile after looking at the target. For a method study, report the published value first and label every comparison separately.
