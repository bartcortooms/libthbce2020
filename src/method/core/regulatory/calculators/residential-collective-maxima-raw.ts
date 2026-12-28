/**
 * Unrounded Bbio_max, Cep_max, Cep,nr_max and Icénergie_max of a building of flats, without a verdict (AMB-289).
 * ✅ Annexe à l'article R.172-4, Chapters I.X–XI, II.I–II and V, III.I.2 and III.II.2 (« logements collectifs »).
 * Décret 2024-1258 changed none of these tables for Bbio, Cep and Cep,nr. Décret 2026-200 adds the ceiling height from July 2026.
 */
import { MCGEO_LOGEMENT_COLLECTIF } from '../constants.js';
import { getAltitudeBand } from '../climate-zones.js';
import { BuildingUsage, ClimateZone, NoiseZone } from '../types.js';
import { isPermitDate, residentialEdition } from '../residential-edition.js';
import { calculateMbgeo } from '../modulation/geographic-modulation.js';
import { calculateMbbruit } from '../modulation/building-modulation.js';
import { calculateMbsurfMoy, calculateMbsurfMoyExact, calculateMbsurfTot, calculateMbsurfTotExact } from '../modulation/surface-modulation.js';
import { decimal, add, subtract, multiply, divide, BBIO_DH_PRECISION_POLICY, type ExactRegulatoryValue } from '../bbio-dh-precision.js';
import { ResidentialMiMaximaInputError, type ResidentialMiMaximaInput, type ResidentialMiMaximaRaw } from './residential-mi-maxima-raw.js';

const FLATS = BuildingUsage.LOGEMENT_COLLECTIF;

/** Part of the flats of a building, with SHAB in m². */
export interface CollectiveZone { readonly habitableArea: number; readonly dwellings: number }

export interface ResidentialCollectiveMaximaInput
  extends Omit<ResidentialMiMaximaInput, 'dwellingCount' | 'finishedAtticFloorAreaBelow1p8' | 'noise'> {
  /** Tells these facts from those of a single house. */
  readonly usage: BuildingUsage.LOGEMENT_COLLECTIF;
  /** Chapter I.XI NL: every home of the building with this usage. */
  readonly dwellingCount: number;
  /**
   * The zones of the building, when its flats are in several. The mean home is then that of each zone and the maxima are shared out by area (AMB-299).
   * Their areas and homes add up to those of the building.
   */
  readonly zones?: readonly CollectiveZone[];
  /** Required in H1c, H2c, H2d and H3 only: Mbbruit is 0 for every class elsewhere. */
  readonly noise?: ResidentialMiMaximaInput['noise'];
}

type HouseEnergy = ResidentialMiMaximaRaw['cep']['coefficients'];
/** Like those of a house, with a term for the total area. Mccombles is 0 for flats (III.II.2). */
export type CollectiveEnergyCoefficients = Omit<HouseEnergy, 'surfaceTot'> & { readonly surfaceTot: number };
export type CollectiveBbioCoefficients = Omit<ResidentialMiMaximaRaw['bbio']['coefficients'], 'surfaceTot'> & { readonly surfaceTot: number };

export interface ResidentialCollectiveMaximaRaw extends Pick<ResidentialMiMaximaRaw, 'partId' | 'edition' | 'permitDepositDate' | 'applicability' | 'site'> {
  readonly usage: BuildingUsage.LOGEMENT_COLLECTIF;
  readonly dwelling: { readonly habitableReferenceArea: number; readonly count: number; readonly meanHabitableArea: number;
    readonly noiseZone?: NoiseZone; readonly constraintCategory: 1 | 2; readonly meanCeilingHeightMeters?: number;
    readonly ceilingHeightBasis?: NonNullable<ResidentialMiMaximaInput['ceilingHeight']>['basis']; readonly ceilingHeightSource?: string };
  readonly bbio: { readonly unit: 'points'; readonly raw: number; readonly base: 65; readonly exactThreshold: ExactRegulatoryValue;
    readonly precisionPolicy: typeof BBIO_DH_PRECISION_POLICY; readonly coefficients: CollectiveBbioCoefficients };
  readonly cep: { readonly unit: 'kWhep/m²/year'; readonly raw: number; readonly base: 85; readonly coefficients: CollectiveEnergyCoefficients };
  readonly cepNr: { readonly unit: 'kWhep/m²/year'; readonly raw: number; readonly base: 70; readonly coefficients: CollectiveEnergyCoefficients };
  readonly source: { readonly artifact: ResidentialMiMaximaRaw['source']['artifact'];
    readonly sections: readonly ['I.X–XI', 'II.I–II', 'III.I.2', 'III.II.2'] | readonly ['I.X–XI, XIII', 'II.I–II', 'III.I.2', 'III.II.2'];
    readonly calculation: 'RAW_NO_ROUNDING_OR_VERDICT' };
}

