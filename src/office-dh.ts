// The summer comfort of an office in a study: its declaration, the highest value allowed and the year itself.
import type { BioclimaticDeclaration } from './house.js'
import { invalid, requireKeys } from './input.js'
import { hasDhWithRooms } from './office.js'
import type { ComfortRecording } from './method/simulation/comfort-hour.js'
import type { ResidentialAssumption, ResidentialDhValue, ResidentialEvaluationWeather, ResidentialIndicatorOutcome, ResidentialUnsupportedReason }
  from './method/authoring/residential-evaluation-types.js'
import { outcome, preparedWeather } from './method/authoring/residential-evaluation-house.js'
import type { Building } from './method/core/building/types.js'
import type { UseWithSummer } from './method/core/internal-gains/use-scenarios.js'
import { calculateOfficeDhMaximum, type OfficeDhMaximum } from './method/core/regulatory/calculators/dh-maximum-office.js'
import { ClimateZone } from './method/core/regulatory/types.js'
import { resolveDhGroupInertia } from './method/core/thermal-model/dh-inertia.js'
import { areAutomaticOpeningSettings } from './method/core/ventilation/automatic-bay-opening.js'
import { isWarmed, prepareOfficeVentilation, unitsOf } from './method/core/ventilation/office-ventilation.js'
import { prepareOfficeCeilingFans } from './method/simulation/office-ceiling-fans.js'
import { prepareOfficeHotWater } from './method/simulation/office-hot-water.js'
import { requireOffice } from './method/simulation/office-hour.js'
import { nameOf, type AmongGroups, type BesideGroups } from './method/simulation/shared-plant-of-offices.js'
import { officeDhYear, type OfficeDhYear, type OfficeEquipment } from './method/simulation/office-dh.js'
import { resolveDhCalculationBasis, type DhCalculationBasis, type DhComparisonProfile } from './method/simulation/dh-comparison.js'
import { officeProfile, officeProfileWords } from './method/simulation/official-differences.js'
import { PhotovoltaicDeclarationError, prepareBuildingPhotovoltaic } from './method/core/generation/photovoltaic-field.js'
import { CalculationMode } from './method/utils/constants.js'
import { CarParkDeclarationError, prepareCarParks } from './method/core/car-park.js'
import type { OfficeReversibleAirMachine } from './method/simulation/office-air-units.js'
import { circuitsOfUnits, requireCircuitsOfUnits } from './method/simulation/office-unit-by-need.js'
import { sharedHeatersOf } from './method/simulation/shared-heaters-of-offices.js'
import type { OfficeAirWaterCircuits, OfficeRoomEmitter } from './method/simulation/office-circuits.js'
import { canBeCommon } from './method/simulation/office-common-plant.js'
import type { SharedWithUses } from './method/simulation/office-heat-network.js'
import { prepareOfficeHeating, type OfficeHeating } from './method/simulation/office-heating.js'
import { liftsOfGroup } from './method/simulation/office-lifts.js'
import { officeEnergyIssues } from './office-energy.js'
import type { Admission } from './study.js'
import { firstHourAlone, yearAlone, type GroupYear } from './method/simulation/shared-zone-dh.js'

/** What sets the highest DH allowed (annexe à l'article R.172-4, chapter III.IV.3). */
export interface OfficeDhFiling {
  permitDepositDate: string
  /** Category of external constraint of Chapter V. Category 3 has no maximum. Without a category the maximum is not known, and the date still says which edition holds. */
  category?: 1 | 2 | 3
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
  /** Why there is no energy use and no Cep, although the DH may be there. */
  readonly energyUnsupported?: readonly ResidentialUnsupportedReason[]
}

const message = (error: unknown) => error instanceof Error ? error.message : String(error)
const keys = ['ventilation', 'heatingEmitter', 'slowInertia', 'floorAboveGround', 'windExposure', 'automaticWindows', 'comfortProfile', 'energyProfile', 'hotWater', 'heating', 'carParks', 'photovoltaic', 'lifts', 'ceilingFans', 'start'] satisfies (keyof OfficeEquipment)[]

