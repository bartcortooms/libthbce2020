# A house drawn from exterior corners

How much more exposed wall does an L plan have at the same floor area? Compare the [rectangular electric house](houses.md) with `exampleDrawing()`. Both have 80 m² inside the walls, 76 m² of habitable area (SHAB), 13 m² of windows and the same equipment. All dimensions, products and commissioning conditions in the example are teaching assumptions.

```js
import {
  compile, exampleDrawing, exampleHouse, inspectDrawing,
  simulate, siteOf, teachingClimate
} from 'libthbce2020'

const drawing = exampleDrawing()
const inspection = inspectDrawing(drawing)
if (inspection.status === 'invalid') throw new Error(JSON.stringify(inspection.reasons))
console.table(inspection.surfaces)
console.table(inspection.geometry.faces.map(face => ({
  wall: face.id, bearing: face.orientation,
  outsideM: face.exteriorLengthM, insideM: face.interiorLengthM,
  opaqueM2: face.netLossAreaM2, masks: face.nearMasks.length
})))
console.table(inspection.junctions.map(j => ({
  edge: j.id, lengthM: j.lengthM, psiWmK: j.psiWmK, lossWK: j.transmissionWK
})))

const climate = teachingClimate(siteOf(drawing))
for (const input of [exampleHouse('electric'), drawing]) {
  const model = compile(input, climate)
  const report = await simulate(model)
  console.log(input.id, report.bbio, report.dh, report.finalEnergy)
}
```

## Read the plan

The points below are exterior coordinates in metres. The drawing starts at the southwest corner, walks counterclockwise and closes automatically. The 350 mm inward offset includes the complete thickness of each wall.

```text
       y north
         ↑
    8.7  ┌────── north ─────┐
         │                  │ return-east
         │                  │
    4.7  │                  └─────────────┐
         │                   return-north │
    west │                                │ east
         │                                │
      0  └─────────── south ──────────────┘ → x east
         0                 8.7          12.7
```

Inside the walls, a 4 m by 4 m recess removes 16 m² from a 12 m by 8 m rectangle. The two shorter sides of the recess replace equal lengths on the outer perimeter. The L plan therefore measures 40 m around its inside boundary. Multiplying by the 2.5 m loss height gives 100 m² of gross façade. Removing each window from its own face leaves 87 m² opaque.

| Quantity | 10 × 8 m rectangle | L plan |
| --- | ---: | ---: |
| Inside perimeter | 36 m | 40 m |
| Heated air volume | 200 m³ | 200 m³ |
| Opaque wall area | 77 m² | 87 m² |
| Wall transfer at U = 0.23 W/(m²·K) | 17.71 W/K | 20.01 W/K |
| Linear bridges, sum of Ψ × length | 11.60 W/K | 13.25 W/K |

The L plan's bridge total includes five outside corners and one inside corner. At a 20 K indoor–outdoor difference, its extra wall and bridge transfer is (2.30 + 1.65) × 20 = **79 W**. This comparison excludes the change in ground losses, air leakage and solar exposure. Annual demand also depends on weather, controls and gains.

## Editing the house

A `Drawing` is editable JSON. Save the original with `JSON.stringify(drawing)` and recompile after editing. The [example source](../src/drawing.ts) shows all the fields.

1. Edit `house.exteriorVertices`, keeping the sides axis-aligned. Each entry in `house.faces` starts at the corresponding vertex and ends at the next. Give each wall an identifier, a construction reference and its own sourced inward offset. Set `rotationClockwiseDegrees` to rotate the entire plan. Face IDs stay fixed during rotation. The computed orientations use compass codes, or clockwise degrees from south for intermediate bearings.
2. Place each bay on its host face. Measure `startM` along the **exterior** edge from its starting vertex and `sillM` from floor level. Windows must fit both the exterior receiver and the heated interior face. They must leave positive opaque area.
3. Call `dimensionPlan(drawing.house)` before choosing products. A ready result gives `geometry.faces`, `geometry.bays` and `geometry.junctions`. For example, the two returns in the recess cast lateral masks on one another. The geometry keeps their actual exterior widths and depths separate from the interior loss areas. A window on either return needs product light data with lateral shading handled at the receiver. Its `solarMounting.glazingToExteriorPlaneM` is the depth of the reveal, and the masks take it in ([AMB-095](interpretations/windows.md)). With 0 no reveal is counted, and the assumptions of the report say so. The solar factors of such a window must not have the reveal in them.
4. Match construction IDs to `envelope.wallConstructions` and `envelope.windowTypes`. Each junction needs an exact ID selection or a unique selection by kind and connected construction IDs. An exact selection takes priority. The inside corner uses a detailed vertical receiver on `return-east`. Its first 0.30 m receives the mask from the perpendicular wing. The external surroundings have a separate declaration.
5. Declare `regulatorySurface` independently, including habitable area and the main-room inventory. If dimensions change, also review the elevation, pressure-height band, ceiling-height declarations and the floor areas served by equipment.

`inspectDrawing(drawing)` resolves the geometry and associated constructions without a weather year. For the physical checks of either helper an invalid result carries `reasons`, each with `code`, `inputPath`, `componentId` and `message`. The complete study checks additional product, installation and climate inputs. Use `tryCompile(drawing, climate)` for a form that displays its `issues` by `path`.

```js
import { dimensionPlan, exampleDrawing } from 'libthbce2020'

const { house } = exampleDrawing()
house.bays[0].startM = 0.1
const result = dimensionPlan(house)
if (result.status === 'invalid') console.table(result.reasons)
```

That edit places the living room opening 10 cm from the outer corner. The opposing surface starts 35 cm in, so the first issue points to `house.bays[0]`. The opening cannot be clipped to fit.

## Supported shapes and boundaries

| House kind | Physical boundary |
| --- | --- |
| `ORTHOGONAL_SINGLE_LEVEL` | One rectangle or one L with four or six vertices and a flat roof. |
| `ORTHOGONAL_PARTIAL_UPPER_STOREY` | Two aligned rectangles with the upper level covering one end. The lower terrace and upper roof have separate construction references. |
| `RECTANGULAR_PITCHED_ROOF` | One or two full rectangular levels with a centred cardinal ridge, symmetric parallel roof layers and zero eave projection. A heated gable uses two sloping loss areas. A lost attic uses the heated ceiling and a separate unheated enclosure. |

For multiple levels, `surfaces.groundFloorM2` describes the slab and `heatedFloorsM2` sums heated floors. The declared `habitableM2` remains distinct. Read `roofOrCeilingM2` with `roofBoundary`. In a lost attic, that area is the heated ceiling and excludes the unheated roof slopes. The [geometry](../src/method/authoring/residential-house-geometry.ts) follows the opposing interior dimensions of Annexe IV §1.3.5 and separates the exterior mask dimensions of Annexe III §3.2.3.11, equation 19. The [pitched roof calculation](../src/method/authoring/residential-pitched-house-geometry.ts) also reports the complete unheated enclosure when relevant.

The drawing route covers one heated group with explicit absence of external obstructions. Arbitrary polygons, courtyards, overhanging levels, external masks and negative junction coefficients fall outside this scope. The compact and drawing inputs are alternative declarations. A drawing takes its openings from the plan and its lengths from the generated junctions. Leave out compact `geometry`, `envelope.windows` and `envelope.bridges`.
