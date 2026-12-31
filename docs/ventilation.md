# Ventilation

This page has three subjects: [humidity-controlled extraction](#humidity-controlled-ventilation), [a house with more than one extraction system](#two-or-more-extraction-systems) and [a fan that only blows air in](#air-that-is-only-blown-in). Extracted air can also [heat the hot water](extract-water.md).

## Humidity-controlled ventilation

A humidity-controlled extract system (*VMC hygroréglable*) moves less air when the rooms are dry. The method does not calculate that. It takes the flows from a third-party evaluation of the system, such as an Avis Technique (Annexe III §6.2.3.1.1.2, p. 332). There are two ways to declare one:

- choose a layout from the [list](#layouts-in-the-list), for one product range;
- declare the values of the evaluation yourself, for any certified system and layout.

Bbio does not change with either: it uses the conventional flow of the wet rooms. DH and Cep do.

### Values of your own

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

#### What is checked

`compile` refuses a declaration with the path of the field and a reason:

- a missing or empty part of `evaluation`, or no `certificationReference`;
- main rooms that differ from the geometry;
- a peak flow below what Article 3 of the order of 24 March 1982 asks for the declared wet rooms: 120 + 30 + 30 = 180 m³/h here;
- an equivalent flow above the peak, or so many hours at the peak that the normal flow falls below 0;
- inlets that, with the leaks of the house, let in less at 20 Pa than is extracted;
- a flow, Cdep, module or power of 0 or less, or an r outside 0 to 1.

The library cannot see whether the values were copied correctly, whether the layout is really the one of the table, or whether the system may be used in the house. [AMB-130 and AMB-131](interpretations/ventilation.md#heat-storage-and-mechanical-ventilation) give the reasons.

#### Hygro A

Use `type: 'HYGRO_A'` when the air inlets are fixed, with their total module. The calculation is the same. Self-regulating inlets are not covered: the method gives them another curve (p. 148), which this declaration does not have.

### Layouts in the list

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

#### Two common houses of five main rooms

| | Two bathrooms, one WC | A bathroom with WC, a bathroom, a WC |
| --- | --- | --- |
| Starting row | 1 bathroom, 1 WC: 63.7, Cdep 1.08, module 129.5 | The same |
| Addition | A bathroom: +5.4 and −2.9 | A bathroom with WC: +11.0 and −5.8 |
| Result | **69.1 m³/h**, 1.08, module 126.6 | **74.7 m³/h**, 1.08, module 123.7 |
| Peak | 135 + 30 + 30 + 30 = 225 m³/h | 135 + 30 + 30 + 30 = 225 m³/h |

The second house could seem to start from the row with one bathroom with WC: 62.9 + 5.4 + 5.4 = 73.7 m³/h, Cdep 1.04, module 125.0. Table 31b does not allow it, because that row takes more bathrooms or more WCs, not both ([AMB-132](interpretations/ventilation.md#heat-storage-and-mechanical-ventilation)).

#### A layout that is not in the list

Declare the values of its evaluation with `ASSESSED_HYGRO`. Do not estimate between two rows. For the system above, the Avis Technique also gives:

- **a laundry or a storeroom with a tap**: +5.0 m³/h for each, the same module (p. 55). For the F6 row with another wet room it is +30.0;
- **another bathroom or WC**: the additions of Table 31b, on a line that does not grey them;
- **more than seven main rooms**: +6.0 m³/h and +25.0 of module for each (p. 54). Bbio has no conventional flow above seven main rooms, so the library refuses these;
- **another fan unit**: Cdep1 or Cdep2 of Table 17. The unit of the list takes at most four sanitary mouths.

This is a reading of one version of one document. Check the version that applies to the project. The Avis Technique also limits the use of the system: with hygro B it excludes cooling by a split in the room unless another evaluation allows it (p. 6). The library does not check that.

## Two or more extraction systems

A renovated house can have ducts to the kitchen, the WC and a shower room, and a separate fan in the wall of another bathroom. List each system with its own rooms, flows, ducts and fan. The method calculates each by itself and adds up the air and the electricity.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const one = exampleHouse('electric')
const two = exampleHouse('electric')
const { basis, wetRoomInventory, inlets } = one.ventilation
const source = 'Invented for this guide'
const ducts = { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: 76, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }

two.ventilation = {
  kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets,
  systems: [{
    id: 'ground-floor', kind: 'FIXED_SINGLE_FLOW', serves: ['KITCHEN', 'SEPARATE_WC'], productReference: source,
    extract: { baseFlowM3PerHour: 75, peakFlowM3PerHour: 120, overrun: 'UNCERTIFIED', leakageClass: 'DEFAULT', ducts, flowReference: source },
    fans: { baseW: 12, peakW: 36, peakHoursPerWeek: 14, reference: source }
  }, {
    id: 'bathroom', kind: 'FIXED_SINGLE_FLOW', serves: ['BATHROOM_WITHOUT_WC'], productReference: source,
    extract: { baseFlowM3PerHour: 15, peakFlowM3PerHour: 30, overrun: 'UNCERTIFIED', leakageClass: 'DEFAULT', ducts, flowReference: source },
    fans: { baseW: 2, peakW: 5, reference: source, peakHoursPerWeek: {
      kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION', control: 'HUMIDITY_SWITCH', operation: 'INDEPENDENT',
      scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH', source } }
  }]
}

const climate = teachingClimate(siteOf(one))
for (const house of [one, two]) {
  const report = await simulate(compile(house, climate))
  console.log(report.bbio.value, report.dh.value, report.cep.value)
  console.table(report.extractions)
}
```

Bbio is the same for both: it uses the conventional flow of the wet rooms. The second house has two rows in `report.extractions`. They give the air through the outlets, out of the rooms and through the fan, in m³/h, and the electricity in kWh a year:

| `systemId` ends in | Outlets | Rooms | Fan | Power | Electricity |
| --- | --- | --- | --- | --- | --- |
| `ground-floor` | 102.4 | 106.0 | 116.7 | 14.0 W | 122.6 |
| `bathroom` | 21.1 | 21.8 | 24.0 | 2.25 W | 19.7 |

- **Rooms.** `serves` has one entry for each wet room: `KITCHEN`, `BATHROOM_WITH_WC`, `BATHROOM_WITHOUT_WC`, `SEPARATE_WC` or `OTHER_WET_ROOM`. Two WCs are two entries. Together the lists must have exactly the rooms of `wetRoomInventory` and one kitchen.
- **Air inlets** are those of the whole dwelling.
- **Flows.** Give the flows of the rooms of the system together. The normal flow must be above 0. The high flow may be larger, and each hour then has the mean of the week ([AMB-156](interpretations/ventilation.md#several-extraction-systems)).
- **Hours at the high flow.** 14 with a manual switch, 7 with a timer. A fan with a humidity switch and no evaluation has 14 (`HUMIDITY_SWITCH`). The method does not name this case, so that is our reading of its default ([AMB-157](interpretations/ventilation.md#several-extraction-systems)).
- **Ducts.** With `CONVENTIONAL_SINGLE_MOUTH` give the living area of the whole dwelling for every system. They share its default ducts by their normal flows. A fan in the wall takes this too, even if it has no duct. Only an airtightness test at completion lets a house use its real ducts, and then the area can be 0 ([AMB-155](interpretations/ventilation.md#several-extraction-systems)).

`compile` refuses a room that belongs to two systems or to none, two systems with the same `id`, and a humidity-controlled system in the list. A list is accepted wherever a single fixed extraction is, also by `compileShape`.

## Air that is only blown in

With supply ventilation (*VMI*, *ventilation par insufflation*) one fan blows outdoor air into the house. Nothing is extracted. The house gets a slight overpressure, and the air leaves through outlets in the outside walls and through leaks.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const extracted = exampleHouse('electric')
const blown = exampleHouse('electric')
const { basis, wetRoomInventory } = extracted.ventilation
const source = 'Invented for this guide'

blown.ventilation = {
  kind: 'FIXED_SUPPLY_FLOW', basis, wetRoomInventory, productReference: source,
  supply: {
    baseFlowM3PerHour: 90, peakFlowM3PerHour: 90, overrun: 'UNCERTIFIED', leakageClass: 'A',
    ducts: extracted.ventilation.extract.ducts, outsideDuctResistanceM2KPerW: 0.6, reference: source
  },
  ductAmbientReductionFactor: 1, ductAmbientReference: source,
  fans: { baseW: 18, peakW: 42, peakHoursPerWeek: 14, reference: source },
  outlets: { moduleM3PerHour: 120, reference: source },
  preheater: 'NONE'
}
blown.scenario.actualEquipment.ventilation = 'FIXED_SUPPLY_FLOW'
// The calculation starts with the density of the air blown in during the hour before.
for (const start of [blown.initial.thC, ...blown.initial.thDStartupSeeds]) start.previousSupplyDensityKgPerM3 = 1.2

const climate = teachingClimate(siteOf(extracted))
for (const house of [extracted, blown]) {
  const report = await simulate(compile(house, climate))
  console.log(report.bbio.value, report.dh.value, report.cep.value, report.extractions, report.supply)
}
```

| | Bbio | DH | Cep |
| --- | --- | --- | --- |
| Extraction | 109.7 | 1,748 | 183.7 |
| Only blown in | 109.7 | 1,759 | 187.8 |

These figures are for this invented house and the invented climate. Bbio is the same, because it takes a conventional system for every home.

- **Flows.** Give the air that all supply vents blow in together, from the study of the installation. The method has no figure for it, and the order of 24 March 1982 sets flows for extraction from wet rooms only ([AMB-141](interpretations/ventilation.md#air-that-is-only-blown-in)). The high flow may be larger than the normal one. Every hour then has the mean of the week.
- **Hours at the high flow.** Table 57 (p. 336) has 14 a week for a high flow switched by hand and 7 with a timer.
- **Wet rooms** count for Bbio only.
- **Ducts** work as with extraction. `CONVENTIONAL_SINGLE_MOUTH` takes the living area. Ducts of your own need an airtightness test at completion. `ductAmbientReductionFactor` is the coefficient b of the space around the ducts: 1 in outdoor air, less in an attic.
- **Outlets.** Give the flow in m³/h that all of them together let through at 20 Pa. Air can also come in through them when the wind is stronger than the overpressure ([AMB-142](interpretations/ventilation.md#air-that-is-only-blown-in)).
- **Fan and filter.** Give the power with the filter in place, because the method has no other place for a filter. 80 % of it warms the blown-in air ([AMB-143](interpretations/ventilation.md#air-that-is-only-blown-in)).

`report.supply` gives the air through the vents, into the rooms and through the fan in m³/h, the duct area, the power, and the electricity in kWh a year. `report.extractions` is absent. `compileShape` takes this kind too.

These are refused, with the reason:

- a **preheater**. The method has none for this system: its coil is for double flow and air handling units (p. 380);
- a humidity-controlled flow, or supply in a list of several extraction systems;
- extraction or a heat exchanger beside it. Such a house has `FIXED_DOUBLE_FLOW`;
- a ground duct. The method has one, the library does not.

## Limits

- One extraction system declared alone needs equal normal and high flows ([AMB-045](interpretations/ventilation.md#heat-storage-and-mechanical-ventilation)). In a list they may differ.
- Two installations take fixed single-flow extraction only, not supply either: a heat pump for a heated floor beside a separate water heater, and electric heating with a towel heater of its own.
- [Comfort comparisons](comfort-comparison.md) with every hypothesis are not available with humidity-controlled extraction or with supply alone.
