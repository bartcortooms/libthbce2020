// The energy use and the Cep of an office or a building for teaching in a study.
import { sharedPart, sharedWithUses, type OfficeDhFiling, type OfficeDhPlan, type OfficeDhValue } from './office-dh.js'
import { partOf, type AmongGroups, type BesideGroups } from './method/simulation/shared-plant-of-offices.js'
import type { PreparedClimateSource } from './climate.js'
import type { Admission } from './study.js'
import { prepareCarParks } from './method/core/car-park.js'
import { calculatePhotovoltaicFieldHour, prepareBuildingPhotovoltaic } from './method/core/generation/photovoltaic-field.js'
import type { ResidentialAssumption, ResidentialEvaluationWeather, ResidentialIndicatorOutcome, ResidentialUnsupportedReason }
  from './method/authoring/residential-evaluation-types.js'
import { outcome, preparedWeather } from './method/authoring/residential-evaluation-house.js'
import { calculateOfficeCep, HIGHEST_DH, OFFICE_USES, type OfficeCep, type OfficeFuel, type OfficeUseValues } from './method/indicators/cep/office-cep.js'
import { hasCoil, roomCoilsOf, unitsOf } from './method/core/ventilation/office-ventilation.js'
import { watchSuppliedAir, type SuppliedAirBeyondLimits } from './method/simulation/supplied-air-limits.js'
import { officeEnergyYear, requireOfficeEnergy, type OfficeEnergyHour, type OfficeEnergyYear } from './method/simulation/office-thc.js'
import { carrierOf } from './method/simulation/office-boiler.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'
import { energyComparisonBasis, usesEnergyRule, type EnergyComparisonBasis, type EnergyComparisonProfile } from './method/simulation/energy-comparison.js'
import type { DhCalculationBasis } from './method/simulation/dh-comparison.js'
import { officeProfile } from './method/simulation/official-differences.js'
import { firstHourAlone, yearAlone, type GroupYear } from './method/simulation/shared-zone-dh.js'
import { UsageType, type Building } from './method/core/building/types.js'
import type { AnnexEdition } from './method/core/regulatory/annex-edition.js'
import type { UseWithSummer } from './method/core/internal-gains/use-scenarios.js'

