# Which combinations fit the design brief?

Run `npm run choices` for a shortlist in the style of a self-build calculator. [The example](../examples/choices.js) supplies the designs and illustrative extra costs. The library computes the four thermal distances and physical energy. Cost estimates, household bills, carbon and regulatory certification are separate questions.

All five alternatives have the same location, 76 m² SHAB and two synthetic weather years. Each row accumulates the changes made above it.

| Change | Bbio, points | DH, °C·h | Imported kWh | Cep and Cep,nr, kWhep/m² | Above raw maximum |
| --- | ---: | ---: | ---: | ---: | --- |
| Electric reference | 109.66 | 1,748 | 5,744 | 183.74 | All four |
| Better insulation, air tightness and glazing | 56.93 | 1,264 | 3,750 | 123.39 | DH, Cep, Cep,nr |
| Heating-only air/air pump, heat pump tank and new fan | 56.93 | 1,287 | 2,153 | 75.05 | DH, Cep,nr |
| 5.6 kWp of roof PV | 56.93 | 1,287 | 1,813 | 64.76 | DH, Cep,nr |
| Side-hung windows, 90% maximum opening | 56.47 | 958 | 1,861 | 63.01 | Cep,nr |

The windows increase annual imports by about 48 kWh, yet Cep falls. Divide the increase by 76 m². That adds about 0.63 kWh/m² to regulated grid purchases. The uncooled design's conventional cooling addition drops from 4.30 to 2.91 kWh/m². The combined change is about −0.76 kWh/m². Multiplying by the example's primary electricity factor gives about −1.7 kWhep/m². See [energy accounting](energy.md).

The final result is still about 0.3 kWhep/m² above the Cep,nr maximum. It is an illustration of sensitivity, particularly given the [known discrepancies](validation.md). Quoted products and prices are imaginary. No real-world recommendation follows from this exercise.

## Compare your own designs

```js
import { exampleHouse, exampleShading, siteOf, studyDesigns, teachingClimate } from 'libthbce2020'

const baseline = { label: 'Open windows', input: exampleHouse('electric') }
const options = [
  { label: 'Exterior shutters', input: exampleShading() },
  { label: 'Roof PV', input: exampleHouse('electric-pv') }
]
const weather = teachingClimate(siteOf(baseline.input))
for await (const row of studyDesigns(baseline, options, weather)) {
  if (row.kind === 'invalid') {
    console.error(row.label, row.issues)
    continue
  }
  console.log(row.label, row.limits.status, row.limits.above, row.limits.missing)
  if (row.kind === 'variant') {
    console.table(row.change.changes)
    console.log(row.change.months[0], row.change.notes)
  }
}
```

The reference is evaluated first. A malformed reference stops the study. An invalid alternative reports its issues and the next design can still run. A valid declaration may yield a partially computed report. A delta requires a computed value on each side.

Each label must be unique. Pass an iterable or async iterable of `{ label, input }` pairs with `House`, `Drawing`, [`Shell` or `ShellDrawing`](shell.md) declarations. Select `indicators: ['bbio']` to compare envelopes on the same basis when only some designs have installed systems. They are read as needed. Breaking the loop stops before the next design. The optional fourth argument takes `indicators` and `onProgress`. Progress events identify the design as well as the simulation month and mode.

`checkLimits(report)` looks for Bbio, DH, Cep and Cep,nr. It compares raw values before display rounding. The status is `within` for four available results at or below their maxima and `above` for four results with at least one excess. It returns `incomplete` if any result or maximum is unavailable. The list of known excesses remains available even then. No maximum applies to imported final energy.

## What happens at a ceiling?

Use `distancesToMaxima(report)` or `row.limits.distances` for each available comparison. Each entry gives the raw `value`, numeric `maximum`, signed `headroom` and an `above` flag. Use the flag to identify an excess. A positive margin indicates room below the ceiling. Equality is allowed.

For example, consider a 100 m² single house in H1a below 400 m with no finished attic, filed in 2025. Its Bbio ceiling is 63 × 1.15 = 72.45 points. The floating-point formula can return 72.44999999999999 and the one-decimal display reads 72.5. The comparison uses the exact fraction 1449/20.

| Raw Bbio | Headroom, points | Above |
| ---: | ---: | :--- |
| 72.44999999999999 | +0.00000000000001 | No |
| 72.45 | 0 | No |
| 72.45000000000002 | −0.00000000000002 | Yes |

For Bbio and DH the library reads the raw indicator as its shortest round-trip decimal. It compares that decimal with the exact ceiling and computes the margin before converting it to a number. This matters even if `maximum` and `value` look identical. DH of 1,250.04 °C·h exceeds a limit of 1,250 °C·h even though both display as 1,250.0. Cep and Cep,nr use ordinary numeric subtraction.

This is the library's engineering convention (AMB-067). Annexe III §1.3.1 requires one-decimal reporting and leaves comparison precision unspecified. Use an unmodified simulation report for the same design and filing. Missing or malformed exact fractions in a computed Bbio or DH comparison raise an error. Re-run the simulation after changing inputs to obtain the corresponding limits.

## Compare files locally

```sh
node bin/study.js --example shutters --format input > shutters.json
node bin/study.js --example electric-pv --format input > pv.json
node bin/study.js --example electric --compare shutters.json --compare pv.json
node bin/study.js --example electric --compare shutters.json --only bbio,dh --format jsonl
```

JSON Lines streams one report per line, including each comparison with the first design. Use unique filenames. With a custom reference, give `--input FILE` and choose local weather files or `--teaching`.
