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

`measureJunctions(house)` gives every kind of junction with its length, ψ, source and coefficient b, also without weather. The sum of ψ × length × b over the reference area is the Ratio ψ of the report.

[`examples/combined-house.json`](../examples/combined-house.json) is one invented house that combines a garage, shades, a pergola, walls of several types and equipment, as a `ShapedHouse` ready for `compileShape`.

`HouseShape` is plain data in metres and degrees. A form, a plan editor or an import can each write it. The Atelier writes it from its questions and from a [plan that a visitor draws](studio/plan.md#draw-the-plan): a rectangle or an L, with every opening in its place, an upper floor with walls of its own, a garage and soil against the walls.

## What it can describe

| Part | Choice |
| --- | --- |
| Outline | 4 to 24 corners with right angles, turned by any angle: a rectangle, an L, a T, a U, a cross or steps. One ring that does not cross or touch itself |
| Levels | One, or two. The upper floor has the same outline, or one of its own with the same freedom: smaller, or over the garage |
| Roof | Flat, an unheated attic under slopes of one pitch, with [gables or hips](any-shape/calculation.md#a-plan-with-several-inside-corners), or heated rooms under a centred gable. A part of the top level can be open up to the slopes, beside rooms under the attic |
| Lower roof | Over what the upper floor leaves of the ground floor: flat, or an unheated attic |
| Sides | Outside, or a party wall with a heated neighbour, over the whole side or a part of it |
| Garage | One unheated garage against the ground floor, also in an inside corner. Rooms of the upper floor may stand on it |
| Soil | Against walls of the ground floor, up to its ceiling |
| Sunspace | One unheated glazed space (« véranda ») against one side of the ground floor |
| Shade | A long wall or a row of trees in front of a side, at a distance and a height |
| Openings | Vertical, placed on a side of a level, with an overhang above, fins beside or fixed slats before them |
| Opening height | Leave out `openingStackHeight`: it follows from the windows that open, 1.5 m or their real height above 4 m ([AMB-238](interpretations/openings.md)). A declared height is kept, and the report warns when the windows contradict it |
| Pergolas | Any number, each against a side of a level, with a solid cover, a cloth or sheet, slats or climbing plants |
| Roof windows | In the slopes over heated rooms |
| Walls | One type for the house, for a side, or for a part of a side on one level or both. Inner walls that interrupt the insulation |

A heated gable (`HEATED_GABLE`) needs a rectangle, a ground floor of the same outline below it and slopes that face the cardinal points. [Rooms that are open up to the slopes](any-shape/rooms.md#rooms-that-are-open-up-to-the-slopes) do not, but the level they are on is a rectangle or an L. Slanted walls and a court that is closed on every side are not calculated. Any other shape is refused with a reason: `compileShape` and `measureShape` throw `HouseInputError`, and nothing is replaced by the nearest shape.

## Where each subject is

This guide has a page for each subject.

| Subject | Page |
| --- | --- |
| <a id="an-upper-floor-smaller-than-the-ground-floor"></a>An upper floor smaller than the ground floor | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#an-upper-floor-smaller-than-the-ground-floor) |
| <a id="rooms-that-are-open-up-to-the-slopes"></a>Rooms that are open up to the slopes | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#rooms-that-are-open-up-to-the-slopes) |
| <a id="an-unheated-garage-against-the-house"></a>An unheated garage against the house | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#an-unheated-garage-against-the-house) |
| <a id="heated-rooms-over-the-garage"></a>Heated rooms over the garage | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#heated-rooms-over-the-garage) |
| <a id="soil-against-the-walls"></a>Soil against the walls | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#soil-against-the-walls) |
| <a id="a-crawl-space-under-the-house"></a>A crawl space under the house | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#a-crawl-space-under-the-house) |
| <a id="an-unheated-sunspace-against-the-house"></a>An unheated sunspace against the house | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#an-unheated-sunspace-against-the-house) |
| <a id="walls-of-several-types"></a>Walls of several types | [Walls, windows and shades of a shape](any-shape/walls.md#walls-of-several-types) |
| <a id="an-overhang-above-a-window-and-fins-beside-it"></a>An overhang above a window, and fins beside it | [Walls, windows and shades of a shape](any-shape/walls.md#an-overhang-above-a-window-and-fins-beside-it) |
| <a id="a-pergola-and-fixed-slats-before-a-window"></a>A pergola, and fixed slats before a window | [Walls, windows and shades of a shape](any-shape/walls.md#a-pergola-and-fixed-slats-before-a-window) |
| <a id="the-hot-water-tank-in-the-garage"></a>The hot water tank in the garage | [Floors, garage and unheated spaces of a shape](any-shape/rooms.md#the-hot-water-tank-in-the-garage) |
| <a id="windows-in-the-slopes"></a>Windows in the slopes | [Walls, windows and shades of a shape](any-shape/walls.md#windows-in-the-slopes) |
| <a id="how-it-is-calculated"></a>How it is calculated | [How a shape is calculated](any-shape/calculation.md#how-it-is-calculated) |
| <a id="a-plan-with-several-inside-corners"></a>A plan with several inside corners | [How a shape is calculated](any-shape/calculation.md#a-plan-with-several-inside-corners) |
| <a id="what-stays-with-the-caller"></a>What stays with the caller | [How a shape is calculated](any-shape/calculation.md#what-stays-with-the-caller) |
| <a id="how-close-the-form-of-the-atelier-comes-to-a-real-study"></a>How close the form of the Atelier comes to a real study | [How close the form of the Atelier is](any-shape/accuracy.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) |
| <a id="where-the-bbio-gap-comes-from"></a>Where the Bbio gap comes from | [How close the form of the Atelier is](any-shape/accuracy.md#where-the-bbio-gap-comes-from) |
| <a id="what-is-not-known"></a>What is not known | [How close the form of the Atelier is](any-shape/accuracy.md#what-is-not-known) |
