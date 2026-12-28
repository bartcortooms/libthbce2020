import type { Ceiling, HouseCeilingFacts } from './ceilings.js'
import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { isRecord } from './method/authoring/compact-input.js'
import { project } from './method/core/regulatory/bbio-dh-precision.js'
import { calculateResidentialCollectiveMaximaRaw, icEnergieMaxMoyenOfFlats, type CollectiveBbioCoefficients, type CollectiveEnergyCoefficients, type CollectiveZone,
  type HeatNetwork, type ResidentialCollectiveMaximaInput } from './method/core/regulatory/calculators/residential-collective-maxima-raw.js'
import { ResidentialMiMaximaInputError } from './method/core/regulatory/calculators/residential-mi-maxima-raw.js'
import { residentialEdition, type ResidentialEdition } from './method/core/regulatory/residential-edition.js'
import { BuildingUsage } from './method/core/regulatory/types.js'

/** The facts of a building of flats, under the names of `HouseCeilingFacts`. All describe the whole building, never one flat. */
export interface FlatCeilingFacts extends Omit<HouseCeilingFacts, 'finishedAtticFloorAreaBelow1p8' | 'noiseZone' | 'noiseBasis'> {
  /** SHAB of all flats together in m², also when the calculation has them in several zones or groups. */
  habitableArea: number
  /** Number of flats. The mean flat follows from it. */
  dwellings: number
  /** The habitable area and the flats of each zone, when the study has them in several. The mean flat is then that of each zone (AMB-299). */
  zones?: readonly CollectiveZone[]
  /** Noise class of the building. Required in H1c, H2c, H2d and H3. Elsewhere no maximum of flats depends on it. */
  noiseZone?: HouseCeilingFacts['noiseZone']
  /** Goes with `noiseZone`. */
  noiseBasis?: HouseCeilingFacts['noiseBasis']
  /** Ic énergie alone depends on it, for permits from 2025 through 2027. */
  heatNetwork?: HeatNetwork
}

export interface FlatCeilings {
  readonly edition: ResidentialEdition
  readonly bbio: Ceiling<'points', CollectiveBbioCoefficients>
  readonly cep: Ceiling<'kWhep/m²/year', CollectiveEnergyCoefficients>
  readonly cepNr: Ceiling<'kWhep/m²/year', CollectiveEnergyCoefficients>
  /** Absent when it depends on `heatNetwork` and that is not given. The library does not calculate the indicator itself. */
  readonly icEnergie?: Ceiling<'kgCO2e/m²', CollectiveEnergyCoefficients>
}

const keys = ['permitDepositDate', 'climateZone', 'altitude', 'habitableArea', 'dwellings', 'zones', 'noiseZone', 'noiseBasis', 'airConditioned',
  'applicability', 'constraint', 'ceilingHeight', 'heatNetwork'] satisfies (keyof FlatCeilingFacts)[]

/** Names the shared calculation gives to facts declared here under other names. */
const paths: Readonly<Record<string, string>> = { altitudeMeters: 'altitude', habitableReferenceArea: 'habitableArea', dwellingCount: 'dwellings', noise: 'noiseZone' }

function checkForm({ noiseZone, noiseBasis, constraint, ceilingHeight, heatNetwork }: FlatCeilingFacts, edition: ResidentialEdition): void {
  if (noiseZone !== undefined && !(['BR1', 'BR2', 'BR3'] as unknown[]).includes(noiseZone)) invalid('ceilings.noiseZone', 'Declare the BR1, BR2 or BR3 exposure.')
  if (noiseBasis !== (noiseZone === undefined ? undefined : 'CHAPTER_V_ESTABLISHED')) invalid('ceilings.noiseBasis', 'Establish the BR exposure under Chapter V, and give both or neither.')
  if (!isRecord(constraint)) invalid('ceilings.constraint', 'Declare the established Chapter V category.')
  requireKeys(constraint, ['basis', 'category'], 'ceilings.constraint')
  if (heatNetwork !== undefined && !(['NONE', 'CONNECTED', 'CLASSED'] as unknown[]).includes(heatNetwork)) invalid('ceilings.heatNetwork', 'Use NONE, CONNECTED or CLASSED.')
  if (edition === 'RIVATON_2026') {
    if (!isRecord(ceilingHeight)) invalid('ceilings.ceilingHeight', 'Give the sourced mean or uniform habitable ceiling height.')
    requireKeys(ceilingHeight, ['basis', 'meters', 'source'], 'ceilings.ceilingHeight')
  } else if (ceilingHeight !== undefined) invalid('ceilings.ceilingHeight', 'Ceiling height first applies in July 2026.')
}

/**
 * ✅ Annexe à l'article R.172-4, Chapters II.I–II, III.I.2 and III.II.2 (AMB-289). The ceilings of an ordinary new building of flats from its
 * filing facts. No simulation, building or weather is needed. A fact on which a ceiling depends is asked for, never assumed.
 */
export function flatCeilings(facts: FlatCeilingFacts): FlatCeilings {
  return guarded(() => {
    const input = snapshot(facts, 'ceilings')
    requireKeys(input, keys, 'ceilings')
    const { permitDepositDate, climateZone, altitude, habitableArea, dwellings, zones, noiseZone, noiseBasis, airConditioned, applicability,
      constraint, ceilingHeight, heatNetwork } = input
    const edition = residentialEdition(permitDepositDate)
    if (edition === undefined) invalid('ceilings.permitDepositDate', 'Use a real filing date on or after 2022-01-01 in YYYY-MM-DD format.')
    checkForm(input, edition)
    // The calculation checks that every fact is about one building part. Here there is only one.
    const partId = 'flats'
    let maxima
    try {
      maxima = calculateResidentialCollectiveMaximaRaw({
        partId, usage: BuildingUsage.LOGEMENT_COLLECTIF, edition, permitDepositDate, climateZone, airConditioned,
        applicability: { partId, kind: applicability }, altitudeMeters: altitude, habitableReferenceArea: habitableArea, dwellingCount: dwellings,
        ...(zones === undefined ? {} : { zones }), constraint: { ...constraint, partId }, ...(noiseZone === undefined ? {} : { noise: { partId, basis: noiseBasis, zone: noiseZone } }),
        ...(ceilingHeight === undefined ? {} : { ceilingHeight: { ...ceilingHeight, partId } })
      } as ResidentialCollectiveMaximaInput)
    } catch (error) {
      if (!(error instanceof ResidentialMiMaximaInputError)) throw error
      const name = error.inputPath.replace(/^limits\.maxima\.?/, '')
      invalid('ceilings.' + (paths[name] ?? name), error.message, error)
    }
    const { bbio, cep, cepNr } = maxima, base = icEnergieMaxMoyenOfFlats(permitDepositDate, heatNetwork)
    return {
      edition,
      // AMB-067. The exact threshold, as in distancesToMaxima.
      bbio: { maximum: project(bbio.exactThreshold), unit: bbio.unit, base: bbio.base, coefficients: { ...bbio.coefficients } },
      cep: { maximum: cep.raw, unit: cep.unit, base: cep.base, coefficients: { ...cep.coefficients } },
      cepNr: { maximum: cepNr.raw, unit: cepNr.unit, base: cepNr.base, coefficients: { ...cepNr.coefficients } },
      // Chapter II.II: the modulation of Cep,nr.
      ...(base === undefined ? {} : { icEnergie: { maximum: base * (cepNr.raw / cepNr.base), unit: 'kgCO2e/m²' as const, base, coefficients: { ...cepNr.coefficients } } })
    }
  })
}
