# Humidity-controlled ventilation

A humidity-controlled extract system (*VMC hygroréglable*) moves less air when the rooms are dry. The method does not calculate that. It takes the flows from a third-party evaluation of the system, such as an Avis Technique (Annexe III §6.2.3.1.1.2, p. 332). There are two ways to declare one:

- choose a layout from the [list](#layouts-in-the-list), for one product range;
- declare the values of the evaluation yourself, for any certified system and layout.

Bbio does not change with either: it uses the conventional flow of the wet rooms. DH and Cep do.

## Values of your own

This house has the values of four main rooms, one bathroom and one WC, copied from the evaluation. Compare it with fixed extraction.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const fixed = exampleHouse('electric')
const hygro = exampleHouse('electric')
hygro.scenario.actualEquipment.ventilation = 'HYGRO_SINGLE_FLOW'
hygro.ventilation = {
  kind: 'ASSESSED_HYGRO', type: 'HYGRO_B', basis: 'REFERENCE_EQUIPMENT',
  wetRoomInventory: fixed.ventilation.wetRoomInventory,
  evaluation: { document: 'Avis Technique 14.5/17-2266', version: 'V12', table: '31a', page: '54' },
  certificationReference: 'Certificate of the installed components',
  extract: {
    equivalentFlowM3PerHour: 61, peakFlowM3PerHour: 195, overrunFactor: 1.09,
    leakageClass: 'A', ducts: fixed.ventilation.extract.ducts
  },
  inlets: { kind: 'FIXED_EXTERIOR', moduleM3PerHour: 101.1, reverseFlowFactor: 1 },
  fans: { baseW: 7, peakW: 25, peakHoursPerWeek: 7, reference: 'Assumed fan, with timers in the kitchen and the WC' }
}

const climate = teachingClimate(siteOf(fixed))
for (const house of [fixed, hygro]) {
  const report = await simulate(compile(house, climate))
  console.log(report.bbio.value, report.dh.value, report.cep.value)
  console.log(report.assumptions.filter(({ inputPath }) => inputPath.includes('assessment')))
}
```

The second house prints the document, version, table and page of its values. The same declaration works with `compileShape`, and with every heating system except [two](#limits).

| Field | What to enter | Source |
| --- | --- | --- |
| `evaluation` | Document, version, table and page, as text. All four are required | p. 332 |
| `certificationReference` | The certificate of the components. Cdep of an evaluation holds for certified components only | Table 58, p. 338 |
| `extract.equivalentFlowM3PerHour` | Qvarepspec for this layout | p. 332 and note 4, p. 337 |
| `extract.peakFlowM3PerHour` | Qtemp of the kitchen and of every WC, also a bathroom with a WC, plus the hygiene flow of the other wet rooms: 30 m³/h for a bathroom from three main rooms, 15 below, 15 for another wet room | p. 332 |
| `extract.overrunFactor` | Cdep of the evaluation, for the installed fan unit | Table 58, p. 338 |
| `inlets` | Smea as the module, and r | Table 21, pp. 137–138 |
| `fans.peakHoursPerWeek` | 7 with a timer, 14 without. For linked controls add up the devices, or take the rule of the evaluation | Table 57 and note 3, pp. 336–337 |
| `fans.baseW`, `fans.peakW` | The powers of the fan, with their own `reference` | §6.5.3.2.2 |

For this example the peak is 135 (kitchen) + 30 (WC) + 30 (bathroom) = 195 m³/h.

### What is checked

`compile` refuses a declaration with the path of the field and a reason:

- a missing or empty part of `evaluation`, or no `certificationReference`;
- main rooms that differ from the geometry;
- a peak flow below what Article 3 of the order of 24 March 1982 asks for the declared wet rooms: 120 + 30 + 30 = 180 m³/h here;
- an equivalent flow above the peak, or so many hours at the peak that the normal flow falls below 0;
- inlets that, with the leaks of the house, let in less at 20 Pa than is extracted;
- a flow, Cdep, module or power of 0 or less, or an r outside 0 to 1.

The library cannot see whether the values were copied correctly, whether the layout is really the one of the table, or whether the system may be used in the house. [AMB-130 and AMB-131](choices-comfort.md#heat-storage-and-mechanical-ventilation) give the reasons.

### Hygro A

Use `type: 'HYGRO_A'` when the air inlets are fixed, with their total module. The calculation is the same. Self-regulating inlets are not covered: the method gives them another curve (p. 148), which this declaration does not have.

## Layouts in the list

`ASSESSED_HYGRO_B_BAHIA_V12` holds values of one system: BAHIA solution individuelle, hygro B, with the fan unit EasyHOME HYGRO COMPACT Premium MW. They come from Avis Technique 14.5/17-2266_V12, Tables 31a and 31b (pp. 54 and 55), with Cdep2 (Table 17, p. 29) and the mouths of Table 21 (p. 45).

| Bathrooms with WC | Bathrooms | WCs | 2 main rooms | 3 | 4 | 5 | 6 | 7 | Name in `profile` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | – | – | a | a | a | a | no | no | `1BATHWC` |
| – | 1 | 1 | a | a | a | a | no | no | `1BATH_1WC` |
| 1 | 1 | – | **b** | **b** | **b** | **b** | no | no | `1BATHWC_1BATH` |
| 1 | – | 1 | **b** | **b** | **b** | **b** | no | no | `1BATHWC_1WC` |
| 2 | – | – | **b** | **b** | **b** | **b** | a | a | `2BATHWC` |
| – | 1 | 2 | inlets | **b** | **b** | **b** | no | no | `1BATH_2WC` |
| – | 2 | 1 | inlets | **b** | **b** | **b** | a | a | `2BATH_1WC` |
| 1 | 1 | 1 | inlets | **b** | **b** | **b** | a | a | `1BATHWC_1BATH_1WC` |
| 2 | – | 1 | inlets | **b** | **b** | **b** | **b** | **b** | `2BATHWC_1WC` |
| – | 2 | 2 | inlets | **b** | **b** | b | b | b | `2BATH_2WC` |
| 1 | 1 | 2 | inlets | **b** | **b** | **b** | **b** | **b** | `1BATHWC_1BATH_2WC` |

- **a**: a row of Table 31a. **b**: such a row with the additions of Table 31b. Bold is new in 0.8.0.
- **no**: not covered by the evaluation. The rooms of Table 31a are a minimum (p. 43), and with six or seven main rooms it starts at three wet rooms, or two bathrooms with a WC.
- **inlets**: covered, but with two main rooms and three or more wet rooms the living room and the bedroom each need a second inlet (§2.3.1, p. 34). The list has one inlet a room, so declare the values yourself.

The profile is `BAHIA_V12_HYGRO_B_F5_2BATH_1WC_PREMIUM_MW` for five main rooms with two bathrooms and one WC. There is one more row, `F6_1BATH_1WC_1SDE`, with another wet room that is not a shower room.

### Two common houses of five main rooms

| | Two bathrooms, one WC | A bathroom with WC, a bathroom, a WC |
| --- | --- | --- |
| Starting row | 1 bathroom, 1 WC: 63.7, Cdep 1.08, module 129.5 | The same |
| Addition | A bathroom: +5.4 and −2.9 | A bathroom with WC: +11.0 and −5.8 |
| Result | **69.1 m³/h**, 1.08, module 126.6 | **74.7 m³/h**, 1.08, module 123.7 |
| Peak | 135 + 30 + 30 + 30 = 225 m³/h | 135 + 30 + 30 + 30 = 225 m³/h |

The second house could seem to start from the row with one bathroom with WC: 62.9 + 5.4 + 5.4 = 73.7 m³/h, Cdep 1.04, module 125.0. Table 31b does not allow it, because that row takes more bathrooms or more WCs, not both ([AMB-132](choices-comfort.md#heat-storage-and-mechanical-ventilation)).

### A layout that is not in the list

Declare the values of its evaluation with `ASSESSED_HYGRO`. Do not estimate between two rows. For the system above, the Avis Technique also gives:

- **a laundry or a storeroom with a tap**: +5.0 m³/h for each, the same module (p. 55). For the F6 row with another wet room it is +30.0;
- **another bathroom or WC**: the additions of Table 31b, on a line that does not grey them;
- **more than seven main rooms**: +6.0 m³/h and +25.0 of module for each (p. 54). Bbio has no conventional flow above seven main rooms, so the library refuses these;
- **another fan unit**: Cdep1 or Cdep2 of Table 17. The unit of the list takes at most four sanitary mouths.

This is a reading of one version of one document. Check the version that applies to the project. The Avis Technique also limits the use of the system: with hygro B it excludes cooling by a split in the room unless another evaluation allows it (p. 6). The library does not check that.

## Limits

- Two installations take fixed single-flow extraction only: a heat pump for a heated floor beside a separate water heater, and electric heating with a towel heater of its own.
- [Comfort comparisons](comfort-comparison.md) with every hypothesis are not available with humidity-controlled extraction.
