import type { BbioFlows, BbioGroupHour } from './method/simulation/bbio-hour.js'
import { energyBalanceToleranceW } from './method/validation/energy-balance-tolerance.js'
import { comfortTemperatures } from './response.js'

/** Everything needed from one observed group. Recorded temperatures and losses are never solver inputs. */
export type BbioReplayInput = Pick<BbioGroupHour, 'replay' | 'previousMassC' | 'model' | 'inputs'> & {
  /** Already in the net powers. These two terms separate the annual loss accounts. */
  readonly flows: Pick<BbioFlows, 'enteringAirCorrectionW' | 'glazingReemissionW'>
}

function finite(name: string, value: number) {
  if (!Number.isFinite(value)) throw new RangeError(name + ' must be finite')
  return value
}

function temperature(name: string, value: number) {
  if (finite(name, value) < -50 || value > 100) throw new RangeError(name + ' outside [-50, 100] °C')
  return value
}

function temperatures(stage: string, airC: number, surfaceC: number, massC: number) {
  const result = comfortTemperatures({ airC, surfaceC, massC })
  for (const [name, value] of Object.entries(result)) temperature(stage + '.' + name, value)
  return result
}

function balance(name: string, ...terms: number[]) {
  const residualW = finite(name, terms.reduce((sum, term) => sum + term, 0))
  const grossW = terms.reduce((sum, term) => sum + Math.abs(term), 0)
  if (Math.abs(residualW) > energyBalanceToleranceW(grossW))
    throw new RangeError(name + ' does not close, residual ' + residualW + ' W')
  return residualW
}

type Triple = readonly [number, number, number]
type Matrix = readonly [Triple, Triple, Triple]

// Numerical safeguards shared with the annual domain. Signed coefficients
// can make a pivot negative or require the mass row as the second pivot.
function pivot(value: number, scale: number) {
  if (!Number.isFinite(scale) || !Number.isFinite(value) || Math.abs(value) <= 64 * Number.EPSILON * scale)
    throw new RangeError('Singular or nonfinite centered Eq. 365 balance')
  return value
}

/** Eliminate air first. Its diagonal has the maximum possible scaled pivot score of one. */
function solveCentered(matrix: Matrix, rhs: Triple) {
  const [[a, b], [c, d, e], [, f, g]] = matrix
  const factor = c / pivot(a, a)
  const surface = { s: d - factor * b, m: e, w: rhs[1] - factor * rhs[0],
    scale: Math.max(Math.abs(c), Math.abs(d), Math.abs(e)) }
  const mass = { s: f, m: g, w: rhs[2], scale: Math.max(Math.abs(f), Math.abs(g)) }
  const swap = Math.abs(surface.s) / surface.scale < Math.abs(mass.s) / mass.scale
  const p = swap ? mass : surface
  const q = swap ? surface : mass
  const ratio = q.s / pivot(p.s, p.scale)
  const massEndK = (q.w - ratio * p.w) / pivot(q.m - ratio * p.m, q.scale)
  const surfaceK = (p.w - p.m * massEndK) / p.s
  const airK = (rhs[0] - b * surfaceK) / a
  const solutionK: Triple = [airK, surfaceK, massEndK]

  // Check all three original equations, before converting differences back to °C.
  const norm = (v: Triple) => Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2]))
  const matrixNorm = Math.max(...matrix.map(([x, y, z]) => Math.abs(x) + Math.abs(y) + Math.abs(z)))
  const toleranceW = 256 * Number.EPSILON * Math.max(1, matrixNorm * norm(solutionK) + norm(rhs))
  const residualW = Math.max(...matrix.map(([x, y, z], i) =>
    Math.abs(x * airK + y * surfaceK + z * massEndK - rhs[i]!)))
  if (!Number.isFinite(toleranceW) || !Number.isFinite(residualW) || residualW > toleranceW)
    throw new RangeError('Unstable or nonfinite Eq. 365 solution')
  return { solutionK, residualW, toleranceW }
}

/**
 * Replay one completed Th-B group-hour from its signed node powers.
 * The annual calculation has already applied the Eq. 344 boundary and
 * all emitter and inlet corrections. No control history advances here.
 */
