/**
 * Bbio_max threshold calculator
 * Annexe R.172-4, Chapters II.I and III.I, gives
 * Bbio_maxmoyen × (1 + Mbgéo + Mbcombles + Mbsurf_moy + Mbsurf_tot + Mbbruit).
 * The dated residential calculation includes MbHSP from July 2026.
 */

import { BuildingUsage, ClimateZone, NoiseZone, type RegulatoryInput, type BbioThresholdResult } from '../types.js';
import { BBIO_MAX_MOYEN } from '../constants.js';
import type { Building } from '../../building/types.js';
import { resolveBuildingRegulatoryReferenceSurface } from '../../building/regulatory-reference-surface.js';
import { squareMeters, type Meters, type SquareMeters } from '../../../utils/units.js';
import { decimal, add, subtract, multiply, divide, report, compareIndicator, BBIO_DH_PRECISION_POLICY,
  type RegulatoryIndicatorOperand, type ExactRegulatoryValue } from '../bbio-dh-precision.js';
import {
  calculateMbgeo,
  calculateMbsurfMoy,
  calculateMbsurfTot,
  calculateMbcombles,
  calculateMbbruit,
  calculateMbcomblesExact,
  calculateMbsurfMoyExact,
  calculateMbsurfTotExact,
} from '../modulation/index.js';

/** Bbio-only published editions; these tags confer no Cep/DH edition support. */
export type ResidentialBbioPartEdition =
  | 'BEFORE_RETEX_2024' | 'RETEX_2024' | 'GTM_2026' | 'RIVATON_2026';

export interface ResidentialBbioCeilingHeight {
  partId: string;
  /** ✅ July R172-4 I.XIII: all included habitable SREF, not geometric volume/height. */
  basis: 'SREF_WEIGHTED_HABITABLE_MEAN' | 'UNIFORM_HABITABLE_CEILING_HEIGHT';
  meters: Meters;
  source: string;
}

type ResidentialBbioPartPermit =
  | { permitYear: 2022 | 2023 | 2024 | 2025;
    edition?: never; permitDepositDate?: never; ceilingHeight?: never }
  | { permitYear?: never; permitDepositDate: string;
    edition: Exclude<ResidentialBbioPartEdition, 'RIVATON_2026'>; ceilingHeight?: never }
  | { permitYear?: never; permitDepositDate: string;
    edition: 'RIVATON_2026'; ceilingHeight: ResidentialBbioCeilingHeight };

/** Original owned Building operands are bound by calculateResidentialForBuildingPart. */
export type ResidentialBbioPartInput = ResidentialBbioPartPermit & {
  applicability: {
    partId: string;
    /** Caller-established legal context, never inferred from a permit or physical inventory. */
    kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4';
  };
  /** Optional consistency assertion only; actual Smoy is owned SHAB / zone NL. */
  surfaceMoyLgt?: SquareMeters;
  /** MI: explicit finished attic floor below 1.8 m, including zero. */
  surfaceCombles?: SquareMeters;
  /** Active cells require owned part BR; dormant cells only validate a supplied enum. */
  noiseZone?: NoiseZone;
};

export type ResidentialBbioPartPermitContext =
  | { kind: 'FILING_YEAR'; permitYear: 2022 | 2023 | 2024 | 2025;
    edition: 'BEFORE_RETEX_2024' | 'RETEX_2024' }
  | { kind: 'FILING_DATE'; permitDepositDate: string; edition: ResidentialBbioPartEdition };

export interface ResidentialBbioPartThresholdResult extends BbioThresholdResult {
  details: BbioThresholdResult['details'] & {
    residentialBbio: {
      partId: string;
      applicability: ResidentialBbioPartInput['applicability'];
      permit: ResidentialBbioPartPermitContext;
      dwellingCount: number;
      exactMeanHabitableArea: ExactRegulatoryValue;
      ceilingHeight?: ResidentialBbioCeilingHeight;
      sourceSections: readonly string[];
    };
  };
}

