import type { Declaration } from './house.js'
import { invalid, requireKeys } from './input.js'
import { UsageType, type Building } from './method/core/building/types.js'
import { RegulatoryReferenceSurfaceError } from './method/core/building/regulatory-reference-surface.js'
import { isRecord } from './method/authoring/compact-input.js'
import { NoiseZone } from './method/core/regulatory/types.js'
import { isPermitDate, residentialEdition } from './method/core/regulatory/residential-edition.js'
import { BbioMaxCalculator, ResidentialBbioPartInputError, type ResidentialBbioPartInput,
  type ResidentialBbioCeilingHeight } from './method/core/regulatory/calculators/bbio-max-calculator.js'
import { squareMeters, meters } from './method/utils/units.js'

/** Independently established facts for the optional residential Bbio ceiling only. */
export interface BbioFiling {
  permitDepositDate: string
  applicability: ResidentialBbioPartInput['applicability']['kind']
  /** Declare when the building's BR exposure is established for Chapter V. Required where BR affects Bbio. */
  noiseBasis?: 'CHAPTER_V_ESTABLISHED'
  /** Mandatory for single houses (zero is meaningful). Omit for collective housing. */
  finishedAtticFloorAreaBelow1p8?: number
  /** Required from July 2026. Cover habitable SREF only, even under a pitched roof. */
  ceilingHeight?: Declaration<Omit<ResidentialBbioCeilingHeight, 'partId'>>
}

/** Reuse the owned SHAB, dwelling count, altitude, zone and BR, never a competing threshold inventory. */
export function prepareBbioLimit(building: Building, filing: BbioFiling) {
  if (!isRecord(filing)) invalid('bbioFiling', 'Declare this filing as a record.')
  requireKeys(filing, ['permitDepositDate', 'applicability', 'noiseBasis', 'finishedAtticFloorAreaBelow1p8', 'ceilingHeight'], 'bbioFiling')
  const { permitDepositDate, applicability, noiseBasis, finishedAtticFloorAreaBelow1p8: attic, ceilingHeight } = filing
  if (!isPermitDate(permitDepositDate) || permitDepositDate < '2022-01-01') {
    invalid('bbioFiling.permitDepositDate', 'Use a real filing date on or after 2022-01-01 in YYYY-MM-DD format.')
  }
  // The Bbio surface table covers all of 2022–2024. The all-indicator route starts later.
  const edition = permitDepositDate < '2024-01-01' ? 'BEFORE_RETEX_2024' : residentialEdition(permitDepositDate)
  if (edition === undefined) invalid('bbioFiling.permitDepositDate', 'Unsupported residential edition.')
  if (applicability !== 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4') {
    invalid('bbioFiling.applicability', 'Explicitly establish the ordinary metropolitan residential scope for this ceiling.')
  }
  if (building.zones[0]?.usage === UsageType.SINGLE_FAMILY_HOUSE) {
    if (attic === undefined || !Number.isFinite(attic) || attic < 0) {
      invalid('bbioFiling.finishedAtticFloorAreaBelow1p8', 'Give the nonnegative finished attic area below 1.8 m, including explicit zero.')
    }
  } else if (attic !== undefined) invalid('bbioFiling.finishedAtticFloorAreaBelow1p8', 'The attic term applies to single houses only.')
  const noiseZone = Object.values(NoiseZone).find(zone => zone === building.noiseZone)
  if (noiseBasis !== undefined && (noiseBasis !== 'CHAPTER_V_ESTABLISHED' || noiseZone === undefined)) {
    invalid('bbioFiling.noiseBasis', 'A Chapter V declaration requires the same uniform BR exposure as the building.')
  }
  const partId = building.id
  const facts = {
    permitDepositDate, applicability: { partId, kind: applicability },
    ...(noiseBasis === undefined ? {} : { noiseZone }),
    ...(attic === undefined ? {} : { surfaceCombles: squareMeters(attic) })
  }
  let input: ResidentialBbioPartInput
  if (edition === 'RIVATON_2026') {
    if (!isRecord(ceilingHeight)) invalid('bbioFiling.ceilingHeight', 'Give the sourced mean or uniform habitable ceiling height.')
    requireKeys(ceilingHeight, ['basis', 'meters', 'source'], 'bbioFiling.ceilingHeight')
    input = { ...facts, edition, ceilingHeight: { ...ceilingHeight, partId, meters: meters(ceilingHeight.meters) } }
  } else {
    if (ceilingHeight !== undefined) invalid('bbioFiling.ceilingHeight', 'Ceiling height first applies in July 2026.')
    input = { ...facts, edition }
  }
  try {
    return new BbioMaxCalculator().calculateResidentialForBuilding(building, input)
  } catch (error) {
    if (error instanceof ResidentialBbioPartInputError) {
      const path = error.inputPath === 'regulatoryInput.noiseZone' ? 'bbioFiling.noiseBasis'
        : error.inputPath.replace(/^regulatoryInput\./, 'bbioFiling.')
      invalid(path, error.message, error)
    }
    if (error instanceof RegulatoryReferenceSurfaceError) invalid('building.regulatoryReferenceSurface', error.message, error)
    throw error
  }
}