function requireValue(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new ResidentialMiMaximaInputError('limits.maxima' + (path ? '.' + path : ''), message);
}
const positive = (value: number) => Number.isFinite(value) && value > 0;

/** Whether Mbbruit of flats depends on the noise class in this zone (III.I.2). */
export const flatsNeedNoiseClass = (zone: ClimateZone): boolean => calculateMbbruit(FLATS, zone, NoiseZone.BR2) !== 0;

function checkSite(input: ResidentialCollectiveMaximaInput): void {
  requireValue(Object.values(ClimateZone).includes(input.climateZone), 'climateZone', 'A real metropolitan climate zone is required.');
  requireValue(Number.isFinite(input.altitudeMeters) && input.altitudeMeters >= 0, 'altitudeMeters', 'Altitude must be finite and nonnegative.');
  const { noise } = input;
  requireValue(noise === undefined ? !flatsNeedNoiseClass(input.climateZone)
    : noise?.partId === input.partId && noise.basis === 'CHAPTER_V_ESTABLISHED' && Object.values(NoiseZone).includes(noise.zone),
  'noise', 'The noise class BR1, BR2 or BR3 of the building, established under Chapter V, is required. In H1c, H2c, H2d and H3 the Bbio maximum of flats depends on it.');
}

function checkConstraint({ partId, constraint, airConditioned, climateZone, altitudeMeters, noise }: ResidentialCollectiveMaximaInput): void {
  requireValue(constraint?.partId === partId && constraint.basis === 'CHAPTER_V_ESTABLISHED' && (constraint.category === 1 || constraint.category === 2),
    'constraint', 'The category of external constraints, 1 or 2, established under Chapter V, is required.');
  requireValue(typeof airConditioned === 'boolean', 'airConditioned', 'Say whether cooling is installed.');
  // ✅ R172-4 Chapter V Part II, as for a house.
  const possible = airConditioned && (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3) &&
    altitudeMeters < 400 && noise !== undefined && noise.zone !== NoiseZone.BR1;
  requireValue(constraint.category === 1 || possible, 'constraint', 'Category 2 of homes requires cooling, H2d or H3, an altitude below 400 m and BR2 or BR3.');
}

/** ✅ Chapter I.XIII, from July 2026: the mean ceiling height of the rooms in the habitable area, weighted by area. */
function heightOf({ partId, ceilingHeight }: ResidentialCollectiveMaximaInput): number {
  requireValue(ceilingHeight?.partId === partId &&
    (ceilingHeight.basis === 'SREF_WEIGHTED_HABITABLE_MEAN' || ceilingHeight.basis === 'UNIFORM_HABITABLE_CEILING_HEIGHT') &&
    typeof ceilingHeight.source === 'string' && ceilingHeight.source.trim().length > 0 && positive(ceilingHeight.meters),
  'ceilingHeight', 'From July 2026 the maxima need the mean ceiling height of the habitable area, with its source.');
  return ceilingHeight.meters;
}

/**
 * ✅ Chapters I.XI and II.V: Smoylgt belongs to the building or the part of it, and the maxima of several zones are shared out by Sref. The other
 * terms are the same for all zones, and Mxsurf_tot takes the sum of the parts (II.I–II), so only the terms of the mean home are averaged.
 */