/** Refuses a part of the equipment by its path when its own check does. */
function checked(part: keyof OfficeEquipment, check: () => unknown) {
  try {
    check()
  } catch (error) {
    invalid('officeEquipment.' + part + (error instanceof CarParkDeclarationError || error instanceof PhotovoltaicDeclarationError ? error.inputPath : ''), message(error), error)
  }
}

const sharedParts = { 'ventilation.unit': 'its ventilation unit', hotWater: 'its tanks of hot water', heating: 'its heaters' } as const
/** @internal The first of these parts that the group shares with others, as the reason why it is not calculated alone. */
export function sharedPart({ ventilation, hotWater, heating }: OfficeEquipment, parts: readonly (keyof typeof sharedParts)[]): ResidentialUnsupportedReason | undefined {
  const shared = unitsOf(ventilation).findIndex(({ sharedAs }) => sharedAs !== undefined)
  const names = { 'ventilation.unit': shared === -1 ? undefined : unitsOf(ventilation)[shared]!.sharedAs, hotWater: hotWater?.kind === 'ELECTRIC_TANKS' ? hotWater.sharedAs : undefined, heating: sharedHeatersOf(heating)?.name }
  const part = parts.find(key => names[key] !== undefined)
  const path = part === 'ventilation.unit' && shared > 0 ? `ventilation.otherUnits[${shared - 1}]` : part
  return part && { code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: [`officeEquipment.${path}.sharedAs`], message: `This group shares ${sharedParts[part]} with others. simulateGroups calculates them together.` }
}

/** @internal Why a group whose boilers, heat network or heat pumps also serve other uses is not calculated without them (AMB-462). */
export function sharedWithUses({ heating }: OfficeEquipment, among: AmongGroups | undefined): ResidentialUnsupportedReason | undefined {
  return canBeCommon(heating) && heating.sharedAs !== undefined && !among?.plant ? { code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: ['officeEquipment.heating.sharedAs'],
    message: 'This group shares its boilers, heat network or heat pump with other uses of the building. simulateUses calculates them together.' } : undefined
}

/** The storeys of a building without hot water can be those of a zone with other groups, so more than the area of this one. */
const zoneOfStoreys = ({ hotWater }: OfficeEquipment, areaM2: number): AmongGroups => {
  const storeys = hotWater?.kind === 'NONE_IN_THE_PROJECT' && Array.isArray(hotWater.storeyAreasM2) ? hotWater.storeyAreasM2.reduce((sum, area) => sum + area, 0) : 0
  return { zoneAreaM2: storeys > 1.01 * areaM2 ? storeys : areaM2, onTanksM2: areaM2, onHeatersM2: areaM2 }
}

/** The rules that a figure of offices and teaching can take. The others are about homes, or were found in homes only. */
function requireProfiles({ comfortProfile, energyProfile }: OfficeEquipment) {
  for (const [key, name, profile] of [['dh', 'comfortProfile', comfortProfile], ['cep', 'energyProfile', energyProfile]] as const) {
    if ((profile ?? 'published') !== 'published' && officeProfile(key, profile) === undefined) {
      invalid('officeEquipment.' + name, `The ${key === 'dh' ? 'DH' : 'Cep'} of offices and teaching takes 'published', 'closest', or 'hypotheses:' with one or more of these words: ${officeProfileWords(key).join(', ')}. The other rules are about homes, or were found in homes only.`)
    }
  }
}

const hasOwnEmitters = (heating: OfficeHeating | undefined) => heating?.kind === 'AIR_TO_WATER_CIRCUITS' || heating?.kind === 'REVERSIBLE_AIR_TO_AIR'

