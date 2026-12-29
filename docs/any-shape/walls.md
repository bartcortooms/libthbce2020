# Walls, windows and shades of a shape

Part of [A house described by its shape](../any-shape.md). The code adds to the example house there.

## Walls of several types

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

What lies against a wall follows the type at that place: soil, a garage, a lower attic or a sunspace. An opening over two types takes its area from both. For a lower attic, `wallsBehind` has one entry for each type on the side, with `wallTypeId`, because the outline does not tell which part the attic hides. A party wall has no loss, so its type changes nothing ([AMB-147](../interpretations/walls.md)).

**One thickness.** `wallThicknessM` holds for the whole house, whatever the type. The areas lie between interior faces, so a wall that is really thicker makes the rooms behind it slightly smaller than calculated.

**One ψ for each kind of junction.** Two types can meet in a corner or along a side. `outsideCorner` then holds for all corners: declare the mean by length when they differ. Nothing is added where two types meet in one plane ([AMB-148](../interpretations/walls.md)).

**Inner walls.** With insulation on the inside, a load-bearing inner wall interrupts it, and heat leaves along that edge. `shape.innerWalls` gives the length of such edges for a side and a level, and `junctions.innerWall` their ψ. An edge of length L adds ψ × L to the losses and nothing to the area of the wall. Annexe IV §5.3.1.6.2 (p. 306) prints usual values: 0.41 W/(m·K) for masonry with insulation inside, 0.99 for concrete, and 0.08 or 0.11 with insulation outside. The outer end of an old wall that became an inner wall beside an extension is such an edge too. A light partition that leaves the insulation whole is not ([AMB-149](../interpretations/walls.md)).

These are refused with their path: a type that is not declared, a part that reaches past its side or lies wholly inside the thickness of a corner, two parts in one place, and an inner wall on a party wall.

## An overhang above a window, and fins beside it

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

The method takes each shade as endless: an overhang goes on past both sides of the window, and a fin goes on above and below it. A narrow canopy therefore shades more here than outside. The wall around the window keeps its full sun ([AMB-103](../interpretations/windows.md)). A fin on the side of an inside corner is refused, because the other wing is already the shade of that edge. A shade that lets a part of the sun through is not an overhang: see the next section.

## A pergola, and fixed slats before a window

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
| `SOLID` | As an overhang over each window under it ([AMB-103](../interpretations/windows.md)) |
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

The [example house](../any-shape.md) has a Bbio of 69.7 and a DH of 2,953 without shade, 71.8 and 2,563 with this pergola, and 75.1 and 1,999 with the slats. These are teaching values, also for the glass.

**With another shade.** Fins, an inside corner or an overhang keep their own place beside a pergola or slats, measured from the outer face of the wall ([AMB-152](../interpretations/windows.md)). These are refused with a reason, because the rules say nothing of them: a window only partly under a cover or higher than it, a window under two covers, slats under a pergola, a pergola over a sunspace, slats behind one, an overhang under a solid cover, and a venetian blind. An **awning that rolls out** is refused too: the rules do not cover movable protections that stand out from the wall (Annexe IV, p. 66). A cover that slopes cannot be described.

## Windows in the slopes

`roof.windows` of a heated gable holds the windows in its slopes, and `roof.openSlopes.windows` those over [open rooms](rooms.md#rooms-that-are-open-up-to-the-slopes). Each names the side at the eaves below it. `startM` runs along that side as for an opening. `upM` runs up the slope, from the interior face of the wall to the lower edge of the window, and `heightM` lies along the slope.

```js
shape.roof = { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x', windows: [
  { id: 'bathroom', sideId: 'north', typeId: 'roof', startM: 2, upM: 1, widthM: 0.78, heightM: 0.98 }] }
envelope.windowTypes.roof = { ...roofWindow, uValue: 1.3, inSlope: { uHorizontal: 1.8 } }
```

`uValue` is that of the upright window and `inSlope.uHorizontal` that of the window laid flat. Without a better value it is 1.6 times the first (Annexe IV §3.2.2, Formula 3). A type with a shutter also gives `uHorizontalWithPM`. Declare the solar and light factors as installed: below 60° the roof takes nothing from the sun, but its thickness takes light ([AMB-097](../interpretations/windows.md)). `measureShape` returns `roofWindowsM2`, which `windowsM2` includes. `roofM2` stays the whole slope.

These are refused: a window past the ridge or the ends of its slope, two windows in one place, Venetian blinds, and a window in another kind of roof.
