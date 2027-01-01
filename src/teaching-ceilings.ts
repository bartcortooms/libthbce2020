import type { Ceiling, HouseCeilingFacts } from './ceilings.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { getAltitudeBand } from './method/core/regulatory/climate-zones.js'
import { BBIO_MAX_MOYEN, MBGEO_ENSEIGNEMENT } from './method/core/regulatory/constants.js'
import { calculateMbsurfTotExact } from './method/core/regulatory/modulation/surface-modulation.js'
import { add, decimal, multiply, project } from './method/core/regulatory/bbio-dh-precision.js'
import { isPermitDate } from './method/core/regulatory/residential-edition.js'
import { areaCounts, bbioCeilingOfUse, categoryCounts } from './method/core/regulatory/bbio-ceilings-of-uses.js'
import type { HeatNetwork } from './method/core/regulatory/calculators/residential-collective-maxima-raw.js'
import { areaCountsForCep, cepCeilingsOfUse, networkCounts, type EnergyCeilingOfUse } from './method/core/regulatory/cep-ceilings-of-uses.js'
import { UsageType } from './method/core/building/types.js'
import { BuildingUsage, ClimateZone } from './method/core/regulatory/types.js'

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
    const { permitDepositDate, climateZone, altitude, category } = input
    if (!isPermitDate(permitDepositDate) || permitDepositDate < '2026-05-01') invalid('ceilings.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. This use has a maximum from 1 May 2026.')
    requirePlace(climateZone, altitude)
    if (![1, 2, 3].includes(category)) invalid('ceilings.category', 'Give category 1, 2 or 3 of Chapter V.')
    const { base, exact, geography, noise } = bbioCeilingOfUse(UsageType.HIGHER_EDUCATION, { climateZone, altitude, category })!
    return { maximum: project(exact), unit: 'points', base, coefficients: { geography, noise } }
  })
}

/** The facts of a library (use 6), a hotel (8 to 11), a crèche (12), a restaurant (13 to 16), a shop (17), changing rooms (18), residential care (19), a health establishment by night (20) or by day (21), an airport (22), industry (23 and 24), a sports hall (25 and 28) or a school canteen (26 and 27). The place changes all their maxima, and the category and the area those of some. */
export interface UseCeilingFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  usage: 6 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28
  /** The category of external constraints of Chapter V. Libraries, hotels, crèches and shops need it, and the others leave it out. */
  category?: 1 | 2 | 3
  /** The useful area in m² of all parts of the building with this use. Shops, health establishments by day and industry need it, a hotel at night with 3 to 5 stars for its Cep, and the others leave it out. */
  referenceArea?: number
  /** Only for the Cep of industry by day (24) with a permit before 2028: a building on a classed network, under article L. 712-1 of the Code de l'énergie, may need more. */
  heatNetwork?: HeatNetwork
}
const withOwnCeilings: readonly number[] = [6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28] satisfies readonly UseCeilingFacts['usage'][]

function requireArea(area: number | undefined): void {
  if (!(typeof area === 'number' && Number.isFinite(area) && area > 0)) invalid('ceilings.referenceArea', 'Give the useful area in m².')
}
function placeOf(facts: UseCeilingFacts, among = withOwnCeilings, forCep = false): UseCeilingFacts {
  const input = snapshot(facts, 'ceilings')
  const { permitDepositDate, climateZone, altitude, usage, category, referenceArea, heatNetwork } = input
  if (!isPermitDate(permitDepositDate) || permitDepositDate < '2026-05-01') invalid('ceilings.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. This use has a maximum from 1 May 2026.')
  requirePlace(climateZone, altitude)
  if (!among.includes(usage)) invalid('ceilings.usage', 'Give one of these uses of Annexe III Tableau 4: ' + among.join(', ') + '.')
  const withNetwork = forCep && networkCounts(usage, permitDepositDate), withArea = areaCounts(usage) || (areaCountsForCep(usage) && (forCep || referenceArea !== undefined))
  requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude', 'usage', ...(categoryCounts(usage) ? ['category'] : []), ...(withArea ? ['referenceArea'] : []), ...(withNetwork ? ['heatNetwork'] : [])], 'ceilings')
  if (withNetwork && !['NONE', 'CONNECTED', 'CLASSED'].includes(heatNetwork as string)) invalid('ceilings.heatNetwork', 'Use NONE, CONNECTED or CLASSED. It changes the Cep maximum of this use for a permit before 2028.')
  if (categoryCounts(usage) && ![1, 2, 3].includes(category as number)) invalid('ceilings.category', 'Give category 1, 2 or 3 of Chapter V.')
  if (withArea) requireArea(referenceArea)
  return input
}
/** The terms that are added to 1. `noise` and `area` are there for a use that has them. */
export interface UseCeilingTerms { readonly geography: number, readonly noise?: number, readonly area?: number }
const termsOf = (usage: UsageType, { geography, noise, area }: Required<UseCeilingTerms>, withArea = areaCounts(usage)): UseCeilingTerms => ({ geography, ...(categoryCounts(usage) ? { noise } : {}), ...(withArea ? { area } : {}) })
function bbioOf({ usage, climateZone, altitude, category, referenceArea: areaM2 }: UseCeilingFacts): Ceiling<'points', UseCeilingTerms> {
  const found = bbioCeilingOfUse(usage, { climateZone, altitude, category, areaM2 })!
  return { maximum: project(found.exact), unit: 'points', base: found.base, coefficients: termsOf(usage, found) }
}
const energyCeiling = (usage: UsageType, found: EnergyCeilingOfUse) => ({ maximum: found.maximum, unit: 'kWhep/m²/year' as const, base: found.base, coefficients: termsOf(usage, found, areaCountsForCep(usage)) })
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
 * ✅ Annexe à l'article R.172-4, II.I, III.I.6, 8 to 28 (AMB-484, AMB-503, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674): the highest Bbio allowed for
 * the uses of `UseCeilingFacts`. Like use 7 they came with décret 2026-16.
 */
export const bbioCeilingOf = (facts: UseCeilingFacts): Ceiling<'points', UseCeilingTerms> => guarded(() => bbioOf(placeOf(facts)))

/**
 * ✅ The same annexe, II.II, III.II.6, 8 to 28 (AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674): the highest Cep and Cep,nr allowed for these uses.
 * The values are the same in the editions from 1 May and from 1 July 2026.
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
    const { permitDepositDate, climateZone, altitude, usage, referenceArea } = input
    if (!isPermitDate(permitDepositDate) || permitDepositDate < '2022-07-01') invalid('ceilings.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. Schools have a maximum from 1 July 2022.')
    requirePlace(climateZone, altitude)
    if (usage !== 4 && usage !== 5) invalid('ceilings.usage', 'Give usage 4 (primary school) or 5 (secondary school).')
    if (typeof referenceArea !== 'number' || !Number.isFinite(referenceArea) || referenceArea <= 0) invalid('ceilings.referenceArea', 'Give the useful area in m².')
    const use = usage === 4 ? BuildingUsage.ENSEIGNEMENT_PRIMAIRE : BuildingUsage.ENSEIGNEMENT_SECONDAIRE, base = BBIO_MAX_MOYEN[use]
    const geography = MBGEO_ENSEIGNEMENT[getAltitudeBand(altitude)][ClimateZone[climateZone]]
    const area = calculateMbsurfTotExact(use, referenceArea, base, undefined)
    const exact = multiply(decimal(base), add(add(decimal(1), decimal(geography)), area))
    return { maximum: project(exact), unit: 'points', base, coefficients: { geography, area: project(area) } }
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
