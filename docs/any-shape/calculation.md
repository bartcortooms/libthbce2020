# How a shape is calculated

Part of [A house described by its shape](../any-shape.md). The code adds to the example house there.

## How it is calculated

No equation of the method is written here. The compact route first authors and checks a rectangle with the same floor area, perimeter, levels, roof, openings and equipment. Every outline with right angles has such a rectangle, because it is never more compact than the rectangle around it. The slab, the volume, the roof, the lengths of the horizontal junctions and all that concerns the equipment are then right. With a smaller upper floor, the volume, the roofs and the junctions between the levels are replaced too. `declareShape` replaces the walls, the openings, the masks and the inside corners by those of the real outline, and returns a `StudyDeclaration` for `compileDeclaration`.

| Quantity | How it is found |
| --- | --- |
| Areas and lengths | Between interior faces (Annexe IV §1.3.5). A wall is net of its openings |
| Windows beside an inside corner | The other wing is a lateral mask (Annexe III §3.2.3.11). Their type needs `besideCorner`, because the method then takes the light from the transmission of the product (Annexe IV §3.3.3.2.2). The depth of the reveal, `glazingToExteriorPlaneM`, is part of the masks ([AMB-095](../interpretations/windows.md)) |
| Window under an overhang or beside a fin | Near masks (Annexe III §3.2.3.11 to §3.2.3.13) with the reveal in them. An overhang needs `underOverhang` ([AMB-103](../interpretations/windows.md)) |
| Window under a pergola or behind fixed slats | Its solar and light factors times those of Annexe IV §3.3.2.3 and §3.3.3.2, once for the year ([AMB-150 to AMB-154](../interpretations/windows.md)) |
| Inside corner | A receiver 0.30 m wide beside the other wing (Annexe III §3.2.3), for each of them |
| Another part of the house before a wall or a window | 36 azimuthal sectors from its middle, without the walls of its own inside corners ([AMB-575](../interpretations/windows.md)) |
| Shade in front of a side | 36 azimuthal sectors for the walls and windows of that side ([AMB-085](../interpretations/windows.md)) |
| Window in a slope | The tilt and the bearing of its slope, its U at that tilt, and the shade in front of the side below it, from its own middle ([AMB-097](../interpretations/windows.md)) |
| Party wall | Not a loss surface. Its edges with the slab, the roof and the outdoor walls are junctions, the floor between two levels is not ([AMB-084](../interpretations/walls.md)). `measureShape` gives the lengths along it as `partyBridgesM`, and `junctions.partyWallFloor`, `partyWallRoof` and `partyWallCorner` their coefficients for one house. `neighbour` of a side says where the joined building stands along it, how wide and high it is. It then needs `partyWallStep` where the wall goes on past that building |
| Attic | Outer area = floor area / cos(pitch) + one triangle for each gable, or none with hips ([AMB-576](../interpretations/walls.md)) |
| Rooms open up to the slopes | The floor of the part × rise / 2 comes on top of the volume, and each slope is ridge × rake. The attic keeps the rest of the ceiling / cos(pitch) and its free gables, and has the triangle of wall towards the open rooms in Aiu ([AMB-144 to AMB-146](../interpretations/walls.md#ground-and-unheated-attic)) |
| Lower roof | The interior area of the ground floor that is not under the upper floor and its walls (Annexe IV §1.3.5, Figure 5) |
| Foot of an upper wall | Its interior length is a roof step where the ground floor continues outside it, and a junction with the floor between the levels where it does not |
| Walls of several types | The interior length and height of each type on its side, net of its part of the openings ([AMB-147](../interpretations/walls.md)) |
| Inner wall on an outer wall | Its length times ψ, towards the outside ([AMB-149](../interpretations/walls.md)) |
| Lower attic | Its own coefficient b, from its ceiling and the upper walls behind it ([AMB-093](../interpretations/walls.md)) |
| Wall behind a garage | Its interior length behind the garage, up to the lower of the ceiling and `heightM`. It has the coefficient b of the garage and gets neither sun nor sky ([AMB-094](../interpretations/walls.md)) |
| Floor over a garage | Its interior area beyond the walls of the ground floor. The walls behind the garage and this floor share one coefficient b ([AMB-101](../interpretations/walls.md)) |
| Wall in the ground, and the floor | Annexe IV Formulas 32 and 33, and 29 and 30, with the mean depth z of the underside of the slab ([AMB-102](../interpretations/walls.md)) |
| Floor over a crawl space | Annexe IV Formulas 253 to 257, with the interior area and perimeter of the ground floor ([AMB-296](../interpretations/walls.md)) |
| Shade of a garage | 36 azimuthal sectors for each window, from its middle to the top of the garage (Annexe III §3.2.3.14) |
| Sunspace | Its planes from its inside dimensions, its hourly temperature from Annexe III §§5.3 and 5.4. The wall behind it is measured as behind a garage, and that wall and its windows take the hourly reductions of the space ([AMB-104](../interpretations/walls.md)) |
| Shade of a sunspace | For each of its four planes, 36 azimuthal sectors from its middle: the obstacle in front of the side, the house and what stands against it ([AMB-105](../interpretations/walls.md)) |
| Low floor and mean height | From 1.80 m under the slopes, for the ceilings of the regulation |

[Tests](../../tests/any-shape.test.js) hold each shape that another route also knows against that route: the rectangle with every example installation, two storeys under a flat roof, an attic and a heated gable, and the drawn L with a shaded window. All three figures agree to better than 1 part in 100,000. Most agree to the last bit. The rest comes from the order in which equal areas are added: the control thresholds of a year carry a difference in the sixteenth digit to the sixth. The areas, volume and lengths of an L of two storeys under an attic are held against values worked out by hand. [Tests of garages](../../tests/shape-garage.test.js) hold the areas, the edges and b against values worked out by hand from the tables. [Tests of sunspaces](../../tests/shape-sunspace.test.js) do that too, and hold all three figures against the same house with its sunspace written by hand in the full declaration. [Tests of walls of several types](../../tests/shape-walls.test.js) hold two typed sides against the same house with those walls written by hand, and the areas and losses against values worked out by hand. [Tests of pergolas](../../tests/shape-pergola.test.js) hold the factors of one window against values worked out by hand from the tables, and all three figures against the same house with those factors written by hand. [Tests of roof windows](../../tests/shape-roof-windows.test.js) hold the areas, the U and the horizon of a window in a slope in the same way. [Tests of open slopes](../../tests/shape-open-slopes.test.js) hold the areas, volume, junctions and b of an open part against values worked out by hand. Over a whole rectangle its declaration is that of the heated gable, to the last digit. [Other tests](../../tests/shape-levels.test.js) do the same for smaller upper floors, and hold one over the end of a rectangle against the same house [drawn level by level](../drawing.md).

[Tests of outlines](../../tests/shape-outlines.test.js) hold a U against areas, lengths and shade worked out by hand, and all three figures of a T against the same house with its surfaces written by hand in the full declaration.

## A plan with several inside corners

This U is 12 × 10 m outside, with a court of 4 × 5 m that is open to the south.

```js
const court = structuredClone(house)
Object.assign(court.shape, {
  outline: [[0, 0], [4, 0], [4, 5], [8, 5], [8, 0], [12, 0], [12, 10], [0, 10]].map(([xM, yM]) => ({ xM, yM })),
  sides: ['west-arm', 'court-west', 'court-back', 'court-east', 'east-arm', 'east', 'north', 'west'].map(id => side(id)),
  roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 35, ends: 'GABLES' }
})
court.shape.levels = [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [
  { id: 'living', sideId: 'west-arm', typeId: 'clear', startM: 1, sillM: 0.1, widthM: 2, heightM: 2.1 }] }]
delete court.shape.intermediateFloorM
console.table(measureShape(court.shape))
const courtReport = await simulate(compileShape(court, climate))
```

It has 81.59 m² inside, 51.2 m of walls, six outside and two inside corners, and 103.42 m² of slopes and gables. With `ends: 'HIPS'` the two gables of 3.30 m are gone and 99.60 m² remain. Where the real roof is known, `outerM2` gives the area of its slopes and gables together. That is better for a house with a small recess, where the rule can choose the wrong gables ([AMB-576](../interpretations/walls.md)).

Each arm shades the walls and the windows of the other. A window in the court also needs `besideCorner`, because the wall it meets in the inside corner is its lateral mask. The method leaves all diffuse light in the court, so a narrow one comes out too bright ([AMB-575](../interpretations/windows.md)).

These are refused with their path: more than 24 corners, a slanted wall, a corner on a straight wall, an outline that crosses or touches itself, a part that is narrower than its two walls, and a neighbour on only one side of an inside corner.

## What stays with the caller

The shape says nothing of which equipment fits. A stove or one indoor unit may heat at most 100 m² (the other rooms then need heaters of their own), and on two storeys the emitters name the floor they stand on. For [one air unit with electric heaters](../houses.md#an-air-unit-with-electric-heaters) the rooms of each storey must add up to its `habitableM2`. The [equipment of the Atelier](../../examples/studio/equip.ts) shows how.
