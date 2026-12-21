import type { Declaration } from './house.js'
import { invalid, requireKeys, snapshot } from './input.js'
import { validatePumpMode } from './method/authoring/compact-pump.js'
import { calculateAllocatedAirWaterHeating } from './method/core/generation/shared-air-water-heat-pump.js'
import {
  prepareAirWaterHeatPump,
  type AirWaterHeatPumpInput, type PerformanceCellProvenance
} from './method/core/generation/air-water-heat-pump.js'
import { projectAirWaterHeating, type AirWaterHeatingResult } from './method/simulation/air-water-heating-hour.js'
import { celsius, wattHours } from './method/utils/units.js'

type Technical<T> = T extends unknown ? Omit<T, 'generatorId' | 'generationId' | 'groupId' | 'service'> : never

/** Same mode as the heating side of a compact shared air/water unit. Supply the numeric emitter type. */
export type AirWaterHeatingProduct = Declaration<Technical<AirWaterHeatPumpInput>>

export interface HeatingPoint {
  /** Temperature before any clamping to the matrix edges. */
  readonly outdoorC: number
  /** Selected generation temperature, used for both the matrix and the limit. */
  readonly operatingWaterC: number
  /** Thermal energy for the entire group, including any previous shortfall. */
  readonly requestedWh: number
  /** Use 1 for heating alone or the fraction left after hot water, before operating cutoffs. */
  readonly assignedFraction: number
  readonly authorized: boolean
}

export interface PreparedAirWaterHeating {
  readonly identicalMachines: number
  readonly idlePowerPerMachineW: number
  /** Figure 117. Water rows, outdoor-air columns. */
  readonly matrix: {
    readonly outdoorC: readonly number[]
    readonly waterC: readonly number[]
    readonly cop: readonly (readonly number[])[]
    readonly absorbedW: readonly (readonly number[])[]
    readonly provenance: readonly (readonly PerformanceCellProvenance[])[]
  }
  /** Independent one-hour calculation. The caller decides what to do with remainingWh. */
  step(point: HeatingPoint): AirWaterHeatingResult
}

// The machine core checks ownership even in an isolated calculation. These private names have no physical inputs.
const owner = {
  groupId: 'single-group', generationId: 'heating-service', generatorId: 'pump', service: 'HEATING'
} as const

/**
 * Study a single heating mode with the same performance and part-load calculation used by Th-C.
 * Fractional time uses the shared heating allocation. This returns no hot-water account.
 */
export function prepareAirWaterHeating(input: AirWaterHeatingProduct): PreparedAirWaterHeating {
  const product = snapshot(input, 'pump')
  validatePumpMode(product, 'pump', 'heating', (ok, path, message) => {
    if (!ok) invalid(path, message)
  })
  if (typeof product.compressor.emitterTypology !== 'number') {
    invalid('pump.compressor.emitterTypology', 'Specify a numeric emitter type for the isolated machine.')
  }
  const pump = prepareAirWaterHeatPump({ ...product, ...owner } as AirWaterHeatPumpInput)
  return Object.freeze({
    identicalMachines: pump.identicalMachines,
    idlePowerPerMachineW: pump.idlePowerPerMachine,
    matrix: Object.freeze({
      outdoorC: pump.airTemperaturesC, waterC: pump.meanWaterTemperaturesC,
      cop: pump.usefulCop, absorbedW: pump.absorbedPowerW, provenance: pump.cellProvenance
    }),
    step(input: HeatingPoint) {
      const point = snapshot(input, 'point')
      requireKeys(point, ['outdoorC', 'operatingWaterC', 'requestedWh', 'assignedFraction', 'authorized'], 'point')
      return projectAirWaterHeating(calculateAllocatedAirWaterHeating(pump, {
        ...owner, endHour: 1, authorized: point.authorized, availableFraction: point.assignedFraction,
        requestedEnergyIncludingCarry: wattHours(point.requestedWh), outdoorAirC: celsius(point.outdoorC),
        operatingWaterC: celsius(point.operatingWaterC)
      }))
    }
  })
}
