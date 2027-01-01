import type { Ceiling, HouseCeilingFacts } from './ceilings.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { BBIO_MAX_MOYEN } from './method/core/regulatory/constants.js'
import { calculateMbbruit } from './method/core/regulatory/modulation/building-modulation.js'
import { calculateMbgeo } from './method/core/regulatory/modulation/geographic-modulation.js'
import { calculateMbsurfTotExact } from './method/core/regulatory/modulation/surface-modulation.js'
import { add, decimal, multiply, project } from './method/core/regulatory/bbio-dh-precision.js'
import { isPermitDate } from './method/core/regulatory/residential-edition.js'
import { areaCounts, bbioCeilingOfUse, categoryCounts, FIRST_PERMITS } from './method/core/regulatory/bbio-ceilings-of-uses.js'
import type { HeatNetwork } from './method/core/regulatory/calculators/residential-collective-maxima-raw.js'
import { areaCountsForCep, categoryCountsForCep, cepCeilingsOfUse, networkCounts, type EnergyCeilingOfUse } from './method/core/regulatory/cep-ceilings-of-uses.js'
import { UsageType } from './method/core/building/types.js'
import { BuildingUsage, ClimateZone, type ConstraintCategory } from './method/core/regulatory/types.js'

/** The facts of a building for higher education or research, or for teaching of an unusual kind: use 7 of Annexe III Tableau 4. */
export interface HigherEducationBbioFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  /** The category of external constraints of Chapter V. The noise class counts for nothing else here. */
  category: 1 | 2 | 3
}
interface Coefficients { readonly geography: number, readonly noise: number }

const zones = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3'] as const
function requirePlace(climateZone: HouseCeilingFacts['climateZone'], altitude: number): void {
  if (!zones.includes(climateZone)) invalid('ceilings.climateZone', 'Use one of ' + zones.join(', ') + '.')
  if (typeof altitude !== 'number' || !Number.isFinite(altitude)) invalid('ceilings.altitude', 'Give the altitude in m.')
}

/**
 * ✅ Annexe à l'article R.172-4, II.I and III.I.7 (AMB-474): the highest Bbio allowed for a building of use 7. The use came with décret
 * 2026-16, so there is none for a permit before 1 May 2026.
 */
export function higherEducationBbioCeiling(facts: HigherEducationBbioFacts): Ceiling<'points', Coefficients> {
  return guarded(() => {
    const input = snapshot(facts, 'ceilings')
    requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude', 'category'], 'ceilings')
    return bbioOf(placeOf({ ...input, usage: 7 })) as Ceiling<'points', Coefficients>
  })
}

/** The facts of offices (use 3), a school (4 and 5), a library (6), higher education (7), a hotel (8 to 11), a crèche (12), a restaurant (13 to 16), a shop (17), changing rooms (18), residential care (19), a health establishment by night (20) or by day (21), an airport (22), industry (23 and 24), a sports hall (25 and 28) or a school canteen (26 and 27). The place changes all their maxima, and the category and the area those of some. */
export interface UseCeilingFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  usage: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28
  /** The category of external constraints of Chapter V. Offices, libraries, higher education, hotels, crèches and shops need it, and schools for their Cep: 1 or 2, as their table has no other. The others leave it out. */
  category?: 1 | 2 | 3
  /** The useful area in m² of all parts of the building with this use. Offices, schools, shops, health establishments by day and industry need it, a hotel at night with 3 to 5 stars for its Cep, and the others leave it out. */
  referenceArea?: number
  /** Only for the Cep of industry by day (24) with a permit before 2028: a building on a classed network, under article L. 712-1 of the Code de l'énergie, may need more. */
  heatNetwork?: HeatNetwork
}
const withOwnCeilings: readonly number[] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28] satisfies readonly UseCeilingFacts['usage'][]
/** The uses that have maxima since 1 July 2022. Their Bbio is in the tables of homes. */
const SINCE_2022: Partial<Record<UsageType, BuildingUsage>> = {
  [UsageType.OFFICE]: BuildingUsage.BUREAUX, [UsageType.PRIMARY_EDUCATION]: BuildingUsage.ENSEIGNEMENT_PRIMAIRE, [UsageType.SECONDARY_EDUCATION_DAY]: BuildingUsage.ENSEIGNEMENT_SECONDAIRE
}
const isSchool = (usage: UsageType) => usage === UsageType.PRIMARY_EDUCATION || usage === UsageType.SECONDARY_EDUCATION_DAY
const categoryForBbio = (usage: UsageType) => usage === UsageType.OFFICE || categoryCounts(usage), areaForBbio = (usage: UsageType) => SINCE_2022[usage] !== undefined || areaCounts(usage)

