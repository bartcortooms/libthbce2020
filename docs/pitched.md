# Where does the heated volume end?

Both houses have the same roof profile, two heated floors, 76 m² of habitable area, 13 m² of windows and electric wall panels. In `examplePitched()` the upstairs rooms reach the ridge. In `exampleAttic()` an insulated horizontal ceiling separates them from an unheated attic. The roof remains insulated in both examples.

```js
import {
  compile, exampleAttic, examplePitched, indicators, inspectDrawing,
  simulate, siteOf, teachingClimate
} from 'libthbce2020'

const homes = [examplePitched(), exampleAttic()]
const climate = teachingClimate(siteOf(homes[0]))
for (const home of homes) {
  const view = inspectDrawing(home)
  if (view.status === 'invalid') throw new Error(JSON.stringify(view.reasons))
  console.table(view.surfaces)
  console.table(view.geometry.pitchedRoof.slopes)
  const report = await simulate(compile(home, climate))
  for (const name of indicators) {
    const result = report[name]
    if (result.status === 'computed') console.log(home.id, name, result.value, result.unit)
    else console.log(home.id, name, result)
  }
}
```

## Check the section by hand

The 9 × 5.4 m exterior plan has 300 mm walls. Each interior floor measures 8.4 × 4.8 = 40.32 m². Each has a separate declaration of 38 m² habitable area after deductions. The ground floor has 2.5 m of air and a 300 mm solid floor above it.

The ridge runs east to west. In section the roof rises 5 units for every 12 horizontal units. That gives a 13-unit slope length. A 300 mm roof layer measured perpendicular to the slope reduces the interior ridge height by 300 × 13 / 12 = 325 mm. Measured from the upper floor, the inside ridge height is 4.125 − 0.325 = 3.8 m. A 2.4 m half-span gives 1 m of rise and 2.6 m of slope.

| Quantity | Heated gable | Unheated attic |
| --- | ---: | ---: |
| Mean upstairs height over habitable area, declared | 3.3 m | 2.5 m |
| Heated air volume | 233.856 m³ | 201.6 m³ |
| Area of opaque walls after deducting windows | 131.72 m² | 119 m² |
| Upper heat transfer area | 43.68 m² of slopes | 40.32 m² of ceiling |
| Upper surface heat transfer coefficient, excluding bridges | 6.99 W/K | 4.84 W/K |

The heated slopes transfer heat across 2 × 8.4 × 2.6 m², each at U = 0.16 W/(m²·K). The ceiling has the same U-value. Its 200 mm thickness leaves a 100 mm strip of attic wall below the interior eaves. The attic's enclosing area includes both slopes, both gables and this strip, giving 43.68 + 4.8 + 2.64 = 51.12 m². With both boundaries insulated, the ratio 40.32 / 51.12 and the declared ventilation coefficient of 3 W/(m²·K) select **b = 0.75** in Annexe IV §1.5.2, Table 5. The ceiling contributes 40.32 × 0.16 × 0.75 W/K. Inspect `model.derived.atticB` on the compiled attic study to see the factor.

## An example run

These rounded values use the synthetic teaching climate, invented product data and declared start conditions in the [example inputs](../src/pitched.ts). They illustrate the comparison and carry no certification.

| Annual result | Heated gable | Unheated attic |
| --- | ---: | ---: |
| Bbio in points | 114.11 | 103.57 |
| DH in °C·h | 1,849.9 | 1,736.7 |
| Imported final energy in kWh | 5,768.4 | 5,405.3 |
| Cep in kWh of primary energy per m² | 184.47 | 173.48 |
| Cep,nr in kWh of non-renewable primary energy per m² | 184.47 | 173.48 |

The attic case imports about 363 kWh less over the synthetic year. Several things change together, including the heated volume, exposed walls, solar reception and roof junctions. To isolate one variable, start with two fresh calls to `exampleAttic()`, change only the ceiling U-value and its attribution in one, and run both with the same climate. Keep both boundaries in the declared insulation classes. The [drawing guide](drawing.md) explains how to inspect the individual faces, windows and junction lengths.