/** kWh of electricity bought by use, for the whole group, without the lump sum for the cooling of offices that have none. The light and the fans have those of the car parks in them. */
export interface OfficeEnergyUse {
  readonly uses: OfficeUseValues
  /** Computers and other appliances. They are no part of Cep. */
  readonly appliancesKWh: number
}
/** What solar panels of the building make in a year, kWh. */
export interface OfficePanelsEnergy {
  readonly producedKWh: number
  readonly exportedKWh: number
  /** What they cover of each use. It is not in `uses`. */
  readonly covered: OfficeUseValues
  readonly coveredAppliancesKWh: number
}
/** What boilers burn for the rooms and for the hot water. */
export interface OfficeFuelUse { readonly heating: number, readonly hotWater: number }
/** One hour of offices in the year of Th-C, in Wh for the whole group. */
export interface OfficeEnergyRow {
  /** UTC index, 0 to 8759. */
  readonly hour: number
  readonly outdoorC: number
  /** At the end of the hour. */
  readonly airC: number
  readonly operativeC: number
  /** The heat that the rooms and the supplied air ask for. What the rooms get from the supplied air counts once, in the heat of its coil (AMB-658). */
  readonly heatingAskedWh: number
  /** The heat that comes for them from the heaters, or from a substation with what its pipes lose. */
  readonly heatingGivenWh: number
  /** The cold that the rooms and the supplied air ask for, and what the machine gives with what its pipes lose. 0 in offices without cooling. */
  readonly coolingAskedWh: number
  readonly coolingGivenWh: number
  /** The heat that the heaters give to the tanks of the hot water. */
  readonly hotWaterGivenWh: number
  /** The heat in the water at the taps. */
  readonly hotWaterWh: number
  /** Electricity by use, with the light and the fans of the car parks. Solar panels may cover a part. */
  readonly uses: OfficeUseValues
  readonly appliancesWh: number
  readonly networkHeatWh: number
  /** Gas or wood that boilers burn, on the lower heating value. Absent without such boilers. */
  readonly gasWh?: OfficeFuelUse
  readonly woodWh?: OfficeFuelUse
  readonly producedWh: number
  /** The part of every use that solar panels cover, 0 to 1. The rest is bought. */
  readonly coveredShare: number
  /** In an hour in which the ventilation unit heats or cools the rooms: the part of the hour for which it does so, the need of the rooms that it meets, and the temperature of its air behind the coil (AMB-658). */
  readonly roomsByUnit?: NonNullable<OfficeEnergyHour['roomsByUnit']>
  /** Electricity of the ceiling fans, which `uses.ventilation` has too. Absent without fans, and in a cooled group (AMB-659). */
  readonly ceilingFansWh?: number
}
/** The energy of offices in a year, as it is bought. */
export interface OfficeEnergyDetail extends OfficeEnergyUse {
  /** The sum of `uses`. */
  readonly totalKWh: number
  /** Heat that the heaters give to the rooms, or a substation to its pipes. */
  readonly heatingKWh: number
  /** Cold that the machine gives. Absent in offices without cooling. */
  readonly coolingKWh?: number
  readonly monthly: readonly (OfficeEnergyUse & { readonly month: number })[]
  /** The use of the car parks, before solar panels cover a part. Absent without car parks. */
  readonly carParks?: { readonly lightingKWh: number, readonly ventilationKWh: number }
  /** kWh of heat bought from a network, with the losses of the substation. Absent without a network. */
  readonly networkHeatKWh?: number
  /** kWh of gas or wood that boilers burn, as final energy. Absent without boilers. */
  readonly fuel?: { readonly carrier: OfficeFuel, readonly heatingKWh: number, readonly hotWaterKWh: number }
  /** Absent without solar panels. */
  readonly photovoltaic?: OfficePanelsEnergy
  /** A ventilation unit that heats or cools the rooms needed air warmer than 60 °C, or colder than its coil, for more than six hours in a row (AMB-658). The method gives an error message then. Absent otherwise. */
  readonly suppliedAirBeyondLimits?: SuppliedAirBeyondLimits
  readonly weather: PreparedClimateSource & { readonly scenario: 'Th-BC' }
  readonly officeEquipment: OfficeEquipment
  /** Our rules for the year of the equipment, when some were asked for. */
  readonly comparison?: EnergyComparisonBasis
}

/** The Cep or Cep,nr of offices. */
export interface OfficeCepValue extends Pick<OfficeCep, 'usefulAreaM2' | 'finalKWhPerM2' | 'coolingLumpSum' | 'networkHeatKWhPerM2' | 'fuelKWhPerM2'> {
  readonly indicator: 'CEP' | 'CEP_NR'
  readonly unit: 'kWhep/m²/year'
  readonly total: number
  readonly officeEquipment: OfficeEquipment
  readonly comparison?: EnergyComparisonBasis
  /** The rules of the DH that decides on the allowance for cooling. */
  readonly dhCalculationBasis: DhCalculationBasis
}

/** Wh of electricity for all uses with the appliances (Eq. 2519). */
const allUsesOf = (uses: OfficeUseValues, appliances: number) => OFFICE_USES.reduce((sum, use) => sum + uses[use], appliances)
/** The rules of the Cep as they were asked for, with those that they mean in offices. */
function comparisonOf({ energyProfile }: OfficeEquipment): { comparison?: EnergyComparisonBasis } {
  const profile = officeProfile('cep', energyProfile)
  return profile === undefined ? {} : { comparison: { ...energyComparisonBasis(profile), profile: energyProfile as EnergyComparisonProfile } }
}
const message = (error: unknown) => error instanceof Error ? error.message : String(error)

/** Why the energy of these offices is not calculated, or nothing. Their DH may still be there. */
export function officeEnergyIssues(equipment: OfficeEquipment, building: Building): readonly ResidentialUnsupportedReason[] | undefined {
  const refuse = (inputPath: string, text: string): readonly ResidentialUnsupportedReason[] => [{ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: [inputPath], message: text }]
  if (unitsOf(equipment.ventilation).some(unit => unit.sharedAs !== undefined && hasCoil(unit))) {
    return refuse('officeEquipment.ventilation.unit', 'The energy of a shared ventilation unit is not calculated when a coil warms or cools its air. No group alone gives it the water.')
  }
  try {
    requireOfficeEnergy(building, equipment)
    return undefined
  } catch (error) {
    return refuse('officeEquipment', message(error))
  }
}

