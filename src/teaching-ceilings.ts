import type { Ceiling, HouseCeilingFacts } from './ceilings.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { getAltitudeBand } from './method/core/regulatory/climate-zones.js'
import { BBIO_MAX_MOYEN, MBGEO_ENSEIGNEMENT } from './method/core/regulatory/constants.js'
import { calculateMbsurfTotExact } from './method/core/regulatory/modulation/surface-modulation.js'
import { add, decimal, multiply, project } from './method/core/regulatory/bbio-dh-precision.js'
import { isPermitDate } from './method/core/regulatory/residential-edition.js'
import { BuildingUsage, ClimateZone, type AltitudeBand } from './method/core/regulatory/types.js'

/** The facts of a building for higher education or research, or for teaching of an unusual kind: use 7 of Annexe III Tableau 4. */
export interface HigherEducationBbioFacts extends Pick<HouseCeilingFacts, 'permitDepositDate' | 'climateZone' | 'altitude'> {
  /** The category of external constraints of Chapter V. The noise class counts for nothing else here. */
  category: 1 | 2 | 3
}
interface Coefficients { readonly geography: number, readonly noise: number }

const zones = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3'] as const
/** ✅ Annexe à l'article R.172-4, III.I, table of the means, row 7. In points. */
const mean = 122
/** ✅ III.I.7, Mbgéo, in the order of `zones`. The other coefficients of III.I.7 are 0. */
const geography: Record<AltitudeBand, readonly number[]> = {
  '<400m': [0.1, 0.2, 0.2, -0.05, 0, 0, 0.2, 0.2],
  '400-800m': [0.3, 0.35, 0.35, 0.1, 0.2, 0.05, 0.25, 0.15],
  '>800m': [0.5, 0.6, 0.5, 0.3, 0.4, 0.2, 0.25, 0.15]
}
/** ✅ III.I.7, Mbbruit for category 3. It is 0 for each noise class. */
const noise = [0.1, 0.05, 0.1, 0.1, 0.15, 0.2, 0.1, 0.15]

function placeOf(climateZone: HouseCeilingFacts['climateZone'], altitude: number): number {
  const place = zones.indexOf(climateZone)
  if (place < 0) invalid('ceilings.climateZone', 'Use one of ' + zones.join(', ') + '.')
  if (typeof altitude !== 'number' || !Number.isFinite(altitude)) invalid('ceilings.altitude', 'Give the altitude in m.')
  return place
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
    const place = placeOf(climateZone, altitude)
    if (![1, 2, 3].includes(category)) invalid('ceilings.category', 'Give category 1, 2 or 3 of Chapter V.')
    const coefficients = { geography: geography[getAltitudeBand(altitude)][place]!, noise: category === 3 ? noise[place]! : 0 }
    const exact = multiply(decimal(mean), add(add(decimal(1), decimal(coefficients.geography)), decimal(coefficients.noise)))
    return { maximum: project(exact), unit: 'points', base: mean, coefficients }
  })
}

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
    placeOf(climateZone, altitude)
    if (usage !== 4 && usage !== 5) invalid('ceilings.usage', 'Give usage 4 (primary school) or 5 (secondary school).')
    if (typeof referenceArea !== 'number' || !Number.isFinite(referenceArea) || referenceArea <= 0) invalid('ceilings.referenceArea', 'Give the useful area in m².')
    const use = usage === 4 ? BuildingUsage.ENSEIGNEMENT_PRIMAIRE : BuildingUsage.ENSEIGNEMENT_SECONDAIRE, base = BBIO_MAX_MOYEN[use]
    const geography = MBGEO_ENSEIGNEMENT[getAltitudeBand(altitude)][ClimateZone[climateZone]]
    const area = calculateMbsurfTotExact(use, referenceArea, base, undefined)
    const exact = multiply(decimal(base), add(add(decimal(1), decimal(geography)), area))
    return { maximum: project(exact), unit: 'points', base, coefficients: { geography, area: project(area) } }
  })
}
