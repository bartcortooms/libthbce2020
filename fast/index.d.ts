import type { Study } from '../dist/index.js'

/** Why the fast calculation leaves a study to the library. docs/fast.md says what each code means. */
export type FastRefusalCode =
  | 'NOT_PREPARED'
  | 'NO_WEATHER'
  | 'RULE'
  | 'SEVERAL_ZONES'
  | 'NOT_A_HOUSE'
  | 'SHARED_AIR'
  | 'SOLARIZED_BUFFER'
  | 'BUFFER_WINDOW'
  | 'POINT_BRIDGE'
  | 'VENETIAN_BLIND'
  | 'SECOND_PROTECTION'
  | 'PRODUCT_WINDOW'
  | 'VEGETATED'
  | 'NEAR_MASKS'
  | 'SITE_WIND'
  | 'NO_LEAK'
  | 'START'
  | 'SETPOINT'
  | 'SHUTTER'
  | 'UNKNOWN_FIELD'
  | 'INCOMPLETE'

/** The Bbio in points and its three parts in kWh/m², with the names of `report.bbio.detail.components`. */
export interface FastBbio {
  readonly refused?: undefined
  readonly bbio: number
  readonly heatingNeeds: number
  readonly coolingNeeds: number
  readonly lightingNeeds: number
}

export interface FastRefusal {
  readonly refused: FastRefusalCode
  /** The same in words, with the part of the building where there is one. */
  readonly reason: string
}

export interface FastCalculator {
  /**
   * The Bbio of a study that the library has prepared, with the rules of its profile, or a refusal before anything is calculated. For a refusal,
   * ask the library: `simulate(study, { indicators: ['bbio'] })`. An error means a mistake in this calculation: use the library, and load this again.
   */
  bbio(study: Study): FastBbio | FastRefusal
}

/**
 * Load the fast calculation. Without an argument it takes the file `thbce.wasm` beside this module. Give its bytes or its address where a
 * bundler or a server puts it elsewhere. The package has it as `libthbce2020/fast.wasm`.
 */
export function loadFast(source?: ArrayBuffer | Uint8Array<ArrayBuffer> | URL | string): Promise<FastCalculator>
