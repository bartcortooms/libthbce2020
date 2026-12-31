# What changes when the heat comes from the ground?

A heat pump on outdoor air works hardest when the air is coldest. A few metres down, the ground hardly notices the winter. A ground-source heat pump uses that, but it needs a pump to move water through the ground, and it cools the ground around its pipes while it runs.

`exampleGroundSource()` is the `air-water` house of the [other examples](houses.md) with such a machine. The radiators, the 200 L tank, the building and its use are the same. All values of the machine and of the ground are invented and round. They belong to no product and no site.

## The same house on air and on ground

```js
import { compile, exampleGroundSource, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

for (const house of [exampleHouse('air-water'), exampleGroundSource()]) {
  const report = await simulate(compile(house, teachingClimate(siteOf(house))), { hours: 'all' })
  const { heating, ecs } = report.finalEnergy.detail.annual.electricity.consumed
  console.log({ bbio: report.bbio.value, dh: report.dh.value, cep: report.cep.value, heatingKWh: heating / 1000, hotWaterKWh: ecs / 1000 })
}
```

These two houses do not compare fairly: the machine on air has no test results and the one on the ground has. The method lowers the COP of a machine without test results. So the table compares them twice, each time with the same kind of data on both sides.

| Data of the machine | Source | Electricity for heating | For hot water | All uses | Cep |
| --- | --- | ---: | ---: | ---: | ---: |
| No test results, 1,750 W for heating and 1,450 W for hot water | Air | 2,014 kWh | 1,267 kWh | 3,610 kWh | 119.1 |
| | Ground | 1,459 kWh | 1,000 kWh | 2,788 kWh | 94.3 |
| Invented test results | Air | 1,296 kWh | 900 kWh | 2,525 kWh | 86.3 |
| | Ground | 1,001 kWh | 936 kWh | 2,266 kWh | 78.5 |

Bbio (109.7) and DH (1,770 °C·h) are the same in all four, because they do not depend on the source of the heat. The radiators and the tank also receive the same heat: 3,578 and 2,150 kWh.

**The difference depends on these two sets of teaching values.** The invented test results give both machines the same COP and power at the reference point of the method: a COP of 4.5 with 1,100 W and water of 32.5 °C, 3.5 with 1,400 W and water of 42.5 °C, and for hot water 3 with 1,500 W. That point is outdoor air of 7 °C for one machine and water of −1.5 °C from the ground for the other. The ground machine also has values for 3.5 °C, 5 and 4. Other machines can give a larger or smaller difference. With the invented test results, hot water even takes a little more from the ground than from the air: in summer the air is warmer, and the pump of the ground takes 139 kWh for hot water and 97 kWh for heating.

## Declare it

Take a house with a heat pump on air for heating and hot water, change the `kind` of the installation and give another `hp`:

| On air | On the ground |
| --- | --- |
| `SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK` | `SHARED_GROUND_WATER_HP_RADIATOR_INDIRECT_TANK` |
| `SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK` | `SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK` |

Everything else in the installation stays as it was: the tank, also outside the heated volume, the electric backup in the tank, the electric backup for heating, the circuit and the controls. It works in a compact house and in a [house of any shape](any-shape.md).

```js
hp: {
  source: 'where the values come from', basis: 'ACTUAL_DECLARATION',
  heating: {
    kind: 'GROUND_SOURCE_WATER_HEATING', identicalMachines: 1,
    compressor: { kind: 'ON_OFF', emitterTypology: 2 }, idleRatio: { status: 'SOURCE_DEFAULT' },
    limits: { selector: 'EITHER', minimumSourceC: -7, maximumWaterC: 55 },
    performance: {
      kind: 'MEASURED', waterTemperaturesC: [32.5, 42.5], sourceTemperaturesC: [-1.5, 3.5],
      cop: [[4.5, 5], [3.5, 4]], absorbedPowerW: [[1100, 1100], [1400, 1400]],
      performanceStatus: [['CERTIFIED', 'CERTIFIED'], ['CERTIFIED', 'CERTIFIED']]
    }
  },
  ecs: {
    kind: 'GROUND_SOURCE_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
    performance: { kind: 'DECLARED_COP', declaredCopPivot: 3, absorbedPowerPivotW: 1500 }
  },
  groundSource: {
    kind: 'WATER_CIRCUIT_IN_GROUND', source: 'study of the probes',
    minimumGroundC: 10, maximumGroundC: 12, coldestMonth: 2,
    thermalResistanceMKPerW: 0.1, totalLengthM: 100,
    coolingOfWater: { status: 'SOURCE_DEFAULT' }, pump: { control: 'ON_DEMAND', powerW: 50 }
  }
}
```

### The pipes in the ground