/** @internal That year before its first hour, for one group among the others of its zone. */
export function beginOfficeEnergy(equipment: OfficeEquipment, { building, weather, edition, among }: { readonly building: Building; readonly weather: ResidentialEvaluationWeather; readonly edition?: AnnexEdition; readonly among?: AmongGroups }): GroupYear<OfficeEnergyYear> {
  const refused = officeEnergyIssues(equipment, building)?.[0] ?? sharedWithUses(equipment, among)
  if (refused) throw new Error(refused.message)
  return officeEnergyYear({ building, weather: preparedWeather({ building }, weather, 'thc').data, equipment, ...(edition && { edition }), ...(among && { among }) })
}
/** @internal The first hour of that year for a group alone, with all that is checked before it. */
export function startOfficeEnergy(equipment: OfficeEquipment, building: Building, weather: ResidentialEvaluationWeather, edition?: AnnexEdition): void {
  const shared = sharedPart(equipment, ['ventilation.unit', 'hotWater', 'heating']), year = beginOfficeEnergy(equipment, { building, weather, ...(edition && { edition }) })
  if (shared) throw new Error(shared.message)
  firstHourAlone(year)
}

/** The fields that have a value. */
const withValues = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as { [K in keyof T]?: NonNullable<T[K]> }

/** The year of the equipment, with the light and the fans of the car parks. */
export async function evaluateOfficeEnergy(equipment: OfficeEquipment, building: Building, preflight: Admission, weather: ResidentialEvaluationWeather,
  assumptions: readonly ResidentialAssumption[], onHour?: (row: OfficeEnergyRow) => void, together?: BesideGroups<GroupYear<OfficeEnergyYear>, OfficeEnergyYear>, edition?: AnnexEdition): Promise<ResidentialIndicatorOutcome<OfficeEnergyDetail>> {
  if (preflight.status === 'unsupported') {
    return { status: 'unsupported', reasons: preflight.issues.map(({ code, path, message: text }) => ({ code, inputPaths: [path], message: text })) as unknown as [ResidentialUnsupportedReason] }
  }
  const { run: runYear, among } = together ?? { run: yearAlone<OfficeEnergyYear> }, shared = sharedWithUses(equipment, among) ?? (together === undefined ? sharedPart(equipment, ['ventilation.unit', 'hotWater', 'heating']) : undefined)
  if (shared) return { status: 'unsupported', reasons: [shared] }
  const found = await outcome(async (): Promise<OfficeEnergyDetail> => {
    const profile = officeProfile('cep', equipment.energyProfile), year = preparedWeather({ building }, weather, 'thc'), group = building.zones[0]!.groups[0]!
    const parks = equipment.carParks && prepareCarParks(equipment.carParks, group.area, usesEnergyRule(profile, 'CAR_PARK_DETECTED_ALL_DAY'))
    const panels = equipment.photovoltaic && prepareBuildingPhotovoltaic(equipment.photovoltaic,
      { listedLoads: usesEnergyRule(profile, 'INVERTER_CURVE_POINTS'), degreesAsRadians: usesEnergyRule(profile, 'PANEL_TILT_AS_RADIANS') })
    const zero = () => ({ heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0, lifts: 0 }), none = () => ({ uses: zero(), appliancesKWh: 0 })
    const annual = none(), months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, ...none() })), ofParks = { lightingKWh: 0, ventilationKWh: 0 }
    const ofPanels = { producedKWh: 0, exportedKWh: 0, covered: zero(), coveredAppliancesKWh: 0 }
    const { isCooled } = building.zones[0]!
    const coils = unitsOf(equipment.ventilation).map(roomCoilsOf).find(({ heating, cooling }) => heating ?? cooling), limits = watchSuppliedAir(coils?.cooling?.coilWaterC)
    let heatingKWh = 0, coolingKWh = 0, networkHeatKWh = 0
    const burnt = { heatingKWh: 0, hotWaterKWh: 0 }, { heating } = equipment
    /** `othersWh` is what the other groups under the same panels use in the hour. */
    const count = ({ hour, uses: { appliances, networkHeat, fuelForHeating, fuelForHotWater, ...uses }, heatingAskedWh, suppliedAirAskedWh, suppliedAirColdAskedWh, heatingGivenWh, coolingAskedWh, coolingGivenWh, hotWater, roomsByUnit, ceilingFansWh, end }: OfficeEnergyHour, othersWh: number) => {
      const park = parks?.hour(hour - 1) ?? { lightingWh: 0, ventilationWh: 0 }
      const used = { ...uses, lighting: uses.lighting + park.lightingWh, ventilation: uses.ventilation + park.ventilationWh }
      // Eqs. 2519 and 2527 to 2535: the panels cover the same part of every use in the hour, and the rest is bought.
      const row = year.data.getHour(hour - 1), allPanelsWh = panels?.reduce((sum, field) => sum + calculatePhotovoltaicFieldHour(field, hour - 1, row).production, 0) ?? 0
      const allWh = allUsesOf(used, appliances), usedByAll = allWh + othersWh, covered = usedByAll > 0 ? Math.min(allPanelsWh, usedByAll) / usedByAll : 0
      // AMB-493: a group has its part of what the panels make by what it uses, or by floor area when nobody uses anything.
      const producedWh = among?.panels ? allPanelsWh * partOf(allWh, usedByAll, group.area / among.panels.areaM2) : allPanelsWh
      ofPanels.producedKWh += producedWh / 1000
      ofPanels.exportedKWh += (producedWh - covered * allWh) / 1000
      ofPanels.coveredAppliancesKWh += covered * appliances / 1000
      for (const use of OFFICE_USES) ofPanels.covered[use] += covered * used[use] / 1000
      for (const period of [annual, months[row.month - 1]!]) {
        for (const use of OFFICE_USES) period.uses[use] += (1 - covered) * used[use] / 1000
        period.appliancesKWh += (1 - covered) * appliances / 1000
      }
      ofParks.lightingKWh += park.lightingWh / 1000
      ofParks.ventilationKWh += park.ventilationWh / 1000
      heatingKWh += heatingGivenWh / 1000
      coolingKWh += coolingGivenWh / 1000
      networkHeatKWh += networkHeat / 1000
      burnt.heatingKWh += fuelForHeating / 1000
      burnt.hotWaterKWh += fuelForHotWater / 1000
      limits.count(roomsByUnit)
      onHour?.({ hour: hour - 1, outdoorC: row.temperature, airC: end.airC, operativeC: end.operativeC, heatingAskedWh: heatingAskedWh - (roomsByUnit?.heatWh ?? 0) + suppliedAirAskedWh, heatingGivenWh,
        coolingAskedWh: coolingAskedWh - (roomsByUnit?.coldWh ?? 0) + suppliedAirColdAskedWh, coolingGivenWh, hotWaterGivenWh: hotWater.givenWh, hotWaterWh: hotWater.atTapsWh, uses: used, appliancesWh: appliances, networkHeatWh: networkHeat, ...(heating?.kind === 'BOILER' && { [carrierOf(heating) === 'WOOD' ? 'woodWh' : 'gasWh']: { heating: fuelForHeating, hotWater: fuelForHotWater } }), producedWh, coveredShare: covered, ...withValues({ roomsByUnit, ceilingFansWh }) })
    }
    const common = panels && among?.panels, waiting: OfficeEnergyHour[] = []
    await runYear(officeEnergyYear({ building, weather: year.data, equipment, ...(edition && { edition }), ...(among && { among }) }, hour => {
      if (common === undefined) return count(hour, 0)
      // What the others use in the hour is known when all years have ended. The panels change nothing in those years.
      const { lightingWh, ventilationWh } = parks?.hour(hour.hour - 1) ?? { lightingWh: 0, ventilationWh: 0 }
      common.own.push(allUsesOf(hour.uses, hour.uses.appliances) + lightingWh + ventilationWh)
      waiting.push(hour)
    }))
    waiting.forEach((hour, i) => { count(hour, common!.others.reduce((sum, uses) => sum + (uses[i] ?? 0), 0)) })
    const total = OFFICE_USES.reduce((sum, use) => sum + annual.uses[use], 0), beyond = limits.found
    return { ...annual, totalKWh: total, heatingKWh, ...(isCooled && { coolingKWh }), monthly: months, ...(parks && { carParks: ofParks }),
      ...(heating?.kind === 'HEAT_NETWORK' && { networkHeatKWh }), ...(heating?.kind === 'BOILER' && { fuel: { carrier: carrierOf(heating), ...burnt } }), ...(panels && { photovoltaic: ofPanels }), ...(beyond && { suppliedAirBeyondLimits: beyond }), weather: { ...year.provenance, scenario: 'Th-BC' }, officeEquipment: structuredClone(equipment), ...comparisonOf(equipment) }
  })
  return found.status !== 'computed' ? found : { ...found, assumptionsUsed: used(assumptions, 'thc') }
}

