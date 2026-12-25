import { calculateSupplyUnit, type DhSupplyFlowSystem } from './method/core/ventilation/dh-supply-flow.js'
import { calculateExtractionUnits, type DhResidentialExtractionSystem } from './method/core/ventilation/dh-single-flow.js'
import type { ResidentialComposedEvaluationRequest as Request } from './method/authoring/residential-evaluation-types.js'

/**
 * One installed extraction system over the year of Cep. Its flows and its power are weekly means, the same in every hour
 * (Annexe III Eqs. 403 and 641, pp. 336 and 407).
 */
export interface ExtractionReport {
  /** `systemId` of the declaration. For a house with several systems it ends in the `id` of the system. */
  readonly systemId: string
  /** Air drawn through the outlets, with the overrun factor Cdep and without leaks of the ducts (Eq. 412). */
  readonly outletsM3PerHour: number
  /** Air that leaves the rooms: the outlets and the leaks of the ducts inside the heated volume (Eq. 428). */
  readonly roomsM3PerHour: number
  /** Air that the fan moves, with every leak (Eq. 430). */
  readonly fanM3PerHour: number
  readonly ductAreaM2: number
  readonly fanW: number
  readonly electricityKWh: number
}

const HOURS_PER_YEAR = 8760

/** The extraction systems of a house. A house with balanced ventilation has none. */
export function extractionsOf({ installation }: Pick<Request, 'installation'>): readonly ExtractionReport[] {
  const component = installation?.components.find(({ kind }) => kind === 'FIXED_SINGLE_FLOW_VENTILATION' || kind === 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION')
  if (component === undefined) return []
  const { system } = component as unknown as { system: DhResidentialExtractionSystem }
  return calculateExtractionUnits(system).map(({ systemId, extractMouth, extractFanW }) => ({
    systemId, outletsM3PerHour: extractMouth.overrunFactor * extractMouth.regulatedFlow, roomsM3PerHour: extractMouth.groupFlow,
    fanM3PerHour: extractMouth.fanFlow, ductAreaM2: extractMouth.ductAreaM2, fanW: extractFanW, electricityKWh: extractFanW * HOURS_PER_YEAR / 1000
  }))
}

/**
 * Ventilation that only blows air in, over the year of Cep. Its flows and its power are weekly means, the same in every hour
 * (Annexe III Eqs. 403 and 643, pp. 336 and 407). The air leaves through the outlets and the leaks, which change with the hour.
 */
export interface SupplyReport {
  readonly systemId: string
  /** Air that comes out of the supply vents, with the overrun factor Cdep and without leaks of the ducts (Eq. 413). */
  readonly ventsM3PerHour: number
  /** Air that reaches the rooms: the vents and the leaks of the ducts inside the heated volume (Eq. 429). */
  readonly roomsM3PerHour: number
  /** Air that the fan moves, with every leak (Eq. 431). */
  readonly fanM3PerHour: number
  readonly ductAreaM2: number
  readonly fanW: number
  readonly electricityKWh: number
}

/** The supply of a house without extraction. Balanced ventilation has its own exchanger and is not described here. */
export function supplyOf({ installation }: Pick<Request, 'installation'>): SupplyReport | undefined {
  const component = installation?.components.find(({ kind }) => kind === 'FIXED_SUPPLY_FLOW_VENTILATION')
  if (component === undefined) return undefined
  const { system } = component as unknown as { system: DhSupplyFlowSystem }, { supplyMouth: mouth, supplyFanW } = calculateSupplyUnit(system)
  return { systemId: system.systemId, ventsM3PerHour: mouth.overrunFactor * mouth.regulatedFlow, roomsM3PerHour: mouth.groupFlow,
    fanM3PerHour: mouth.fanFlow, ductAreaM2: mouth.ductAreaM2, fanW: supplyFanW, electricityKWh: supplyFanW * HOURS_PER_YEAR / 1000 }
}