| Field | What it is |
| --- | --- |
| `minimumGroundC`, `maximumGroundC`, `coldestMonth` | The ground around the pipes in its coldest and warmest month, and the number of the coldest month |
| `thermalResistanceMKPerW`, `totalLengthM` | How hard it is for heat to reach one metre of pipe or probe, and the length of all of them |
| `coolingOfWater` | How much the water cools in the machine. The default of the method is 5 K |
| `pump.control` | `PERMANENT`, `ON_DEMAND` with the machine, or `ON_DEMAND_VARIABLE_SPEED` with its load, never below 30 % |
| `pump.powerW` | Only the part that the test results of the machine do not contain |

The method has no default for the temperatures, the resistance and the length, so the library asks for them. They come from the design of the probes.

**Vertical probes or a horizontal collector?** The method does not tell them apart. Both are a circuit with water and antifreeze and take the same fields. A horizontal collector lies near the surface, where the ground is colder in winter and warmer in summer, so its two temperatures lie further apart. (AMB-133)

The method does tell apart a circuit with **refrigerant in the soil**, without water and without a pump. That is `REFRIGERANT_PIPES_IN_GROUND`, with the same fields except `coolingOfWater` and `pump`. It has performance tables of its own.

### The machine

`performance` has three forms, for heating and for hot water:

- `MEASURED`: a table of test results. Its rows are temperatures of the heated water and its columns those of the source. One value is enough, the one at the reference point. The method sets which rows and columns come next, and the library names them when others are entered.
- `DECLARED_COP`: a COP without a test. The method counts 0.8 of it, up to a largest value.
- `SOURCE_DEFAULT_COP`: only the power is known.

| Table | Source °C | Heated water °C | Largest COP without a test |
| --- | --- | --- | ---: |
| Water from the ground, heating | −6.5, **−1.5**, 3.5, 8.5, 13.5 | 23.5, **32.5**, 42.5, 51, 60 | 3.7 |
| Water from the ground, hot water | −6.5, **−1.5**, 3.5, 8.5, 13.5 | 5, 15, 25, 35, **45**, 55, 65 | 3.7 |
| Refrigerant in the soil, heating | −4, 1.5, **4**, 6.5 | 23.5, **32.5**, 42.5, 51, 60 | 3.8 |
| Refrigerant in the soil, hot water | −4, 1.5, **4**, 6.5 | 5, 15, 25, 35, **45**, 55, 65 | 3.0 |

The reference point is in bold. These are the mean temperatures of the water on each side, not those of its inlet or outlet.

## Follow one hour

`report.hours.energy[n].groundSource` shows the ground in an hour:

1. `groundC` is the ground of that month. In the example it swings by 1 °C around 11 °C, so January has 11 − cos(30°) = 10.13 °C.
2. `fluidC` is the water that comes out. The heat of the hour before cools it. If the machine took 4,000 Wh, the water is 4,000 × 0.1 / 100 = 4 °C colder.
3. `sourceC` is what the performance table is read with: the mean of the water before and after the machine, 2.5 °C lower still.
4. `heatIntoGroundWh` is the heat of this hour, negative because the machine takes it out. It is the electricity of the compressor minus the heat that the machine gives, and it sets the temperature of the next hour.
5. `pumpHeatingWh` and `pumpEcsWh` are the electricity of the pump. They are already inside the electricity for heating and for hot water. A pump `ON_DEMAND` counts for a whole hour as soon as the machine runs in it.

The ground has no memory beyond that one hour. If the ground cools over years of use, that has to be in the temperatures that are entered.

## Cool the floor with the ground

In summer the ground is colder than the house. Its water can cool a heated floor without the compressor: an exchanger passes the cold to the water of the floor, and two pumps do the work. `exampleGroundCooling()` is the [house with a heated floor](floor-cooling.md) with the machine and probe above, and without its air conditioner.

```js
import { compile, exampleGroundCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'

const without = exampleGroundCooling()
delete without.installation.hp.groundCooling
for (const house of [without, exampleGroundCooling()]) {
  const report = await simulate(compile(house, teachingClimate(siteOf(house))))
  console.log({ bbio: report.bbio.value, dh: report.dh.value, cep: report.cep.value })
}
```

| | Without | With |
| --- | ---: | ---: |
| Bbio | 109.7 | 109.7 |
| DH | 1,770 °C·h | 200 °C·h |
| Electricity, distribution in the house (with the pumps for cooling) | 18 kWh | 64 kWh |
| Electricity, hot water | 937 kWh | 912 kWh |
| Electricity, all uses | 2,137 kWh | 2,160 kWh |
| Cep | 74.6 | 65.4 |

The house uses 22 kWh **more** electricity, and yet its Cep is lower. That is a rule, not a saving. The method adds a sum to the Cep of a house without air conditioning that gets warm, 9.9 here. With a DH below 350 °C·h the sum is gone. From electricity alone, Cep rises from 64.7 to 65.4.

