# Why does this hour need heat?

The [thermal network](method.md) predicts three temperatures for prescribed node powers. The inverse question is how much heating or cooling would bring the hour's **mean sensed temperature** to the target. An emitter warming the air and a radiant panel delivering the same power have different effects. The group response matrix makes this difference visible.

## Try an hour

This teaching example has 20 m² of useful area, 90 m² of internal surface, 45 m² of daily mass exchange area and no outdoor heat exchange. The capacity is 100 Wh/K. The chosen starting temperature and targets are explicit inputs.

```js
import { prepareResponse, bbioControl } from 'libthbce2020'

const group = prepareResponse({
  airOutsideWK: 0, surfaceOutsideWK: 0, massOutsideWK: 0,
  airSurfaceWK: 40950 / 132, surfaceMassWK: 409.5, capacityJK: 360000
}, 20)
const start = { previousMassC: 18 }
const gains = { outdoorC: 18, airW: 0, surfaceW: 0, massW: 0 }
const control = bbioControl({
  heatingC: 19, coolingC: 26, heatingAuthorized: true, coolingAuthorized: false
})
const hour = group.step(start, gains, control)
console.table([hour.matrix.free.mean, hour.matrix.convective.mean, hour.matrix.radiative.mean])
console.log(hour.heatingW, hour.mean.operativeC, hour.end.operativeC)
```

The free trial stays at 18 °C. Both forced trials raise the mass by 2 K and leave it at 20 °C. Their average mass temperature is 19 °C. The table shows how the air and radiant temperatures differ.

| Input | Mean air °C | Mean radiant °C | Mean operative °C |
| --- | ---: | ---: | ---: |
| No emission | 18 | 18 | 18 |
| 200 W convective | 19 + 928/819 | 19 + 200/819 | 19 + 564/819 |
| 200 W radiative | 19 + 200/819 | 19 + 200/819 | 19 + 200/819 |

With convection, 200 W passes through both internal links. The differences are 200 / 409.5 K across surface to mass and 200 / (40950 / 132) K across air to surface. With radiation, 100 W reaches the mass directly and only 100 W crosses the surface link.

The conventional emitter splits its power equally. The sensor weights air and radiation equally. Their blended 200 W response is 1201/819 K above the free temperature. The target needs 1 K, so the emitter supplies 200 × 819/1201 ≈ 136.39 W. The average operative temperature reaches 19 °C and the endpoint reaches about 19.68 °C. Use `hour.state` as the next predecessor.

To replay a saved hour, pass its original `base` powers to the controller. The `inputs` record already includes emission and is intended for replay through the physical kernel.

```js
const saved = JSON.parse(JSON.stringify(hour))
const replay = prepareResponse(saved.model, saved.areaM2)
  .step({ previousMassC: saved.previousMassC }, saved.base, saved.control)
```

## Source and interpretation

Equation numbers below use the arrêté du 4 août 2021, Annexe III, chapters 5 and 8.

- **Three trials** (§5.21.3.14). The matrix has five rows (air, resolution surface, mass, radiant and operative) and six columns (three trials evaluated at the mean and endpoint). The prescribed test power is 10 W/m² × group area. Each trial starts from the same prior mass and sees the same base powers. The matrix alone is available via `group.matrix(start, gains)`.
- **Fictive surface** (§5.21.1 and Eqs 311–314, 325, 369–371). The resolution temperature S includes some air influence. Recover the mean radiant temperature using R = A + (1 + 2.5/6.6)(S − A). Operative temperature is (R + A)/2. This reconstruction can put R outside the interval between A and S.
- **Radiative split** (Eqs 323, 326, 350, 361, 372). Infer the two exchange areas from the actual conductances. The fraction reaching daily mass is Amq / Atparois. The share lost through glazing is Hges / (9.1 × Atparois). The remainder reaches the surface. The 2020 text calls this share the fraction « récupéré au nœud de température θs » but omits an explicit expression. Using a net share follows the window deduction and the older Th-BCE 2012 Eqs 488 and 511. This is an engineering interpretation (AMB-040). A direct split with no loss would give different results. Equivalent mass area may exceed internal area, so a signed remainder is preserved. These shares do not describe solar shortwave gains.
- **Free response** (Eqs 800–802). For heating, take the higher of the program and active restart temperatures and add signed spatial, temporal and presence corrections. For cooling, take the lower and add signed spatial and temporal corrections. Each sensor weights the current free mean air and radiant temperatures. Heating has priority if both strict comparisons hold. Equality alone does not call an emitter.
- **Crossing** (§8.1.3.4–5). Eq 803 refers to « puissance totale du système ». Eq 806 prints 10 in the numerator, whereas the trials inject 10 × area in watts. The API reports total group watts, multiplying by area once. `group.line(start, gains, control.heating)` reports the slope in W/K and intercept in W even during a neutral hour. Equation 807 evaluates the same line as slope × (target − free). The difference in the denominator comes directly from the kernel's linear response to the mixed test load. Subtracting the two absolute temperatures can lose a small positive difference.
- **Heat injection** (Eqs 809, 825–827). Apply the selected season and inject the delivered power with the same split as the trials. The physical solve gives the corresponding mean and endpoint by linearity. `operativeC` is physical. `correctedOperativeC` subtracts spatial and temporal drift only while power is delivered. Presence changes the heating target alone.

## Reading the result

| Field | Meaning |
| --- | --- |
| `selected` | Heating, cooling or neither, before seasonal gating |
| `requestedW` | Unconstrained intersection with the chosen setpoint |
| `crossingW` | Eq 807 after excluding negative power for a custom uncooled group |
| `authorizedW` | Eq 809 after applying authorization to the selected service |
| `deliveredW` | Useful power after any explicitly declared experimental limit |
| `heatingW`, `coolingW` | Nonnegative reporting magnitudes of delivered power |
| `unmetW` | Requested minus delivered, signed like the request |
| `injection` | Signed air, surface, mass and bay-loss powers. They sum to delivered power. |

Heating is positive and cooling negative in the signed fields. `flows` describes the net inputs at the nodes. Deduct `injection.bayLossW` exactly once if starting from gross emitter power.

## Limits

The conventional helper implements the Th-B emitter in §8.1.3.1.1. Annexe II §5.2.1 requires cooling needs even where a dwelling lacks cooling equipment. The helper uses both conventional services and explicit group season flags. No installed corrections or anticipatory restart apply (§8.5.1). The caller supplies the hour's schedule and seasons.

For teaching experiments, `EmitterControl` accepts explicit weights, corrections, restart values, equipment availability and optional finite capacity via a numeric `capacityW`. The string `'ideal'` selects the infinite-capacity intersection of §8.1.3.5. A finite limit is an experiment with useful power at the group. It supplies no generator, distribution, back loss, electrical consumption or stored unmet demand.

The [kernel's restrictions](method.md) apply to all three actual trials, even the unused one. A trial outside the temperature range fails without changing the state. There is no smaller substitute test power or minimum response floor. Nonpositive or unrepresentable response, slope, test power or engaged demand magnitude fails explicitly. Temperature differences in K are never propagated as absolute states. Rebuild the response if any conductance changes, including glazing protection or ventilation. The supplied area scales the probe. For a conventional model, the network must also represent 4.5 times that area in its internal conductance (Eq 313).