/** Checks the equipment before a year starts. Undefined when only the Bbio is declared. */
export function prepareOfficeDh(input: BioclimaticDeclaration, building: Building): OfficeDhPlan | undefined {
  const { officeEquipment, dhFiling } = input
  for (const [path, value] of Object.entries({ officeEquipment, dhFiling })) {
    if (value !== undefined && !hasDhWithRooms(input)) invalid(path, 'Only a study of a building without homes has this field. A home declares its installation in a whole study.')
  }
  if (officeEquipment === undefined) {
    if (dhFiling !== undefined) invalid('dhFiling', 'Declare officeEquipment too. Without it there is no DH to compare.')
    return undefined
  }
  if (building.zones[0]!.groups.length > 1) invalid('officeEquipment', 'Offices in several groups have a Bbio only when they are declared together. For their DH, declare a study for each group with its own equipment, and give them to simulateGroups.')
  requireKeys(officeEquipment, keys, 'officeEquipment')
  const equipment = officeEquipment as unknown as OfficeEquipment, zone = building.zones[0]!, group = zone.groups[0]!
  checked('ventilation', () => prepareOfficeVentilation(equipment.ventilation))
  checked('slowInertia', () => resolveDhGroupInertia({ ...equipment.slowInertia, area: group.area,
    daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } }))
  if ((equipment.heatingEmitter === undefined) !== hasOwnEmitters(equipment.heating)) {
    invalid('officeEquipment.heatingEmitter', "Say how the heating gives its heat to the rooms. Only a heating of the kind 'AIR_TO_WATER_CIRCUITS' or 'REVERSIBLE_AIR_TO_AIR' describes its own emitters, and then this field must be absent.")
  }
  checked('lifts', () => liftsOfGroup(equipment.lifts, { id: zone.id, usage: zone.usage as UseWithSummer }, group.area))
  if (equipment.heating !== undefined) requireHeating(equipment.heating, equipment.heatingEmitter, group, building.location)
  checked('hotWater', () => equipment.hotWater && prepareOfficeHotWater(equipment.hotWater, group, 'TH_D', equipment.heating, zone.usage, zoneOfStoreys(equipment, group.area)))
  checked('ceilingFans', () => equipment.ceilingFans && prepareOfficeCeilingFans(equipment.ceilingFans, group, zone.usage as UseWithSummer, resolveDhGroupInertia({ ...equipment.slowInertia, area: group.area,
    daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } }).dailyCapacityPerArea))
  checked('carParks', () => equipment.carParks && prepareCarParks(equipment.carParks, group.area))
  checked('photovoltaic', () => equipment.photovoltaic && prepareBuildingPhotovoltaic(equipment.photovoltaic))
  const { automaticWindows = [] } = equipment, opening = new Set(building.envelope.windows.filter(bay => (bay.aouvMaxFraction ?? 0) > 0).map(bay => bay.id))
  const ids = Array.isArray(automaticWindows) ? automaticWindows.map(window => typeof window === 'string' ? window : window?.id) : []
  if (!Array.isArray(automaticWindows) || ids.some(id => !id || !opening.has(id)) || new Set(ids).size !== ids.length) invalid('officeEquipment.automaticWindows', 'List the ids of windows that open, each once.')
  if (automaticWindows.some(window => typeof window !== 'string' && ![window.heatingSeason, window.betweenSeasons, window.coolingSeason].every(areAutomaticOpeningSettings))) {
    invalid('officeEquipment.automaticWindows', 'Give the own settings of a window for each of the three seasons, with its temperatures in the order of Annexe III Figures 61 and 62: shutAtC, shutsBelowC, opensAboveC and openAtC, and outdoorShutAtC below outdoorOpenAtC.')
  }
  requireProfiles(equipment)
  const energyUnsupported = officeEnergyIssues(equipment, building)
  const plan = { equipment, ...maximumOf(dhFiling, building, zone.isCooled), ...(energyUnsupported && { energyUnsupported }) }
  try {
    requireOffice(building)
    requireWaterOfUnits(equipment)
    return plan
  } catch (error) {
    return { ...plan, unsupported: [{ code: 'DH_EQUIPMENT_UNSUPPORTED', inputPaths: ['building'], message: message(error) }] }
  }
}

/** Each unit has pipes of its own to its coils, and they carry the heat for all of its groups (§8.11, pp. 568 and 615, AMB-573). A group declares them only for units that serve it alone. The Cep has the same limits. */
function requireWaterOfUnits({ heating, ventilation }: OfficeEquipment) {
  if (heating === undefined || circuitsOfUnits(heating).every(({ warm }) => warm === undefined)) return
  const units = requireCircuitsOfUnits(ventilation, heating)
  if (units.length > 1 && circuitsOfUnits(heating).some(({ warm }, i) => (warm !== undefined) !== isWarmed(units[i]!))) throw new Error('Each ventilation unit whose air water warms needs its own circuit of warm water, and each circuit its coil: see officeEquipment.heating.airUnit and otherAirUnits (AMB-573).')
  if (units.some(unit => unit.sharedAs !== undefined && isWarmed(unit))) throw new Error('The DH is not calculated when officeEquipment.heating.airUnit brings warm water to a shared ventilation unit. Its pipes carry the heat for all of its groups (AMB-573).')
}

