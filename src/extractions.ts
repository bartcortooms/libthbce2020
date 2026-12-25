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
