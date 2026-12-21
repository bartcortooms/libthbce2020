/**
 * REQ-075: unrounded selected-MI R172-4 maxima, without a compliance verdict.
 * ✅ Annexe à l'article R.172-4 before and after décret 2024-1258,
 * Chapters I.X–XI, II.I–II, III.I.1 and III.II.1. The dated GTM 2026 May/June
 * annex retains this MI arithmetic; the July edition adds room-weighted HSP.
 */
import { MBGEO_MAISON, MCGEO_MAISON } from '../constants.js';
import { getAltitudeBand } from '../climate-zones.js';
import { ClimateZone, NoiseZone } from '../types.js';
import { isPermitDate, residentialEdition, type ResidentialEdition } from '../residential-edition.js';
import { calculateMbsurfMoy, calculateMbsurfMoyExact } from '../modulation/surface-modulation.js';
import { calculateMbcomblesExact } from '../modulation/building-modulation.js';
import { BuildingUsage } from '../types.js';
import { decimal, add, subtract, multiply, divide, BBIO_DH_PRECISION_POLICY,
  compareIndicator, rawOperand, type RegulatoryIndicatorOperand, type ExactRegulatoryValue } from '../bbio-dh-precision.js';

export interface ResidentialMiMaximaInput {
  readonly partId: string;
  readonly edition: ResidentialEdition;
  readonly permitDepositDate: string;
  readonly applicability: {
    readonly partId: string;
    readonly kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4';
  };
  readonly climateZone: ClimateZone;
  readonly altitudeMeters: number;
  /** Chapter I.X SHAB of this same selected building part, not thermal floor area. */
  readonly habitableReferenceArea: number;
  /** Chapter I.XI NL; selected-MI support requires exactly one dwelling. */
  readonly dwellingCount: 1;
  /** Chapter III.I.1/III.II.1 Scombles: finished attic floor below 1.8 m, including explicit zero. */
  readonly finishedAtticFloorAreaBelow1p8: number;
  readonly noise: { readonly partId: string; readonly basis: 'CHAPTER_V_ESTABLISHED'; readonly zone: NoiseZone };
  readonly constraint: { readonly partId: string; readonly basis: 'CHAPTER_V_ESTABLISHED'; readonly category: 1 | 2 };
  readonly airConditioned: boolean;
  /** ✅ July Chapter I.XIII: explicitly established residential Sref-weighted HSP, not gross building height. */
  readonly ceilingHeight?: { readonly partId: string;
    readonly basis: 'SREF_WEIGHTED_HABITABLE_MEAN' | 'UNIFORM_HABITABLE_CEILING_HEIGHT';
    readonly meters: number; readonly source: string };
}

export interface ResidentialMiMaximaRaw {
  readonly partId: string;
  readonly edition: ResidentialMiMaximaInput['edition'];
  readonly permitDepositDate: string;
  readonly applicability: ResidentialMiMaximaInput['applicability'];
  readonly site: { readonly climateZone: ClimateZone; readonly altitudeMeters: number; readonly altitudeBand: string };
  readonly dwelling: { readonly habitableReferenceArea: number; readonly count: 1; readonly meanHabitableArea: number;
    readonly finishedAtticFloorAreaBelow1p8: number; readonly noiseZone: NoiseZone; readonly constraintCategory: 1 | 2;
    readonly meanCeilingHeightMeters?: number; readonly ceilingHeightBasis?:
      NonNullable<ResidentialMiMaximaInput['ceilingHeight']>['basis']; readonly ceilingHeightSource?: string };
  readonly bbio: { readonly unit: 'points'; readonly raw: number; readonly base: 63;
    readonly exactThreshold: ExactRegulatoryValue; readonly precisionPolicy: typeof BBIO_DH_PRECISION_POLICY;
    readonly coefficients: { readonly geo: number; readonly combles: number; readonly surfaceMoy: number;
      readonly surfaceTot: 0; readonly bruit: number; readonly hsp?: number } };
  readonly cep: { readonly unit: 'kWhep/m²/year'; readonly raw: number; readonly base: 75;
    readonly coefficients: { readonly geo: number; readonly combles: number; readonly surfaceMoy: number;
      readonly surfaceTot: 0; readonly category: number; readonly hsp?: number } };
  readonly cepNr: { readonly unit: 'kWhep/m²/year'; readonly raw: number; readonly base: 55;
    readonly coefficients: ResidentialMiMaximaRaw['cep']['coefficients'] };
  readonly source: { readonly artifact: 'ANNEXE_R172_4_BEFORE_RETEX_2024' | 'ANNEXE_R172_4_POST_RETEX_2024' | 'ANNEXE_R172_4_GTM_2026' |
    'ANNEXE_R172_4_RIVATON_2026';
    readonly sections: readonly ['I.X–XI', 'II.I–II', 'III.I.1', 'III.II.1'] |
      readonly ['I.X–XI, XIII', 'II.I–II', 'III.I.1', 'III.II.1'];
    readonly calculation: 'RAW_NO_ROUNDING_OR_VERDICT' };
}

