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

[`examples/combined-house.json`](../examples/combined-house.json) is one invented house that combines a garage, shades, a pergola, walls of several types and equipment, as a `ShapedHouse` ready for `compileShape`.

`HouseShape` is plain data in metres and degrees. A form, a plan editor or an import can each write it. The Atelier writes it from its questions and from a [plan that a visitor draws](studio.md#draw-the-plan): a rectangle or an L, with every opening in its place, an upper floor with walls of its own, a garage and soil against the walls.

## What it can describe

| Part | Choice |
| --- | --- |
| Outline | A rectangle or an L with right angles, turned by any angle |
| Levels | One, or two. The upper floor has the same outline, or one of its own: smaller, or over the garage |
| Roof | Flat, an unheated attic under slopes of one pitch, or heated rooms under a centred gable. A part of the top level can be open up to the slopes, beside rooms under the attic |
| Lower roof | Over what the upper floor leaves of the ground floor: flat, or an unheated attic |
| Sides | Outside, or a party wall with a heated neighbour, over the whole side or a part of it |
| Garage | One unheated garage against the ground floor, also in the hollow corner of an L. Rooms of the upper floor may stand on it |
| Soil | Against walls of the ground floor, up to its ceiling |
| Sunspace | One unheated glazed space (« véranda ») against one side of the ground floor |
| Shade | A long wall or a row of trees in front of a side, at a distance and a height |
| Openings | Vertical, placed on a side of a level, with an overhang above, fins beside or fixed slats before them |
| Opening height | Leave out `openingStackHeight`: it follows from the windows that open, 1.5 m or their real height above 4 m ([AMB-238](choices-envelope.md)). A declared height is kept, and the report warns when the windows contradict it |
| Pergolas | Any number, each against a side of a level, with a solid cover, a cloth or sheet, slats or climbing plants |
| Roof windows | In the slopes over heated rooms |
| Walls | One type for the house, for a side, or for a part of a side on one level or both. Inner walls that interrupt the insulation |

A heated gable (`HEATED_GABLE`) needs a rectangle, a ground floor of the same outline below it and slopes that face the cardinal points. [Rooms that are open up to the slopes](#rooms-that-are-open-up-to-the-slopes) do not. Any other shape is refused with a reason: `compileShape` and `measureShape` throw `HouseInputError`, and nothing is replaced by the nearest shape.

### An upper floor smaller than the ground floor

The upper level then gives its own `outline` and `sides`, in the coordinates of the ground floor, and its openings name these sides. `shape.outline` and `shape.sides` stay those of the ground floor. `shape.lowerRoof` covers the rest.

```js
const smaller = structuredClone(shape)
smaller.levels[1].outline = [{ xM: 0, yM: 0 }, { xM: 5.7, yM: 0 }, { xM: 5.7, yM: 9.7 }, { xM: 0, yM: 9.7 }]
smaller.levels[1].sides = [side('up-south'), side('up-east'), side('up-north'), { id: 'up-west', beyond: 'HEATED_NEIGHBOUR' }]
smaller.levels[1].habitableM2 = 40
smaller.levels[1].openings[0].sideId = 'up-south'
smaller.lowerRoof = { kind: 'FLAT' }
console.table(measureShape(smaller).step)
```

Its constructions are declared like the others: `envelope.lowerRoof` for a flat roof, `lowerCeiling` and `lowerAttic` for an attic, and the junctions `lowerWallRoof` (outer wall and lower roof) and `roofStep` (the foot of an upper wall that stands on the ceiling below). The library copies none of them from the upper roof.

A lower attic also needs what an outline cannot tell: `outerM2`, the area of its slopes and gables, and `wallsBehind`, the area of each upper wall that the attic hides. A roof that leans against the upper floor hides much of it. One with its ridge across hides a triangle.

These are refused: an upper floor above the open air, a wall that steps back or stands out by less than its own thickness, and heated rooms under the slopes above a larger ground floor.

### Rooms that are open up to the slopes

A living room is often open up to the roof, beside bedrooms with a flat ceiling under an unheated attic. `roof.openSlopes` of an attic says which rectangle of the top level has no ceiling. It works on one storey and on the upper of two.

```js
const vaulted = structuredClone(house)
vaulted.shape.roof.openSlopes = {
  // The east wing, from the wall that begins the attic to the outer face of the gable.
  outline: [{ xM: 5.7, yM: 0 }, { xM: 10.7, yM: 0 }, { xM: 10.7, yM: 5.7 }, { xM: 5.7, yM: 5.7 }],
  ridgeAlong: 'x'
}
Object.assign(vaulted.envelope, {
  roof: { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'MOYEN', source: 'Teaching value' },
  atticWall: { uValue: 0.2, source: 'Teaching value' }
})
Object.assign(vaulted.envelope.junctions, { ridge: bridge(0.05, 0.002), atticWallTop: bridge(0.06, 0.002), atticWallFoot: bridge(0.04, 0) })
console.dir(measureShape(vaulted.shape).openSlopes)
const vaultedReport = await simulate(compileShape(vaulted, climate))
```

**Its place.** The rectangle uses the coordinates of the outline, in any order of its corners. It goes from the outer face of one eaves wall to that of the other, across the ridge. Along the ridge it ends at the outer face of a gable, or inside the house at the wall between the open rooms and the attic. It can lie at one end, in the middle or over the whole of a rectangle, or in one wing of an L. The pitch is that of the attic: both lie under one roof, whose slopes begin at the ceiling of the level.

**What follows from it:** the volume, the slopes, the gable walls up to the ridge, the ceiling and the outer surface that remain for the attic, and the triangle of wall between the open rooms and the attic. The attic takes that triangle into its coefficient b ([AMB-144](choices-envelope.md#ground-and-unheated-attic)). A window in an open gable may reach up to the slope. `openSlopes.windows` holds [windows in the slopes](#windows-in-the-slopes).

| In `envelope` | What it is |
| --- | --- |
| `roof` | The slopes over the open rooms, as for a heated gable |
| `ceiling`, `attic` | Of the rooms that keep a ceiling. Not needed when the part covers the whole level |
| `atticWall` | U of the wall between the open rooms and the attic, with 0.13 m²·K/W on both faces |
| `junctions.ridge` | The ridge over the open rooms |
| `junctions.atticWallTop` | Where that wall meets the slopes |
| `junctions.atticWallFoot` | Where it meets the ceiling below the attic. It takes the b of the attic |

These are refused with their path: a part that covers one slope only, a wing with the ridge across it, a part that reaches past the inside corner of an L, where the roofs of both wings meet ([AMB-145](choices-envelope.md#ground-and-unheated-attic)), a ceiling below 1.80 m beside it, and on one storey a garage that rises above the eaves against its gable. More than one open part, and an open part beside a flat roof, cannot be declared.

**A flat ceiling of another height** in a part of a level has no field: give the level its mean height by floor area. The volume is then right. For 25 of 70 m² with 0.30 m more, the outer walls come out 0.4 m² too small and the step of 1.5 m² towards the attic is missing. At usual U-values that is about 0.4 W/K. The height of the zone changes nothing on two storeys, and very little on one ([AMB-146](choices-envelope.md#ground-and-unheated-attic)).

### An unheated garage against the house

`shape.garage` stands on a side of the ground floor. `startM` runs from the first corner of that side, as for an opening, and the garage may go past its ends. In the hollow corner of an L it stands before two walls.

```js
const withGarage = structuredClone(house)
withGarage.shape.garage = { sideId: 'court-north', startM: 0, widthM: 5, depthM: 4, heightM: 2.6,
  // Its two free walls and its flat roof. The house and the floor on the ground do not count.
  outerM2: 9 * 2.6 + 5 * 4 }
withGarage.envelope.garage = { aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'Table 6 of Annexe IV §1.5.2, garage of a house' }
console.table(measureShape(withGarage.shape).garage)
const garageReport = await simulate(compileShape(withGarage, climate))
```

`heightM` is the height up to which the garage covers the wall of the house, from the inside of the ground floor. `outerM2` is asked because the shape does not say what roof the garage has. `envelope.garage` says whether its own walls and roof are insulated, and how much outdoor air enters. Where an end or the top of the garage meets the wall away from a corner or the ceiling, `junctions.garageEdge` is asked too.

These are refused: a window or an outside door behind the garage, a garage on a party wall or in the house, and one that rises along the upper floor. A door between the house and the garage cannot be declared, so it counts as wall.

### Heated rooms over the garage

The outline of the upper floor may go past the ground floor, as long as the garage is under it. The garage then reaches the ceiling of the ground floor at least. `lowerRoof` is only asked when a part of the ground floor has no rooms above it, and `outerM2` leaves out the roof of the garage where rooms stand on it.

`envelope.garageCeiling` holds the U of the floor over the garage, with a surface resistance of 0.17 m²·K/W on both faces (Annexe IV §1.3.2, Table 1, note 2). `junctions.garageCeilingEdge` holds the ψ of all its edges. `measureShape` returns the area and the length of the edges as `overGarage`. Over the open air there is still no way to describe rooms ([AMB-101](choices-envelope.md)).

### Soil against the walls

`shape.earth` describes a house that is built into a slope. `heightM` is how far the soil outside stands above the floor inside, for each side that has some.

```js
const dug = structuredClone(house)
dug.shape.earth = { floorThicknessM: 0.3, sides: [{ sideId: 'back', heightM: 1.2 }] }
console.table(measureShape(dug.shape).earth)
```

The part of a wall in the ground loses heat through the soil, and gets neither sun nor sky. The floor takes the formulas of a heated basement. Both use the slab and the soil that are declared for the ground floor ([AMB-102](choices-envelope.md)). What the garage covers of a wall is no wall in the ground. These are refused: soil above the ceiling of the ground floor, soil against a party wall, and an opening below the level of the soil. A roof under soil is not described.

### A crawl space under the house

A shape takes `envelope.crawlSpace` in place of `envelope.slab`, with the [fields of a rectangular house](houses.md#a-house-over-a-crawl-space). The crawl space lies under the whole ground floor and has its interior area and perimeter. The edge of the floor is `junctions.wallFloor`. Heights in the shape stay relative to the floor inside. Soil against the walls (`shape.earth`) is refused together with a crawl space.

### An unheated sunspace against the house

`shape.sunspace` is a glazed space without heating, a « véranda », against one side of the ground floor. The method calls it an « espace tampon solarisé » and gives it an hourly balance of its own: sun through its glass, heat to and from the house, outdoor air, blinds and openings (Annexe III §§5.3 and 5.4).

```js
const withSunspace = structuredClone(house)
withSunspace.shape.sunspace = { sideId: 'garden', startM: 1.5, widthM: 5, depthM: 3, heightM: 2.5, roofPitchDegrees: 8 }
withSunspace.envelope.sunspace = {
  walls: { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, withBlinds: { solarFactor: 0.2, lightFactor: 0.2 }, openShare: 0.3 },
  roof: { uValue: 2.4, solarFactor: 0.5, lightFactor: 0.55, withBlinds: { solarFactor: 0.15, lightFactor: 0.15 }, openShare: 0.1 },
  blinds: { place: 'OUTSIDE', windLimitMetersPerSecond: 15 }, stackHeightM: 1.5,
  floor: { uValue: 0.5, source: 'Teaching value' }, source: 'Teaching values'
}
withSunspace.envelope.junctions.sunspaceEdge = bridge(0.1, 0.003)
console.table(measureShape(withSunspace.shape).sunspace)

const without = structuredClone(withSunspace)
delete without.shape.sunspace
delete without.envelope.sunspace
const shut = structuredClone(withSunspace), { sunspace } = shut.envelope
for (const part of [sunspace.walls, sunspace.roof]) { delete part.withBlinds; part.openShare = 0 }
delete sunspace.blinds
delete sunspace.stackHeightM
for (const [name, input] of Object.entries({ without, withSunspace, shut })) {
  const { bbio, dh, cep } = await simulate(compileShape(input, climate))
  const { heatingNeeds, coolingNeeds, lightingNeeds } = bbio.detail.components
  console.log(name, { bbio: bbio.value, heatingNeeds, coolingNeeds, lightingNeeds, dh: dh.value, cep: cep.value })
}
```

The house above, at the teaching weather and with its trees 12 m in front of the garden side:

| Sunspace | Bbio | Heating need | Cooling need | DH | Cep |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 69.7 | 15.8 | 13.7 | 2,953 | 78.9 |
| With outside blinds and openings | 75.2 | 19.1 | 11.7 | 6,026 | 84.8 |
| The same glass, without blinds or openings | 89.2 | 17.8 | 20.7 | 12,006 | 82.1 |

DH counts the degree-hours of summer discomfort. Here it doubles with a sunspace that is shaded and open in summer, and is four times as high with one that is always shut. Neither saves heating in this house: the glass takes a part of the winter sun from the large window behind it, and that weighs more than the warmer air. Another house or another glass can turn that around.

**Its place**, in `shape.sunspace`. All are inside dimensions. `startM` and `widthM` run along the side, as for an opening, and `depthM` away from the outer face of the wall. `heightM` is where its roof meets the wall, above the inside of the ground floor, and the roof slopes down from there with `roofPitchDegrees`, or is flat with 0. The floor of the sunspace is at the level of the ground floor. Its front, its two ends, its roof and its floor follow, and so do the wall and the windows behind it. A window is behind it when it lies wholly before it. Declare such a window like the others.

**What it is made of**, in `envelope.sunspace`:

| Field | What it is |
| --- | --- |
| `walls`, `roof` | The upright sides, and the roof. Each value is a mean over glass, frame and opaque panels |
| `uValue` | W/(m²·K) |
| `solarFactor`, `lightFactor` | The share of the sun and of the light that comes in, without blinds. The way to find them from the glazing (Annexe IV §3.2.16) is not calculated here |
| `withBlinds` | The same two with the blinds down. Leave it out for a part without blinds |
| `openShare` | The share of the area that can open, 0 to 1 |
| `blinds` | `INSIDE` or `OUTSIDE`. Outside blinds stay up above a wind speed, `windLimitMetersPerSecond`. The method leaves that value open. The rules of 2012 had 15 m/s |
| `stackHeightM` | The height over which warm air rises between the openings. Asked as soon as something opens |
| `airflowM3PerH` | Outdoor air with everything shut. Without it, 1 m³/h for each m² of floor, the default of the method |
| `floor` | Its U-value and source |

`junctions.sunspaceEdge` is asked where an end or the roof meets the wall of the house away from a corner or the ceiling, as for a garage.

These are refused with their path: a sunspace that reaches past its side, stands on a party wall, overlaps or touches the garage or a joined building, or touches a second side in the hollow corner of an L. So are a window only partly behind it, a venetian blind behind it, a roof higher than the ceiling and the floor above it, and an envelope that is mostly opaque. A **heated** sunspace is a room: draw it in the outline, with its glass as windows. A water heater that takes the air of the sunspace is refused too, as the method does (Annexe III §5.4, p. 124).

What the method does here is worth knowing before reading the figures ([AMB-104 and AMB-105](choices-envelope.md)):

- **A window behind the sunspace lets in no fresh air on summer nights.** The method counts only windows that give on the open air among those people open.
- **Glass without blinds or openings gets very hot.** The method sets no upper limit. A space of clear glass can pass 100 °C at the teaching weather, which no real one does.
- **The wall and the windows behind get two filters**: their own shade first, such as an overhang or trees, then the share that the sunspace lets through.

### Walls of several types

`envelope.wall` is the outer wall of the house. `envelope.wallTypes` names others: the wall of an extension, or one with another insulation. A side takes one with `wallTypeId`, as an opening takes a window type. A side without it has `envelope.wall`.

`shape.wallParts` gives a type to a part of a side, from `startM` over `widthM`, measured as for an opening. `level` limits it to the ground floor (0) or the floor above (1). Without it, it holds for every level that has this side. This describes an extension that is flush with the old wall, or rooms that were insulated differently inside one old wall.

```js
const renovated = structuredClone(house)
renovated.envelope.wallTypes = {
  woodFibre: { uValue: 0.35, colorClass: 'MOYEN', source: 'Old wall, 100 mm of wood fibre inside' },
  foam: { uValue: 0.21, colorClass: 'MOYEN', source: 'Old wall, 100 mm of polyurethane inside' }
}
renovated.shape.sides[4].wallTypeId = 'woodFibre' // The whole side `back`, on both levels.
renovated.shape.wallParts = [
  { sideId: 'garden', wallTypeId: 'woodFibre', startM: 0, widthM: 6, level: 0 },
  { sideId: 'garden', wallTypeId: 'foam', startM: 0, widthM: 4, level: 1 }
]
// One inner wall of 2.50 m that meets the garden wall on each level.
renovated.shape.innerWalls = [{ sideId: 'garden', level: 0, lengthM: 2.5 }, { sideId: 'garden', level: 1, lengthM: 2.5 }]
renovated.envelope.junctions.innerWall = bridge(0.41, 0.012)
const measured = measureShape(renovated.shape)
console.table(measured.typedWalls)
console.log(measured.innerWallsM) // 5
const renovatedReport = await simulate(compileShape(renovated, climate))
console.log(report.bbio.value, renovatedReport.bbio.value)
```

`measureShape` returns `typedWalls`: for each level, side and type the area with and without its openings, and the places (`spans`) along the side. An entry without `wallTypeId` is `envelope.wall`. `walls` stays one entry for each side and level.

What lies against a wall follows the type at that place: soil, a garage, a lower attic or a sunspace. An opening over two types takes its area from both. For a lower attic, `wallsBehind` has one entry for each type on the side, with `wallTypeId`, because the outline does not tell which part the attic hides. A party wall has no loss, so its type changes nothing ([AMB-147](choices-envelope.md)).

**One thickness.** `wallThicknessM` holds for the whole house, whatever the type. The areas lie between interior faces, so a wall that is really thicker makes the rooms behind it slightly smaller than calculated.

**One ψ for each kind of junction.** Two types can meet in a corner or along a side. `outsideCorner` then holds for all corners: declare the mean by length when they differ. Nothing is added where two types meet in one plane ([AMB-148](choices-envelope.md)).

**Inner walls.** With insulation on the inside, a load-bearing inner wall interrupts it, and heat leaves along that edge. `shape.innerWalls` gives the length of such edges for a side and a level, and `junctions.innerWall` their ψ. An edge of length L adds ψ × L to the losses and nothing to the area of the wall. Annexe IV §5.3.1.6.2 (p. 306) prints usual values: 0.41 W/(m·K) for masonry with insulation inside, 0.99 for concrete, and 0.08 or 0.11 with insulation outside. The outer end of an old wall that became an inner wall beside an extension is such an edge too. A light partition that leaves the insulation whole is not ([AMB-149](choices-envelope.md)).

These are refused with their path: a type that is not declared, a part that reaches past its side or lies wholly inside the thickness of a corner, two parts in one place, and an inner wall on a party wall.

### An overhang above a window, and fins beside it

A roof edge, a balcony or a canopy above a window is its `overhang`. Upright fins or a wall that stands out beside it are its `fins`.

```js
const shaded = structuredClone(house)
const [window] = shaded.shape.levels[0].openings
window.overhang = { depthM: 0.8, aboveM: 0.3 }
window.fins = { left: { depthM: 0.5, besideM: 0.1 } }
const product = shaded.envelope.windowTypes[window.typeId]
// A real type also takes the solar factors of the product itself here, in place of the installed ones.
shaded.envelope.windowTypes.shaded = { ...product, underOverhang: { tlw: 0.6, glazingToExteriorPlaneM: 0.2 } }
window.typeId = 'shaded'
```

`depthM` is how far the shade stands out from the outer face of the wall. `aboveM` runs from the top of the opening up to the overhang, and `besideM` from the edge of the opening to the fin. Left and right are as seen from outside, so `startM` runs from left to right. A shade with a depth of 0 is not there and changes nothing.

The window then needs other values of its product, because the masks take in the reveal (Annexe IV §3.3.2.3.2 and §3.3.3.2.2). Give it a type of its own:

- **Under an overhang**, `underOverhang` gives the light transmission of the product and the depth of the reveal. The solar factors of the type are those of the product, without correction for the reveal or for the angle of the sun, also with the shutter closed (Fbati = Friv = 1).
- **With fins alone**, `besideCorner` is needed, as beside an inside corner. The solar factors then keep their correction for the angle of the sun (Friv, Table 39).

The library cannot see whether the solar factors were made this way. Factors with the reveal in them count it twice.

The method takes each shade as endless: an overhang goes on past both sides of the window, and a fin goes on above and below it. A narrow canopy therefore shades more here than outside. The wall around the window keeps its full sun ([AMB-103](choices-envelope.md)). A fin on the side of an inside corner is refused, because the other wing is already the shade of that edge. A shade that lets a part of the sun through is not an overhang: see the next section.

### A pergola, and fixed slats before a window

`shape.pergolas` lists what stands out from a wall with a flat cover that does not move: a pergola, or a sunshade above one window. Each has a place on a side of a level. The windows under it follow from that place.

```js
const withPergola = structuredClone(house)
withPergola.shape.pergolas = [{
  id: 'terrace', sideId: 'garden', level: 0, startM: 1.5, widthM: 5, depthM: 3, heightM: 2.4,
  cover: { kind: 'SLATS', solarTransmission: 0.15, lightTransmission: 0.15, openness: 0.1, source: 'Teaching value' }
}]
const [terraceWindow] = withPergola.shape.levels[0].openings
// The product as in the section above: solar factors without any correction, TLw and the depth of the glass.
const uncorrected = { sw1: 0.5, sw2: 0.1, sw3: 0 }
withPergola.envelope.windowTypes.uncorrected = { ...envelope.windowTypes.clear, assembledSolarFactors: { c: uncorrected, e: uncorrected },
  underOverhang: { tlw: 0.6, glazingToExteriorPlaneM: 0.2 } }
terraceWindow.typeId = 'uncorrected'
console.log(measureShape(withPergola.shape).pergolas)

const pergolaReport = await simulate(compileShape(withPergola, climate))
console.log(pergolaReport.bbio.value, pergolaReport.dh.value)
for (const { source, description } of pergolaReport.assumptions) if (source.startsWith('AMB-15')) console.log(description)
```

`level` is 0 for the ground floor and 1 for the upper floor. `startM` and `widthM` run along the side as for an opening, and may go past its ends. `depthM` runs from the outer face of the wall, and 0 means no pergola. `heightM` is the underside of the cover, above the inside of the floor of that level.

| `cover.kind` | How it counts |
| --- | --- |
| `SOLID` | As an overhang over each window under it ([AMB-103](choices-envelope.md)) |
| `SHEET` | A cloth that stays out, glass or a plastic sheet, by what it lets through |
| `SLATS` | Slats or battens overhead, by what they let through as a whole |
| `PLANTS` | Climbing plants. Say how they count in `counts`: `ALWAYS_IN_LEAF`, with what the leaves let through, or `NOT_AT_ALL` |

`solarTransmission` and `lightTransmission` are the shares of the sun and of the light that pass, through the holes and through the material. `openness` is the share that is holes. They come from a test or a calculation of the product. The rules have no way to find them from the size and colour of slats.

**Plants have no seasons here.** The method knows trees that lose their leaves only as distant masks. A shade near the window has one value for heating and one for summer comfort, whatever the month. `ALWAYS_IN_LEAF` helps the summer comfort and takes winter sun that the house really gets. `NOT_AT_ALL` keeps that sun and gives no shade in summer. There is no default.

**Fixed slats before the window**, parallel to it, are a field of the opening:

```js
const withSlats = structuredClone(withPergola)
delete withSlats.shape.pergolas
withSlats.shape.levels[0].openings[0].fixedSlats = { kind: 'TYPICAL' }
const slatsReport = await simulate(compileShape(withSlats, climate))
console.log(slatsReport.bbio.value, slatsReport.dh.value)
```

`TYPICAL` stands for the slats whose results the rules print: 15 cm wide, 1 cm thick, 30 cm apart, at 45°, reflecting 0.4, or others with the same proportions. For other thin slats, `CALCULATED` takes `widthM`, `thicknessM` and what they let through by Annex A of XP P50-777: `solar` and `light`, each with `direct` (the sun at 0, 15, 30, 45, 60 and 75° across the slats), `sky` and `ground`. The rules average that over a year of sun in Tours, wherever the house stands. The library has no such year, so give it: `compileShape(house, climate, { slatsYear })`, where `slatsYear` is a climate of zone H2b from `loadClimate`.

**The window type** needs `underOverhang`, as under an overhang. Its solar factors are those of the product, without a correction for the reveal or for the angle of the sun, and so are those with the shutter closed and its light with the shutter closed. The library multiplies them by the factors of the shade, which have the reveal in them. A type with factors as installed counts the reveal twice.

**What the method does not see.** The report says it in its assumptions, for each window concerned:

- It takes no account of the distance between the window and a cover above it, nor of the width of the cover.
- Its tables end at a transmission of 0.2. A cover that lets more through counts as 0.2, so it shades more here than outside. An open pergola of battens is nearly always such a cover.
- They end at a depth equal to the height of the window. A deeper cover counts as that.
- It gives one value for the needs and the energy of the whole year and one for the summer comfort, not one for each hour.
- Slats overhead count as an even cover, and plants as you declared them.

The wall around the window keeps its full sun, as under an overhang.

The house above has a Bbio of 69.7 and a DH of 2,953 without shade, 71.8 and 2,563 with this pergola, and 75.1 and 1,999 with the slats. These are teaching values, also for the glass.

**With another shade.** Fins, an inside corner or an overhang keep their own place beside a pergola or slats, measured from the outer face of the wall ([AMB-152](choices-envelope.md)). These are refused with a reason, because the rules say nothing of them: a window only partly under a cover or higher than it, a window under two covers, slats under a pergola, a pergola over a sunspace, slats behind one, an overhang under a solid cover, and a venetian blind. An **awning that rolls out** is refused too: the rules do not cover movable protections that stand out from the wall (Annexe IV, p. 66). A cover that slopes cannot be described.

### The hot water tank in the garage

A separate tank, electric or with its own heat pump, can stand in the garage of the shape. `GARAGE` is enough: the coefficient b of the garage follows from its walls. The pipe from the tank to the rooms runs partly through the garage, and its length there is asked because the method has no default for it.

```js
const { installation, initial, scenario } = exampleHouse('electric')
const tankInGarage = structuredClone({ ...withGarage, installation, initial, scenario })
Object.assign(tankInGarage.installation.domesticHotWater, { location: 'GARAGE' })
tankInGarage.installation.domesticHotWater.secondary.outsidePipe = { length: 2 }
const garageTankReport = await simulate(compileShape(tankInGarage, climate))
console.log(garageTankReport.cep.value, garageTankReport.assumptions.filter(({ source }) => source.startsWith('AMB-11')))
```

The same house, with electric heaters and each tank of 200 L in the two places. The garage has b = 0.95 and holds 2 m of pipe.

| | Bbio | DH | Cep | Lost by the tank | Lost by the pipes | Electricity for hot water | Electricity for heating |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Electric tank in the house | 69.1 | 2834 | 117.4 | 632 kWh | 132 kWh | 2066 kWh | 3200 kWh |
| Electric tank in the garage | 69.1 | 2707 | 125.5 | 823 kWh | 190 kWh | 2315 kWh | 3378 kWh |
| Heat pump tank in the house | 69.1 | 2883 | 98.7 | 862 kWh | 132 kWh | 1145 kWh | 3129 kWh |
| Heat pump tank in the garage | 69.1 | 2707 | 107.7 | 1137 kWh | 190 kWh | 1374 kWh | 3378 kWh |

The tank stands in colder air and loses more. Its heat no longer helps to heat the rooms in winter, and no longer warms them in summer. Bbio does not look at the equipment. These are teaching equipment and teaching weather.

A heat pump water heater in a garage often takes outdoor air and blows its cold air into the garage. The garage then gets colder, and with it the wall of the house and the tank. **This is not calculated**, and neither is the extra electricity of the fan when that air comes through a duct. The report says both. [A tank outside the heated rooms](storage.md#a-tank-outside-the-heated-rooms) has the other places and limits.

`GARAGE` without `shape.garage` is refused at `installation.domesticHotWater.location`.

### Windows in the slopes

`roof.windows` of a heated gable holds the windows in its slopes, and `roof.openSlopes.windows` those over [open rooms](#rooms-that-are-open-up-to-the-slopes). Each names the side at the eaves below it. `startM` runs along that side as for an opening. `upM` runs up the slope, from the interior face of the wall to the lower edge of the window, and `heightM` lies along the slope.

```js
shape.roof = { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x', windows: [
  { id: 'bathroom', sideId: 'north', typeId: 'roof', startM: 2, upM: 1, widthM: 0.78, heightM: 0.98 }] }
envelope.windowTypes.roof = { ...roofWindow, uValue: 1.3, inSlope: { uHorizontal: 1.8 } }
```

`uValue` is that of the upright window and `inSlope.uHorizontal` that of the window laid flat. Without a better value it is 1.6 times the first (Annexe IV §3.2.2, Formula 3). A type with a shutter also gives `uHorizontalWithPM`. Declare the solar and light factors as installed: below 60° the roof takes nothing from the sun, but its thickness takes light ([AMB-097](choices-envelope.md)). `measureShape` returns `roofWindowsM2`, which `windowsM2` includes. `roofM2` stays the whole slope.

These are refused: a window past the ridge or the ends of its slope, two windows in one place, Venetian blinds, and a window in another kind of roof.

## How it is calculated

No equation of the method is written here. The compact route first authors and checks a rectangle with the same floor area, perimeter, levels, roof, openings and equipment. An L always has such a rectangle, because it is less compact than any rectangle. The slab, the volume, the roof, the lengths of the horizontal junctions and all that concerns the equipment are then right. With a smaller upper floor, the volume, the roofs and the junctions between the levels are replaced too. `declareShape` replaces the walls, the openings, the masks and the inside corner by those of the real outline, and returns a `StudyDeclaration` for `compileDeclaration`.

| Quantity | How it is found |
| --- | --- |
| Areas and lengths | Between interior faces (Annexe IV §1.3.5). A wall is net of its openings |
| Windows beside an inside corner | The other wing is a lateral mask (Annexe III §3.2.3.11). Their type needs `besideCorner`, because the method then takes the light from the transmission of the product (Annexe IV §3.3.3.2.2). The depth of the reveal, `glazingToExteriorPlaneM`, is part of the masks ([AMB-095](choices-envelope.md)) |
| Window under an overhang or beside a fin | Near masks (Annexe III §3.2.3.11 to §3.2.3.13) with the reveal in them. An overhang needs `underOverhang` ([AMB-103](choices-envelope.md)) |
| Window under a pergola or behind fixed slats | Its solar and light factors times those of Annexe IV §3.3.2.3 and §3.3.3.2, once for the year ([AMB-150 to AMB-154](choices-envelope.md)) |
| Inside corner | A receiver 0.30 m wide beside the other wing (Annexe III §3.2.3) |
| Shade in front of a side | 36 azimuthal sectors for the walls and windows of that side ([AMB-085](choices-envelope.md)) |
| Window in a slope | The tilt and the bearing of its slope, its U at that tilt, and the shade in front of the side below it, from its own middle ([AMB-097](choices-envelope.md)) |
| Party wall | Not a loss surface. Its edges with the slab, the roof and the outdoor walls are junctions, the floor between two levels is not ([AMB-084](choices-envelope.md)). `measureShape` gives the lengths along it as `partyBridgesM`, and `junctions.partyWallFloor`, `partyWallRoof` and `partyWallCorner` their coefficients for one house. `neighbour` of a side says where the joined building stands along it, how wide and high it is. It then needs `partyWallStep` where the wall goes on past that building |
| Attic | Outer area = floor area / cos(pitch) + one triangle for each free end of the roof |
| Rooms open up to the slopes | The floor of the part × rise / 2 comes on top of the volume, and each slope is ridge × rake. The attic keeps the rest of the ceiling / cos(pitch) and its free gables, and has the triangle of wall towards the open rooms in Aiu ([AMB-144 to AMB-146](choices-envelope.md#ground-and-unheated-attic)) |
| Lower roof | The interior area of the ground floor that is not under the upper floor and its walls (Annexe IV §1.3.5, Figure 5) |
| Foot of an upper wall | Its interior length is a roof step where the ground floor continues outside it, and a junction with the floor between the levels where it does not |
| Walls of several types | The interior length and height of each type on its side, net of its part of the openings ([AMB-147](choices-envelope.md)) |
| Inner wall on an outer wall | Its length times ψ, towards the outside ([AMB-149](choices-envelope.md)) |
| Lower attic | Its own coefficient b, from its ceiling and the upper walls behind it ([AMB-093](choices-envelope.md)) |
| Wall behind a garage | Its interior length behind the garage, up to the lower of the ceiling and `heightM`. It has the coefficient b of the garage and gets neither sun nor sky ([AMB-094](choices-envelope.md)) |
| Floor over a garage | Its interior area beyond the walls of the ground floor. The walls behind the garage and this floor share one coefficient b ([AMB-101](choices-envelope.md)) |
| Wall in the ground, and the floor | Annexe IV Formulas 32 and 33, and 29 and 30, with the mean depth z of the underside of the slab ([AMB-102](choices-envelope.md)) |
| Floor over a crawl space | Annexe IV Formulas 253 to 257, with the interior area and perimeter of the ground floor ([AMB-296](choices-envelope.md)) |
| Shade of a garage | 36 azimuthal sectors for each window, from its middle to the top of the garage (Annexe III §3.2.3.14) |
| Sunspace | Its planes from its inside dimensions, its hourly temperature from Annexe III §§5.3 and 5.4. The wall behind it is measured as behind a garage, and that wall and its windows take the hourly reductions of the space ([AMB-104](choices-envelope.md)) |
| Shade of a sunspace | For each of its four planes, 36 azimuthal sectors from its middle: the obstacle in front of the side, the house and what stands against it ([AMB-105](choices-envelope.md)) |
| Low floor and mean height | From 1.80 m under the slopes, for the ceilings of the regulation |

[Tests](../tests/any-shape.test.js) hold each shape that another route also knows against that route: the rectangle with every example installation, two storeys under a flat roof, an attic and a heated gable, and the drawn L with a shaded window. All three figures agree to better than 1 part in 100,000. Most agree to the last bit. The rest comes from the order in which equal areas are added: the control thresholds of a year carry a difference in the sixteenth digit to the sixth. The areas, volume and lengths of an L of two storeys under an attic are held against values worked out by hand. [Tests of garages](../tests/shape-garage.test.js) hold the areas, the edges and b against values worked out by hand from the tables. [Tests of sunspaces](../tests/shape-sunspace.test.js) do that too, and hold all three figures against the same house with its sunspace written by hand in the full declaration. [Tests of walls of several types](../tests/shape-walls.test.js) hold two typed sides against the same house with those walls written by hand, and the areas and losses against values worked out by hand. [Tests of pergolas](../tests/shape-pergola.test.js) hold the factors of one window against values worked out by hand from the tables, and all three figures against the same house with those factors written by hand. [Tests of roof windows](../tests/shape-roof-windows.test.js) hold the areas, the U and the horizon of a window in a slope in the same way. [Tests of open slopes](../tests/shape-open-slopes.test.js) hold the areas, volume, junctions and b of an open part against values worked out by hand. Over a whole rectangle its declaration is that of the heated gable, to the last digit. [Other tests](../tests/shape-levels.test.js) do the same for smaller upper floors, and hold one over the end of a rectangle against the same house [drawn level by level](drawing.md).

## What stays with the caller

The shape says nothing of which equipment fits. A stove or one indoor unit may heat at most 100 m² (the other rooms then need heaters of their own), and on two storeys the emitters name the floor they stand on. For [one air unit with electric heaters](houses.md#an-air-unit-with-electric-heaters) the rooms of each storey must add up to its `habitableM2`. The [equipment of the Atelier](../examples/studio/equip.ts) shows how.

## How close the form of the Atelier comes to a real study

[Décrire votre maison](studio.md#describe-your-own-house) was tried on the new houses of five public tender dossiers, all in mainland France: 16 single houses (A1 to A5 and B2 to B12 of the [imported studies](rsee.md#houses-from-two-public-tender-dossiers), and one from a printed report) and 18 rows of three or four houses. The answers follow a rule written before any result was calculated: outside dimensions, windows per side, orientation to 45°, rooms, neighbours, and the nearest choice the form offers for insulation, glazing, airtightness and equipment. No answer was changed afterwards. A pair of unlike houses in one zone and five rows with a printed report only were left out. The 16 single houses come from three projects and the 18 rows from three, one of which has both: five in all. The buildings of one project resemble each other, so a median says less than the number of buildings suggests. These are ranges seen, not a margin of error.

The gap is the form less the study, as a share of the study: median, then lowest and highest. The weather is the conventional years. All was calculated again on 24 December 2026, with the shade of the wall around each window, usual junctions, those of a shared wall among them, and usual hot water. The 16 single houses and 7 of the rows have automatic shutters. Their setting is not in the answers, so they have two results, one at each end of what products offer.

| Houses | Bbio | DH | Cep,nr |
| --- | ---: | ---: | ---: |
| 16 single, shutters that close often | −1 % (−15 to +14) | +4 % (−10 to +16) | +18 % (+5 to +30) |
| 16 single, shutters that seldom close | +3 % (−12 to +17) | +51 % (+27 to +70) | +24 % (+11 to +35) |
| 18 rows, automatic ones close often | −15 % (−25 to 0) | +23 % (−6 to +120) | −5 % (−15 to +56) |
| 18 rows, automatic ones seldom close | −14 % (−21 to +2) | +31 % (+15 to +120) | −4 % (−11 to +58) |
| 16 single, only department, dimensions and storeys | +3 % (−14 to +18) | +48 % (+36 to +95) | +15 % (+3 to +39) |

**The range between the two shutter settings is not a guarantee that the study lies inside it.** For DH it held 7 of the 16 single houses and 2 of the 7 rows with automatic shutters, for Bbio 3 and 0, for Cep,nr 0 and 1. Other differences are larger than the setting of the shutters.

**Values were chosen because they are better founded, and not because they come closer.** The door, the shutter boxes and catalogue glazing came first. Then the wall around each window began to shade it, because the method asks for that ([studio](studio.md#the-windows-of-a-described-house)). That brought DH closer in the median. For Cep,nr it moved the single houses away, from +18 to +25 % and from +27 to +31 %. Then came the usual junctions. They lose a little less than the former teaching values: every median fell by 1 to 4 points. That is closer for the single houses, except for Bbio when their shutters close often, and further away for the Bbio of the rows. Last came the [usual hot water](studio.md#the-hot-water-of-a-described-house) and the pellet stove in houses above 100 m². With them the Cep,nr of the single houses went from +23 to +18 % and from +30 to +24 %. That of the rows went from +1 to −8 %, further away. Each rule was written down before it was calculated. Nothing was changed after a result, with one exception.

**A mistake in the test answers was corrected.** Entrance doors without glass had been counted as windows: 2 m² in most single houses and in the 12 rows of one dossier. Without that mistake alone, the median DH of the rows went from +3 to +22 % when automatic shutters close often and from +18 to +31 % when they seldom do. Their Bbio went from −17 to −18 % and stayed at −17 %, their Cep,nr from −8 to −6 and −5 %. So the earlier DH of the rows looked closer than it was. The table above is without the mistake.

**Then the shared walls of the rows were corrected in two steps, by rules written before.** The library had counted the edge of the floor between the levels along a shared wall, where the method counts none ([AMB-084](choices-envelope.md)). Without it the Bbio of a row is lower by 5 % of the study in the median (4 to 6), which is further away. The edges of a shared wall that do count then got [their own coefficients](studio.md#the-junctions-of-a-described-house) in place of those of an outdoor wall, which adds 6 % (4 to 6). Together the two change little: 0 to 1 % of Bbio, DH and Cep,nr. The right total came out of two errors that cancelled.

**Then two questions were added.** The table has their answers in it. Left open, they give this:

- **The living room**, for the 5 single houses with a stove. [Published sizes](studio.md#the-living-room-around-a-stove) in place of a fixed share lower their Cep,nr by 7 % of the study. Answering lowers it by 1 % more. It stays +20 to +36 % too high.
- **The setback from a joined house**, for the 11 rows that do not stand in line. Answering adds 2 % to their Bbio in the median (1 to 7) and 1 % to their Cep,nr. Their Bbio goes from −19 to −17 %. The furthest one goes from −31 to −25 %. The plans of these rows do not show which house stands in front of which, so a staircase was assumed.

The gap that the page states covers both, answered and left open.

**The same 34 buildings were calculated again on 25 December 2026, before version 0.8.0**, with the same answers. Only Bbio moved, by less than 1 % for each house, because in 0.8.0 [the cooling season could start earlier](../CHANGELOG.md) (AMB-036). Version 0.9.0 takes that change back, so the table and the page show the figures from before it again. They were not calculated a third time.

**On 28 December 2026 they were calculated in both ways**, by the text and with [the rules closest to official results](official-results.md), because the page now opens with the second. The answers and the script are the same. The 12 rows of `rset-m` were left out, because that study is [kept aside](validation.md#studies-kept-aside) now, so 22 buildings remain. With every answer given:

| Houses | Rules | Bbio | DH | Cep,nr |
| --- | --- | ---: | ---: | ---: |
| 16 single, shutters that close often | text | 0 % (−15 to +14) | +6 % (−9 to +18) | +18 % (+5 to +29) |
| | closest | 0 % (−14 to +14) | +6 % (−11 to +19) | +21 % (+6 to +32) |
| 16 single, shutters that seldom close | text | +4 % (−12 to +17) | +53 % (+27 to +72) | +24 % (+11 to +36) |
| | closest | +5 % (−11 to +18) | +57 % (+21 to +78) | +27 % (+13 to +39) |
| 6 rows, both settings | text | −3 % (−10 to +2) | +30 to +123 % | +1 to +59 % |
| | closest | −4 % (−11 to +1) | +30 to +116 % | +2 to +59 % |

A described house does not come closer with the closest rules: what the form does not know of a house weighs more than the rules. The same 3 or 6 houses are above their Bbio ceiling. The page states the widest range of everything measured, these results and the table above together. The closest rules were not measured on the 12 rows, of which some have the lowest Bbio.

**The exception: the status of the hot water machines was corrected after a first measurement had been seen.** At first the median pump counted as one that nobody certified, so the method took 80 % of its COP, and every loss was raised by 10 %. That measurement moved the Cep,nr of the single houses away, to +27 % (+13 to +48) and +34 % (+20 to +54), and left the rows at +1 % (−10 to +69 over both settings). The reason for the correction is in the texts and not in that result: the form describes a house with a usual product, the values are those of certified products, and their certificates are of the kind that the method asks for ([why](studio.md#the-hot-water-of-a-described-house)). The corrected rule was written down before the second measurement, which gave the table above, and no value was changed after it. A reader should still know that the first result was known.

**The coefficients of the junctions are published values of usual details**, window sills included ([list and sources](studio.md#the-junctions-of-a-described-house)). Most come from an older edition of the Th-U rules, read in an unofficial copy, where they are defaults for each detail. The ridge and the edge of a flat roof keep teaching values of our own. The defaults of Annexe IV §5.3 are not used: the text calls them unfavourable, for someone who proves nothing.

- **Under or over the ceiling.** Every study is under all its ceilings. With every answer given, the form agrees for Bbio in 13 or 10 of the 16 single houses, by the setting of the shutters, and in all 18 rows, for DH in all 34, and for Cep,nr in 10 or 9 single houses and 14 rows. Every disagreement is the form saying “over”. Ten of the 16 single studies are within 5 % of their Bbio ceiling, so a small gap changes the verdict.
- **The open weather of the page** changed the Bbio gap little when it was tried, before the door and all that followed, by 2 to 3 points in the median.
- **The three first questions** seem about as close for Bbio as all of them. That is chance: the ceilings also move by 11 % in the median, because the assumed area is larger than the real one.

### Where the Bbio gap comes from

The 15 importable single houses were changed from the study to the form one group of values at a time. The form was then still without a door, shutter boxes, catalogue glazing, the shade of the wall around a window, usual junctions and automatic shutters, so these steps do not add up to the gaps above. Each step is a share of the Bbio of the study. The order matters, since the effects are not independent.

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

**The total is small because large differences cancel.** Correcting one alone can make the result worse: with the true shutters only, the median went from +8 % to −16 %. With every value true except the shape, 11 % remains (0 to +15), and it is largest where the real upper floor is smaller than the ground floor.

**The rows were taken apart in the same way on 25 December 2026**, with version 0.7.0 and the form as it is now. That could be done for 16 of the 18. The library agrees with these studies within about 1 % of their Bbio when it calculates what they declare, so the gap lies in the description.

Those that stand in line are 3 % too low in the median and those that do not 17 %, also with their setback answered. But all 11 that do not stand in line belong to one project, and its one row in line is much too low as well. So standing in line is not what separates them: the project is. For the rows of that project:

- **The junctions** are the largest part, 12 % of the Bbio of the study in the median, and most of that lies along the shared walls. The study declares coefficients there of two to three times ours, for the houses on both sides of the wall. We do not know whether its walls are built in a way that asks for them. The form keeps its [published values](studio.md#the-junctions-of-a-described-house).
- **The windows with the entrance doors, the airtightness and the airflow** also make the form too low, each by less.
- **The slab and the outdoor walls** work the other way: the form loses more through them than the study.

### What is not known

- **DH and Cep were not split in steps.** The import carries no equipment. With the glazing of the study the DH gap falls from +59 to +39 % (A) and from +72 to +42 % (B). The setting of automatic shutters alone moves DH by 78 % of the study in the median of the single houses, so without it no closer figure can be given.
- **Hot water** alone still adds 8 to 14 % of the Cep,nr of the study to the imported single houses. The form has a usual certified machine. What is left of this gap was not split further.
- **When the tank heats** matters as much. The gaps above have the answer of the study, and 28 of the 34 studies restrict the hours. Left at the assumed “at any time”, the median Cep,nr is +28 or +33 % for the single houses and +2 or +3 % for the rows, and one row reaches +70 %. That is why hours nobody gave stay open on the page: it calculates the night and the afternoon as well, and its precision only holds for hours that are given.
- **The five houses with a pellet stove** now keep it in the form. Their electric panels do more of the heating than in the studies: that adds 20 to 29 % of the Cep,nr of the study.
- **The rows** are too low mainly in one project ([above](#where-the-bbio-gap-comes-from)). Whether other rows whose houses do not stand in line would be as far cannot be said from it. The junctions of its shared walls are the open question.
- **A drawn plan** came after these comparisons, which use the areas by side. The plan takes the lengths, the size and the place of each window, the door, a smaller upper floor and a garage. How much closer it comes to the studies is not measured yet.
- **What the form lacks** for these 34 buildings: an upper floor smaller than the ground floor (19, judged by the areas; the plan has it since, the questions do not ask it), an unheated space against a wall (12; the plan has a garage since), roof windows (7; the plan has them since).
