# Hot water from the air that ventilation removes

Extract ventilation blows air at about 20 °C out of the house all year. Some heat pump water heaters take their heat from that air instead of from outdoor air. The library calculates one for a house, in DH and in Cep. Bbio does not depend on it.

[`exampleExtractWater()`](../src/extract-water.ts) is the electric house of the [other guides](houses.md) with such a water heater in place of its electric tank. The values of the machine are teaching values and belong to no product on sale.

```js
import { compile, exampleExtractWater, simulate, siteOf, teachingClimate } from 'libthbce2020'

const extracted = exampleExtractWater()
// The same machine on outdoor air. Its COP and power are those of the tables of the method at 7 °C instead of 20 °C.
const outdoor = structuredClone(extracted)
const { generator } = outdoor.installation.domesticHotWater
generator.upstreamSource = 'EXTERIOR_AIR'
delete generator.extractedAir
generator.performance = { kind: 'DECLARED_COP', declaredCopPivot: 2.88, absorbedPowerPivotW: 265 }

const climate = teachingClimate(siteOf(extracted))
for (const house of [extracted, outdoor]) {
  const report = await simulate(compile(house, climate))
  if (report.finalEnergy.status !== 'computed') throw new Error('Expected a complete year')
  const { thermodynamicWaterHeater } = report.finalEnergy.detail.annual
  console.log(report.cep.value, report.dh.value, thermodynamicWaterHeater.consumed / 1000, thermodynamicWaterHeater.hoursLimitedByExtractedAir)
}
```

In the synthetic year, with Bbio at 109.66 points for all three:

| Hot water | Electricity for hot water (kWh) | Cep and Cep,nr (kWhep/m²) | DH (°C·h) |
| --- | ---: | ---: | ---: |
| Electric tank of 200 L (`electric`) | 1,859.8 | 183.7 | 1,748 |
| Heat pump on outdoor air | 951.9 | 154.4 | 1,768 |
| The same heat pump on extracted air | 832.2 | 150.8 | 1,768 |

The outdoor air of this year is 13.0 °C on average, and the extracted air 19.8 °C when it reaches the machine.

## What happens in an hour

1. **The air.** It starts at the temperature of the rooms at the end of the hour before. It mixes with what leaks into the ducts, loses heat where they run outside the heated rooms, and gains 80 % of the electricity of the fan as heat.
2. **The machine.** Its COP and power come from a table of its own, with extracted air from 5 to 30 °C.
3. **The limit.** There is only so much heat in the air. If the machine may not cool it below `lowestOutletC`, that sets the most heat it can give. In the example this is so in 124 of the 3,192 hours with heat.

`hours.energy[i].storage.extractedAir` has the temperature and the flow of the air in each hour, and says whether they limit the heat. `hoursLimitedByExtractedAir` counts those hours in the months and the year.

With too little air or air that is too cold the machine gives no heat. If the tank then stays below 55 °C for more than a week, the calculation stops and says so.

## Declare it

Flow, leaks, duct area and fan come from `ventilation`. In `installation.domesticHotWater.generator`:

| Field | Meaning |
| --- | --- |
| `upstreamSource` | `EXTRACT_AIR` |
| `performance` | COP and electric power with **extracted air at 20 °C** and water at 45 °C. A value for outdoor air at 7 °C does not belong here. Take the values at the mean flow of the house. If the tests were done at other flows, interpolate between them. |
| `extractedAir.lowestOutletC` | The lowest temperature of the air behind the machine, or `NONE` |
| `extractedAir.outsideDuctResistanceM2KPerW`, `extractedAir.ductAmbientReductionFactor` | Insulation of the ducts outside the heated rooms, and b of the space around them: 1 outdoors, 0 as warm as the rooms. The method has no default for either. |
| `extractedAir.system` | The `id` of the extraction that feeds the machine, only in a house with [several](ventilation.md#two-or-more-extraction-systems) |
| `extractedAir.source` | Where these values come from |
| `limits.minimumOutdoorAirC` | The lowest temperature of the air **before** the machine. The name is older than this use. |
| `ducting` | `NON_DUCTED`: the machine adds no fan power to that of the ventilation |

Extraction can have a fixed flow or be controlled by humidity. `compile` refuses:

- ventilation that only blows air in, because nothing is extracted;
- balanced ventilation, because the text leaves open whether the machine gets the air before or after the heat exchanger;
- a machine with fan power of its own (`DUCTED`);
- more than the one pair of COP and power: a whole table of measurements is not read for this machine.

`importRseeEnergy` [reads such a machine](rsee/dh-cep.md#import-the-installation-for-cep) from an RSEE file, with electric heaters in the same homes. In a building with several of them, each machine gets all the air of its ventilation unit, also when several stand on one unit. That is how the equation is printed. The same air can then give its heat more than once, so Cep may be a little too favourable ([AMB-213](interpretations/water-heaters.md#water-heater-on-extracted-air)).

## What the method leaves out

- **Humidity.** Water that condenses from the extracted air gives heat too, and ice on the cold side costs electricity. The method calculates neither.
- **The flow.** The machine changes nothing in the ventilation of the house.
- **Electricity at the limit.** When the air limits the heat, the machine still counts as working at full power. A real one would probably use less. In the example the Cep would be 150.6 instead of 150.8. With `lowestOutletC` at 10 °C it would be 150.5 instead of 158.0.

[AMB-171 to AMB-176](interpretations/water-heaters.md#water-heater-on-extracted-air) give the readings with their pages and how sure we are.