const circuit = ['flowControl', 'temperatureControl', 'pumpControl', 'designDropK', 'nominalFlowM3PerHour', 'residualFlowM3PerHour', 'pumpPowerW']
const lengths = ['heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK']
const coldCircuit = ['flowControl', 'temperatureControl', 'nominalDifferenceK', 'nominalFlowM3PerHour', 'residualFlowM3PerHour', 'pumpControl', 'pumpPowerW', ...lengths]
const fans = ['control', 'highSpeedW', 'middleSpeedW', 'lowSpeedW', 'veryLowSpeedW', 'highSpeedM3PerHour', 'middleSpeedM3PerHour', 'lowSpeedM3PerHour']

function requireEmitterKeys(emitter: OfficeRoomEmitter, path: string) {
  if (emitter?.kind === 'FAN_COIL') {
    requireKeys(emitter, ['kind', 'ceilingBand', 'fans', 'heating', 'cooling'], path)
    requireKeys(emitter.fans, fans, path + '.fans')
    if (emitter.heating !== undefined) {
      requireKeys(emitter.heating, ['servedAreaRatio', 'spatialClass', 'temporalControl', 'circuit', 'commonPipes'], path + '.heating')
      requireKeys(emitter.heating.circuit, [...circuit, 'pipes'], path + '.heating.circuit')
    }
    if (emitter.cooling !== undefined) {
      requireKeys(emitter.cooling, ['servedAreaRatio', 'temporalControl', 'circuit', 'commonPipes'], path + '.cooling')
      requireKeys(emitter.cooling.circuit, coldCircuit, path + '.cooling.circuit')
    }
  } else if (emitter?.kind === 'HEATED_FLOOR') {
    requireKeys(emitter, ['kind', 'servedAreaRatio', 'ceilingBand', 'temporalControl', 'backLossFraction', 'circuit', 'commonPipes'], path)
    requireKeys(emitter.circuit, [...circuit, 'pipes'], path + '.circuit')
  } else if (emitter?.kind === 'RADIATORS') {
    requireKeys(emitter, ['kind', 'servedAreaRatio', 'convectionCategory', 'convectiveShare', 'spatialClass', 'ceilingBand', 'temporalControl', 'circuit', 'commonPipes'], path)
    requireKeys(emitter.circuit, [...circuit, 'pipes'], path + '.circuit')
  } else if (emitter?.kind === 'ELECTRIC') {
    requireKeys(emitter, ['kind', 'servedAreaRatio', 'nominalPowerW', 'convectionCategory', 'convectiveShare', 'spatialClass', 'ceilingBand', 'temporalControl'], path)
  } else if (emitter?.kind === 'SUPPLIED_AIR') {
    requireKeys(emitter, ['kind', 'ceilingBand', 'heating', 'cooling'], path)
    if (emitter.heating !== undefined) requireKeys(emitter.heating, ['servedAreaRatio', 'spatialClass', 'temporalControl'], path + '.heating')
    if (emitter.cooling !== undefined) requireKeys(emitter.cooling, ['servedAreaRatio', 'temporalControl'], path + '.cooling')
  } else invalid(path + '.kind', "An emitter is a 'FAN_COIL', a 'HEATED_FLOOR', 'RADIATORS', 'ELECTRIC' or 'SUPPLIED_AIR'.")
}

/** The declared circuits of the ventilation units with the path of each. */
function circuitsToUnits<T>({ airUnit, otherAirUnits = [] }: { readonly airUnit?: T, readonly otherAirUnits?: readonly T[] }, path: string): readonly (readonly [string, T])[] {
  if (!Array.isArray(otherAirUnits)) return invalid(path + '.otherAirUnits', 'List the circuits of the other ventilation units with a coil.')
  return [...(airUnit === undefined ? [] : [[path + '.airUnit', airUnit] as const]), ...otherAirUnits.map((own: T, i: number) => [`${path}.otherAirUnits[${i}]`, own] as const)]
}