export type ResidentialMiBbioOperand = RegulatoryIndicatorOperand & {
  readonly partId: string;
  readonly edition: ResidentialMiMaximaInput['edition'];
  readonly permitDepositDate: string;
};

/** Standalone AMB-067 verdict; recompute from owned source inputs, never trust a supplied exact carrier. */
export function checkResidentialMiBbioCompliance(operand: ResidentialMiBbioOperand, input: ResidentialMiMaximaInput) {
  rawOperand(operand);
  const maximum = calculateResidentialMiMaximaRaw(input);
  if (operand.partId !== maximum.partId || operand.edition !== maximum.edition ||
    operand.permitDepositDate !== maximum.permitDepositDate) {
    throw new ResidentialMiMaximaInputError('bbioOperand', 'Bbio raw operand and selected-MI maximum must describe the same part, date and edition.');
  }
  return { indicator: 'Bbio', ...compareIndicator(operand, maximum.bbio.exactThreshold), thresholdDetails: maximum };
}

export class ResidentialMiMaximaInputError extends Error {
  constructor(readonly inputPath: string, message: string) { super(message); this.name = 'ResidentialMiMaximaInputError'; }
}

function requireValue(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new ResidentialMiMaximaInputError(path, message);
}

/**
 * ✅ R.172-4 III.II.1, 2022 consolidation p. 11 vs décret 2024-1258
 * art. 2 II 4°. Only these two MI cells differ in the earlier Mcgéo table.
 */
function energyGeography(zone: ClimateZone, band: ReturnType<typeof getAltitudeBand>,
  edition: ResidentialEdition): number {
  if (edition === 'BEFORE_RETEX_2024' && band === '<400m') {
    if (zone === ClimateZone.H2d) return -0.15;
    if (zone === ClimateZone.H3) return -0.20;
  }
  return MCGEO_MAISON[band][zone];
}

/** ✅ Chapter III.II.1: Mcsurf_moy denominator is Cep,nr_maxmoyen (55) for BOTH Cep maxima. */
function cepSurfacePoints(area: number): number {
  if (area <= 100) return 49.5 - 0.55 * area;
  if (area <= 150) return 14.5 - 0.2 * area;
  return -15.5;
}

