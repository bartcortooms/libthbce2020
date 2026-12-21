# From dimensions to a thermal network

This experiment describes one thermal group surrounded by outside air. Its three-node model has one daily heat capacity. Try changing the insulation, window area or daily inertia separately and replaying the same weather hour.

## Build a rectangular shell

The dimensions below measure heat loss surfaces. The floor is above an open passage. A floor in contact with soil would need a separate equivalent transmittance calculation.

```js
import { compileEnvelope, exteriorLayers, rectangularSurfaces } from 'libthbce2020'

const wall = exteriorLayers('horizontal', [
  { id: 'masonry', resistanceM2KPerW: 0.83 },
  { id: 'insulation', thicknessM: 0.12, conductivityWPerMK: 0.04 }
])
const surfaces = rectangularSurfaces({
  widthM: 10, depthM: 5, heightM: 3,
  wall, roof: { uWPerM2K: 0.10 }, floor: { uWPerM2K: 0.50 },
  windows: [
    { id: 'sun', facade: 'south', areaM2: 6, uWPerM2K: 1.5 },
    { id: 'view', facade: 'north', areaM2: 4, uWPerM2K: 1 }
  ]
})
const shell = compileEnvelope({
  groupAreaM2: 50, inertia: 3, surfaces,
  bridges: [{ id: 'junction', lengthM: 25, psiWPerMK: 0.2 }]
})
const network = shell.at({ streams: [
  { massKgPerS: 0.03, humidityKgPerKg: 0.01 },
  { massKgPerS: 0.01, humidityKgPerKg: 0 }
] })
const gains = { outdoorC: 10, airW: 100, surfaceW: 30, massW: 200 }
const trace = network.explain({ previousMassC: 20 }, gains)
console.table(shell.report.surfaces)
console.table(trace.transmission)
console.log(network.model, trace.mean, trace.end)
```

All inputs are illustrative. `airW`, `surfaceW` and `massW` are already allocated net powers. A window U-value supplies transmission only. This experiment takes solar gains separately. Each window occupies part of one gross surface. Supply the actual group area independently for daily inertia. Width spans the north and south walls. To model other shapes, pass named surfaces directly.

```js
const face = {
  id: 'garden-wall', kind: 'wall', grossAreaM2: 18,
  construction: { uWPerM2K: 0.26 },
  windows: [{ id: 'bedroom', areaM2: 2, uWPerM2K: 1.3 }]
}
```

Supply windows and bridges as empty arrays when absent. IDs of surfaces, windows and linear junctions must be unique within the group. Declare the current effective window U including any blend due to protection. Recompile when the fabric or protection changes. For changes in outdoor mass flow only, reuse the compiled shell and call `shell.at` again. An externally calculated heat-capacity flow may instead be supplied as `shell.at({ conductanceWK: 40.789 })`.

## Check the calculation

These references are to the arrêté du 4 août 2021. The source distinguishes heat transmission through an assembled component from heat exchange between the model nodes.

1. **Wall U.** Annexe IV §4.3.1.1 formulas 225–226 give the insulation resistance 0.12 / 0.04 = 3 m²·K/W and the layer sum 3.83 m²·K/W. The selected horizontal heat flow uses inside and outside film resistances 0.13 and 0.04 from Table 62. The total is 4.00 m²·K/W. For this uniform wall with no corrections, §4.3.1.2.1.1 formulas 237–238 give U = 0.25 W/(m²·K). Plane assemblies use films rounded to two decimals and final U to two significant figures. An explicitly declared U is consumed as supplied.
2. **Transmission.** Annexe III equations 210, 257, 295, 304 and 307 give these contributions with exterior factor 1. The 90 m² of gross walls contain 10 m² of glass. The remaining 80 m² conduct 20 W/K. Roof and floor contribute 5 and 25 W/K, and the junction adds 5 W/K. The opaque and bridge branch thus has HTH = 55 W/K. Windows conduct 13 W/K directly to the surface node. Whole-envelope transmission is 68 W/K.
3. **Storage.** Table 53 class 3 gives an exchange area ratio of 2.5 and daily capacity density of 165 kJ/(m²·K). Equations 317 and 320 give 125 m² and 8,250,000 J/K. For directly specified data, replace the class with `inertia: { exchangeAreaRatio: 2.5, capacityKJPerM2K: 165 }`.
4. **Internal exchange.** Equations 311–313 and 323–326 give a model area of 225 m², combined exchange coefficient of 9.1 W/(m²·K), air–surface conductance of 775.568… W/K and surface–mass conductance of 1,137.5 W/K.
5. **Exterior exchange.** Equations 339–341 put the opaque mass path in series with the surface–mass link. The outside–mass coefficient is 55 × 1,137.5 / (1,137.5 − 55) ≈ 57.794 W/K. Combining these two resistances gives the original 55 W/K. Adding the outside–mass coefficient directly to the 13 W/K bay term would overstate steady fabric losses.
6. **Air renewal.** Table 52 and equations 333–335 give 0.03 × (1006 + 1830 × 0.01) + 0.01 × 1006 = 40.789 W/K. All streams are incoming dry-air mass flows at outdoor temperature. This experiment excludes supply temperature offsets and heat recovery.

`trace.transmission` divides the two exterior heat flows in the [hourly balance](method.md) among the parallel branches in proportion to their W/K contributions. A positive entry adds energy to the group. These are allocations of the common group model. The trace cannot recover individual physical surface temperatures.

## Limits

The layered calculation applies to uniform planar assemblies with no integrated bridge, air circulation or inverted roof rain correction. For specific films, use `{ insideFilmM2KPerW, outsideFilmM2KPerW, layers, corrections: 'none' }`. Use a finished U for corrected assemblies or tilted faces, established for the actual inclination. Avoid counting a bridge twice.

The teaching network supports positive daily exchange area and nonnegative conductances. It accepts zero U, zero flow and zero capacity when the simultaneous balance remains solvable. Equation 339 is singular at HTH = Hgmqs. At HTH > Hgmqs the formula gives a signed coefficient outside this teaching network's scope. Neither case is approximated by a different formula.
