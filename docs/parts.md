# How do the home and office contribute to Bbio?

Use `simulateBbioParts` when each part has its own complete thermal balance. This classroom example places two independently balanced wings at one site. Their exterior assemblies match. Their use, reference areas and lighting differ. Both the building and [weather](climate.md) are invented.

```js
import { exampleBbioParts, simulateBbioParts, siteOf, teachingClimate } from 'libthbce2020'

const input = exampleBbioParts()
const climate = teachingClimate(siteOf(input.parts[0].declaration))
const report = await simulateBbioParts(input, climate)
console.table(report.parts.map(part => ({
  id: part.partId,
  basis: part.referenceSurface.basis,
  areaM2: part.referenceSurface.value,
  lightingKWh: part.annualEnergy.lighting / 1000,
  points: part.totalBbio,
  limit: part.rawMaxBbio
})))
console.log(report.totalBbio, report.rawMaxBbio)
console.table(report.needsOutputs.building.monthly.map(month => month.energyWh))
```

Try changing the office daylight declaration. In `input.parts[1].declaration.building.zones[0].groups[0].bureauxLighting.locals[0]`, set `daylightAccessRatio` to 0.5. Run the study again with the same climate. Compare office lighting, heating and cooling. How much does less daylight change the lighting heat released into the room? The dwelling should stay unchanged.

## Check the arithmetic

The home declares 76 m² of habitable area (SHAB). The office declares 80 m² of useful area (SU). Preserve each basis. For every month, sum actual heating, cooling and lighting Wh separately across the zones. Convert them to points using Annexe II §5.2.1, Eq. 126.

```text
monthly points = (2 × heatingWh + 2 × coolingWh + 5 × lightingWh) / (1000 × 156)
```

The sum of the unrounded months gives `totalBbio`. The two declared 2025 cases give limits of 74.76 and 114.2 points. The combined ceiling is (76 × 74.76 + 80 × 114.2) / 156, exactly 92611/975. `reportedMaxBbio` displays 95.0. `atOrBelowBbioLimit` compares the raw result to the exact ceiling, before display rounding (AMB-067). It addresses only this conditional Bbio comparison.

`needsOutputs` keeps annual and monthly results by group, zone and building. Its hierarchy records the AMB-079 engineering interpretation. Each part retains its threshold inputs, assumptions and coefficients. Match `diagnostics` by `partId`. Reports omit the hourly weather and simulation state.

## Declare the boundary

- List every source zone once in `zoneIds`. Give each part a complete `BioclimaticDeclaration` with its own building, zone, group identifiers, envelope and [starts](bbio.md). Scope each reference surface to its part ID. Supply one Th-BC climate matching every building location.
- Use at most one housing zone (individual or collective) and one office zone. Keep all groups of a residential zone together. A shared Hall requires explicit `sharedZoneBbio`. Splitting a source zone, sharing a buffer across parts and automatically reclassifying a minority use (AMB-029) are unsupported.
- Housing requires its own humidity starts, explicit applicability, permit and applicable modulation inputs. An office requires one group, local lighting areas and daylight access, a permit year and an independently established Chapter V category.
- Confirm that each use is in scope on the actual filing date. All parts must use the same permit year. The office route accepts 2022–2025, using the pre-2026 Table 79 lighting convention. In particular, the later consolidation differs on the meeting room illuminance. A post-2025 office or mixed calculation is refused. The mixed and office cases have no official reference validation here. This study covers Th-B only.