function requireArea(area: number | undefined): void {
  if (!(typeof area === 'number' && Number.isFinite(area) && area > 0)) invalid('ceilings.referenceArea', 'Give the useful area in m².')
}
function requireCategory(usage: UsageType, category: number | undefined, forCep: boolean): void {
  if (![1, 2, 3].includes(category as number)) invalid('ceilings.category', 'Give category 1, 2 or 3 of Chapter V.')
  if (forCep && isSchool(usage) && category === 3) invalid('ceilings.category', 'Give category 1 or 2 of Chapter V. The table of schools has no value for category 3.')
}
const firstDays: Readonly<Record<string, string>> = { '2022-07-01': '1 July 2022', '2026-05-01': '1 May 2026' }
function requirePermit(usage: UsageType, permitDepositDate: string): void {
  const first = FIRST_PERMITS[usage]!
  if (!isPermitDate(permitDepositDate) || permitDepositDate < first) invalid('ceilings.permitDepositDate', `Give the date of the permit as YYYY-MM-DD. This use has a maximum from ${firstDays[first]}.`)
}
function placeOf(facts: UseCeilingFacts, among = withOwnCeilings, forCep = false): UseCeilingFacts {
  const input = snapshot(facts, 'ceilings')
  const { permitDepositDate, climateZone, altitude, usage, category, referenceArea, heatNetwork } = input
  if (!among.includes(usage)) invalid('ceilings.usage', 'Give one of these uses of Annexe III Tableau 4: ' + among.join(', ') + '.')
  requirePermit(usage, permitDepositDate)
  requirePlace(climateZone, altitude)
  // What counts for the Cep alone may be given for the Bbio too, so that one set of facts serves both.
  const asked = (ofBbio: boolean, ofCep: boolean, given: unknown) => ofBbio || (ofCep && (forCep || given !== undefined))
  const withNetwork = forCep && networkCounts(usage, permitDepositDate), withArea = asked(areaForBbio(usage), areaCountsForCep(usage), referenceArea), withCategory = asked(categoryForBbio(usage), categoryCountsForCep(usage), category)
  requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude', 'usage', ...(withCategory ? ['category'] : []), ...(withArea ? ['referenceArea'] : []), ...(withNetwork ? ['heatNetwork'] : [])], 'ceilings')
  if (withNetwork && !['NONE', 'CONNECTED', 'CLASSED'].includes(heatNetwork as string)) invalid('ceilings.heatNetwork', 'Use NONE, CONNECTED or CLASSED. It changes the Cep maximum of this use for a permit before 2028.')
  if (withCategory) requireCategory(usage, category, forCep)
  if (withArea) requireArea(referenceArea)
  return input
}
/** The terms that are added to 1. `noise` and `area` are there for a use that has them. */
export interface UseCeilingTerms { readonly geography: number, readonly noise?: number, readonly area?: number }
const termsOf = ({ geography, noise, area }: Required<UseCeilingTerms>, withNoise: boolean, withArea: boolean): UseCeilingTerms => ({ geography, ...(withNoise ? { noise } : {}), ...(withArea ? { area } : {}) })
/** III.I.3 and 4 (AMB-678 and AMB-479). That of offices depends on the year of the permit. */
function bbioSince2022(use: BuildingUsage, { permitDepositDate, climateZone, altitude, category, referenceArea }: UseCeilingFacts) {
  const base = BBIO_MAX_MOYEN[use], zone = ClimateZone[climateZone], geography = calculateMbgeo(use, zone, altitude), noise = calculateMbbruit(use, zone, undefined, category as ConstraintCategory | undefined)
  const area = calculateMbsurfTotExact(use, referenceArea!, base, Number(permitDepositDate.slice(0, 4)))
  return { base, geography, noise, area: project(area), exact: multiply(decimal(base), add(add(add(decimal(1), decimal(geography)), decimal(noise)), area)) }
}
function bbioOf(facts: UseCeilingFacts): Ceiling<'points', UseCeilingTerms> {
  const { usage, climateZone, altitude, category, referenceArea: areaM2 } = facts, use = SINCE_2022[usage]
  const found = use === undefined ? bbioCeilingOfUse(usage, { climateZone, altitude, category, areaM2 })! : bbioSince2022(use, facts)
  return { maximum: project(found.exact), unit: 'points', base: found.base, coefficients: termsOf(found, categoryForBbio(usage), areaForBbio(usage)) }
}
const energyCeiling = (usage: UsageType, found: EnergyCeilingOfUse) => ({ maximum: found.maximum, unit: 'kWhep/m²/year' as const, base: found.base, coefficients: termsOf(found, categoryForBbio(usage) || categoryCountsForCep(usage), areaCountsForCep(usage)) })
function cepOf({ usage, climateZone, altitude, category, referenceArea: areaM2, heatNetwork }: UseCeilingFacts): CepCeilings {
  const { cep, cepNr } = cepCeilingsOfUse(usage, { climateZone, altitude, category, areaM2, onClassedNetwork: heatNetwork === 'CLASSED' })!
  return { cep: energyCeiling(usage, cep), cepNr: energyCeiling(usage, cepNr) }
}