function meanTerms({ zones, habitableReferenceArea: area, dwellingCount: count }: ResidentialCollectiveMaximaInput, year: number) {
  const parts = zones === undefined ? [{ habitableArea: area, dwellings: count }] : zones;
  requireValue(Array.isArray(parts) && parts.length > 0 && parts.every(part => positive(part?.habitableArea) && Number.isSafeInteger(part.dwellings) && part.dwellings > 0) &&
    parts.reduce((sum, part) => sum + part.dwellings, 0) === count && Math.abs(parts.reduce((sum, part) => sum + part.habitableArea, 0) - area) <= 1e-9 * area,
  'zones', 'Give the habitable area and the flats of each zone. Together they are those of the building.');
  const terms = parts.map(({ habitableArea, dwellings }) => {
    const mean = habitableArea / dwellings, exactMean = divide(decimal(habitableArea), decimal(dwellings));
    return { share: habitableArea, exactShare: decimal(habitableArea), energy: energySurfacePoints(mean) / 70,
      bbio: calculateMbsurfMoy(FLATS, mean, 65, year, exactMean), exact: calculateMbsurfMoyExact(FLATS, mean, 65, year, exactMean) };
  });
  const [only] = terms;
  if (terms.length === 1) return only!;
  const total = terms.reduce((sum, { share }) => sum + share, 0);
  return { energy: terms.reduce((sum, { share, energy }) => sum + share * energy, 0) / total, bbio: terms.reduce((sum, { share, bbio }) => sum + share * bbio, 0) / total,
    exact: divide(terms.map(({ exactShare, exact }) => multiply(exactShare, exact)).reduce(add, decimal(0)), terms.map(({ exactShare }) => exactShare).reduce(add, decimal(0))) };
}

/** ✅ III.II.2: the denominator is Cep,nr_maxmoyen (70) for both Cep maxima and Icénergie_max. */
function energySurfacePoints(mean: number): number {
  if (mean <= 40) return 45 - mean;
  if (mean <= 80) return 15 - 0.25 * mean;
  if (mean <= 120) return 3 - 0.1 * mean;
  return -9;
}