function requireCircuitKeys(heating: OfficeAirWaterCircuits, path: string) {
  requireKeys(heating, ['kind', 'sharedAs', 'connection', 'restart', 'machine', 'backup', 'bufferTank', 'cooling', 'location', 'bufferFactor', 'constantWaterC', 'emitters', 'commonPipes', 'airUnit', 'otherAirUnits'], path)
  if (heating.bufferTank !== undefined) requireKeys(heating.bufferTank, ['volumeL', 'loss', 'setpointC', 'maximumTemperatureC', 'controller'], path + '.bufferTank')
  requireKeys(heating.machine, ['identicalMachines', 'idleRatio', 'compressor', 'limits', 'performance', 'hotWater'], path + '.machine')
  if (heating.backup !== undefined) requireKeys(heating.backup, ['nominalPowerW' in heating.backup ? 'nominalPowerW' : 'boiler'], path + '.backup')
  if (heating.cooling !== undefined) requireKeys(heating.cooling, ['machine', 'restart'], path + '.cooling')
  if (!Array.isArray(heating.emitters)) invalid(path + '.emitters', 'List the emitters of the rooms.')
  heating.emitters.forEach((emitter, i) => requireEmitterKeys(emitter, `${path}.emitters[${i}]`))
  if (heating.commonPipes !== undefined) requireKeys(heating.commonPipes, ['warm', 'cold'], path + '.commonPipes')
  for (const side of ['warm', 'cold'] as const) heating.commonPipes?.[side]?.forEach((pipes, i) => requireKeys(pipes, ['id', ...lengths, 'pumpControl', 'pumpPowerW'], `${path}.commonPipes.${side}[${i}]`))
  for (const [at, own] of circuitsToUnits(heating, path)) {
    requireKeys(own, ['warm', 'cold'], at)
    if (own.warm !== undefined) requireKeys(own.warm, [...circuit, 'pipes'], at + '.warm')
    if (own.cold !== undefined) requireKeys(own.cold, coldCircuit, at + '.cold')
  }
}

function requireAirUnitKeys(heating: OfficeReversibleAirMachine, path: string) {
  requireKeys(heating, ['kind', 'restart', 'machine', 'cooling', 'units', 'heaters'], path)
  requireKeys(heating.machine, ['identicalMachines', 'idleRatio', 'heating', 'cooling'], path + '.machine')
  requireKeys(heating.cooling, ['restart'], path + '.cooling')
  if (!Array.isArray(heating.units)) invalid(path + '.units', 'List the indoor units, one set for each part of the floor.')
  heating.units.forEach((unit, i) => {
    const at = `${path}.units[${i}]`
    requireKeys(unit, ['ceilingBand', 'heating', 'cooling', 'fans'], at)
    requireKeys(unit.heating, ['servedAreaRatio', 'spatialClass', 'temporalControl'], at + '.heating')
    requireKeys(unit.cooling, ['servedAreaRatio', 'temporalControl'], at + '.cooling')
    if (unit.fans !== undefined) requireKeys(unit.fans, fans, at + '.fans')
  })
  if (heating.heaters === undefined) return
  if (!Array.isArray(heating.heaters)) invalid(path + '.heaters', 'List the electric heaters of the rooms without a unit.')
  heating.heaters.forEach((heater, i) => requireKeys(heater, ['servedAreaRatio', 'nominalPowerW', 'sharedAs', 'convectionCategory', 'convectiveShare', 'spatialClass', 'ceilingBand', 'temporalControl'], `${path}.heaters[${i}]`))
}

/** A plant of several uses has a name, and says whether its networks can be closed off. */
function requireNameForUses({ sharedAs, connection }: SharedWithUses, path: string) {
  checked('heating', () => nameOf(sharedAs, 'heating'))
  if (sharedAs === undefined ? connection !== undefined : connection !== 'PERMANENT' && connection !== 'ISOLATABLE') invalid(path + '.connection', "Give this with sharedAs: 'PERMANENT' when the networks cannot be closed off for a use that is out of its heating season, else 'ISOLATABLE' (Annexe III Eqs. 839 and 840).")
}

