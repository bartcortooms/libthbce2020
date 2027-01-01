import type { Ceiling, HouseCeilingFacts } from './ceilings.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { getAltitudeBand } from './method/core/regulatory/climate-zones.js'
import { BBIO_MAX_MOYEN, MBGEO_ENSEIGNEMENT } from './method/core/regulatory/constants.js'
import { calculateMbsurfTotExact } from './method/core/regulatory/modulation/surface-modulation.js'
import { add, decimal, multiply, project } from './method/core/regulatory/bbio-dh-precision.js'
import { isPermitDate } from './method/core/regulatory/residential-edition.js'
import { bbioCeilingOfUse } from './method/core/regulatory/bbio-ceilings-of-uses.js'
import { cepCeilingsOfUse, type EnergyCeilingOfUse } from './method/core/regulatory/cep-ceilings-of-uses.js'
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

/** The facts of a school canteen with one meal a day (use 26) or three (use 27). */
export interface SchoolCanteenBbioFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  usage: 26 | 27
}

function canteenOf(facts: SchoolCanteenBbioFacts): SchoolCanteenBbioFacts {
  const input = snapshot(facts, 'ceilings')
  requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude', 'usage'], 'ceilings')
  const { permitDepositDate, climateZone, altitude, usage } = input
  if (!isPermitDate(permitDepositDate) || permitDepositDate < '2026-05-01') invalid('ceilings.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. School canteens have a maximum from 1 May 2026.')
  requirePlace(climateZone, altitude)
  if (usage !== 26 && usage !== 27) invalid('ceilings.usage', 'Give usage 26 (one meal a day) or 27 (three meals a day).')
  return input
}

/**
 * ✅ Annexe à l'article R.172-4, II.I, III.I.26 and III.I.27 (AMB-484): the highest Bbio allowed for a school canteen. Like use 7 it came with
 * décret 2026-16. Only the place counts.
 */
export function schoolCanteenBbioCeiling(facts: SchoolCanteenBbioFacts): Ceiling<'points', { readonly geography: number }> {
  return guarded(() => {
    const { climateZone, altitude, usage } = canteenOf(facts)
    const { base, exact, geography } = bbioCeilingOfUse(usage, { climateZone, altitude })!
    return { maximum: project(exact), unit: 'points', base, coefficients: { geography } }
  })
}

/** The highest Cep and Cep,nr of a use in which only the place counts. */
export interface CepCeilings {
  readonly cep: Ceiling<'kWhep/m²/year', { readonly geography: number }>
  readonly cepNr: Ceiling<'kWhep/m²/year', { readonly geography: number }>
}

/**
 * ✅ Annexe à l'article R.172-4, II.II, III.II.26 and III.II.27 (AMB-646): the highest Cep and Cep,nr allowed for a school canteen. Only the place
 * counts. The values are the same in the editions from 1 May and from 1 July 2026.
 */
export function schoolCanteenCepCeilings(facts: SchoolCanteenBbioFacts): CepCeilings {
  return guarded(() => {
    const { usage, ...place } = canteenOf(facts), { cep, cepNr } = cepCeilingsOfUse(usage, place)!
    return { cep: energyCeiling(cep), cepNr: energyCeiling(cepNr) }
  })
}
const energyCeiling = ({ maximum, base, geography }: EnergyCeilingOfUse) => ({ maximum, unit: 'kWhep/m²/year' as const, base, coefficients: { geography } })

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

/**
 * ✅ Annexe à l'article R.172-4, II.I and III.I.25 (AMB-503): the highest Bbio allowed for a municipal or school sports hall. Like use 7 it came with
 * décret 2026-16. Only the place counts.
 */
export function sportsHallBbioCeiling(facts: SportsHallBbioFacts): Ceiling<'points', { readonly geography: number }> {
  return guarded(() => {
    const { base, exact, geography } = bbioCeilingOfUse(UsageType.SPORTS_FACILITY, hallOf(facts))!
    return { maximum: project(exact), unit: 'points', base, coefficients: { geography } }
  })
}

/** ✅ The same annexe, II.II and III.II.25 (AMB-643): the highest Cep and Cep,nr allowed for that hall, the same in the editions from 1 May and from 1 July 2026. Only the place counts. */
export function sportsHallCepCeilings(facts: SportsHallBbioFacts): CepCeilings {
  return guarded(() => {
    const { cep, cepNr } = cepCeilingsOfUse(UsageType.SPORTS_FACILITY, hallOf(facts))!
    return { cep: energyCeiling(cep), cepNr: energyCeiling(cepNr) }
  })
}
function hallOf(facts: SportsHallBbioFacts): Pick<SportsHallBbioFacts, 'climateZone' | 'altitude'> {
  const input = snapshot(facts, 'ceilings')
  requireKeys(input, ['permitDepositDate', 'climateZone', 'altitude'], 'ceilings')
  const { permitDepositDate, climateZone, altitude } = input
  if (!isPermitDate(permitDepositDate) || permitDepositDate < '2026-05-01') invalid('ceilings.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. Sports halls have a maximum from 1 May 2026.')
  requirePlace(climateZone, altitude)
  return { climateZone, altitude }
}