/** The highest Cep and Cep,nr of a use. */
export interface CepCeilings {
  readonly cep: Ceiling<'kWhep/m²/year', UseCeilingTerms>
  readonly cepNr: Ceiling<'kWhep/m²/year', UseCeilingTerms>
}

/**
 * ✅ Annexe à l'article R.172-4, II.I, III.I.3 to 28 (AMB-678, AMB-479, AMB-474, AMB-484, AMB-503, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674): the highest Bbio allowed for
 * the uses of `UseCeilingFacts`. Offices and schools have one since 1 July 2022. The others came with décret 2026-16.
 */
export const bbioCeilingOf = (facts: UseCeilingFacts): Ceiling<'points', UseCeilingTerms> => guarded(() => bbioOf(placeOf(facts)))

/**
 * ✅ The same annexe, II.II, III.II.3 to 28 (AMB-678, AMB-479, AMB-474, AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674): the highest Cep and Cep,nr allowed for these uses.
 * The values are the same in all editions that have the use.
 */
export const cepCeilingsOf = (facts: UseCeilingFacts): CepCeilings => guarded(() => cepOf(placeOf(facts, withOwnCeilings, true)))

/** The facts of a school canteen with one meal a day (use 26) or three (use 27). */
export interface SchoolCanteenBbioFacts extends UseCeilingFacts {
  usage: 26 | 27
}
/** `bbioCeilingOf` for a school canteen. */
export const schoolCanteenBbioCeiling = (facts: SchoolCanteenBbioFacts): Ceiling<'points', UseCeilingTerms> => guarded(() => bbioOf(placeOf(facts, [26, 27])))
/** `cepCeilingsOf` for a school canteen. */
export const schoolCanteenCepCeilings = (facts: SchoolCanteenBbioFacts): CepCeilings => guarded(() => cepOf(placeOf(facts, [26, 27])))

/** The facts of a primary school (use 4) or a secondary school (use 5). */
export interface SchoolBbioFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  usage: 4 | 5
  /** The useful area in m² of all parts of the building with this use. */
  referenceArea: number
}

/**
 * ✅ Annexe à l'article R.172-4, II.I and III.I.4 (AMB-479): the highest Bbio allowed for a school with a permit from 1 July 2022. A small school may
 * need more. Noise and the category of external constraints change nothing.
 */
export function schoolBbioCeiling(facts: SchoolBbioFacts): Ceiling<'points', { readonly geography: number, readonly area: number }> {
  return guarded(() => {
    const input = snapshot(facts, 'ceilings')
    requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude', 'usage', 'referenceArea'], 'ceilings')
    if (input.usage !== 4 && input.usage !== 5) invalid('ceilings.usage', 'Give usage 4 (primary school) or 5 (secondary school).')
    return bbioOf(placeOf(input)) as Ceiling<'points', { readonly geography: number, readonly area: number }>
  })
}

/** The facts of a municipal or school sports hall: use 25 of Annexe III Tableau 4. */
export type SportsHallBbioFacts = Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'>
function hallOf(facts: SportsHallBbioFacts): UseCeilingFacts {
  const input = snapshot(facts, 'ceilings')
  requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude'], 'ceilings')
  return placeOf({ ...input, usage: 25 })
}
/** `bbioCeilingOf` for a municipal or school sports hall. */
export const sportsHallBbioCeiling = (facts: SportsHallBbioFacts): Ceiling<'points', UseCeilingTerms> => guarded(() => bbioOf(hallOf(facts)))
/** `cepCeilingsOf` for a municipal or school sports hall. */
export const sportsHallCepCeilings = (facts: SportsHallBbioFacts): CepCeilings => guarded(() => cepOf(hallOf(facts)))