/** The DH above which the lump sum stays the same: the highest that the regulation allows (AMB-399). */
export const highestDegreeHours = ({ maximum }: Pick<OfficeDhPlan, 'maximum'>, filing: OfficeDhFiling | undefined, usage: UseWithSummer = UsageType.OFFICE): number =>
  maximum !== undefined ? maximum.dhMaxRaw : filing?.category === 3 ? Infinity : HIGHEST_DH[usage]

/** Both indicators, from the energy and from the DH, which decides on the lump sum for cooling. */
export async function evaluateOfficeCep(energy: ResidentialIndicatorOutcome<OfficeEnergyDetail>, dh: ResidentialIndicatorOutcome<OfficeDhValue>, building: Building, highest: number,
  assumptions: readonly ResidentialAssumption[], edition?: AnnexEdition): Promise<Record<'cep' | 'cepNr', ResidentialIndicatorOutcome<OfficeCepValue>>> {
  if (energy.status !== 'computed') return { cep: energy, cepNr: energy }
  if (dh.status !== 'computed') return { cep: dh, cepNr: dh }
  const { uses, officeEquipment, networkHeatKWh, fuel } = energy.value, { location } = building
  const found = await outcome(() => calculateOfficeCep({ ...(edition && { edition }), usage: building.zones[0]!.usage as UseWithSummer, usefulAreaM2: building.zones[0]!.groups[0]!.area, cooled: building.zones[0]!.isCooled, degreeHours: dh.value.degreeHours, highestDegreeHours: highest,
    electricityWh: { heating: uses.heating * 1000, cooling: uses.cooling * 1000, hotWater: uses.hotWater * 1000, lighting: uses.lighting * 1000, ventilation: uses.ventilation * 1000, pumps: uses.pumps * 1000, lifts: uses.lifts * 1000 },
    ...(officeEquipment.heating?.kind === 'HEAT_NETWORK' && networkHeatKWh !== undefined && { networkHeat: { boughtWh: networkHeatKWh * 1000, renewableShare: officeEquipment.heating.substation.renewableShare } }),
    ...(fuel && { fuel: { carrier: fuel.carrier, burntWh: (fuel.heatingKWh + fuel.hotWaterKWh) * 1000 } }),
    climateZone: location.climateZone as Parameters<typeof calculateOfficeCep>[0]['climateZone'], altitude: location.altitude }))
  if (found.status !== 'computed') return { cep: found, cepNr: found }
  const { usefulAreaM2, finalKWhPerM2, coolingLumpSum, networkHeatKWhPerM2, fuelKWhPerM2 } = found.value
  const value = (indicator: 'CEP' | 'CEP_NR', total: number): ResidentialIndicatorOutcome<OfficeCepValue> => ({ status: 'computed', assumptionsUsed: used(assumptions, 'thc|dh'),
    value: { indicator, unit: 'kWhep/m²/year', total, usefulAreaM2, finalKWhPerM2, coolingLumpSum, ...(networkHeatKWhPerM2 !== undefined && { networkHeatKWhPerM2 }), ...(fuelKWhPerM2 !== undefined && { fuelKWhPerM2 }), officeEquipment, dhCalculationBasis: dh.value.calculationBasis, ...comparisonOf(officeEquipment) } })
  return { cep: value('CEP', found.value.cep), cepNr: value('CEP_NR', found.value.cepNr) }
}

const used = (assumptions: readonly ResidentialAssumption[], weather: string) => assumptions.filter(({ basis, inputPath }) => basis === 'CALLER_ASSUMPTION' &&
  new RegExp(`^(building|officeEquipment|weather\\.(${weather}))(\\.|\\[|$)`).test(inputPath)).map(item => structuredClone(item))