function requireHeating(heating: OfficeHeating, emitter: OfficeEquipment['heatingEmitter'], group: Parameters<typeof prepareOfficeHeating>[2], site: Building['location']) {
  const path = 'officeEquipment.heating'
  if (heating.kind === 'ELECTRIC') {
    requireKeys(heating, ['kind', 'sharedAs', 'nominalPowerW', 'restart'], path)
    if (!Number.isFinite(heating.nominalPowerW) || heating.nominalPowerW <= 0) invalid(path + '.nominalPowerW', 'Give the power of all heaters together in W.')
    checked('heating', () => nameOf(heating.sharedAs, 'heating'))
  } else if (heating.kind === 'AIR_TO_AIR') {
    requireKeys(heating, ['kind', 'machine', 'fans', 'restart'], path)
    requireKeys(heating.machine, ['identicalMachines', 'idleRatio', 'compressor', 'limits', 'performance'], path + '.machine')
    if (heating.fans !== undefined) requireKeys(heating.fans, ['control', 'highSpeedW', 'middleSpeedW', 'lowSpeedW', 'veryLowSpeedW'], path + '.fans')
    checked('heating', () => prepareOfficeHeating(heating, emitter, group, site))
  } else if (heating.kind === 'HEAT_NETWORK') {
    requireKeys(heating, ['kind', 'sharedAs', 'connection', 'restart', 'substation', 'radiators', 'sharedPipes', 'airUnit', 'otherAirUnits', 'bufferFactor'], path)
    requireNameForUses(heating, path)
    requireKeys(heating.radiators, [...circuit, 'pipes'], path + '.radiators')
    for (const [at, own] of circuitsToUnits(heating, path)) requireKeys(own, circuit, at)
    checked('heating', () => prepareOfficeHeating(heating, emitter, group, site))
  } else if (heating.kind === 'BOILER') {
    requireKeys(heating, ['kind', 'sharedAs', 'connection', 'restart', 'boiler', 'constantWaterC', 'radiators', 'sharedPipes', 'airUnit', 'otherAirUnits', 'bufferFactor'], path)
    requireNameForUses(heating, path)
    requireKeys(heating.radiators, [...circuit, 'pipes'], path + '.radiators')
    for (const [at, own] of circuitsToUnits(heating, path)) requireKeys(own, circuit, at)
    checked('heating', () => prepareOfficeHeating(heating, emitter, group, site))
  } else if (heating.kind === 'AIR_TO_WATER') {
    requireKeys(heating, ['kind', 'restart', 'machine', 'location', 'bufferFactor', 'floor', 'cooling'], path)
    requireKeys(heating.machine, ['idleRatio', 'compressor', 'limits', 'performance', 'hotWater'], path + '.machine')
    requireKeys(heating.floor, [...circuit, 'pipes'], path + '.floor')
    if (heating.cooling !== undefined) requireKeys(heating.cooling, ['machine', 'restart', 'temporalControl', 'circuit'], path + '.cooling')
    checked('heating', () => prepareOfficeHeating(heating, emitter, group, site))
  } else if (heating.kind === 'AIR_TO_WATER_CIRCUITS') {
    requireCircuitKeys(heating, path)
    requireNameForUses(heating, path)
    checked('heating', () => prepareOfficeHeating(heating, undefined, group, site))
  } else if (heating.kind === 'REVERSIBLE_AIR_TO_AIR') {
    requireAirUnitKeys(heating, path)
    checked('heating', () => prepareOfficeHeating(heating, undefined, group, site))
  } else invalid(path + '.kind', "Offices are heated by 'ELECTRIC' heaters, an 'AIR_TO_AIR', 'REVERSIBLE_AIR_TO_AIR' or 'AIR_TO_WATER' machine, machines with 'AIR_TO_WATER_CIRCUITS', a 'BOILER' or a 'HEAT_NETWORK'. Nothing else is calculated for them yet.")
  if (!['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'].includes(heating.restart)) invalid(path + '.restart', "Say how the heating starts again: 'FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL' or 'OPTIMIZER' (Tableau 92).")
}