export function replayBbio(group: BbioReplayInput) {
  const { replay, previousMassC } = group
  const { airOutsideWK, surfaceOutsideWK, massOutsideWK, airSurfaceWK, surfaceMassWK, capacityJK } = group.model
  const { outdoorC, airW, surfaceW, massW } = group.inputs
  const { enteringAirCorrectionW, glazingReemissionW } = group.flows
  const model = { airOutsideWK, surfaceOutsideWK, massOutsideWK, airSurfaceWK, surfaceMassWK, capacityJK }
  const inputs = { outdoorC, airW, surfaceW, massW }
  for (const [name, value] of Object.entries({ ...model, ...inputs, enteringAirCorrectionW, glazingReemissionW }))
    finite(name, value)
  temperature('previousMassC', previousMassC)
  temperature('outdoorC', outdoorC)
  if (airOutsideWK < 0 || airSurfaceWK <= 0 || surfaceMassWK < 0 || capacityJK < 0)
    throw new RangeError('Require positive airSurfaceWK and nonnegative airOutsideWK, surfaceMassWK and capacityJK')
  if (airOutsideWK === 0 && enteringAirCorrectionW !== 0)
    throw new RangeError('Zero airOutsideWK requires zero enteringAirCorrectionW')

  const capacityRateWK = capacityJK / 3600
  if (capacityJK > 0 && capacityRateWK === 0) throw new RangeError('Positive capacityJK underflows in Cmq/3600')
  const isolated = surfaceMassWK === 0
  const expected = isolated ? 'isolated' : surfaceOutsideWK < 0 || massOutsideWK < 0 ? 'signed' : 'kernel'
  if (replay !== expected) throw new RangeError('Inconsistent replay branch, expected ' + expected)
  if (isolated && (massOutsideWK !== 0 || capacityRateWK <= 0 || massW !== 0))
    throw new RangeError('Isolated mass requires zero massOutsideWK, positive capacityJK and zero massW')

  // Annexe III §§5.21.3.11–12, Eqs. 365–368. Solve for the two means and
  // the mass endpoint. Center the isolated mass on its own predecessor so
  // even a subnormal positive capacity rate retains the exact temperature.
  const massOriginC = isolated ? previousMassC : outdoorC
  const previousK = previousMassC - massOriginC
  const airDiagonal = airSurfaceWK + airOutsideWK
  const surfaceDiagonal = airSurfaceWK + surfaceOutsideWK + surfaceMassWK
  const halfMass = (surfaceMassWK + massOutsideWK) / 2
  const matrixWK: Matrix = [
    [airDiagonal, -airSurfaceWK, 0],
    [-airSurfaceWK, surfaceDiagonal, -surfaceMassWK / 2],
    [0, -surfaceMassWK, capacityRateWK + halfMass]
  ]
  const rhsW: Triple = [airW, surfaceW + surfaceMassWK / 2 * previousK,
    massW + (capacityRateWK - halfMass) * previousK]
  const centered = solveCentered(matrixWK, rhsW)
  const [airK, surfaceK, massEndK] = centered.solutionK
  const massEndC = massOriginC + massEndK
  const mean = temperatures('mean', outdoorC + airK, outdoorC + surfaceK, (previousMassC + massEndC) / 2)

  // §5.21.3.14 Cas 2. A nonsingular centered system can still have a
  // singular fixed-mass air/surface pair. Retain the annual determinant guard.
  const determinant = airDiagonal * surfaceDiagonal - airSurfaceWK * airSurfaceWK
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-10)
    throw new RangeError('Singular or nonfinite endpoint air/surface balance')
  const surfaceEndW = surfaceW + surfaceMassWK * (massEndC - outdoorC)
  const surfaceEndK = (airDiagonal * surfaceEndW + airSurfaceWK * airW) / determinant
  const airEndK = (airW + airSurfaceWK * surfaceEndK) / airDiagonal
  const end = temperatures('end', outdoorC + airEndK, outdoorC + surfaceEndK, massEndC)

  // Positive exchanges enter the receiving node. Reported annual losses
  // are positive outwards and use the two corrected boundary powers.
  const airOutsideW = airOutsideWK * (outdoorC - mean.airC)
  const surfaceOutsideW = surfaceOutsideWK * (outdoorC - mean.surfaceC)
  const massOutsideW = massOutsideWK * (outdoorC - mean.massC)
  const surfaceToAirW = airSurfaceWK * (mean.surfaceC - mean.airC)
  const massToSurfaceW = surfaceMassWK * (mean.massC - mean.surfaceC)
  const storageW = capacityJK * (end.massC - previousMassC) / 3600
  const ventilationLossW = -airOutsideW - enteringAirCorrectionW
  const transmissionLossW = -surfaceOutsideW - glazingReemissionW - massOutsideW
  const residualW = balance('Group', airW - enteringAirCorrectionW, surfaceW - glazingReemissionW,
    massW, -ventilationLossW, -transmissionLossW, -storageW)
  const flows = { airOutsideW, surfaceOutsideW, massOutsideW, surfaceToAirW, massToSurfaceW,
    enteringAirCorrectionW, glazingReemissionW, ventilationLossW, transmissionLossW, storageW, residualW }
  const checks = {
    airResidualW: balance('Mean air', airW, airOutsideW, surfaceToAirW),
    surfaceResidualW: balance('Mean surface', surfaceW, surfaceOutsideW, -surfaceToAirW, massToSurfaceW),
    massResidualW: balance('Mass', massW, massOutsideW, -massToSurfaceW, -storageW),
    endAirResidualW: balance('Endpoint air', airW, airOutsideWK * (outdoorC - end.airC),
      airSurfaceWK * (end.surfaceC - end.airC)),
    endSurfaceResidualW: balance('Endpoint surface', surfaceW, surfaceOutsideWK * (outdoorC - end.surfaceC),
      airSurfaceWK * (end.airC - end.surfaceC), surfaceMassWK * (end.massC - end.surfaceC))
  }
  return { replay, model, inputs, previousMassC, mean, end, state: { previousMassC: end.massC }, flows, checks,
    equation365: { capacityRateWK, massOriginC, matrixWK, rhsW, ...centered } }
}
