# A house described by its shape

A [compact house](houses.md) is a rectangle, and a [drawing](drawing.md) is made level by level. `compileShape` takes the description a person can give of a house: its outline, its levels, its roof, its neighbours and its windows. It gives the same `Study` as `compile`, with Bbio, DH and Cep, and it takes the constructions and the installed equipment of a compact house as they are.

```js
import { compileShape, exampleHouse, measureShape, simulate, siteOf, teachingClimate } from 'libthbce2020'

const { geometry, envelope, limits, ...rest } = exampleHouse('air-water')
const side = (id, more) => ({ id, beyond: 'OUTSIDE', ...more })
const bridge = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source: 'Teaching value' })

const shape = {
  // Exterior corners in metres, counterclockwise. With no rotation x runs east and y north.
  outline: [{ xM: 0, yM: 0 }, { xM: 10.7, yM: 0 }, { xM: 10.7, yM: 5.7 }, { xM: 5.7, yM: 5.7 }, { xM: 5.7, yM: 9.7 }, { xM: 0, yM: 9.7 }],
  rotationClockwiseDegrees: 20, wallThicknessM: 0.35,
  sides: [
    side('garden', { obstacle: { distanceM: 12, heightM: 8, leaves: { fromHour: 2500, toHour: 7300 } } }),
    side('drive'), side('court-north'), side('court-east'), side('back'),
    { id: 'neighbour', beyond: 'HEATED_NEIGHBOUR' }
  ],
  levels: [
    { heightM: 2.5, habitableM2: 62, mainRooms: 2, openings: [
      { id: 'living', sideId: 'garden', typeId: 'clear', startM: 2, sillM: 0.1, widthM: 4, heightM: 2.1 }] },
    { heightM: 2.5, habitableM2: 60, mainRooms: 2, openings: [
      { id: 'bedroom', sideId: 'drive', typeId: 'clear', startM: 2, sillM: 0.9, widthM: 1.5, heightM: 1.3 }] }
  ],
  intermediateFloorM: 0.3, roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 35 }, source: 'My own sketch'
}
console.table(measureShape(shape))

const house = { ...rest, shape, envelope: {
  wall: envelope.wall, slab: envelope.slab, windowTypes: envelope.windowTypes,
  ceiling: { uValue: 0.11, source: 'Teaching value' },
  attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'Teaching value' },
  junctions: { wallRoof: bridge(0.18, 0.005), wallFloor: bridge(0.12, 0.003), outsideCorner: bridge(0.08, 0.002),
    insideCorner: bridge(0.1, 0.004), intermediateFloor: bridge(0.2, 0.008) }
} }
const climate = teachingClimate(siteOf(house))
const report = await simulate(compileShape(house, climate))
console.log(report.bbio.value, report.dh.value, report.cep.value)
```

`HouseShape` is plain data in metres and degrees. A form, a plan editor or an import can each write it.

## What it can describe

| Part | Choice |
| --- | --- |
| Outline | A rectangle or an L with right angles, turned by any angle |
| Levels | One, or two with the same outline |
| Roof | Flat, an unheated attic under slopes of one pitch, or heated rooms under a centred gable |
| Sides | Outside, or a party wall with a heated neighbour |
| Shade | A long wall or a row of trees in front of a side, at a distance and a height |
| Openings | Vertical, placed on a side of a level |

Heated rooms under the slopes need a rectangle, a ground floor below them and slopes that face the cardinal points. They have no roof windows. Any other shape is refused with a reason: `compileShape` and `measureShape` throw `HouseInputError`, and nothing is replaced by the nearest shape.

## How it is calculated

No equation of the method is written here. The compact route first authors and checks a rectangle with the same floor area, perimeter, levels, roof, openings and equipment. An L always has such a rectangle, because it is less compact than any rectangle. The slab, the volume, the roof, the lengths of the horizontal junctions and all that concerns the equipment are then right. `declareShape` replaces the walls, the openings, the masks and the inside corner by those of the real outline, and returns a `StudyDeclaration` for `compileDeclaration`.

| Quantity | How it is found |
| --- | --- |
| Areas and lengths | Between interior faces (Annexe IV §1.3.5). A wall is net of its openings |
| Windows beside an inside corner | The other wing is a lateral mask (Annexe III §3.2.3.11). Their type needs `besideCorner`, because the method then takes the light from the transmission of the product (Annexe IV §3.3.3.2.2) |
| Inside corner | A receiver 0.30 m wide beside the other wing (Annexe III §3.2.3) |
| Shade in front of a side | 36 azimuthal sectors for the walls and windows of that side ([AMB-085](choices-envelope.md)) |
| Party wall | Not a loss surface ([AMB-084](choices-envelope.md)) |
| Attic | Outer area = floor area / cos(pitch) + one triangle for each free end of the roof |
| Low floor and mean height | From 1.80 m under the slopes, for the ceilings of the regulation |

