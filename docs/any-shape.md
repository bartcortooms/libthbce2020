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
