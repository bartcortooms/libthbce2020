# Reconstruct a recorded Th-B hour

Use `replayBbio(group)` to check a [recorded group](bbio.md) after the annual run. It calculates temperatures and heat flows from the preceding mass temperature, five conductances, heat capacity and net node powers. It reads two boundary corrections to separate ventilation and transmission. The recorded mean, endpoint and reported losses are available for comparison and never enter the solve.

```js
import { compileBioclimatic, exampleCollective, replayBbio, simulate, siteOf, teachingClimate } from 'libthbce2020'

const input = exampleCollective()
const study = compileBioclimatic(input, teachingClimate(siteOf(input)))
const report = await simulate(study, { hours: [0, 1] })
const group = report.hours.bbio[0].groups[0]
const replay = replayBbio(group)
console.table([replay.mean, replay.end])
console.log(replay.end.massC, group.end.massC)
console.log(replay.flows.transmissionLossW, group.flows.transmissionLossW)
console.table(replay.checks)
```

The result can itself be saved as JSON and passed to `replayBbio` again. The minimum `BbioReplayInput` contains `replay`, `previousMassC`, `model`, `inputs` and two fields in `flows` called `enteringAirCorrectionW` and `glazingReemissionW`. Keep the original precision. The hour already includes actual emitter powers, ventilation, shading and any buffer effects. Replaying a heat balance cannot restart humidity, solar or seasonal histories.

## What the branch tells you

| `group.replay` | Physical interpretation |
| --- | --- |
| `kernel` | Positive internal links and nonnegative exterior conductances. The [small kernel](method.md) also covers this case. |
| `signed` | Positive mass exchange with a negative effective surface or mass conductance to outside. The sign matters in the heat balance. |
| `isolated` | Zero surface-to-mass and mass-to-outside conductance. With positive capacity and zero mass injection, the stored temperature stays at its predecessor. The surface path may still be signed. |

Annexe III §5.21.3.3 allows direct daily inertia entries for class 0. `Amq_surf` is the daily exchange area per m² of group area. `Cmq_surf` is in kJ/(m² K). To exercise all three branches in one teaching year, insert the following declarations before compilation. These illustrative values use small exchange areas and glazing with reduced solar gains.

```js
const [ground, middle] = input.building.zones[0].groups
ground.inertiaClass = middle.inertiaClass = 0
ground.customInertia = { Amq_surf: 0, Cmq_surf: 165 }
middle.customInertia = { Amq_surf: 0.001, Cmq_surf: 165 }
for (const bay of input.building.envelope.windows) {
  bay.uValue = 4
  bay.assembledSolarFactors.c = { sw1: 0.12, sw2: 0.04, sw3: 0 }
}
```

For the middle flat, Eq. 326 gives Hgmqs = 9.1 × 60 × 0.001 = 0.546 W/K, while the walls give HTH = 71.5 × 0.23 = 16.445 W/K. Eq. 339 gives Hgem = HTH × Hgmqs / (Hgmqs − HTH), which is negative here. A signed factor for a solarized space can also change the effective exterior conductances (Eq. 126). A finite solution for one hour establishes no long-term stability guarantee.

Try `{ hours: [1673], ledger: true }` and select the middle flat. Its east-facing glass receives little sunlight while other walls are lit. The raw solar gains from walls and bridges are nonnegative (Eqs. 289 and 300). Their contribution to the mass node uses a factor κ = Hgmqs / (Hgmqs − HTH), about −0.034 here. Even before adding cold-sky exchange, the transformed wall term can outweigh the glazing gain. The [ledger](budget.md) keeps the raw powers in `envelopeRadiation` on the `solar-gain-opaque` line. The heat balance uses the signed sum including sky, multiplied by κ once (Eqs. 344–345).

## Inspect the solve

The source is the arrêté du 4 août 2021, Annexe III §§5.21.3.11–14, Eqs. 365–371. The [three simultaneous balances](method.md) retain the exterior surface term of Eq. 367. Write V, G and E for the air, surface and mass conductances to outside. I connects air to surface, M connects surface to mass and D = `capacityJK` / 3600. All six quantities are in W/K.

`equation365` exposes the following system as `matrixWK × solutionK = rhsW`. Temperatures in this system are differences. A and S are the mean air and surface temperatures relative to outside. P and N are the preceding and final mass temperatures relative to `massOriginC`. The mass origin is the outdoor temperature for connected mass and the predecessor for isolated mass. This preserves even a very small positive capacity rate without scaling the isolated predecessor by it.

```text
[ I+V      −I             0       ] [ A ]   [ airW                     ]
[ −I       I+G+M         −M/2     ] [ S ] = [ surfaceW + M P/2         ]
[  0       −M        D + (M+E)/2  ] [ N ]   [ massW + (D − (M+E)/2) P ]
```

The mean mass temperature is halfway between the preceding and final temperatures. Cas 1 uses the means for the hourly exchanges. Cas 2 solves the air and surface pair again at the final mass temperature. The result includes [radiant and operative temperatures](response.md) for both cases and uses `end.massC` in the next `state`.

## Follow the watts

Each `*OutsideW` is positive into its node. `surfaceToAirW` and `massToSurfaceW` are positive in the named directions. `storageW` is positive when the mass warms. The reported losses are positive outwards.

```text
ventilationLossW  = −airOutsideW − enteringAirCorrectionW
transmissionLossW = −surfaceOutsideW − glazingReemissionW − massOutsideW
```

The air and surface powers already contain their corrections (Eqs. 333–338 and 342–343). The mass power includes the effective opaque boundary from Eq. 344. Adding these powers twice would change the temperatures. For example, with 220 W leaving by air exchange and 30 W of inlet correction, ventilation loss is 190 W. An outward transmission term of −140 W and a glazing correction of −3 W give a net inward gain of 137 W.

`checks` gives the three mean node residuals and the two algebraic endpoint residuals in watts. `flows.residualW` gives the group balance. The solver rejects inconsistent branch labels, nonfinite operands, lost positive capacity, singular or numerically unresolved equations, temperatures outside −50 to 100 °C and heat balances outside the engine's scale-aware tolerance. The separate `equation365.residualW` is the maximum absolute row residual measured against the floating-point backward-error bound `toleranceW`.

The annual calculation owns the original HTH and opaque source factor (AMB-013). It checks the singular HTH = Hgmqs boundary and requires finite nonzero HTH at zero exchange area. The replay receives their effects in the recorded coefficients and net powers. It cannot verify the original envelope declaration or recover the source factor reliably from a rounded Hgem.
