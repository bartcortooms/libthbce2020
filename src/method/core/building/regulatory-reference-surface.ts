/**
 * Canonical single-usage SREF boundary for Bbio.
 *
 * ✅ Annexe III §1.3.2: SREF is SHAB for residential usages and SU for all
 * other supported usages. AMB-029 excludes mixed-use assimilation. Report the
 * affected zones if declarations contain more than one usage.
 */

import {
  Building,
  RegulatoryReferenceSurface,
  RegulatoryReferenceSurfaceBasis,
  UsageType,
} from './types.js';
import { BuildingUsage } from '../regulatory/types.js';
import { getRawValue, squareMeters } from '../../utils/units.js';

export interface RegulatoryUsageDefinition {
  usage: UsageType;
  label: string;
  surfaceBasis: RegulatoryReferenceSurfaceBasis;
  /** Absent for a use whose maxima are not in these tables. For higher education, see bbio-ceilings-of-uses.ts. */
  thresholdUsage?: BuildingUsage;
  residential: boolean;
}

export interface ResolvedRegulatoryReferenceSurface {
  surface: RegulatoryReferenceSurface;
  usage: RegulatoryUsageDefinition;
}

/** @source ✅ Annexe III Table 4 and §1.3.2 — supported usages and SHAB/SU basis. */
const USAGE_DEFINITIONS: Readonly<Record<number, RegulatoryUsageDefinition>> = {
  [UsageType.SINGLE_FAMILY_HOUSE]: {
    usage: UsageType.SINGLE_FAMILY_HOUSE,
    label: 'maison individuelle ou accolée',
    surfaceBasis: 'SHAB',
    thresholdUsage: BuildingUsage.MAISON_INDIVIDUELLE,
    residential: true,
  },
  [UsageType.COLLECTIVE_HOUSING]: {
    usage: UsageType.COLLECTIVE_HOUSING,
    label: 'logement collectif',
    surfaceBasis: 'SHAB',
    thresholdUsage: BuildingUsage.LOGEMENT_COLLECTIF,
    residential: true,
  },
  [UsageType.PRIMARY_EDUCATION]: {
    usage: UsageType.PRIMARY_EDUCATION,
    label: 'enseignement primaire',
    surfaceBasis: 'SU',
    thresholdUsage: BuildingUsage.ENSEIGNEMENT_PRIMAIRE,
    residential: false,
  },
  [UsageType.SECONDARY_EDUCATION_DAY]: {
    usage: UsageType.SECONDARY_EDUCATION_DAY,
    label: 'enseignement secondaire (partie jour)',
    surfaceBasis: 'SU',
    thresholdUsage: BuildingUsage.ENSEIGNEMENT_SECONDAIRE,
    residential: false,
  },
  [UsageType.HIGHER_EDUCATION]: {
    usage: UsageType.HIGHER_EDUCATION,
    label: "enseignement universitaire, recherche et enseignements atypiques",
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.RESTAURANT_ALL_DAY]: {
    usage: UsageType.RESTAURANT_ALL_DAY,
    label: 'restaurant en continu, 18 heures par jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.RESTAURANT_ONE_MEAL]: {
    usage: UsageType.RESTAURANT_ONE_MEAL,
    label: 'restaurant, 1 repas par jour, 5 jours sur 7',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: {
    usage: UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS,
    label: 'restaurant, 2 repas par jour, 7 jours sur 7',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: {
    usage: UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS,
    label: 'restaurant, 2 repas par jour, 6 jours sur 7',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.PRIVATE_SPORTS_FACILITY]: {
    usage: UsageType.PRIVATE_SPORTS_FACILITY,
    label: 'établissement sportif privé',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.SHOP]: {
    usage: UsageType.SHOP,
    label: 'commerces',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.LIBRARY]: {
    usage: UsageType.LIBRARY,
    label: 'médiathèque ou bibliothèque',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.DAY_NURSERY]: {
    usage: UsageType.DAY_NURSERY,
    label: "établissement d'accueil de la petite enfance",
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.HOTEL_DAY]: {
    usage: UsageType.HOTEL_DAY,
    label: 'hôtel de 0 à 2 étoiles, partie jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.LARGE_HOTEL_DAY]: {
    usage: UsageType.LARGE_HOTEL_DAY,
    label: 'hôtel de 3 à 5 étoiles, partie jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.HEALTH_DAY]: {
    usage: UsageType.HEALTH_DAY,
    label: 'établissement de santé, partie jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.AIRPORT]: {
    usage: UsageType.AIRPORT,
    label: 'aérogare',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.INDUSTRY_THREE_SHIFTS]: {
    usage: UsageType.INDUSTRY_THREE_SHIFTS,
    label: 'industrie ou artisanat 3x8h',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.INDUSTRY_DAY]: {
    usage: UsageType.INDUSTRY_DAY,
    label: 'industrie ou artisanat 8h à 18h',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.HOTEL_NIGHT]: {
    usage: UsageType.HOTEL_NIGHT,
    label: 'hôtel 0 à 2 étoiles, partie nuit',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.LARGE_HOTEL_NIGHT]: {
    usage: UsageType.LARGE_HOTEL_NIGHT,
    label: 'hôtel 3 à 5 étoiles, partie nuit',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.CARE_HOME]: {
    usage: UsageType.CARE_HOME,
    label: 'établissement sanitaire avec hébergement',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.HEALTH_NIGHT]: {
    usage: UsageType.HEALTH_NIGHT,
    label: 'établissement de santé, partie nuit',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.CHANGING_ROOMS]: {
    usage: UsageType.CHANGING_ROOMS,
    label: 'vestiaires seuls',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.SPORTS_FACILITY]: {
    usage: UsageType.SPORTS_FACILITY,
    label: 'établissement sportif municipal ou scolaire',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: {
    usage: UsageType.SCHOOL_CANTEEN_ONE_MEAL,
    label: 'restaurant scolaire, 1 repas par jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: {
    usage: UsageType.SCHOOL_CANTEEN_THREE_MEALS,
    label: 'restaurant scolaire, 3 repas par jour',
    surfaceBasis: 'SU',
    residential: false,
  },
  [UsageType.OFFICE]: {
    usage: UsageType.OFFICE,
    label: 'bureaux',
    surfaceBasis: 'SU',
    thresholdUsage: BuildingUsage.BUREAUX,
    residential: false,
  },
};

/** @source ✅ Annexe III Table 4 — one-to-one usage-family identifiers. */
const THRESHOLD_USAGE_TO_ZONE_USAGE: Readonly<Record<string, UsageType>> = {
  [BuildingUsage.MAISON_INDIVIDUELLE]: UsageType.SINGLE_FAMILY_HOUSE,
  [BuildingUsage.LOGEMENT_COLLECTIF]: UsageType.COLLECTIVE_HOUSING,
  [BuildingUsage.BUREAUX]: UsageType.OFFICE,
  [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: UsageType.PRIMARY_EDUCATION,
  [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: UsageType.SECONDARY_EDUCATION_DAY,
};

export class RegulatoryReferenceSurfaceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegulatoryReferenceSurfaceError';
  }
}

export class UnsupportedRegulatoryUsageError extends RegulatoryReferenceSurfaceError {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedRegulatoryUsageError';
  }
}

export class MixedUseNotSupportedError extends RegulatoryReferenceSurfaceError {
  readonly zones: ReadonlyArray<{ id: string; usage: unknown }>;

  constructor(zones: ReadonlyArray<{ id: string; usage: unknown }>) {
    const ordered = [...zones].sort((left, right) => left.id.localeCompare(right.id));
    const rendered = ordered.map(({ id, usage }) => `${id}=${String(usage)}`).join(', ');
    super(
      `Mixed-use Bbio execution is not supported by the single-Building entry point: distinct zone usages are ${rendered}. ` +
        'Use runBbioForBuildingParts with complete authored parts; AMB-029 assimilation is not implemented.'
    );
    this.name = 'MixedUseNotSupportedError';
    this.zones = ordered;
  }
}

function describeContext(context: string): string {
  return context.trim() === '' ? 'Regulatory reference surface' : context;
}

export function getRegulatoryUsageDefinition(
  usage: unknown,
  context: string
): RegulatoryUsageDefinition {
  const definition = typeof usage === 'number' ? USAGE_DEFINITIONS[usage] : undefined;
  if (definition === undefined) {
    throw new UnsupportedRegulatoryUsageError(
      `${describeContext(context)} has missing or unsupported usage '${String(usage)}'. ` +
        `Supported Annexe III Table 4 usages are ${Object.keys(USAGE_DEFINITIONS).join(', ')}.`
    );
  }
  return definition;
}

/** Map the building usage for regulatory thresholds to the corresponding Table 4 zone usage. */
export function getUsageTypeFromBuildingUsage(usage: unknown, context: string): UsageType {
  const mapped = typeof usage === 'string' ? THRESHOLD_USAGE_TO_ZONE_USAGE[usage] : undefined;
  if (mapped === undefined) {
    throw new UnsupportedRegulatoryUsageError(
      `${describeContext(context)} has missing or unsupported threshold usage '${String(usage)}'.`
    );
  }
  return mapped;
}

/** Common SHAB/SU value and provenance checks; the caller validates actual ownership. */
export function validateRegulatoryReferenceSurfaceDeclaration(
  candidate: unknown,
  context: string
): Omit<RegulatoryReferenceSurface, 'scope'> {
  const label = describeContext(context);
  if (typeof candidate !== 'object' || candidate === null) {
    throw new RegulatoryReferenceSurfaceError(
      `${label} is missing. Provide explicit value, SHAB/SU basis and provenance.`
    );
  }

  const surface = candidate as Partial<RegulatoryReferenceSurface>;
  const value = surface.value;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.value must be a positive finite SREF in m²; got '${String(value)}'.`
    );
  }

  if (surface.basis !== 'SHAB' && surface.basis !== 'SU') {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.basis must be explicitly 'SHAB' or 'SU'; got '${String(surface.basis)}'.`
    );
  }

  const provenance = surface.provenance;
  if (typeof provenance !== 'object' || provenance === null) {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.provenance is missing. Name the source and exact sourceField.`
    );
  }
  const source = provenance.source;
  const sourceField = provenance.sourceField;
  if (typeof source !== 'string' || source.trim() === '') {
    throw new RegulatoryReferenceSurfaceError(`${label}.provenance.source must be non-empty.`);
  }
  if (typeof sourceField !== 'string' || sourceField.trim() === '') {
    throw new RegulatoryReferenceSurfaceError(`${label}.provenance.sourceField must be non-empty.`);
  }

  return {
    value: squareMeters(getRawValue(value)), basis: surface.basis,
    provenance: { source: source.trim(), sourceField: sourceField.trim() },
  };
}

export function validateRegulatoryReferenceSurface(
  candidate: unknown,
  context: string
): RegulatoryReferenceSurface {
  const declaration = validateRegulatoryReferenceSurfaceDeclaration(candidate, context);
  const label = describeContext(context);
  const surface = candidate as Partial<RegulatoryReferenceSurface>;

  const scope = surface.scope as { kind?: unknown; partId?: unknown } | undefined;
  if (typeof scope !== 'object' || scope === null) {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.scope is missing. Declare whole-building or a named building-part.`
    );
  }
  if (scope.kind !== 'whole-building' && scope.kind !== 'building-part') {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.scope.kind must be 'whole-building' or 'building-part'; got '${String(scope.kind)}'.`
    );
  }
  if (
    scope.kind === 'building-part' &&
    (typeof scope.partId !== 'string' || scope.partId.trim() === '')
  ) {
    throw new RegulatoryReferenceSurfaceError(
      `${label}.scope.partId must name the partial-building calculation.`
    );
  }

  return {
    ...declaration,
    scope:
      scope.kind === 'whole-building'
        ? { kind: 'whole-building' }
        : { kind: 'building-part', partId: (scope.partId as string).trim() },
  };
}

/** Rounding tolerance for positive area sums in real halls and reporting partitions. */
export function referenceSurfaceSumAllowance(sum: number, parent: number, count: number): number {
  if (!Number.isFinite(sum) || sum <= 0 || !Number.isFinite(parent) || parent <= 0 ||
      !Number.isSafeInteger(count) || count <= 0) {
    throw new RegulatoryReferenceSurfaceError('Reference surface sums require positive finite areas and an explicit positive member count.');
  }
  const rounding = (count + 1) * Number.EPSILON;
  if (!Number.isFinite(rounding) || rounding >= 1) {
    throw new RegulatoryReferenceSurfaceError('Reference surface summation needs a finite rounding-operation budget.');
  }
  const rawAllowance = rounding / (1 - rounding) * Math.max(sum, parent);
  const allowance = rawAllowance < 2 ** -1022 ? 0 : rawAllowance * (1 + Number.EPSILON);
  if (!Number.isFinite(rawAllowance) || !Number.isFinite(allowance)) {
    throw new RegulatoryReferenceSurfaceError('Reference surface summation allowance is not finitely representable.');
  }
  return allowance;
}

export function resolveRegulatoryReferenceSurfaceInput(
  candidate: unknown,
  usage: unknown,
  context: string
): ResolvedRegulatoryReferenceSurface {
  const surface = validateRegulatoryReferenceSurface(candidate, context);
  const usageDefinition = getRegulatoryUsageDefinition(usage, `${describeContext(context)} usage`);
  if (surface.basis !== usageDefinition.surfaceBasis) {
    throw new RegulatoryReferenceSurfaceError(
      `${describeContext(context)} basis '${surface.basis}' conflicts with usage ` +
        `'${usageDefinition.label}' (${usageDefinition.usage}), which requires ` +
        `${usageDefinition.surfaceBasis} under Annexe III §1.3.2.`
    );
  }
  return { surface, usage: usageDefinition };
}

/**
 * Resolve one supported building usage from every zone, then bind it to the
 * explicit SREF. Zone order cannot affect the result.
 */
export function resolveBuildingRegulatoryReferenceSurface(
  building: Building
): ResolvedRegulatoryReferenceSurface {
  const usage = resolveBuildingRegulatoryUsage(building);
  return resolveRegulatoryReferenceSurfaceInput(
    building.regulatoryReferenceSurface,
    usage.usage,
    `Building '${building.id}' regulatoryReferenceSurface`
  );
}

/**
 * Resolve one supported usage from every zone without selecting an index.
 *
 * This is also the canonical usage boundary for Th-B integration code that
 * needs a usage-dependent convention before it consumes the declared SREF.
 */
export function resolveBuildingRegulatoryUsage(
  building: Pick<Building, 'id' | 'zones'>
): RegulatoryUsageDefinition {
  const buildingContext = `Building '${building.id}' regulatory usage`;
  if (!Array.isArray(building.zones) || building.zones.length === 0) {
    throw new UnsupportedRegulatoryUsageError(
      `Building '${building.id}' has no zones, so its regulatory usage cannot be established.`
    );
  }

  const orderedZones = [...building.zones].sort((left, right) => left.id.localeCompare(right.id));
  const zoneDefinitions = orderedZones.map((zone) => ({
    zone,
    definition: getRegulatoryUsageDefinition(zone.usage, `Zone '${zone.id}'`),
  }));
  const distinctUsages = new Set(zoneDefinitions.map(({ definition }) => definition.usage));
  if (distinctUsages.size !== 1) {
    // AMB-029: this single-usage consumer cannot assimilate other usages.
    // Complete separate-part execution is owned by runBbioForBuildingParts.
    throw new MixedUseNotSupportedError(
      zoneDefinitions.map(({ zone }) => ({ id: zone.id, usage: zone.usage }))
    );
  }
  const uniqueUsage = distinctUsages.values().next().value;
  if (uniqueUsage === undefined) {
    throw new UnsupportedRegulatoryUsageError(
      `Building '${building.id}' has no regulatory usage after zone validation.`
    );
  }

  return getRegulatoryUsageDefinition(uniqueUsage, `${buildingContext} usage`);
}

export function formatRegulatoryReferenceSurfaceScope(surface: RegulatoryReferenceSurface): string {
  return surface.scope.kind === 'whole-building'
    ? 'whole building'
    : `building part '${surface.scope.partId}'`;
}
