# Read and write a building as gbXML

Revit, Rhino and other drawing programs can write a building as [gbXML](https://www.gbxml.org/). `libthbce2020/gbxml` reads such a file and describes the building in metres and degrees: its levels, walls, rooms, openings, floors and roofs. It calculates nothing. It does not load the calculation or need the Atelier, so another website can use it alone. `writeGbxml` [writes a described house](#write-a-described-house) for such a program, and weighs as much again.

```js
import { readGbxml } from 'libthbce2020/gbxml'

const { building, refused, facts } = readGbxml(await file.arrayBuffer())
if (refused) console.log(refused, facts) // 'UNIT', { quantity: 'length', found: '' }
else for (const { name, walls, rooms } of building.levels) console.log(name, walls.length, rooms.length)
```

It takes text or bytes, in UTF-8 or UTF-16, in Node.js and in a browser. The file goes nowhere. A house of 2 MB takes about 0.1 s. For a file from a stranger use a worker: one made to be slow can take some ten seconds.

The Atelier [opens these files](studio/plan.md#a-plan-from-gbxml) as the plan of a house. It takes only the shape.

## What it gives

[types.ts](../src/gbxml/types.ts) has every field. Heights in a level are measured from that level, and those of roofs and floors from the zero of the file.

| Part | What to know |
| --- | --- |
| `levels` | From low to high, only those with a room. `walls`, `rooms` and `openings` have the names and axes of a plan from [Sweet Home 3D](studio/plan.md#a-plan-from-sweet-home-3d) in the Atelier |
| `walls` | Whole walls, joined from the pieces of the file. `beyond` is `outdoors`, `ground`, `space` (another room) or `unknown`. `areaM2` includes the openings |
| `rooms` | Outline, and the area and volume that the file states. `outline` says whether the room or its floors drew it |
| `openings` | The middle on the wall, sill, width, height, and `window`, `door` or `hole` |
| `floors` | What lies below, and the rooms above and below |
| `roofs` | One for each plane, with tilt, bearing and area. A ceiling of which the file does not say what is above is here too, as `unknown` |
| `north` | Clockwise from the top of the sheet |
| `thermal` | U-values, SHGC and equipment as found, with their unit. Nothing uses them |
| `notes` | What was `joined`, `left-out` or a `doubt`, as a code with its count and sizes |

There are no sentences in it: a page says what a code means in its own language.

## What it refuses

| Code | Why |
| --- | --- |
| `UNIT` | A unit of length, area or volume is missing or not in the schema. It is never guessed |
| `COORDINATE` | A coordinate is no finite number, or lies more than 10,000 km away |
| `DOCTYPE` | The file has a document type, and could define entities |
| `MALFORMED`, `ENCODING`, `NOT_GBXML` | It is no sound XML, not in UTF-8 or UTF-16, or another format |
| `TOO_LARGE`, `TOO_DEEP`, `TOO_MANY` | More than 40 MB, 60 levels of elements, 6,000 surfaces, 6,000 openings, 1,000 rooms or 60,000 points |
| `NO_WALLS` | There is no room or no wall |

## What is the schema's, and what is ours

The names, units and types of surfaces come from the [schema](https://github.com/GreenBuildingXML/gbXML_Schemas), version 7.03. So does the limit of 60° between a wall and a roof. The rest is our choice:

- **Joining walls.** Pieces on one level become one wall when they turn less than 1° and lie at most 12 cm beside its line, with gaps of at most 30 cm. `stepM` is the largest distance. A round wall stays in its pieces.
- **Levels.** A wall across several levels is cut at each. A part lower than 0.5 m stays with the rest of its wall.
- **The same room on both sides.** Programs write this for a glazed front that they did not recognise. When only one side has a room, `beyond` is `unknown`.
- **An outer wall with rooms on both sides** keeps what the file says, and has `inside`.
- **A sloping surface called a wall** is a roof when it lies flatter than 60°.
- **The outline of a room** must lie on its floors. Some files have a square of the right area somewhere else. Then the floors give the outline.
- **Which room is above a floor** comes from their heights, because files do not keep to the order of the schema.

## What stays doubtful

- **Which face of a wall is drawn.** Few files say so. `toRoomM` is the distance from the line of a wall to its room, where the two were drawn apart.
- **Thickness.** It is the sum of the layers of the construction, which can be a standard one that the program filled in. `THICKNESS_AGAINST_ROOMS` says when the drawing does not fit it. Without all layers there is none.
- **Heated or not.** `condition` is the mark of the file. A garage can be marked as heated, so ask.
- **North.** An angle of 0 may mean that nobody set it. For another angle we take the turn as clockwise, as the schema counts an azimuth, but it does not say so there.
- **Below a raised floor** is open air or a crawl space: the schema has one word for both.

It was tried on five files from Revit 2016 and 2017, two of them of whole houses. In both, the joined walls have the total area of their pieces. Files from other programs, Rhino among them, have not been tried.

## Write a described house

`writeGbxml` writes a house that is [described by its shape](any-shape.md), for a program that draws or calculates energy. It takes a declaration that `measureShape` accepts, and needs no weather.

```js
import { writeGbxml } from 'libthbce2020/gbxml'

const { xml, notes } = writeGbxml(house, { names: { ground: 'Rez-de-chaussée' } })
for (const { kind, code, metres } of notes) console.log(kind, code, metres) // 'other-form' 'INNER_FACES' 0.35
```

**What is in it.** One space for each level, and the attic, the garage and the sunspace as unheated spaces, with area and volume. Every surface with its corners, what is on both sides, and its U where the declaration has one. Every window at its place with its U, its solar factor and its light transmission. The latitude, the longitude, the altitude and the orientation. No names, address or postal code: the schema asks for a postal code, and its element is empty.

**The spaces are closed.** A surface between two spaces is there once, with both, and its normal points out of the first. A test follows every edge of every space in the text of the file, without the reader: it belongs to two surfaces, in opposite directions.

The choices that are ours:

- **Inner faces.** Walls and floors have no thickness, and lie where the calculation measures them. So the areas are those of `measureShape`. The house is lower by the thickness of the floor between its levels. A program that expects the middle of a wall finds the house smaller. The thickness is in the construction.
- **True north.** The coordinates are turned, and `CADModelAzimuth` is 0. The schema does not say which way that angle counts.
- **R beside U.** The U of the declaration includes the air on both faces. The material has the resistance without it, by the values of Annexe IV §1.3.2, Table 1. A slab has only its own resistance, because the soil is for the program to calculate. The floor of a sunspace has the resistance that follows from its U, with the soil if that U counts it. A program may read the resistance alone: OpenStudio does.
- **What has no U in the declaration**, such as the walls of a garage and the slopes over an attic, has the construction `not-declared`, with a name and no values. The schema asks for a construction on every surface.
- **A wall with a neighbour** is an `InteriorWall` with one space.
- **The garage** keeps its outside width and depth, moved to the inner face of the wall of the house.
- **The sunspace.** Each of its glazed sides is a window with an edge of 5 cm, so that something of the surface is left around it.

`notes` lists what is in `other-form` and what is `left-out`, as codes. Left out are the thermal bridges with their ψ, the equipment, the airtightness, the inertia, the rooms, the shutters, what gives shade, the colours and the ceilings of the regulation. Of a sloping roof beside a smaller upper floor the declaration has an area and no planes: its ceiling is written as a flat roof (`LOWER_ATTIC_FLAT`).

It was read back with our own reader and by the Atelier, and its elements were compared with those that Revit writes. The files of the example, of described houses and of every shape in the tests are valid by the schema 7.03.

**Opened by another program.** [OpenStudio](https://github.com/NatLabRockies/OpenStudio) 3.11.0 read 22 of these files, among them every shape in the tests. Every space is closed. The volumes, the areas, the direction and slope of each surface, the size, U, solar factor and light transmission of each window and the resistance of each wall, roof and slab are those of the file. A wall with a neighbour loses nothing there, a slab lies on the ground, and a window towards a sunspace belongs to both spaces. A `not-declared` construction, and a floor between two levels, has no resistance there: give them one before you calculate. No commercial program has opened a file yet.

The schema is not kept here. With a copy of it, `GBXML_SCHEMA=/path/to/schema.xsd npx vitest run tests/gbxml-write.test.js` also checks the file against it.

In the Atelier, open **Enregistrer · Save**, then **Données et formats techniques · Data and technical formats**, and save **La maison au format gbXML · The house in gbXML format**. The page then lists what the file says in another form and what it leaves out.
