import { prepare, type Conditions, type Network, type State, type Temperatures } from './kernel.js'

/** Equivalent emitter and sensor weights from Annexe III §8.1.3.4. */
export interface EmitterMix {
  convectiveShare: number
  sensorAirShare: number
}

/** All corrections are signed. A numeric capacity limits useful power at the group. */
export interface Emitter extends EmitterMix {
  setpointC: number
  restartC: number | 'inactive'
  spatialK: number
  temporalK: number
  authorized: boolean
  capacityW: number | 'ideal'
}

export interface EmitterControl {
  heating: Emitter & { presenceK: number }
  cooling: Emitter
  cooled: boolean
}

export interface BbioTargets {
  heatingC: number
  coolingC: number
  heatingAuthorized: boolean
  coolingAuthorized: boolean
}

function finite(name: string, value: number) {
  if (!Number.isFinite(value)) throw new RangeError(name + ' must be finite')
  return value
}

function positive(name: string, value: number) {
  if (finite(name, value) <= 0) throw new RangeError(name + ' must be positive')
  return value
}

function flag(name: string, value: boolean) {
  if (typeof value !== 'boolean') throw new TypeError(name + ' must be a boolean')
  return value
}

function readMix({ convectiveShare, sensorAirShare }: EmitterMix) {
  for (const [name, share] of Object.entries({ convectiveShare, sensorAirShare })) {
    if (finite(name, share) < 0 || share > 1) throw new RangeError(name + ' must be in [0, 1]')
  }
  return { convectiveShare, sensorAirShare }
}

function readEmitter(input: Emitter): Emitter {
  const { setpointC, restartC, spatialK, temporalK, authorized, capacityW } = input
  if (capacityW !== 'ideal' && finite('capacityW', capacityW) < 0)
    throw new RangeError('capacityW must be nonnegative')
  if (restartC !== 'inactive') finite('restartC', restartC)
  return { ...readMix(input), setpointC: finite('setpointC', setpointC), restartC,
    spatialK: finite('spatialK', spatialK), temporalK: finite('temporalK', temporalK),
    authorized: flag('authorized', authorized), capacityW }
}

/**
 * Equipment-free Th-B control. Annexe II §5.2.1 requires cooling needs even
 * without installed cooling. Annexe III §§8.1.3.1.1 and 8.5.1 exclude installed
 * emitter variations and anticipatory restart. The caller owns schedule and seasons.
 */
export function bbioControl({ heatingC, coolingC, heatingAuthorized, coolingAuthorized }: BbioTargets): EmitterControl {
  if (finite('heatingC', heatingC) >= finite('coolingC', coolingC))
    throw new RangeError('coolingC must exceed heatingC')
  const conventional = { convectiveShare: 0.5, sensorAirShare: 0.5, spatialK: 0, temporalK: 0,
    restartC: 'inactive', capacityW: 'ideal' } as const
  return {
    heating: { ...conventional, setpointC: heatingC, presenceK: 0,
      authorized: flag('heatingAuthorized', heatingAuthorized) },
    cooling: { ...conventional, setpointC: coolingC, authorized: flag('coolingAuthorized', coolingAuthorized) },
    cooled: true
  }
}

// Annexe III §§5.21.3.2 and 5.21.3.4, equations 311–312 and 324–325, W/(m² K).
const hci = 2.5
const hrs = 1.2 * 5.5
const his = hci + hrs

/** Split signed system radiation, not shortwave sunlight. See docs/response.md. */
export function systemSplit(network: Pick<Network, 'airSurfaceWK' | 'surfaceMassWK' | 'surfaceOutsideWK'>) {
  // Recover the exchange areas from the actual conductances, equations 323, 326 and 350.
  const totalM2 = positive('total internal area', positive('airSurfaceWK', network.airSurfaceWK) * (1 / hci - 1 / his))
  const massM2 = positive('daily exchange area', positive('surfaceMassWK', network.surfaceMassWK) / his)
  const massShare = finite('massShare', massM2 / totalM2)
  // Engineering interpretation AMB-040. Only the bay limb suffers the Eq. 361 deduction.
  const bayLossShare = finite('bayLossShare', finite('surfaceOutsideWK', network.surfaceOutsideWK) / his / totalM2)
  const surfaceShare = finite('surfaceShare', 1 - massShare - bayLossShare)
  return Object.freeze({ massShare, surfaceShare, bayLossShare })
}

