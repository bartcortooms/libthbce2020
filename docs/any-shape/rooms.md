# Floors, garage and unheated spaces of a shape

Part of [A house described by its shape](../any-shape.md). The code adds to the example house there.

## An upper floor smaller than the ground floor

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

## Rooms that are open up to the slopes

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

**What follows from it:** the volume, the slopes, the gable walls up to the ridge, the ceiling and the outer surface that remain for the attic, and the triangle of wall between the open rooms and the attic. The attic takes that triangle into its coefficient b ([AMB-144](../interpretations/walls.md#ground-and-unheated-attic)). A window in an open gable may reach up to the slope. `openSlopes.windows` holds [windows in the slopes](walls.md#windows-in-the-slopes).

| In `envelope` | What it is |
| --- | --- |
| `roof` | The slopes over the open rooms, as for a heated gable |
| `ceiling`, `attic` | Of the rooms that keep a ceiling. Not needed when the part covers the whole level |
| `atticWall` | U of the wall between the open rooms and the attic, with 0.13 m²·K/W on both faces |
| `junctions.ridge` | The ridge over the open rooms |
| `junctions.atticWallTop` | Where that wall meets the slopes |
| `junctions.atticWallFoot` | Where it meets the ceiling below the attic. It takes the b of the attic |

These are refused with their path: a part that covers one slope only, a wing with the ridge across it, a level with more than one inside corner, a part that reaches past the inside corner of an L, where the roofs of both wings meet ([AMB-145](../interpretations/walls.md#ground-and-unheated-attic)), a ceiling below 1.80 m beside it, and on one storey a garage that rises above the eaves against its gable. More than one open part, and an open part beside a flat roof, cannot be declared.

**A flat ceiling of another height** in a part of a level has no field: give the level its mean height by floor area. The volume is then right. For 25 of 70 m² with 0.30 m more, the outer walls come out 0.4 m² too small and the step of 1.5 m² towards the attic is missing. At usual U-values that is about 0.4 W/K. The height of the zone changes nothing on two storeys, and very little on one ([AMB-146](../interpretations/walls.md#ground-and-unheated-attic)).

## An unheated garage against the house

`shape.garage` stands on a side of the ground floor. `startM` runs from the first corner of that side, as for an opening, and the garage may go past its ends. In an inside corner it stands before two walls, and at the bottom of a court before three.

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

## Heated rooms over the garage

The outline of the upper floor may go past the ground floor, as long as the garage is under it. The garage then reaches the ceiling of the ground floor at least. `lowerRoof` is only asked when a part of the ground floor has no rooms above it, and `outerM2` leaves out the roof of the garage where rooms stand on it.

`envelope.garageCeiling` holds the U of the floor over the garage, with a surface resistance of 0.17 m²·K/W on both faces (Annexe IV §1.3.2, Table 1, note 2). `junctions.garageCeilingEdge` holds the ψ of all its edges. `measureShape` returns the area and the length of the edges as `overGarage`. Over the open air there is still no way to describe rooms ([AMB-101](../interpretations/walls.md)).

A floor over the garage can be heated too. It then loses heat to the garage, with the U of `envelope.garageCeiling` ([AMB-630](../interpretations/emitters.md)). Here half of the floor area is over the slab, 30 % over rooms and 20 % over the garage:

```js
floorEmitter: {
  ...floorEmitter, // without storeyPlacement
  otherFloors: [
    { servedAreaRatio: 0.3, backLoss: { boundary: 'HEATED_ADJACENT' } },
    { servedAreaRatio: 0.2, backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: 0.25 } }
  ]
}
```

## The hot water tank in the garage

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
| Electric tank in the house | 69.1 | 2834 | 117.5 | 632 kWh | 132 kWh | 2066 kWh | 3206 kWh |
| Electric tank in the garage | 69.1 | 2707 | 125.6 | 823 kWh | 190 kWh | 2315 kWh | 3384 kWh |
| Heat pump tank in the house | 69.1 | 2883 | 98.8 | 862 kWh | 132 kWh | 1145 kWh | 3134 kWh |
| Heat pump tank in the garage | 69.1 | 2707 | 107.9 | 1137 kWh | 190 kWh | 1374 kWh | 3384 kWh |

The tank stands in colder air and loses more. Its heat no longer helps to heat the rooms in winter, and no longer warms them in summer. Bbio does not look at the equipment. These are teaching equipment and teaching weather.

A heat pump water heater in a garage often takes outdoor air and blows its cold air into the garage. The garage then gets colder, and with it the wall of the house and the tank. **This is not calculated**, and neither is the extra electricity of the fan when that air comes through a duct. The report says both. [A tank outside the heated rooms](../storage.md#a-tank-outside-the-heated-rooms) has the other places and limits.

`GARAGE` without `shape.garage` is refused at `installation.domesticHotWater.location`.

## Soil against the walls

`shape.earth` describes a house that is built into a slope. `heightM` is how far the soil outside stands above the floor inside, for each side that has some.

```js
const dug = structuredClone(house)
dug.shape.earth = { floorThicknessM: 0.3, sides: [{ sideId: 'back', heightM: 1.2 }] }
console.table(measureShape(dug.shape).earth)
```

The part of a wall in the ground loses heat through the soil, and gets neither sun nor sky. The floor takes the formulas of a heated basement. Both use the slab and the soil that are declared for the ground floor ([AMB-102](../interpretations/walls.md)). What the garage covers of a wall is no wall in the ground. These are refused: soil above the ceiling of the ground floor, soil against a party wall, and an opening below the level of the soil. A roof under soil is not described.

## A crawl space under the house

A shape takes `envelope.crawlSpace` in place of `envelope.slab`, with the [fields of a rectangular house](../houses.md#a-house-over-a-crawl-space). The crawl space lies under the whole ground floor and has its interior area and perimeter. The edge of the floor is `junctions.wallFloor`. Heights in the shape stay relative to the floor inside. Soil against the walls (`shape.earth`) is refused together with a crawl space.

## An unheated sunspace against the house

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

The [example house](../any-shape.md), at the teaching weather and with its trees 12 m in front of the garden side:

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

These are refused with their path: a sunspace that reaches past its side, stands on a party wall, overlaps or touches the garage or a joined building, or touches a second side in an inside corner. So are a window only partly behind it, a venetian blind behind it, a roof higher than the ceiling and the floor above it, and an envelope that is mostly opaque. A **heated** sunspace is a room: draw it in the outline, with its glass as windows. A water heater that takes the air of the sunspace is refused too, as the method does (Annexe III §5.4, p. 124).

What the method does here is worth knowing before reading the figures ([AMB-104 and AMB-105](../interpretations/walls.md)):

- **A window behind the sunspace lets in no fresh air on summer nights.** The method counts only windows that give on the open air among those people open.
- **Glass without blinds or openings gets very hot.** The method sets no upper limit. A space of clear glass can pass 100 °C at the teaching weather, which no real one does.
- **The wall and the windows behind get two filters**: their own shade first, such as an overhang or trees, then the share that the sunspace lets through.
