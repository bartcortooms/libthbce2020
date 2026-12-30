# Heating with the air that ventilation removes

Extract ventilation blows air at about 20 °C out of the home all year. Some heat pumps take their heat from that air and give it to the radiators or the floor, and to a tank for hot water. The method has a chapter of its own for them, §§16.6 and 16.7 of Annexe III, and the library calculates them for DH and Cep. Bbio does not depend on them. A machine that only heats water has [another guide](extract-water.md).

There is little air: about 120 m³/h in the example. So such a machine is small, and it often needs an electric heater behind it. Some machines add outdoor air when it is between −5 and 10 °C outside, up to 350 m³/h together. They then have more air, but colder.

## An example

`exampleExtractHeatPump()` is the `air-water` house of the [other examples](houses.md) with a machine that adds outdoor air, and an electric heater of 3 kW behind it. All its values are invented and round. They belong to no product.

```js
import { compile, exampleExtractHeatPump, simulate, siteOf, teachingClimate } from 'libthbce2020'

const mixed = exampleExtractHeatPump()
// The same machine without outdoor air, so without the tables for the mixture.
const alone = structuredClone(mixed)
const { hp } = alone.installation
hp.extractedAir.addsOutdoorAir = false
delete hp.heating.performanceOfMixture
delete hp.ecs.performanceOfMixture

for (const house of [mixed, alone]) {
  const report = await simulate(compile(house, teachingClimate(siteOf(house))), { hours: 'all' })
  const { heating, ecs } = report.finalEnergy.detail.annual.electricity.consumed
  const byPump = report.hours.energy.reduce((sum, hour) => sum + hour.airWater.suppliedWh, 0)
  console.log(report.cep.value, heating / 1000, ecs / 1000, byPump / 1000)
}
```

| In the synthetic year | Adds outdoor air | Extracted air alone |
| --- | ---: | ---: |
| Heat for the rooms from the heat pump | 2,227 kWh | 3,122 kWh |
| Electricity for heating, with the electric heater | 2,170 kWh | 1,629 kWh |
| Electricity for hot water | 1,215 kWh | 1,032 kWh |
| Cep | 122.3 | 100.4 |

Bbio is 109.7 and DH 1,770 °C·h in both, as in the house with a heat pump on outdoor air.

**More air is not better in this example.** The mixture is 8.8 °C on average. The tables of the method then lower the power by about 30 % from what was measured at 15 °C, and the electric heater does the rest. The outcome depends on these teaching values.

**The second column may be too good.** The method gives no lowest temperature for the air behind this machine, so the small flow never limits its heat. We follow the text ([AMB-375](interpretations/heat-pumps.md#a-heat-pump-on-extracted-air)).

## Declare it

Take a house with a heat pump on outdoor air for heating and hot water, change the `kind` of the installation and give another `hp`. The tank, the radiators or the floor, the pipes, the controls and the electric backups stay as they were.

| On outdoor air | On extracted air |
| --- | --- |
| `SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK` | `SHARED_EXTRACTED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK` |
| `SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK` | `SHARED_EXTRACTED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK` |

| Field of `hp` | Meaning |
| --- | --- |
| `heating.performance`, `ecs.performance` | COP and electric power with **extracted air at 20 °C** |
| `heating.performanceOfMixture`, `ecs.performanceOfMixture` | The same with a **mixture at 15 °C**, only for a machine that adds outdoor air |
| `heating.idleRatio` | Power at rest, as a share of the power at the reference point for heating. The default is 0.02 |
| `heating.compressor.continuous` | The lowest load at which the machine runs without a stop, and its COP there against that at full load. The compressor always has a variable speed |
| `limits` | The lowest temperature of the air **before** the machine and the highest one of the water, or `NONE` |
| `extractedAir.addsOutdoorAir` | Whether the machine adds outdoor air |
| `extractedAir.outsideDuctResistanceM2KPerW`, `extractedAir.ductAmbientReductionFactor` | Insulation of the ducts outside the heated rooms, and b of the space around them: 1 outdoors, 0 as warm as the rooms |
| `extractedAir.systemId` | The extraction that feeds the machine, only in a house with [several](ventilation.md#two-or-more-extraction-systems) |

A performance is one of three. `MEASURED` has a value for each temperature of the water: for heating 32.5 °C, then also 42.5, 51, 23.5 and 60 °C in that order of need, and for hot water 45 °C first. Write them from cold to warm. `DECLARED_COP` has one COP without a test, of which 0.8 counts. `SOURCE_DEFAULT` takes the COP and the power of the method. There are no fields for air at other temperatures ([AMB-374](interpretations/heat-pumps.md#a-heat-pump-on-extracted-air)).

A home of more than 200 m² needs an electric heater behind the machine, because p. 1448 asks for it.

## What happens in an hour

1. **The air.** It starts at the temperature of the rooms at the end of the hour before. It mixes with what leaks into the ducts, loses heat where they run outside the heated rooms, and gains 80 % of the electricity of the fan as heat.
2. **Outdoor air.** If the machine adds it and it is between −5 and 10 °C outside, the flow is filled up to 350 m³/h.
3. **The machine.** Its COP and power come from the tables for extracted air or for the mixture. It heats the tank first and the rooms in the time that is left, as [on outdoor air](air-water-hour.md).

In the fifth hour of the example it is −0.9 °C outside. The extracted air has 15.1 °C and is 39 % of the flow, so the machine gets air of 5.3 °C. It gives 2,352 of the 3,373 Wh that the radiators ask, with 855 Wh of electricity, and the electric heater gives the rest.

`hours.energy[i].extractedAirSource` has these temperatures as `extractedC` and `sourceC`, and the part of outdoor air as `outdoorShare`. `airWater` has the machine.

## What is left out

- **Several machines for a building.** The chapter is for one machine in each home.
- **Ventilation with a heat exchanger.** It leaves too little heat in the air, and a study with both is refused.
- **Cooling with this machine.**
- **The second calculation in Rust.** [It](fast.md) refuses this machine.

A [study file](rsee/dh-cep.md) with a machine on extracted air alone can be read. One with a mixture is refused, because we have no file that shows where its second table stands.

The [choices](interpretations/heat-pumps.md#a-heat-pump-on-extracted-air) are AMB-374 to AMB-379. Tests compare every formula of the chapter with the [specification](../spec/README.md).