/** The surface node is fictive. Eq. 370 undoes the mixing with air (AMB-004). */
function radiant(air: number, surface: number) {
  return air + (1 + hci / hrs) * (surface - air)
}

/** Eqs. 314, 369–371. Use both at the mean and at the end of the hour. */
export function comfortTemperatures({ airC, surfaceC, massC }: Temperatures) {
  const radiantC = finite('radiantC', radiant(airC, surfaceC))
  const operativeC = finite('operativeC', (airC + radiantC) / 2)
  return { airC, surfaceC, massC: finite('massC', massC), radiantC, operativeC }
}

function sense(airShare: number, air: number, radiant: number) {
  return airShare * air + (1 - airShare) * radiant
}

function snapshot({ outdoorC, airW, surfaceW, massW }: Conditions) {
  return { outdoorC, airW: finite('airW', airW), surfaceW: finite('surfaceW', surfaceW), massW: finite('massW', massW) }
}

/**
 * One thermal group. Re-prepare if geometry or any conductance changes,
 * including the effective window conductance. Base powers exclude emission.
 */
export function prepareResponse(network: Network, areaM2: number) {
  const { airOutsideWK, surfaceOutsideWK, massOutsideWK, airSurfaceWK, surfaceMassWK, capacityJK } = network
  const solver = prepare({ airOutsideWK, surfaceOutsideWK, massOutsideWK, airSurfaceWK, surfaceMassWK, capacityJK })
  const split = systemSplit({ airSurfaceWK, surfaceMassWK, surfaceOutsideWK })
  const testPowerW = positive('testPowerW', 10 * positive('areaM2', areaM2))

  function distribute(convectiveShare: number, powerW: number) {
    const radiativeW = (1 - convectiveShare) * powerW
    return {
      airW: convectiveShare * powerW,
      surfaceW: split.surfaceShare * radiativeW,
      massW: split.massShare * radiativeW,
      bayLossW: finite('bayLossW', split.bayLossShare * radiativeW)
    }
  }

  function inject(base: Conditions, power: ReturnType<typeof distribute>) {
    return { outdoorC: base.outdoorC, airW: base.airW + power.airW,
      surfaceW: base.surfaceW + power.surfaceW, massW: base.massW + power.massW }
  }

  /** Three trials, each with a Cas 1 mean and a Cas 2 endpoint. None advances state. */
  function matrix({ previousMassC }: State, inputs: Conditions) {
    const base = snapshot(inputs)
    function trial(load: Conditions) {
      const { mean, end } = solver.step({ previousMassC }, load)
      return { mean: comfortTemperatures(mean), end: comfortTemperatures(end) }
    }
    return { testPowerW, split, free: trial(base),
      convective: trial(inject(base, distribute(1, testPowerW))),
      radiative: trial(inject(base, distribute(0, testPowerW))) }
  }

  function groupLine({ free, convective, radiative }: ReturnType<typeof matrix>, mix: EmitterMix) {
    const { convectiveShare: p, sensorAirShare: s } = mix
    const freeC = sense(s, free.mean.airC, free.mean.radiantC)
    const probeC = sense(s, p * convective.mean.airC + (1 - p) * radiative.mean.airC,
      p * convective.mean.radiantC + (1 - p) * radiative.mean.radiantC)
    // Eqs. 804–806. The common forcing cancels before solving for the difference.
    // Subtracting the absolute diagnostics can erase small positive responses.
    const { airK, surfaceK } = solver.response(distribute(p, testPowerW)).mean
    const deltaK = positive('sensed response', sense(s, airK, radiant(airK, surfaceK)))
    const slopeWK = positive('slopeWK', testPowerW / deltaK)
    const interceptW = finite('interceptW', -slopeWK * freeC)
    return { freeC, probeC, deltaK, slopeWK, interceptW }
  }

  /** Expose the group line even when no emitter would be called. */
  function line(state: State, inputs: Conditions, mix: EmitterMix) {
    return groupLine(matrix(state, inputs), readMix(mix))
  }

  function step({ previousMassC }: State, inputs: Conditions, { heating, cooling, cooled }: EmitterControl) {
    const base = snapshot(inputs)
    const heat = { ...readEmitter(heating), presenceK: finite('presenceK', heating.presenceK) }
    const cool = readEmitter(cooling)
    flag('cooled', cooled)
    // Eq. 800. Corrected targets can overlap. Eq. 802 then gives heating priority.
    const heatingC = finite('heatingC', (heat.restartC === 'inactive' ? heat.setpointC :
      Math.max(heat.setpointC, heat.restartC)) + heat.spatialK + heat.temporalK + heat.presenceK)
    const coolingC = finite('coolingC', (cool.restartC === 'inactive' ? cool.setpointC :
      Math.min(cool.setpointC, cool.restartC)) + cool.spatialK + cool.temporalK)
    const cases = matrix({ previousMassC }, base)
    const { airC, radiantC } = cases.free.mean
    const heatSensorC = sense(heat.sensorAirShare, airC, radiantC)
    const coolSensorC = sense(cool.sensorAirShare, airC, radiantC)
    const selected: 'heating' | 'cooling' | 'none' =
      heatSensorC < heatingC ? 'heating' : coolSensorC > coolingC ? 'cooling' : 'none'
    const emitter = selected === 'heating' ? heat : selected === 'cooling' ? cool : null
    const activeLine = emitter && groupLine(cases, emitter)
    const targetC = selected === 'heating' ? heatingC : coolingC
    // Eqs. 807–809, total group watts. Retain the signed unconstrained requirement.
    const requestedW = activeLine
      ? finite('requestedW', activeLine.slopeWK * (targetC - activeLine.freeC)) : 0
    if (activeLine && requestedW === 0) throw new RangeError('Nonzero power demand underflowed')
    const crossingW = cooled ? requestedW : Math.max(0, requestedW)
    const authorizedW = emitter?.authorized ? crossingW : 0
    const deliveredW = !emitter || emitter.capacityW === 0 ? 0 : emitter.capacityW === 'ideal'
      ? authorizedW : Math.max(-emitter.capacityW, Math.min(emitter.capacityW, authorizedW))
    const injection = emitter ? distribute(emitter.convectiveShare, deliveredW)
      : { airW: 0, surfaceW: 0, massW: 0, bayLossW: 0 }
    // Equivalent to interpolation in Eqs. 825–827 for fixed coefficients. The
    // physical solve supplies a heat ledger and applies the same trial guards.
    const actual = solver.explain({ previousMassC }, inject(base, injection))
    const driftK = emitter && deliveredW !== 0 ? emitter.spatialK + emitter.temporalK : 0
    function resultTemperatures(nodes: Temperatures) {
      const values = comfortTemperatures(nodes)
      return { ...values, correctedOperativeC: finite('correctedOperativeC', values.operativeC - driftK) }
    }
    return { ...actual, mean: resultTemperatures(actual.mean), end: resultTemperatures(actual.end),
      base, areaM2, control: { heating: heat, cooling: cool, cooled }, matrix: cases, line: activeLine,
      heatingC, coolingC, heatSensorC, coolSensorC, selected, requestedW, crossingW, authorizedW, deliveredW,
      heatingW: Math.max(0, deliveredW), coolingW: Math.max(0, -deliveredW),
      unmetW: requestedW - deliveredW, injection }
  }

  return Object.freeze({ matrix, line, step })
}
