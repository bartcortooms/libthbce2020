// The summer comfort of an office in a study: its declaration, the highest value allowed and the year itself.
import type { BioclimaticDeclaration } from './house.js'
import { invalid, requireKeys } from './input.js'
import { isOffice } from './office.js'
import type { ComfortRecording } from './method/simulation/comfort-hour.js'
import type { ResidentialAssumption, ResidentialDhValue, ResidentialEvaluationWeather, ResidentialIndicatorOutcome, ResidentialUnsupportedReason }
  from './method/authoring/residential-evaluation-types.js'
import { outcome, preparedWeather } from './method/authoring/residential-evaluation-house.js'
import type { Building } from './method/core/building/types.js'
import { calculateOfficeDhMaximum, type OfficeDhMaximum } from './method/core/regulatory/calculators/dh-maximum-office.js'
import { ClimateZone } from './method/core/regulatory/types.js'
import { resolveDhGroupInertia } from './method/core/thermal-model/dh-inertia.js'
import { prepareOfficeVentilation } from './method/core/ventilation/office-ventilation.js'
import { prepareOfficeHotWater } from './method/simulation/office-hot-water.js'
import { calculateOfficeDhYear, requireOffice, type OfficeEquipment } from './method/simulation/office-dh.js'
import { officeDhProfile, resolveDhCalculationBasis, type DhCalculationBasis, type DhComparisonProfile } from './method/simulation/dh-comparison.js'
import { CalculationMode } from './method/utils/constants.js'
import type { Admission } from './study.js'

/** What sets the highest DH allowed (annexe à l'article R.172-4, chapter III.IV.3). */
export interface OfficeDhFiling {
  permitDepositDate: string
  /** Category of external constraint of Chapter V. Category 3 has no maximum. */
  category: 1 | 2 | 3
}

type Shared = 'unit' | 'groupId' | 'degreeHours' | 'hoursAtOrAboveComfort' | 'hoursAtOrAboveComfortPlusOneDegree' | 'hoursAtOrAboveComfortPlusTwoDegrees' | 'calculationBasis' | 'weather'
/** The summer comfort of offices. The other fields of homes are never there. */
export type OfficeDhValue = Pick<ResidentialDhValue, Shared> & { readonly [K in Exclude<keyof ResidentialDhValue, Shared>]?: undefined } & {
  readonly officeEquipment: OfficeEquipment
  /** The office has cooling, which §13.5.3.1 switches off for this calculation. */
  readonly coolingSwitchedOff: boolean
}

export interface OfficeDhPlan {
  readonly equipment: OfficeEquipment
  readonly maximum?: OfficeDhMaximum
  readonly unsupported?: readonly ResidentialUnsupportedReason[]
}

const message = (error: unknown) => error instanceof Error ? error.message : String(error)
const keys = ['ventilation', 'heatingEmitter', 'slowInertia', 'floorAboveGround', 'windExposure', 'automaticWindows', 'comfortProfile', 'hotWater', 'start'] satisfies (keyof OfficeEquipment)[]

/** Checks the equipment before a year starts. Undefined when only the Bbio is declared. */
export function prepareOfficeDh(input: BioclimaticDeclaration, building: Building): OfficeDhPlan | undefined {
  const { officeEquipment, dhFiling } = input
  for (const [path, value] of Object.entries({ officeEquipment, dhFiling })) {
    if (value !== undefined && !isOffice(input)) invalid(path, 'Only a study of offices has this field. A home declares its installation in a whole study.')
  }
  if (officeEquipment === undefined) {
    if (dhFiling !== undefined) invalid('dhFiling', 'Declare officeEquipment too. Without it there is no DH to compare.')
    return undefined
  }
  requireKeys(officeEquipment, keys, 'officeEquipment')
  const equipment = officeEquipment as unknown as OfficeEquipment, zone = building.zones[0]!, group = zone.groups[0]!
  try {
    prepareOfficeVentilation(equipment.ventilation)
  } catch (error) {
    invalid('officeEquipment.ventilation', message(error), error)
  }
  try {
    resolveDhGroupInertia({ ...equipment.slowInertia, area: group.area,
      daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } })
  } catch (error) {
    invalid('officeEquipment.slowInertia', message(error), error)
  }
  try {
    if (equipment.hotWater !== undefined) prepareOfficeHotWater(equipment.hotWater, group, 'TH_D')
  } catch (error) {
    invalid('officeEquipment.hotWater', message(error), error)
  }
  const { automaticWindows = [] } = equipment, opening = new Set(building.envelope.windows.filter(bay => (bay.aouvMaxFraction ?? 0) > 0).map(bay => bay.id))
  if (!Array.isArray(automaticWindows) || automaticWindows.some(id => !opening.has(id))) invalid('officeEquipment.automaticWindows', 'List the ids of windows that open.')
  const { comfortProfile = 'published' } = equipment
  if (comfortProfile !== 'published' && officeDhProfile(comfortProfile) === undefined) {
    invalid('officeEquipment.comfortProfile', "The DH of offices takes 'published', 'closest' or 'hypotheses:opaque-sun'. The other rules were found in homes.")
  }
  const plan = { equipment, ...maximumOf(dhFiling, building, zone.isCooled) }
  try {
    requireOffice(building)
    return plan
  } catch (error) {
    return { ...plan, unsupported: [{ code: 'DH_EQUIPMENT_UNSUPPORTED', inputPaths: ['building'], message: message(error) }] }
  }
}

