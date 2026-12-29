import type { ResidentialMiMaximaInput } from '../core/regulatory/calculators/residential-mi-maxima-raw.js';
import { BuildingUsage, ClimateZone, NoiseZone } from '../core/regulatory/types.js';
import type { ResidentialHouseRequest } from './residential-evaluation-types.js';
import type { CompactResidentialConstructionInput } from './compact-residential.js';
import { groundFloorPath, hasNumericSoil } from './compact-ground-floor.js';
import { isRecord, named, nonnegative, positive, rejectUnknownFields, type NeedWithExpertReason } from './compact-input.js';

import { uses2026Envelope, type ResidentialEdition as Edition } from '../core/regulatory/residential-edition.js';

/** One selection supplies Bbio, Cep, Cep,nr and DH maxima for the same single-house part. */
export interface CompactLimits {
  maxima: {
    applicability: ResidentialMiMaximaInput['applicability']['kind'];
    noiseBasis: ResidentialMiMaximaInput['noise']['basis'];
    constraint: Omit<ResidentialMiMaximaInput['constraint'], 'partId'>;
    finishedAtticFloorAreaBelow1p8: number;
    /** Required from 2026-07-01. Omit for earlier filings. */
    ceilingHeight?: Omit<NonNullable<ResidentialMiMaximaInput['ceilingHeight']>, 'partId'>;
  };
}

/** Validate compact-only declarations before binding the evaluated part, scope and equipment. */
export function validateCompactEdition(input: CompactResidentialConstructionInput, edition: Edition,
  occupiedGable: boolean, cooled: boolean, need: NeedWithExpertReason): void {
  // REQ-079. Earlier editions require a declared numeric conductivity.
  if (!uses2026Envelope(edition)) {
    need(hasNumericSoil(input.envelope), `${groundFloorPath(input.envelope)}.soilConductivity`,
      'Before May 2026, declare a positive numeric soil conductivity in W/(m·K). The no-information election needs the 2026 envelope route.');
  }
  // ✅ R172-4 Chapter V Part II. Category 2 is possible only when all four conditions hold.
  const canBeCategory2 = cooled && (input.site.climateZone === 'H2d' || input.site.climateZone === 'H3') &&
    input.site.altitude < 400 && (input.noiseZone === 'BR2' || input.noiseZone === 'BR3');
  if (input.limits === undefined) {
    need(!canBeCategory2, 'limits',
      'For this cooled house in H2d/H3 below 400 m with BR2/BR3 bays, declare limits.maxima with the established category.');
    return;
  }
  rejectUnknownFields(input.limits, 'limits', ['maxima'], need);
  const limit = input.limits?.maxima;
  if (!isRecord(limit)) {
    need(false, 'limits.maxima', 'Declare the ordinary single-house scope, constraint, noise and finished attic area.');
    return;
  }
  rejectUnknownFields(limit, 'limits.maxima',
    ['applicability', 'noiseBasis', 'constraint', 'finishedAtticFloorAreaBelow1p8', 'ceilingHeight'], need);
  need(limit.applicability === 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
    'limits.maxima.applicability', 'Explicitly establish ordinary full-R172-4 applicability.');
  need(limit.noiseBasis === 'CHAPTER_V_ESTABLISHED', 'limits.maxima.noiseBasis',
    'Explicitly establish the selected building BR exposure under Chapter V.');
  rejectUnknownFields(limit.constraint, 'limits.maxima.constraint', ['basis', 'category'], need);
  need(limit.constraint?.basis === 'CHAPTER_V_ESTABLISHED' &&
    (limit.constraint.category === 1 || (limit.constraint.category === 2 && canBeCategory2)),
  'limits.maxima.constraint', 'Establish Chapter V category 1 or 2. Category 2 requires cooling, H2d/H3, altitude below 400 m and BR2/BR3.');
  // ✅ R172-4 Chapter III.I.1. The occupied-gable geometry does not establish the finished area.
  need(occupiedGable ? nonnegative(limit.finishedAtticFloorAreaBelow1p8) : limit.finishedAtticFloorAreaBelow1p8 === 0,
    'limits.maxima.finishedAtticFloorAreaBelow1p8', occupiedGable
      ? 'Declare the finite nonnegative actual finished attic floor area below 1.8 m.'
      : 'Declare zero finished attic floor area for a house without an occupied gable.');
  // ✅ R172-4 post-Rivaton Chapter I.XIII and Chapter II.I–II. Earlier editions have no HSP term.
  const height = limit.ceilingHeight;
  const heightPath = 'limits.maxima.ceilingHeight';
  if (edition === 'RIVATON_2026') {
    rejectUnknownFields(height, heightPath, ['basis', 'meters', 'source'], need);
    need((height?.basis === 'SREF_WEIGHTED_HABITABLE_MEAN' || height?.basis === 'UNIFORM_HABITABLE_CEILING_HEIGHT') &&
      positive(height.meters) && named(height.source), heightPath,
    'From 2026-07-01, declare a sourced residential Sref-weighted mean or explicitly uniform habitable ceiling height.');
  } else {
    need(height === undefined, heightPath, 'Omit ceilingHeight for a permit filed before 2026-07-01.');
  }
}

/** ✅ R172-4 Chapters I.VI/X/XI, II.I–II/IV and III.IV.1. The constant MI DH row uses no area operand. */
export function compactLimits(input: CompactResidentialConstructionInput, edition: Edition, partId: string,
  habitableReferenceArea: number, airConditioned: boolean): Pick<ResidentialHouseRequest, 'limits'> {
  if (input.limits === undefined) return {};
  const { maxima } = input.limits;
  // Each exported declaration owns its own editable copies, even before a JSON round trip.
  const scope = () => ({
    partId, edition, permitDepositDate: input.permitDepositDate,
    applicability: { partId, kind: maxima.applicability },
    climateZone: ClimateZone[input.site.climateZone as keyof typeof ClimateZone],
    constraint: { partId, ...maxima.constraint }, airConditioned,
  });
  return { limits: {
    maxima: {
      ...scope(), altitudeMeters: input.site.altitude, habitableReferenceArea, dwellingCount: 1,
      finishedAtticFloorAreaBelow1p8: maxima.finishedAtticFloorAreaBelow1p8,
      noise: { partId, basis: maxima.noiseBasis, zone: NoiseZone[input.noiseZone as keyof typeof NoiseZone] },
      ...(maxima.ceilingHeight === undefined ? {} : { ceilingHeight: { partId, ...maxima.ceilingHeight } }),
    },
    dh: { ...scope(), usage: BuildingUsage.MAISON_INDIVIDUELLE },
  } };
}