export function calculateResidentialMiMaximaRaw(input: ResidentialMiMaximaInput): ResidentialMiMaximaRaw {
  requireValue(input !== null && typeof input === 'object', 'limits.maxima', 'An explicit selected-MI maxima declaration is required.');
  requireValue(typeof input.partId === 'string' && input.partId.trim().length > 0,
    'limits.maxima.partId', 'A nonempty selected building part ID is required.');
  requireValue(input.applicability?.partId === input.partId &&
    input.applicability.kind === 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
  'limits.maxima.applicability', 'Same-part ordinary metropolitan full-R172-4 applicability must be established.');
  requireValue(isPermitDate(input.permitDepositDate), 'limits.maxima.permitDepositDate',
    'An actual Gregorian filing date in YYYY-MM-DD form is required.');
  const edition = residentialEdition(input.permitDepositDate);
  requireValue(edition !== undefined && edition === input.edition, 'limits.maxima.edition',
    'Select the matching residential edition for a permit filed from 2024-01-01.');
  const rivaton = edition === 'RIVATON_2026';
  const permitYear = Number(input.permitDepositDate.slice(0, 4));
  requireValue(Object.values(ClimateZone).includes(input.climateZone), 'limits.maxima.climateZone',
    'A real metropolitan climate zone is required.');
  requireValue(Number.isFinite(input.altitudeMeters) && input.altitudeMeters >= 0,
    'limits.maxima.altitudeMeters', 'Altitude must be finite and nonnegative.');
  requireValue(Number.isFinite(input.habitableReferenceArea) && input.habitableReferenceArea > 0,
    'limits.maxima.habitableReferenceArea', 'Same-part habitable Sref must be finite and positive.');
  requireValue(input.dwellingCount === 1, 'limits.maxima.dwellingCount',
    'Selected-MI support requires an explicit one-dwelling relation: Smoylgt=Sref/NL=Sref.');
  requireValue(Number.isFinite(input.finishedAtticFloorAreaBelow1p8) && input.finishedAtticFloorAreaBelow1p8 >= 0,
    'limits.maxima.finishedAtticFloorAreaBelow1p8',
    'Finished attic floor below 1.8 m must be explicitly finite and nonnegative, including zero.');
  requireValue(input.noise?.partId === input.partId && input.noise.basis === 'CHAPTER_V_ESTABLISHED' &&
    Object.values(NoiseZone).includes(input.noise.zone), 'limits.maxima.noise',
    'Same-part established Chapter V BR1/BR2/BR3 noise exposure is required.');
  requireValue(input.constraint?.partId === input.partId && input.constraint.basis === 'CHAPTER_V_ESTABLISHED' &&
    (input.constraint.category === 1 || input.constraint.category === 2), 'limits.maxima.constraint',
    'Same-part established Chapter V external-constraint category 1 or 2 is required.');
  requireValue(typeof input.airConditioned === 'boolean', 'limits.maxima.airConditioned',
    'Actual installed cooling status must be explicit.');
  const hot = input.climateZone === ClimateZone.H2d || input.climateZone === ClimateZone.H3;
  // ✅ R172-4 Chapter V Part II: residential Cat2 additionally requires BR2/3
  // bay exposure and site altitude strictly below 400 m.
  requireValue(input.constraint.category !== 2 ||
    (hot && input.airConditioned && input.altitudeMeters < 400 && input.noise.zone !== NoiseZone.BR1),
  'limits.maxima.constraint', 'MI category 2 requires cooled H2d/H3, BR2/BR3 and altitude below 400 m.');

  let meanCeilingHeightMeters: number | undefined;
  if (rivaton) {
    const declaration = input.ceilingHeight;
    requireValue(declaration?.partId === input.partId &&
      (declaration.basis === 'SREF_WEIGHTED_HABITABLE_MEAN' ||
        declaration.basis === 'UNIFORM_HABITABLE_CEILING_HEIGHT') &&
      typeof declaration.source === 'string' && declaration.source.trim().length > 0 &&
      Number.isFinite(declaration.meters) && declaration.meters > 0,
    'limits.maxima.ceilingHeight',
    'July MI maxima require a sourced same-part residential Sref-weighted mean or explicitly uniform habitable ceiling height.');
    meanCeilingHeightMeters = declaration.meters;
  }

  const band = getAltitudeBand(input.altitudeMeters);
  const area = input.habitableReferenceArea; // NL=1, Chapter I.XI.
  const combles = 0.4 * input.finishedAtticFloorAreaBelow1p8 / area;
  const bbioCoefficients = {
    geo: MBGEO_MAISON[band][input.climateZone], combles,
    surfaceMoy: calculateMbsurfMoy(BuildingUsage.MAISON_INDIVIDUELLE, area, 63, permitYear), surfaceTot: 0 as const,
    bruit: hot && input.noise.zone !== NoiseZone.BR1 ? 0.1 : 0,
  };
  const cepCoefficients = {
    geo: energyGeography(input.climateZone, band, edition), combles,
    surfaceMoy: cepSurfacePoints(area) / 55, surfaceTot: 0 as const,
    category: hot && input.constraint.category === 2 ? 0.1 : 0,
  };
  const hspExcess = meanCeilingHeightMeters !== undefined && meanCeilingHeightMeters > 2.5
    ? Math.min(meanCeilingHeightMeters, 2.9) / 2.5 - 1 : 0;
  const bbioHsp = area <= 150 ? hspExcess : hspExcess / 2;
  const cepHsp = area <= 150 ? hspExcess / 2 : hspExcess / 4;
  // Keep the admitted post-RETEX coefficient addition order of the existing
  // calculators, so raw values remain bit-identical for the same MI operands.
  const bbioSum = bbioCoefficients.geo + bbioCoefficients.combles +
    bbioCoefficients.surfaceMoy + bbioCoefficients.surfaceTot + bbioCoefficients.bruit;
  const cepSum = cepCoefficients.geo + cepCoefficients.combles +
    cepCoefficients.surfaceMoy + cepCoefficients.surfaceTot + cepCoefficients.category;
  const bbioFactor = 1 + (rivaton ? bbioSum + bbioHsp : bbioSum);
  const cepFactor = 1 + (rivaton ? cepSum + cepHsp : cepSum);
  // AMB-067: Bbio-only exact metadata; preserve all existing numeric expressions above/below.
  const exactHspExcess = meanCeilingHeightMeters !== undefined && meanCeilingHeightMeters > 2.5
    ? subtract(divide(decimal(Math.min(meanCeilingHeightMeters, 2.9)), decimal(2.5)), decimal(1)) : decimal(0);
  const exactBbioHsp = area <= 150 ? exactHspExcess : divide(exactHspExcess, decimal(2));
  const exactBbioSum = [decimal(bbioCoefficients.geo),
    calculateMbcomblesExact(BuildingUsage.MAISON_INDIVIDUELLE, input.finishedAtticFloorAreaBelow1p8, area),
    calculateMbsurfMoyExact(BuildingUsage.MAISON_INDIVIDUELLE, area, 63, permitYear),
    decimal(bbioCoefficients.bruit), rivaton ? exactBbioHsp : decimal(0)].reduce(add, decimal(0));
  const exactThreshold = multiply(decimal(63), add(decimal(1), exactBbioSum));
  return {
    partId: input.partId, edition: input.edition, permitDepositDate: input.permitDepositDate,
    applicability: { ...input.applicability },
    site: { climateZone: input.climateZone, altitudeMeters: input.altitudeMeters, altitudeBand: band },
    dwelling: { habitableReferenceArea: area, count: 1, meanHabitableArea: area,
      finishedAtticFloorAreaBelow1p8: input.finishedAtticFloorAreaBelow1p8,
      noiseZone: input.noise.zone, constraintCategory: input.constraint.category,
      ...(rivaton ? { meanCeilingHeightMeters, ceilingHeightBasis: input.ceilingHeight!.basis,
        ceilingHeightSource: input.ceilingHeight!.source } : {}) },
    bbio: { unit: 'points', raw: 63 * bbioFactor, base: 63, exactThreshold, precisionPolicy: BBIO_DH_PRECISION_POLICY,
      coefficients: rivaton ? { ...bbioCoefficients, hsp: bbioHsp } : bbioCoefficients },
    cep: { unit: 'kWhep/m²/year', raw: 75 * cepFactor, base: 75,
      coefficients: rivaton ? { ...cepCoefficients, hsp: cepHsp } : cepCoefficients },
    cepNr: { unit: 'kWhep/m²/year', raw: 55 * cepFactor, base: 55,
      coefficients: rivaton ? { ...cepCoefficients, hsp: cepHsp } : cepCoefficients },
    source: { artifact: edition === 'BEFORE_RETEX_2024' ? 'ANNEXE_R172_4_BEFORE_RETEX_2024' :
      edition === 'RETEX_2024' ? 'ANNEXE_R172_4_POST_RETEX_2024' :
      edition === 'GTM_2026' ? 'ANNEXE_R172_4_GTM_2026' : 'ANNEXE_R172_4_RIVATON_2026',
      sections: rivaton ? ['I.X–XI, XIII', 'II.I–II', 'III.I.1', 'III.II.1'] :
        ['I.X–XI', 'II.I–II', 'III.I.1', 'III.II.1'], calculation: 'RAW_NO_ROUNDING_OR_VERDICT' },
  };
}