function maximumOf(filing: OfficeDhFiling | undefined, building: Building, airConditioned: boolean): Pick<OfficeDhPlan, 'maximum'> {
  if (filing === undefined) return {}
  requireKeys(filing, ['permitDepositDate', 'category'], 'dhFiling')
  const climateZone = Object.values(ClimateZone).find(zone => zone === String(building.location.climateZone))
  if (climateZone === undefined) invalid('building.location.climateZone', 'Declare a climate zone of Chapter IV.')
  try {
    const maximum = calculateOfficeDhMaximum({ usage: building.zones[0]!.usage as UseWithSummer, partId: building.id, ...filing, climateZone, airConditioned })
    return maximum === undefined ? {} : { maximum }
  } catch (error) {
    return invalid('dhFiling', message(error), error)
  }
}

/** The profile as asked, with the rules that it means in offices. */
function basisOf({ comfortProfile }: OfficeEquipment, building: Building): DhCalculationBasis {
  const basis = resolveDhCalculationBasis(officeProfile('dh', comfortProfile), building, CalculationMode.TH_D)
  return basis.kind === 'OWN_HYPOTHESES' ? { ...basis, profile: comfortProfile as DhComparisonProfile } : basis
}

/** @internal That year before its first hour, for one group among the others of its zone. */
export function beginOfficeDh({ equipment, unsupported }: OfficeDhPlan, { building, weather, among }: { readonly building: Building; readonly weather: ResidentialEvaluationWeather; readonly among?: AmongGroups }): GroupYear<OfficeDhYear> {
  const withUses = sharedWithUses(equipment, among), refused = unsupported ?? (withUses && [withUses])
  if (refused !== undefined) throw new Error(refused.map(({ message }) => message).join(' '))
  return officeDhYear({ building, weather: preparedWeather({ building }, weather, 'dh').data, equipment, ...(among && { among }) })
}
/** @internal Its first hour, with all that is checked before it. */
export const startOfficeDh = (plan: OfficeDhPlan, building: Building, weather: ResidentialEvaluationWeather): void => firstHourAlone(beginOfficeDh(plan, { building, weather }))

export async function evaluateOfficeDh({ equipment, unsupported }: OfficeDhPlan, building: Building, preflight: Admission, weather: ResidentialEvaluationWeather,
  recording: ComfortRecording | undefined, assumptions: readonly ResidentialAssumption[],
  together?: BesideGroups<GroupYear<OfficeDhYear>, OfficeDhYear>): Promise<ResidentialIndicatorOutcome<OfficeDhValue>> {
  if (unsupported !== undefined) return { status: 'unsupported', reasons: [...unsupported] }
  if (preflight.status === 'unsupported') {
    return { status: 'unsupported', reasons: preflight.issues.map(issue => ({ code: 'MISSING_INPUT', inputPaths: [issue.path], message: issue.message })) }
  }
  const { run: runYear, among } = together ?? { run: yearAlone<OfficeDhYear> }, shared = sharedWithUses(equipment, among) ?? (together === undefined ? sharedPart(equipment, ['ventilation.unit', 'hotWater']) : undefined)
  if (shared) return { status: 'unsupported', reasons: [shared] }
  const found = await outcome(async (): Promise<OfficeDhValue> => {
    const year = preparedWeather({ building }, weather, 'dh')
    const { count: value } = await runYear(officeDhYear({ building, weather: year.data, equipment, ...(among && { among }) }, { ...(recording?.observeBays && { observeBays: recording.observeBays }), onHour: ({ row }) => recording?.onHour?.(row) }))
    return { unit: '°C·h', groupId: value.groupId, degreeHours: value.degreeHours, hoursAtOrAboveComfort: value.hoursAtOrAboveComfort,
      hoursAtOrAboveComfortPlusOneDegree: value.hoursAtOrAboveComfortPlusOneDegree, hoursAtOrAboveComfortPlusTwoDegrees: value.hoursAtOrAboveComfortPlusTwoDegrees,
      calculationBasis: basisOf(equipment, building), weather: { ...year.provenance, scenario: 'Th-D' },
      officeEquipment: structuredClone(equipment), coolingSwitchedOff: building.zones[0]!.isCooled }
  })
  return found.status !== 'computed' ? found : { ...found, assumptionsUsed: assumptions.filter(({ basis, inputPath }) => basis === 'CALLER_ASSUMPTION' &&
    /^(building|officeEquipment|weather\.dh)(\.|\[|$)/.test(inputPath)).map(item => structuredClone(item)) }
}