**The ground decides how much it cools.** The same house with `minimumGroundC: 5` and `maximumGroundC: 17`, as near the surface, has a DH of 1,196 °C·h and a Cep of 75.9: the water of the ground is then often too warm for the floor.

Hot water takes less because the heat of the house warms the ground a little, and because it no longer pays for the pump of the ground alone. These are round teaching values. A larger floor or a colder probe gives other figures.

### What to declare

```js
hp: {
  // heating, ecs and groundSource as above
  groundCooling: {
    kind: 'THROUGH_EXCHANGER', source: 'design of the installation',
    supplyWaterC: 18, warmestGroundWaterC: 16,
    floor: { exchangeWPerK: 300, exchangeAtLowFlowWPerK: 230, nominalFlowM3PerHour: 0.9, shareFromBelow: 0.1 },
    exchanger: { exchangeWPerK: 800, groundFlowM3PerHour: 0.9 },
    pump: { control: 'CONSTANT_SPEED', powerW: 26 }
  }
}
```

| Field | What it is |
| --- | --- |
| `supplyWaterC` | Water that leaves for the floor, 15 to 25 °C. The control keeps it half a degree warmer |
| `warmestGroundWaterC` | The ground cools only while its water is colder than this. Lower than `supplyWaterC` |
| `floor.exchangeWPerK` | Heat that the floor takes up for each degree between the room and the water, for all cooled floors together |
| `floor.exchangeAtLowFlowWPerK` | The same at 30 % of the flow |
| `floor.shareFromBelow` | Share of the heat in the water that comes from below the floor, not from the room. With [heated floors on both storeys](floor-cooling.md#heated-floors-on-both-storeys) it is that of all floors together (AMB-631) |
| `exchanger` | Size of the exchanger, and the flow of the water of the ground through it |
| `pump` | The pump of the floor: `CONSTANT_SPEED`, `VARIABLE_CONSTANT_PRESSURE` or `VARIABLE_REDUCED_PRESSURE`. The pump of the ground is that of `groundSource` |

The method has no defaults for these. The pipes to the floor are those of `hydraulic.feeder`.

### When it cools

The ground cools the floor in an hour outside the heating season in which its water is colder than `warmestGroundWaterC`. The house asks for cold above 26 °C, or 30 °C while nobody is there. The floor gives what it can, which may be less than the house asks.

`hours.energy[n].groundSource.cooling` shows each hour of the energy year, and `hours.comfort[n].groundCooling` each hour of the DH year: the `permission`, the heat that was `neededWh` and `removedWh`, the flow and the temperatures of the water. `pumpGroundWh`, the share of cooling in the pump of the ground, is only in the first.

Hot water and cooling can use the ground in the same hour. Both get the same water, and what is left after one took heat and the other gave it sets the temperature of the next hour. The pump of the ground counts once.

### What to keep in mind

- **It is not air conditioning** for the method. The ceilings stay those of a house without it. (AMB-140)
- **Condensation is not calculated.** The method allows no water below 15 °C for that reason. In humid weather a real floor may need warmer water.
- **The set temperature is a choice.** One sentence of the method says 28 °C where the rest says 26 °C. With 28 °C the DH would be 374 °C·h. (AMB-138)
- **Refused:** refrigerant in the soil, radiators, a floor without an exchanger, and air conditioning or ceiling fans in the same house.

## What is left out

- **A buffer tank for heating.** The method can calculate one, as a second tank of the generation with layers, losses and a thermostat of its own (§9.14). The library cannot. The report says so among its assumptions. If a house has one, its losses are missing. (AMB-137)
- **Cooling with the compressor of the ground-source machine**, and cooling with the ground through radiators, cooled ceilings or cold air.
- **Ground water that is pumped up**, water loops and cooling towers. The library refuses them.
- **Heating without hot water, or hot water without heating**, from one ground-source machine.

## Where it comes from

The source is the arrêté du 4 août 2021, Annexe III, in the consolidated text of 19 March 2026.

| Question | Source |
| --- | --- |
| How warm is the ground this month? | §8.26, Eqs. 1408–1409, p. 920, and §8.27, Eqs. 1461–1462, pp. 933–934 |
| How cold is the water that comes out? | Eq. 1410, p. 920, and Eq. 1463, p. 934 |
| Which temperature does the machine see? | Eqs. 1427 and 1440, pp. 923 and 926. For refrigerant Table 245, p. 934 |
| How much does the pump use? | Eqs. 1441, 1444, 1445 and 1448, pp. 926–927 |
| Which service pays for the pump? | Eq. 1055, p. 687 |
| When and how much does the ground cool? | §8.31, Eqs. 1596–1645, pp. 971–988 |
| Where do the tables come from? | §8.23.3: pp. 772–773, 778–779 and 790–793, with Eq. 1238 on p. 763 |

The eight [choices](interpretations/heat-pumps.md#a-heat-pump-on-the-ground) are AMB-133 to AMB-140.