[Tests](../tests/any-shape.test.js) hold each shape that another route also knows against that route: the rectangle with every example installation, two storeys under a flat roof, an attic and a heated gable, and the drawn L with a shaded window. All three figures agree to better than 1 part in 100,000. Most agree to the last bit. The rest comes from the order in which equal areas are added: the control thresholds of a year carry a difference in the sixteenth digit to the sixth. The areas, volume and lengths of an L of two storeys under an attic are held against values worked out by hand.

## What stays with the caller

The shape says nothing of which equipment fits. A stove or one indoor unit may heat at most 100 m², and on two storeys the emitters name the floor they stand on. The [equipment of the Atelier](../examples/studio/equip.ts) shows how.

## How close the form of the Atelier comes to a real study

[Décrire ma maison](studio.md#describe-your-own-house) was tried on the new houses of five public tender dossiers, all in mainland France: 16 single houses (A1 to A5 and B2 to B12 of the [imported studies](rsee.md#houses-from-two-public-tender-dossiers), and one from a printed report) and 18 rows of three or four houses. The answers follow a rule written before any result was calculated: outside dimensions, windows per side, orientation to 45°, rooms, neighbours, and the nearest choice the form offers for insulation, glazing, airtightness and equipment. No answer was changed afterwards. A pair of unlike houses in one zone and five rows with a printed report only were left out. The dossiers are few and each holds houses that resemble each other, so these are ranges seen, not a margin of error.

The gap is the form less the study, as a share of the study: median, then lowest and highest. The weather is the conventional years. DH and Cep,nr were calculated again on 23 December 2026, when Th-D got its [cooling season](choices-comfort.md#every-group-has-a-cooling-season-in-th-d-amb-088).

| Houses | Bbio | DH | Cep,nr |
| --- | ---: | ---: | ---: |
| 16 single, every answer given | +8 % (−5 to +23) | +69 % (+58 to +87) | +27 % (+18 to +43) |
| 18 rows, every answer given | −19 % (−28 to −2) | +30 % (+11 to +147) | −4 % (−8 to +70) |
| 16 single, only department, dimensions and storeys | −2 % (−18 to +13) | +65 % (+53 to +119) | +9 % (−4 to +31) |

- **Under or over the ceiling.** Every study is under all its ceilings. With every answer given, the form agrees for Bbio in 9 of the 16 single houses and in all 18 rows, for DH and Cep in all 34, and for Cep,nr in 8 single houses and 14 rows. Every disagreement is the form saying “over”. Ten of the 16 single studies are within 5 % of their Bbio ceiling, so a small gap changes the verdict.
- **The open weather of the page** changes the Bbio gap little: +6 % (−9 to +21) for the single houses and −22 % (−29 to −5) for the rows.
- **The three first questions** seem as close as all of them. That is chance: the ceilings also move by 11 % in the median, because the assumed area is larger than the real one.

### Where the Bbio gap comes from

The 15 importable single houses were changed from the study to the form one group of values at a time. Each step is a share of the Bbio of the study. The order matters, since the effects are not independent.

| Step | Change of Bbio, median and range |
| --- | ---: |
| The import itself, with the shutter settings of [that comparison](rsee.md#houses-from-two-public-tender-dossiers) | 0 % (−1 to 0) from the study |
| The shape of the form: a full upper floor, no garage, no roof window, a shutter on every window | +13 % (0 to +19) |
| Walls at the nearest choice, without doors and shutter boxes | −11 % (−17 to −7) |
| Assumed thermal bridges | +7 % (+3 to +11) |
| Assumed solar factors and daylight of the glazing | −17 % (−20 to −16) |
| Manual shutters in place of automatic ones | +25 % (+20 to +30) |
| Airtightness at the nearest choice | −4 % (−4 to +5) |
| U-value of the glazing, airflow, roof and slab, inertia | 1 % or less in the median; roof and slab −11 to +6 |

**The total is small because large differences cancel.** Correcting one alone can make the result worse: with the true shutters only, the median goes from +8 % to −16 %. With every value true except the shape, 11 % remains (0 to +15), and it is largest where the real upper floor is smaller than the ground floor.

### What is not known

- **DH and Cep were not split in steps.** The import carries no equipment. With the glazing of the study the DH gap falls from +59 to +39 % (A) and from +72 to +42 % (B). The form has manual shutters only, where these houses have automatic ones. That is a likely part of the rest, which was not split off.
- **Hot water** alone adds about 20 % of the Cep,nr of the study in four of the five dossiers. The form assumes one heat pump and one tank, and asks nothing about them. The five houses with a pellet stove were calculated with a heat pump, since the page refuses a stove above 100 m². Their Cep and Cep,nr are not like for like.
- **The rows** cannot be imported, so the cause of their low Bbio is not established. The rows with automatic shutters and those with manual ones are both below the study.
- **What the form lacks** for these 34 buildings: automatic shutters (all 16 single houses and 7 rows), an upper floor smaller than the ground floor (19, judged by the areas), an unheated space against a wall (12), roof windows (7).