interface ResidentialBbioAssembly {
  exactMean: ExactRegulatoryValue;
  height?: { value: number; exact: ExactRegulatoryValue };
}

export class ResidentialBbioPartInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`);
    this.name = 'ResidentialBbioPartInputError';
  }
}

function requireResidential(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new ResidentialBbioPartInputError(path, message);
}

function validGregorianFilingDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1];
}

/** The filing year alone cannot select a residential ceiling in 2026. */
function requireResidentialBbioEdition(input: RegulatoryInput): void {
  if (input.buildingUsage !== BuildingUsage.MAISON_INDIVIDUELLE &&
    input.buildingUsage !== BuildingUsage.LOGEMENT_COLLECTIF) return;
  if (!Number.isInteger(input.permitYear) || input.permitYear < 2022) {
    throw new Error('permitYear must be an explicit RE2020 residential filing year from 2022.');
  }
  const date = input.permitDepositDate;
  if (date === undefined) {
    if (input.permitYear >= 2026) {
      throw new Error('permitDepositDate is required for residential Bbio from 2026 to select the applicable ceiling edition.');
    }
    return;
  }
  if (!validGregorianFilingDate(date)) {
    throw new Error('permitDepositDate must be an actual Gregorian filing date in YYYY-MM-DD form.');
  }
  if (Number(date.slice(0, 4)) !== input.permitYear) {
    throw new Error('permitDepositDate must match the declared residential Bbio permitYear.');
  }
  if (date > '2026-04-30') {
    throw new Error('These residential Bbio ceilings apply only through 2026-04-30. Use the applicable dated ceiling calculation for later filings.');
  }
}

/** ✅ Décrets 2021-1004 art.1, 2024-1258 art.3, 2026-16 art.6, 2026-200 art.3. */
function residentialBbioPermit(input: ResidentialBbioPartInput): ResidentialBbioPartPermitContext {
  if ('permitYear' in input) {
    requireResidential(!('edition' in input) && !('permitDepositDate' in input) && !('ceilingHeight' in input),
      'regulatoryInput.permitYear', 'Historical whole-year and dated declarations are disjoint; no height operand belongs to the historical formula.');
    const year = input.permitYear;
    requireResidential(year === 2022 || year === 2023 || year === 2024 || year === 2025,
      'regulatoryInput.permitYear', 'Whole-year residential Bbio requires 2022–2025; 2026/later requires an actual filing date and named edition.');
    return { kind: 'FILING_YEAR', permitYear: year,
      edition: year < 2025 ? 'BEFORE_RETEX_2024' : 'RETEX_2024' };
  }
  const date = input.permitDepositDate;
  requireResidential(validGregorianFilingDate(date), 'regulatoryInput.permitDepositDate',
    'An actual Gregorian filing date in YYYY-MM-DD form is required.');
  const edition = input.edition;
  requireResidential(edition === 'BEFORE_RETEX_2024' || edition === 'RETEX_2024' ||
    edition === 'GTM_2026' || edition === 'RIVATON_2026', 'regulatoryInput.edition',
  'A named supported residential Bbio edition is required.');
  requireResidential(
    (edition === 'BEFORE_RETEX_2024' && date >= '2022-01-01' && date <= '2024-12-31') ||
    (edition === 'RETEX_2024' && date >= '2025-01-01' && date <= '2026-04-30') ||
    (edition === 'GTM_2026' && date >= '2026-05-01' && date <= '2026-06-30') ||
    (edition === 'RIVATON_2026' && date >= '2026-07-01'),
    'regulatoryInput.edition', 'The named Bbio edition must agree with its established filing interval.');
  requireResidential(edition === 'RIVATON_2026' || !('ceilingHeight' in input),
    'regulatoryInput.ceilingHeight', 'Earlier residential Bbio editions have no height operand.');
  return { kind: 'FILING_DATE', permitDepositDate: date, edition };
}

export class BbioMaxCalculator {
  /**
   * ✅ R172-4 I.X–XI, July I.XIII; II.I/V; III.I.1–2 (ministry PDFs pp.2–3/6–9).
   * Complete residential part only: bind SHAB, actual zone NL, site and active BR
   * to its original Building. This conditional source maximum is no legal eligibility verdict.
   */
  calculateResidentialForBuildingPart(
    partId: string,
    building: Building,
    input: ResidentialBbioPartInput,
    sameUsageReferenceSurface: SquareMeters | readonly SquareMeters[]
  ): ResidentialBbioPartThresholdResult {
    return this.residential(partId, building, input, { kind: 'building-part', sameUsageReferenceSurface });
  }

  /** A complete single-use building contributes exactly its own declared SHAB to Mbsurf_tot. */
  calculateResidentialForBuilding(building: Building, input: ResidentialBbioPartInput): ResidentialBbioPartThresholdResult {
    return this.residential(building.id, building, input, { kind: 'whole-building' });
  }

  private residential(
    partId: string,
    building: Building,
    input: ResidentialBbioPartInput,
    scope: { kind: 'whole-building' } | { kind: 'building-part'; sameUsageReferenceSurface: SquareMeters | readonly SquareMeters[] }
  ): ResidentialBbioPartThresholdResult {
    requireResidential(typeof partId === 'string' && partId.trim().length > 0,
      'partId', 'A nonempty owning part ID is required.');
    requireResidential(input !== null && typeof input === 'object',
      'regulatoryInput', 'An explicit residential Bbio part declaration is required.');
    requireResidential(input.applicability?.partId === partId &&
      input.applicability.kind === 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
    'regulatoryInput.applicability', 'Same-part ordinary new metropolitan full-R172-4 applicability must be explicitly established.');
    for (const field of ['buildingUsage', 'climateZone', 'altitude', 'surfaceRef',
      'sameUsageReferenceSurface', 'numberOfDwellings']) {
      requireResidential(!(field in input), `regulatoryInput.${field}`,
        'This operand belongs to the original Building/inventory; do not supply a second public declaration.');
    }
    requireResidential(building !== null && typeof building === 'object' &&
      Array.isArray(building.zones) && building.zones.length === 1,
    'building.zones', 'The complete residential part requires its one owned source zone; do not split or duplicate it.');
    const reference = resolveBuildingRegulatoryReferenceSurface(building);
    const usage = reference.usage.thresholdUsage;
    requireResidential(usage !== undefined && reference.usage.residential && reference.surface.basis === 'SHAB' &&
      reference.surface.scope.kind === scope.kind &&
      (reference.surface.scope.kind === 'whole-building' || reference.surface.scope.partId === partId),
    'building.regulatoryReferenceSurface', 'Residential Bbio requires the explicit habitable SHAB for this exact building or part.');
    const sameUsageReferenceSurface = scope.kind === 'whole-building' ? reference.surface.value : scope.sameUsageReferenceSurface;
    const count = building.zones[0].dwellingInfo?.numberOfDwellings;
    requireResidential(typeof count === 'number' && Number.isInteger(count) && count > 0,
      'building.zones[0].dwellingInfo.numberOfDwellings', 'The actual owned residential dwelling count must be an explicit positive integer.');
    const meanArea = reference.surface.value / count;
    requireResidential(Number.isFinite(meanArea) && meanArea > 0,
      'building.regulatoryReferenceSurface', 'Owned SHAB/NL must have a finite positive numeric projection.');
    requireResidential(input.surfaceMoyLgt === undefined || input.surfaceMoyLgt === meanArea,
      'regulatoryInput.surfaceMoyLgt', 'A declared mean may only confirm this same part’s actual SHAB/NL, never scenario A_lgt.');
    const permit = residentialBbioPermit(input);
    const permitYear = permit.kind === 'FILING_YEAR' ? permit.permitYear : Number(permit.permitDepositDate.slice(0, 4));
    requireResidential(building.location !== null && typeof building.location === 'object',
      'building.location', 'The owned part location is required.');
    const declaredClimate: unknown = building.location.climateZone;
    const climateZone = Object.values(ClimateZone).find(zone => zone === declaredClimate);
    requireResidential(climateZone !== undefined, 'building.location.climateZone', 'A real metropolitan climate zone is required.');
    const activeNoise = usage === BuildingUsage.MAISON_INDIVIDUELLE
      ? climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3
      : climateZone === ClimateZone.H1c || climateZone === ClimateZone.H2c ||
        climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3;
    if (activeNoise) {
      requireResidential(typeof building.noiseZone === 'string' && input.noiseZone === building.noiseZone,
        'regulatoryInput.noiseZone', 'Active threshold BR must agree with the owned part’s established uniform exposure; heterogeneous-bay classification is not inferred.');
    }

    let height: ResidentialBbioCeilingHeight | undefined;
    let heightTerm: ResidentialBbioAssembly['height'];
    if (permit.edition === 'RIVATON_2026') {
      const declaration = input.ceilingHeight;
      requireResidential(declaration !== undefined && declaration !== null &&
        declaration.partId === partId &&
        (declaration.basis === 'SREF_WEIGHTED_HABITABLE_MEAN' || declaration.basis === 'UNIFORM_HABITABLE_CEILING_HEIGHT') &&
        typeof declaration.source === 'string' && declaration.source.trim().length > 0 &&
        Number.isFinite(declaration.meters) && declaration.meters > 0,
      'regulatoryInput.ceilingHeight', 'July residential Bbio requires sourced same-part weighted or explicitly uniform height over all included habitable SREF.');
      height = { ...declaration };
      // ✅ July III.I.1–2: source zero through 2.5 m, cap 2.9 m; LC divides by 1.5.
      const excess = height.meters > 2.5 ? Math.min(height.meters, 2.9) / 2.5 - 1 : 0;
      const exactExcess = height.meters > 2.5
        ? subtract(divide(decimal(Math.min(height.meters, 2.9)), decimal(2.5)), decimal(1)) : decimal(0);
      const divisor = usage === BuildingUsage.LOGEMENT_COLLECTIF ? 1.5 : reference.surface.value <= 150 ? 1 : 2;
      heightTerm = { value: excess / divisor, exact: divide(exactExcess, decimal(divisor)) };
    }
    const exactMean = divide(decimal(reference.surface.value), decimal(count));
    const threshold = this.calculatePartThreshold({
      buildingUsage: usage, climateZone, altitude: building.location.altitude,
      surfaceRef: reference.surface.value, surfaceMoyLgt: squareMeters(meanArea),
      surfaceCombles: input.surfaceCombles, noiseZone: input.noiseZone, permitYear,
    }, sameUsageReferenceSurface, { exactMean, height: heightTerm });
    return { ...threshold, details: { ...threshold.details, residentialBbio: {
      partId, applicability: { ...input.applicability }, permit,
      dwellingCount: count, exactMeanHabitableArea: exactMean,
      ...(height === undefined ? {} : { ceilingHeight: height }),
      sourceSections: permit.edition === 'RIVATON_2026'
        ? ['I.X–XI/XIII', 'II.I/V', 'III.I.1–2'] : ['I.X–XI', 'II.I/V', 'III.I.1–2'],
    } } };
  }

  /**
   * Calculate Bbio_max for a whole single-use building.
   * Its own reference surface is also the total surface of that usage.
   * Residential scope covers 2022–2025 and dated filings through 30 April 2026.
   * @param input Regulatory input parameters for the whole building
   * @returns Bbio threshold result with coefficients and details
   */
  calculate(input: RegulatoryInput): BbioThresholdResult {
    requireResidentialBbioEdition(input);
    return this.calculateThreshold(input, input.surfaceRef);
  }

  /**
   * Calculate a building part's threshold with the total area of its usage.
   * ✅ Annexe R.172-4 post-RETEX2024, Chapter II.I: Mbsurf_tot uses the sum
   * of all same-usage parts' reference surfaces. Other terms retain the
   * part's own operands (Chapters I.X–XI and III.I).
   * The same residential filing dates apply as for the whole-building calculation.
   * @param input Regulatory inputs belonging to this building part
   * @param sameUsageReferenceSurface Explicit sum of Sref for all parts of this usage
   */
  calculateForBuildingPart(
    input: RegulatoryInput,
    sameUsageReferenceSurface: SquareMeters | readonly SquareMeters[]
  ): BbioThresholdResult {
    requireResidentialBbioEdition(input);
    return this.calculatePartThreshold(input, sameUsageReferenceSurface);
  }

  private calculatePartThreshold(
    input: RegulatoryInput,
    sameUsageReferenceSurface: SquareMeters | readonly SquareMeters[],
    residential?: ResidentialBbioAssembly
  ): BbioThresholdResult {
    if (typeof sameUsageReferenceSurface === 'number') {
      return this.calculateThreshold(input, sameUsageReferenceSurface, undefined, residential);
    }
    if (!Array.isArray(sameUsageReferenceSurface) || sameUsageReferenceSurface.length === 0 || sameUsageReferenceSurface.some(area => !Number.isFinite(area) || area <= 0)) {
      throw new Error('sameUsageReferenceSurface must be an explicit finite positive number or nonempty positive part-area list.');
    }
    const total = sameUsageReferenceSurface.reduce((sum, area) => sum + area, 0);
    const exactTotal = sameUsageReferenceSurface.map(decimal).reduce(add, decimal(0));
    return this.calculateThreshold(input, total, exactTotal, residential);
  }

  private calculateThreshold(
    input: RegulatoryInput,
    sameUsageReferenceSurface: number,
    exactSameUsageReferenceSurface?: ExactRegulatoryValue,
    residential?: ResidentialBbioAssembly
  ): BbioThresholdResult {
    // Validate required inputs
    if (!input.buildingUsage) {
      throw new Error('Building usage is required');
    }
    if (!input.climateZone) {
      throw new Error('Climate zone is required');
    }
    if (!Number.isFinite(input.altitude) || input.altitude < 0) {
      throw new Error('Valid altitude is required');
    }
    if (!Number.isFinite(input.surfaceRef) || input.surfaceRef <= 0) {
      throw new Error('Valid reference surface is required');
    }
    if (
      !Number.isFinite(sameUsageReferenceSurface) ||
      sameUsageReferenceSurface <= 0 ||
      sameUsageReferenceSurface < input.surfaceRef
    ) {
      throw new Error(
        `sameUsageReferenceSurface must be explicit, finite, positive and >= the part's surfaceRef (${input.surfaceRef}); received ${sameUsageReferenceSurface}`
      );
    }

    // Get base value
    const bbioMaxMoyen = BBIO_MAX_MOYEN[input.buildingUsage];
    if (bbioMaxMoyen === undefined) {
      throw new Error(`Unknown building usage: ${input.buildingUsage}`);
    }

    // Calculate modulation coefficients
    const coefficients = {
      geographic: calculateMbgeo(input.buildingUsage, input.climateZone, input.altitude),
      combles: calculateMbcombles(input.buildingUsage, input.surfaceCombles, input.surfaceRef),
      surfaceMoy: calculateMbsurfMoy(
        input.buildingUsage,
        input.surfaceMoyLgt,
        bbioMaxMoyen,
        input.permitYear,
        residential?.exactMean
      ),
      surfaceTot: calculateMbsurfTot(
        input.buildingUsage,
        sameUsageReferenceSurface,
        bbioMaxMoyen,
        input.permitYear
      ),
      noise: calculateMbbruit(
        input.buildingUsage,
        input.climateZone,
        input.noiseZone,
        input.constraintCategory
      ),
      ...(residential?.height === undefined ? {} : { hsp: residential.height.value }),
    };

    // Calculate sum of coefficients
    const baseSum =
      coefficients.geographic +
      coefficients.combles +
      coefficients.surfaceMoy +
      coefficients.surfaceTot +
      coefficients.noise;
    const sumCoefficients = residential?.height === undefined ? baseSum : baseSum + residential.height.value;

    // Calculate Bbio_max
    const bbioMax = bbioMaxMoyen * (1 + sumCoefficients);
    // AMB-067: exact arithmetic follows the existing modulation-owned branches.
    const exactBaseSum = [decimal(coefficients.geographic),
      calculateMbcomblesExact(input.buildingUsage, input.surfaceCombles, input.surfaceRef),
      calculateMbsurfMoyExact(input.buildingUsage, input.surfaceMoyLgt, bbioMaxMoyen, input.permitYear, residential?.exactMean),
      calculateMbsurfTotExact(input.buildingUsage, sameUsageReferenceSurface, bbioMaxMoyen, input.permitYear, exactSameUsageReferenceSurface),
      decimal(coefficients.noise)].reduce(add, decimal(0));
    const exactSum = residential?.height === undefined ? exactBaseSum : add(exactBaseSum, residential.height.exact);
    const exactThreshold = multiply(decimal(bbioMaxMoyen), add(decimal(1), exactSum));

    // Build detailed formula string
    const formulaParts = [
      `${bbioMaxMoyen} × (1`,
      coefficients.geographic !== 0 ? ` + ${coefficients.geographic.toFixed(3)}` : '',
      coefficients.combles !== 0 ? ` + ${coefficients.combles.toFixed(3)}` : '',
      coefficients.surfaceMoy !== 0 ? ` + ${coefficients.surfaceMoy.toFixed(3)}` : '',
      coefficients.surfaceTot !== 0 ? ` + ${coefficients.surfaceTot.toFixed(3)}` : '',
      coefficients.noise && coefficients.noise !== 0 ? ` + ${coefficients.noise.toFixed(3)}` : '',
      residential?.height !== undefined && residential.height.value !== 0 ? ` + ${residential.height.value.toFixed(3)}` : '',
      ')',
    ]
      .filter((part) => part !== '')
      .join('');

    return {
      bbioMax: report(exactThreshold),
      exactThreshold,
      precisionPolicy: BBIO_DH_PRECISION_POLICY,
      value: bbioMax,
      coefficients,
      details: {
        baseValue: bbioMaxMoyen,
        formula: formulaParts,
        buildingUsage: input.buildingUsage,
        climateZone: input.climateZone,
        altitude: input.altitude,
        surfaceRef: input.surfaceRef,
        sameUsageReferenceSurface,
        surfaceMoyLgt: input.surfaceMoyLgt,
        surfaceCombles: input.surfaceCombles,
        noiseZone: input.noiseZone,
        constraintCategory: input.constraintCategory,
        permitYear: input.permitYear,
        ...(input.permitDepositDate === undefined ? {} : { permitDepositDate: input.permitDepositDate }),
        sumCoefficients,
      },
    };
  }

  /**
   * Check compliance of a Bbio value against the calculated threshold
   * @param bbioValue Calculated Bbio value
   * @param input Regulatory input parameters
   * @returns Compliance result
   */
  checkCompliance(bbioValue: RegulatoryIndicatorOperand, input: RegulatoryInput) {
    const threshold = this.calculate(input);
    return {
      indicator: 'Bbio',
      ...compareIndicator(bbioValue, threshold.exactThreshold),
      thresholdDetails: threshold,
    };
  }
}