export function calculateResidentialCollectiveMaximaRaw(input: ResidentialCollectiveMaximaInput): ResidentialCollectiveMaximaRaw {
  requireValue(input !== null && typeof input === 'object', '', 'Declare the facts of the building.');
  const { partId, permitDepositDate, climateZone, altitudeMeters, habitableReferenceArea: area, dwellingCount: count, noise, constraint } = input;
  requireValue(typeof partId === 'string' && partId.trim().length > 0, 'partId', 'Name the building part.');
  requireValue(input.usage === FLATS, 'usage', 'These maxima are those of flats.');
  requireValue(input.applicability?.partId === partId && input.applicability.kind === 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
    'applicability', 'Establish that the full R172-4 applies: ordinary new homes in metropolitan France.');
  requireValue(isPermitDate(permitDepositDate), 'permitDepositDate', 'Give a real filing date as YYYY-MM-DD.');
  const edition = residentialEdition(permitDepositDate);
  requireValue(edition !== undefined && edition === input.edition, 'edition', 'Select the edition of a permit filed from 2022-01-01.');
  requireValue(positive(area), 'habitableReferenceArea', 'The habitable area of all flats together must be finite and positive.');
  requireValue(Number.isSafeInteger(count) && count > 0, 'dwellingCount', 'Give the number of flats of the building, a positive integer.');
  checkSite(input);
  checkConstraint(input);
  const rivaton = edition === 'RIVATON_2026', height = rivaton ? heightOf(input) : undefined;

  const year = Number(permitDepositDate.slice(0, 4)), mean = meanTerms(input, year), band = getAltitudeBand(altitudeMeters);
  // ✅ III.I.2 and III.II.2, décret 2026-200: 0 up to 2.5 m, and no more from 2.9 m on.
  const capped = height === undefined ? 2.5 : Math.min(Math.max(height, 2.5), 2.9), excess = capped / 2.5 - 1;
  const bbioCoefficients = {
    geo: calculateMbgeo(FLATS, climateZone, altitudeMeters), combles: 0,
    surfaceMoy: mean.bbio, surfaceTot: calculateMbsurfTot(FLATS, area, 65, year),
    bruit: noise === undefined ? 0 : calculateMbbruit(FLATS, climateZone, noise.zone),
    ...(rivaton ? { hsp: excess / 1.5 } : {}),
  };
  const cepCoefficients = {
    geo: MCGEO_LOGEMENT_COLLECTIF[band][climateZone], combles: 0,
    surfaceMoy: mean.energy, surfaceTot: area <= 1300 ? (13 - 0.01 * area) / 70 : 0,
    // ✅ III.II.2: 0.1 in H2d and H3, the only zones where category 2 exists.
    category: constraint.category === 2 ? 0.1 : 0,
    ...(rivaton ? { hsp: excess / 4 } : {}),
  };
  const factor = (coefficients: Readonly<Record<string, number>>) => 1 + Object.values(coefficients).reduce((sum, value) => sum + value, 0);
  // AMB-067: Bbio is compared with the exact fraction.
  const exactThreshold = multiply(decimal(65), [decimal(1), decimal(bbioCoefficients.geo),
    mean.exact, calculateMbsurfTotExact(FLATS, area, 65, year), decimal(bbioCoefficients.bruit),
    divide(subtract(divide(decimal(capped), decimal(2.5)), decimal(1)), decimal(1.5))].reduce(add, decimal(0)));
  return {
    partId, usage: FLATS, edition, permitDepositDate, applicability: { ...input.applicability },
    site: { climateZone, altitudeMeters, altitudeBand: band },
    dwelling: { habitableReferenceArea: area, count, meanHabitableArea: area / count, ...(noise === undefined ? {} : { noiseZone: noise.zone }),
      constraintCategory: constraint.category, ...(height === undefined ? {} : { meanCeilingHeightMeters: height,
        ceilingHeightBasis: input.ceilingHeight!.basis, ceilingHeightSource: input.ceilingHeight!.source }) },
    bbio: { unit: 'points', raw: 65 * factor(bbioCoefficients), base: 65, exactThreshold, precisionPolicy: BBIO_DH_PRECISION_POLICY, coefficients: bbioCoefficients },
    cep: { unit: 'kWhep/m²/year', raw: 85 * factor(cepCoefficients), base: 85, coefficients: cepCoefficients },
    cepNr: { unit: 'kWhep/m²/year', raw: 70 * factor(cepCoefficients), base: 70, coefficients: { ...cepCoefficients } },
    source: { artifact: ({ BEFORE_RETEX_2024: 'ANNEXE_R172_4_BEFORE_RETEX_2024', RETEX_2024: 'ANNEXE_R172_4_POST_RETEX_2024',
      GTM_2026: 'ANNEXE_R172_4_GTM_2026', RIVATON_2026: 'ANNEXE_R172_4_RIVATON_2026' } as const)[edition],
    sections: rivaton ? ['I.X–XI, XIII', 'II.I–II', 'III.I.2', 'III.II.2'] : ['I.X–XI', 'II.I–II', 'III.I.2', 'III.II.2'],
    calculation: 'RAW_NO_ROUNDING_OR_VERDICT' },
  };
}

/** No district heat, district heat, or district heat of a network classed under article L. 712-1 of the Code de l'énergie. */
export type HeatNetwork = 'NONE' | 'CONNECTED' | 'CLASSED';

/**
 * ✅ Chapter III.II, table of Icénergie_maxmoyen in kg éq. CO2/m²: 560 for permits of 2022 to 2024, 260 from 2028. Between them 260, or 320
 * on a heat network. A classed network keeps 560 for a permit « avant le 31 décembre 2027 ». Undefined where the network decides and is not given.
 */
export function icEnergieMaxMoyenOfFlats(permitDepositDate: string, network: HeatNetwork | undefined): number | undefined {
  if (permitDepositDate < '2025-01-01') return 560;
  if (permitDepositDate >= '2028-01-01') return 260;
  if (network === undefined) return undefined;
  if (network === 'NONE') return 260;
  return network === 'CLASSED' && permitDepositDate < '2027-12-31' ? 560 : 320;
}