function maximumOf(filing: OfficeDhFiling | undefined, building: Building, airConditioned: boolean): Pick<OfficeDhPlan, 'maximum'> {
  if (filing === undefined) return {}
  requireKeys(filing, ['permitDepositDate', 'category'], 'dhFiling')
  const climateZone = Object.values(ClimateZone).find(zone => zone === String(building.location.climateZone))
  if (climateZone === undefined) invalid('building.location.climateZone', 'Declare a climate zone of Chapter IV.')
  try {
    const maximum = calculateOfficeDhMaximum({ partId: building.id, ...filing, climateZone, airConditioned })
    return maximum === undefined ? {} : { maximum }
  } catch (error) {
    return invalid('dhFiling', message(error), error)
  }
}

/** The profile as asked, with the rules that it means in offices. */
function basisOf({ comfortProfile }: OfficeEquipment, building: Building): DhCalculationBasis {
  const basis = resolveDhCalculationBasis(officeDhProfile(comfortProfile), building, CalculationMode.TH_D)
  return basis.kind === 'OWN_HYPOTHESES' ? { ...basis, profile: comfortProfile as DhComparisonProfile } : basis
}

export async function evaluateOfficeDh({ equipment, unsupported }: OfficeDhPlan, building: Building, preflight: Admission, weather: ResidentialEvaluationWeather,
  recording: ComfortRecording | undefined, assumptions: readonly ResidentialAssumption[]): Promise<ResidentialIndicatorOutcome<OfficeDhValue>> {
  if (unsupported !== undefined) return { status: 'unsupported', reasons: [...unsupported] }
  if (preflight.status === 'unsupported') {
    return { status: 'unsupported', reasons: preflight.issues.map(issue => ({ code: 'MISSING_INPUT', inputPaths: [issue.path], message: issue.message })) }
  }
  const found = await outcome((): OfficeDhValue => {
    const year = preparedWeather({ building }, weather, 'dh')
    const value = calculateOfficeDhYear({ building, weather: year.data, equipment }, { ...(recording?.observeBays && { observeBays: recording.observeBays }), onHour: ({ row }) => recording?.onHour?.(row) })
    return { unit: '°C·h', groupId: value.groupId, degreeHours: value.degreeHours, hoursAtOrAboveComfort: value.hoursAtOrAboveComfort,
      hoursAtOrAboveComfortPlusOneDegree: value.hoursAtOrAboveComfortPlusOneDegree, hoursAtOrAboveComfortPlusTwoDegrees: value.hoursAtOrAboveComfortPlusTwoDegrees,
      calculationBasis: basisOf(equipment, building), weather: { ...year.provenance, scenario: 'Th-D' },
      officeEquipment: structuredClone(equipment), coolingSwitchedOff: building.zones[0]!.isCooled }
  })
  return found.status !== 'computed' ? found : { ...found, assumptionsUsed: assumptions.filter(({ basis, inputPath }) => basis === 'CALLER_ASSUMPTION' &&
    /^(building|officeEquipment|weather\.dh)(\.|\[|$)/.test(inputPath)).map(item => structuredClone(item)) }
}
