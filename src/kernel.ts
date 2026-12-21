/** A single group with a common outdoor boundary. WK means W/K, JK means J/K. */
export interface Network {
  airOutsideWK: number
  surfaceOutsideWK: number
  massOutsideWK: number
  airSurfaceWK: number
  surfaceMassWK: number
  capacityJK: number
}

/** Signed net powers into each node, after allocation and surface loss correction. */
export interface Conditions {
  outdoorC: number
  airW: number
  surfaceW: number
  massW: number
}

export interface State {
  readonly previousMassC: number
}

export interface Temperatures {
  airC: number
  surfaceC: number
  massC: number
}

export interface Hour {
  mean: Temperatures
  end: Temperatures
  state: State
}

function finite(name: string, value: number) {
  if (!Number.isFinite(value)) throw new RangeError(name + ' must be finite, received ' + value)
  return value
}

function temperature(name: string, value: number) {
  // Engineering validity range for this experiment, in °C.
  if (finite(name, value) < -50 || value > 100)
    throw new RangeError(name + ' outside [-50, 100] °C: ' + value)
  return value
}

/**
 * Prepare static coefficients for Annexe III §5.21.3.11–12, Eqs 362–368.
 * No hourly state is held here. Re-prepare if conductances change.
 */
export function prepare(network: Network) {
  const { airOutsideWK: he, surfaceOutsideWK: hs, massOutsideWK: hm,
    airSurfaceWK: hi, surfaceMassWK: h, capacityJK } = network
  const model = Object.freeze({ airOutsideWK: he, surfaceOutsideWK: hs,
    massOutsideWK: hm, airSurfaceWK: hi, surfaceMassWK: h, capacityJK })
  for (const [key, value] of Object.entries(model)) {
    if (finite(key, value) < 0) throw new RangeError(key + ' must be nonnegative')
  }
  if (hi === 0 || h === 0) throw new RangeError('airSurfaceWK and surfaceMassWK must be positive')

  const airSum = finite('air conductance', hi + he)
  const a = hi / airSum
  const u1 = he * a
  const u2 = u1 + hs
  const surfaceSum = finite('surface conductance', h + u2)
  const b = h / surfaceSum
  const u3 = b * u2
  const k = u3 + hm
  const d = capacityJK / 3600
  const denominator = finite('mass conductance', d + k / 2)
  if (denominator === 0 || (capacityJK > 0 && d === 0))
    throw new RangeError('No resolvable mass balance for this capacity and conductances')

  function step(state: State, inputs: Conditions): Hour {
    const previous = temperature('previousMassC', state.previousMassC)
    const outdoor = temperature('outdoorC', inputs.outdoorC)
    const air = finite('airW', inputs.airW)
    const surface = finite('surfaceW', inputs.surfaceW) + a * air
    const forcing = finite('massW', inputs.massW) + b * surface
    // Eq 365 centered at the mean mass temperature. The common outdoor
    // temperature is the origin of all three balances (see docs/method.md).
    const delta = (forcing + k * (outdoor - previous)) / denominator
    const endMass = temperature('end.massC', previous + delta)

    function at(massC: number): Temperatures {
      const surfaceC = temperature('surfaceC',
        outdoor + (h * (massC - outdoor) + surface) / surfaceSum)
      const airC = temperature('airC', surfaceC + (air + he * (outdoor - surfaceC)) / airSum)
      return { airC, surfaceC, massC }
    }

    return { mean: at(previous + delta / 2), end: at(endMass), state: { previousMassC: endMass } }
  }

  /** Temperature changes per signed injection, with no change in outdoor or
   * predecessor temperature. Eq. 365 is affine. Solving in differences avoids
   * subtracting two nearly equal solutions and keeps test loads out of state. */
  function response(load: Omit<Conditions, 'outdoorC'>) {
    const air = finite('airW', load.airW)
    const surface = finite('surfaceW', load.surfaceW) + a * air
    const endMass = finite('end.massK', (finite('massW', load.massW) + b * surface) / denominator)

    function at(massK: number) {
      const surfaceK = finite('surfaceK', (h * massK + surface) / surfaceSum)
      const airK = finite('airK', a * surfaceK + air / airSum)
      return { airK, surfaceK, massK }
    }

    return { mean: at(endMass / 2), end: at(endMass) }
  }

  /** Replayable inputs and mean heat flows. Outside flows are positive into the group. */
  function explain(predecessor: State, conditions: Conditions) {
    const state = { previousMassC: predecessor.previousMassC }
    const { outdoorC, airW, surfaceW, massW } = conditions
    const inputs = { outdoorC, airW, surfaceW, massW }
    const hour = step(state, inputs)
    const { airC, surfaceC, massC } = hour.mean
    const airOutsideW = he * (inputs.outdoorC - airC)
    const surfaceOutsideW = hs * (inputs.outdoorC - surfaceC)
    const massOutsideW = hm * (inputs.outdoorC - massC)
    const storageW = d * (hour.end.massC - state.previousMassC)
    const residualW = inputs.airW + inputs.surfaceW + inputs.massW +
      airOutsideW + surfaceOutsideW + massOutsideW - storageW
    const flows = { airOutsideW, surfaceOutsideW, massOutsideW,
      surfaceToAirW: hi * (surfaceC - airC), massToSurfaceW: h * (massC - surfaceC),
      storageW, residualW }
    for (const [key, value] of Object.entries(flows)) finite(key, value)
    return { ...hour, model, previousMassC: state.previousMassC, inputs, flows,
      equation365: { u1WK: u1, u2WK: u2, u3WK: u3, capacityRateWK: d,
        forcingW: inputs.massW + b * (inputs.surfaceW + a * inputs.airW),
        netConductanceWK: k, denominatorWK: denominator } }
  }

  return Object.freeze({ step, explain, response })
}
