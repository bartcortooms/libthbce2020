import type { ClimateLocation } from './climate.js'
import type { House } from './house.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { isRecord } from './method/authoring/compact-input.js'
import { project } from './method/core/regulatory/bbio-dh-precision.js'
import { calculateResidentialMiIcEnergieRaw } from './method/core/regulatory/calculators/residential-mi-ic-energie-raw.js'
import { calculateResidentialMiMaximaRaw, ResidentialMiMaximaInputError, type ResidentialMiMaximaInput,
  type ResidentialMiMaximaRaw } from './method/core/regulatory/calculators/residential-mi-maxima-raw.js'
import { residentialEdition, type ResidentialEdition } from './method/core/regulatory/residential-edition.js'

/** The facts a house declares in `limits.maxima`, with the few that its geometry, site and equipment supply. */
export type HouseCeilingFacts = NonNullable<House['limits']>['maxima'] & {
  /** Actual filing date, from 2022-01-01, as YYYY-MM-DD. It selects the edition. */
  permitDepositDate: string
  climateZone: ClimateLocation['zone']
  /** Altitude of the site in m. */
  altitude: number
  /** SHAB of the single dwelling in m². */
  habitableArea: number
  noiseZone: 'BR1' | 'BR2' | 'BR3'
  /** Whether cooling is installed. */
  airConditioned: boolean
}

export interface Ceiling<Unit extends string, Coefficients> {
  /** Unrounded. Equals base × (1 + the sum of the coefficients). */
  readonly maximum: number
  readonly unit: Unit
  /** Value for an average house, before modulation. */
  readonly base: number
  readonly coefficients: Coefficients
}

type EnergyCoefficients = ResidentialMiMaximaRaw['cep']['coefficients']

export interface HouseCeilings {
  readonly edition: ResidentialEdition
  readonly bbio: Ceiling<'points', ResidentialMiMaximaRaw['bbio']['coefficients']>
  readonly cep: Ceiling<'kWhep/m²/year', EnergyCoefficients>
  readonly cepNr: Ceiling<'kWhep/m²/year', EnergyCoefficients>
  /** For a house without a district heating network, and not on a plot that was ready for gas before 2024. The library does not calculate the indicator itself. */
  readonly icEnergie: Ceiling<'kgCO2e/m²', EnergyCoefficients>
}

const keys = ['permitDepositDate', 'climateZone', 'altitude', 'habitableArea', 'noiseZone', 'airConditioned',
  'applicability', 'noiseBasis', 'constraint', 'finishedAtticFloorAreaBelow1p8', 'ceilingHeight'
] satisfies (keyof HouseCeilingFacts)[]

/** Names the shared calculation gives to facts declared here under the names of a house. */
const paths: Readonly<Record<string, string>> = { altitudeMeters: 'altitude', habitableReferenceArea: 'habitableArea' }

/**
 * ✅ Annexe à l'article R.172-4, Chapters II.I–II, III.I.1 and III.II.1. The ceilings of an ordinary new single
 * house from its filing facts, by the calculation a simulated report uses. No building or weather is needed.
 */
export function houseCeilings(facts: HouseCeilingFacts): HouseCeilings {
  return guarded(() => {
    const input = snapshot(facts, 'ceilings')
    requireKeys(input, keys, 'ceilings')
    const { permitDepositDate, climateZone, altitude, habitableArea, noiseZone, airConditioned,
      applicability, noiseBasis, constraint, finishedAtticFloorAreaBelow1p8, ceilingHeight } = input
    const edition = residentialEdition(permitDepositDate)
    if (edition === undefined) invalid('ceilings.permitDepositDate', 'Use a real filing date on or after 2022-01-01 in YYYY-MM-DD format.')
    if (!(['BR1', 'BR2', 'BR3'] as unknown[]).includes(noiseZone)) invalid('ceilings.noiseZone', 'Declare the BR1, BR2 or BR3 exposure.')
    if (noiseBasis !== 'CHAPTER_V_ESTABLISHED') invalid('ceilings.noiseBasis', 'Establish the BR exposure under Chapter V.')
    if (!isRecord(constraint)) invalid('ceilings.constraint', 'Declare the established Chapter V category.')
    requireKeys(constraint, ['basis', 'category'], 'ceilings.constraint')
    if (edition === 'RIVATON_2026') {
      if (!isRecord(ceilingHeight)) invalid('ceilings.ceilingHeight', 'Give the sourced mean or uniform habitable ceiling height.')
      requireKeys(ceilingHeight, ['basis', 'meters', 'source'], 'ceilings.ceilingHeight')
    } else if (ceilingHeight !== undefined) invalid('ceilings.ceilingHeight', 'Ceiling height first applies in July 2026.')

    // The calculation checks that every fact is about one building part. Here there is only one.
    const partId = 'house'
    let maxima
    try {
      maxima = calculateResidentialMiMaximaRaw({
        partId, edition, permitDepositDate, climateZone, airConditioned, finishedAtticFloorAreaBelow1p8,
        applicability: { partId, kind: applicability }, altitudeMeters: altitude,
        habitableReferenceArea: habitableArea, dwellingCount: 1,
        noise: { partId, basis: noiseBasis, zone: noiseZone }, constraint: { ...constraint, partId },
        ...(ceilingHeight === undefined ? {} : { ceilingHeight: { ...ceilingHeight, partId } })
      } as ResidentialMiMaximaInput)
    } catch (error) {
      if (!(error instanceof ResidentialMiMaximaInputError)) throw error
      const name = error.inputPath.replace(/^limits\.maxima\./, '')
      invalid('ceilings.' + (paths[name] ?? name), error.message, error)
    }
    const { bbio, cep, cepNr } = maxima
    const icEnergie = calculateResidentialMiIcEnergieRaw(maxima)
    return {
      edition,
      // AMB-067. The exact threshold, as in distancesToMaxima.
      bbio: { maximum: project(bbio.exactThreshold), unit: bbio.unit, base: bbio.base, coefficients: { ...bbio.coefficients } },
      cep: { maximum: cep.raw, unit: cep.unit, base: cep.base, coefficients: { ...cep.coefficients } },
      cepNr: { maximum: cepNr.raw, unit: cepNr.unit, base: cepNr.base, coefficients: { ...cepNr.coefficients } },
      icEnergie: { maximum: icEnergie.raw, unit: icEnergie.unit, base: icEnergie.base, coefficients: { ...icEnergie.coefficients } }
    }
  })
}
